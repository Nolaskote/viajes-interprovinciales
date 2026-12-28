const {chromium}=require('playwright');
const fs=require('fs'),path=require('path'),crypto=require('crypto'),assert=require('node:assert/strict');
const BASE=process.env.BASE_URL||'https://busvas-piloto-tfm.vercel.app';
const REPO=path.resolve(__dirname,'..');
const out=path.join(__dirname,'artifacts/public');fs.mkdirSync(out,{recursive:true});
(async()=>{
 const report={url:BASE,date:new Date().toISOString(),method:'Playwright de escritorio y viewport móvil; el navegador se informa por versión y no sustituye Android real',sourceCommit:process.env.SOURCE_COMMIT||null,http:[],checks:{},errors:[]};
 const browser=await chromium.launch(require('./browser-options.cjs'));
 report.browser=browser.version();
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'es-EC',timezoneId:'America/Guayaquil',serviceWorkers:'block'});
  await context.route(/googletagmanager|googlesyndication|google-analytics|doubleclick/,r=>r.abort());
  const page=await context.newPage();page.on('pageerror',e=>report.errors.push(String(e)));
  for(const file of ['/','/js/core/route-domain.js','/js/features/pilot.js','/data/provenance.json','/js/features/search.js','/js/features/pwa-install.js','/js/features/cookie-consent.js','/styles/features/pwa-install.css']){
   const r=await context.request.get(BASE+file,{timeout:30000});const bytes=await r.body();report.http.push({path:file,status:r.status(),bytes:bytes.length});assert.equal(r.status(),200);
   if(file!=='/'){const local=fs.readFileSync(path.join(REPO,file.slice(1)));const canonical=b=>b.toString('utf8').replace(/\r\n/g,'\n');assert.equal(crypto.createHash('sha256').update(canonical(bytes)).digest('hex'),crypto.createHash('sha256').update(canonical(local)).digest('hex'));}
  }
  await page.goto(BASE+'/',{waitUntil:'domcontentloaded',timeout:45000});await page.locator('#province-grid .card').first().waitFor();
  if(await page.locator('#cookie-reject-btn').isVisible())await page.locator('#cookie-reject-btn').click();
  await page.evaluate(()=>BusvasPilot.search('Riobamba','Quito'));await page.locator('#pilot-results-section[data-state="results"]').waitFor();
  report.checks.riobambaQuito=await page.locator('.pilot-route-card').count();assert.equal(report.checks.riobambaQuito,6);
  report.checks.publicQueryURL=page.url();await page.reload({waitUntil:'domcontentloaded'});await page.locator('#pilot-results-section[data-state="results"]').waitFor();
  report.checks.reload=await page.locator('.pilot-route-card').count();assert.equal(report.checks.reload,6);
  await page.waitForFunction(()=>window.__BUSVAS_SEARCH_READY__);await page.waitForTimeout(500);report.checks.noWelcomeOverReload=!(await page.locator('#search-modal').isVisible());assert.equal(report.checks.noWelcomeOverReload,true);report.checks.assetVersion=await page.evaluate(()=>window.BUSVAS_ASSET_VERSION);
  report.checks.width=await page.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth}));assert.equal(report.checks.width.viewport,report.checks.width.document);
  await page.locator('#pilot-results-section').screenshot({path:path.join(out,'consulta_publicada.png')});
  await page.evaluate(()=>BusvasPilot.search('Sto. Domingo','Riobamba'));await page.locator('#pilot-results-section[data-state="results"]').waitFor();
  report.checks.santoDomingoVariant=await page.locator('.pilot-route-card').count();assert.equal(report.checks.santoDomingoVariant,1);
  await page.evaluate(()=>BusvasPilot.search('Riobamba','Ciudad inexistente'));await page.locator('#pilot-results-section[data-state="empty"]').waitFor();report.checks.empty=true;
  await page.goBack();await page.locator('#pilot-results-section[data-state="results"]').waitFor();report.checks.back=await page.locator('.pilot-query').innerText();assert.match(report.checks.back,/(Santo|Sto\.) Domingo/);
  assert.equal(report.errors.length,0);report.passed=true;
 }catch(e){report.passed=false;report.failure=String(e);process.exitCode=1;}
 finally{await browser.close();fs.writeFileSync(path.join(out,'public_smoke.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));}
})();

