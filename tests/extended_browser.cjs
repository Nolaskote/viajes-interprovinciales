const BASE=process.env.BASE_URL||'http://127.0.0.1:8767';
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const{chromium}=require('playwright');
(async()=>{fs.mkdirSync(require('path').join(__dirname,'artifacts/captures'),{recursive:true});
 const browser=await chromium.launch({channel:'msedge',headless:true});const report={date:new Date().toISOString(),browser:browser.version(),device:'escritorio con viewport móvil simulado',checks:{},errors:[]};
 const out=path.join(__dirname,'artifacts/captures');
 const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'es-EC',timezoneId:'America/Guayaquil',permissions:['clipboard-read','clipboard-write'],serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.route(/googletagmanager|googlesyndication|google-analytics|doubleclick/,r=>r.abort());
 await ctx.addInitScript(()=>{Object.defineProperty(navigator,'share',{value:undefined,configurable:true});localStorage.setItem('busvas_pwa_dismissed',String(Date.now()));});report.sharePath='fallback de portapapeles; selector nativo fuera de la automatización';
 const page=await ctx.newPage();page.on('pageerror',e=>report.errors.push(String(e)));
 const shot=async name=>{await page.addStyleTag({content:'.ads-container img,.vlog-card img,.viajero-card img,.pilot-route-card h3,.cooperative-name,.coop-logo{filter:blur(7px)!important}'});await page.screenshot({path:path.join(out,name+'.png'),fullPage:true,animations:'disabled'});if(name==='estado_sin_resultados')await page.locator('#pilot-results-section').screenshot({path:path.join(out,'componente_sin_resultados.png')});};
 try{
  await page.goto(BASE+'/',{waitUntil:'domcontentloaded'});await page.locator('#province-grid .card').first().waitFor();
  if(await page.locator('#cookie-reject-btn').isVisible())await page.locator('#cookie-reject-btn').click();
  if(await page.locator('#pwa-install-banner.pwa-banner--visible').isVisible())await page.locator('#pwa-install-close').click();
  await shot('01_provincias');
  await page.evaluate(()=>BusvasPilot.search('Riobamba','Quito'));await page.locator('.pilot-route-card').first().waitFor();
  await shot('04_busqueda');
  report.checks.width=await page.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth}));assert.equal(report.checks.width.viewport,report.checks.width.document);
  await page.locator('[data-pilot-save]').first().click();await page.waitForFunction(()=>JSON.parse(localStorage.getItem('busvas_favorite_routes_v1')||'[]').length>0);
  report.checks.saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('busvas_favorite_routes_v1')).length);
  await page.locator('[data-pilot-share]').first().click();await page.locator('.pilot-feedback').filter({hasText:'compartir'}).waitFor();
  report.checks.shared=await page.evaluate(()=>navigator.clipboard.readText());assert(report.checks.shared.includes('#consulta?'));
  await page.waitForFunction(()=>Boolean(window.busvasShare));
  if(await page.locator('#favorite-routes-modal.minimized').count())await page.locator('#toggle-favorite-modal').click();
  await page.locator('.favorite-share-btn').first().click();
  await page.waitForFunction(async()=>String(await navigator.clipboard.readText()).includes('Horario referencial.'));
  report.checks.favoriteShared=await page.evaluate(()=>navigator.clipboard.readText());assert(report.checks.favoriteShared.includes('#consulta?origen=Riobamba&destino=Quito'));
  if(!await page.locator('#favorite-routes-modal.minimized').count())await page.locator('#toggle-favorite-modal').click();
  await page.reload({waitUntil:'domcontentloaded'});await page.locator('.pilot-route-card').first().waitFor();
  report.checks.savedAfterReload=await page.evaluate(()=>JSON.parse(localStorage.getItem('busvas_favorite_routes_v1')).length);assert.equal(report.checks.saved,report.checks.savedAfterReload);
  await page.locator('[data-pilot-action="edit"]').first().click();await page.locator('#search-origin').waitFor({state:'visible'});
  report.checks.editFocus=await page.evaluate(()=>document.activeElement.id);assert.equal(report.checks.editFocus,'search-origin');
  await page.keyboard.press('Tab');report.checks.keyboardNext=await page.evaluate(()=>document.activeElement.id);
  await page.keyboard.press('Escape');
  if(await page.locator('.search-modal-close').isVisible())await page.locator('.search-modal-close').click();
  await page.evaluate(()=>BusvasPilot.search('Riobamba','Imposible'));await page.locator('[data-state="empty"]').waitFor();await shot('estado_sin_resultados');
  await page.goBack();await page.locator('[data-state="results"]').waitFor();report.checks.back=await page.locator('.pilot-query').innerText();
  await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
  const axe=await page.evaluate(()=>axe.run('#pilot-results-section',{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}}));
  report.checks.axe={violations:axe.violations.map(x=>({id:x.id,impact:x.impact,description:x.description,nodes:x.nodes.map(n=>n.target)})),passes:axe.passes.length,incomplete:axe.incomplete.map(x=>x.id)};
  for(const mode of['error','offline','loading','incomplete']){
   const c=await browser.newContext({viewport:{width:390,height:844},locale:'es-EC',serviceWorkers:'block',reducedMotion:'reduce'});await c.route(/googletagmanager|googlesyndication|google-analytics|doubleclick/,r=>r.abort());
   const p=await c.newPage();await p.goto(BASE+'/',{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>Boolean(window.BusvasPilot));
   if(mode==='error')await p.route('**/data/provenance.json',r=>r.fulfill({status:503,body:'unavailable'}));
   if(mode==='offline')await c.setOffline(true);
   if(mode==='loading')await p.route('**/data/provenance.json',async r=>{await new Promise(ok=>setTimeout(ok,1500));await r.continue()});
   if(mode==='incomplete')await p.route('**/data/data.json',async r=>{const data=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/data.json')));data.provincias[0].terminales[0].cooperativas[0].rutas.find(x=>x.destino==='Quito').horarios=[];await r.fulfill({json:data})});
   const query=p.evaluate(()=>BusvasPilot.search('Riobamba','Quito'));
   if(mode==='loading'){await p.locator('[data-state="loading"]').waitFor();await p.screenshot({path:path.join(out,'estado_carga.png'),fullPage:true,animations:'disabled'});await query;report.checks.loading=true;}
   else{await query;const state=mode==='incomplete'?'results':mode;await p.locator(`[data-state="${state}"]`).waitFor();if(mode==='incomplete')assert(await p.locator('.pilot-missing').count()>0);report.checks[mode]=true;if(mode==='offline')await p.locator('#pilot-results-section').screenshot({path:path.join(out,'componente_offline.png')});await p.addStyleTag({content:'.ads-container img,.pilot-route-card h3{filter:blur(7px)}'});await p.screenshot({path:path.join(out,'estado_'+mode+'.png'),fullPage:true,animations:'disabled'});}
   await c.close();
  }
  const docs=await ctx.newPage();await docs.setViewportSize({width:1420,height:1120});await docs.goto(BASE+'/docs/wireframes.html');await docs.screenshot({path:path.join(out,'wireframes.png'),fullPage:true});await docs.goto(BASE+'/docs/flow.html');await docs.locator('img').waitFor();await docs.screenshot({path:path.join(out,'flujo_usuario.png'),fullPage:true});
  report.passed=report.errors.length===0 && report.checks.axe.violations.length===0;
 }finally{fs.writeFileSync(path.join(__dirname,'artifacts/extended_browser.json'),JSON.stringify(report,null,2));await browser.close();}
 console.log(JSON.stringify(report,null,2));
})().catch(e=>{console.error(e);process.exit(1)});
