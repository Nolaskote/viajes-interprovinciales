const BASE=process.env.BASE_URL||'http://127.0.0.1:8767';
const fs=require('fs');const path=require('path');
const {chromium}=require('playwright');
(async()=>{fs.mkdirSync(require('path').join(__dirname,'artifacts/captures'),{recursive:true});
 const b=await chromium.launch(require('./browser-options.cjs'));
 const context=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'es-EC',timezoneId:'America/Guayaquil',serviceWorkers:'block'});
 const page=await context.newPage();let errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.route(/googletagmanager|googlesyndication|google-analytics|doubleclick/,r=>r.abort());
 const out=path.join(__dirname,'artifacts/captures');fs.mkdirSync(out,{recursive:true});
 try {
  await page.goto(BASE+'/',{waitUntil:'domcontentloaded'});
  await page.locator('#province-grid .card').first().waitFor();
  if(await page.locator('#cookie-reject-btn').isVisible())await page.locator('#cookie-reject-btn').click();
  await page.evaluate(()=>window.BusvasPilot.search('Riobamba','Quito'));
  await page.locator('#pilot-results-section[data-state="results"]').waitFor();
  const count=await page.locator('.pilot-route-card').count();if(count!==6)throw new Error('Expected 6 alternatives, got '+count);
  await page.screenshot({path:path.join(out,'busqueda_riobamba_quito.png'),fullPage:true});
  const width=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,viewport:innerWidth}));
  await page.evaluate(()=>window.BusvasPilot.search(' RIOBAMBA ','QUÍTO'));
  if(await page.locator('.pilot-route-card').count()!==6)throw new Error('Normalization failed');
  const url=page.url();await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#pilot-results-section[data-state="results"]').waitFor();
  const reloadCount=await page.locator('.pilot-route-card').count();
  await page.evaluate(()=>window.BusvasPilot.search('Santo Domingo','Riobamba'));
  await page.locator('#pilot-results-section[data-state="results"]').waitFor();
  const reverse=await page.locator('.pilot-route-card').count();
  await page.screenshot({path:path.join(out,'busqueda_santo_domingo_riobamba.png'),fullPage:true});
  await page.evaluate(()=>window.BusvasPilot.search('Riobamba','Ciudad inexistente'));
  await page.locator('#pilot-results-section[data-state="empty"]').waitFor();
  await page.screenshot({path:path.join(out,'sin_resultados.png'),fullPage:true});
  await page.goBack();await page.locator('#pilot-results-section[data-state="results"]').waitFor();
  const backText=await page.locator('.pilot-query').innerText();
  const report={passed:true,viewport:[390,844],browser:b.version(),width,count,reloadCount,reverse,backText,restoredUrl:url,errors};
  fs.writeFileSync(path.join(__dirname,'artifacts/browser_test.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});

