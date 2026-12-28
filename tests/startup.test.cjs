const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch(require('./browser-options.cjs'));
 const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
 const external=[];page.on('request',r=>{if(!r.url().startsWith(process.env.BASE_URL||'http://127.0.0.1:8767'))external.push(r.url());});
 try{
  await page.goto((process.env.BASE_URL||'http://127.0.0.1:8767')+'/#consulta?origen=Riobamba&destino=Quito');
  await page.locator('.pilot-route-card').first().waitFor();await page.waitForTimeout(3500);
  assert.equal(external.length,0,'The initial query must not require external services');
  const labels=await page.locator('.pilot-route-card h3').allTextContents();assert(labels.every(x=>/^Cooperativa \d+$/.test(x)));
  const body=await page.locator('body').innerText();assert(body.includes('Estado del dato:'));
  const value=await page.evaluate(()=>{
   const e=BusvasRoutes.provenanceFor({defaults:{evidenceStatus:'evidence_not_attached'},records:{x:{evidenceStatus:'inactive'}}},'x');return e.evidenceStatus;
  });assert.equal(value,'inactive');
  const out={date:new Date().toISOString(),browser:browser.version(),externalRequests:external,representativeLabels:labels,provenanceStatus:value,passed:true};
  fs.mkdirSync(__dirname+'/artifacts',{recursive:true});fs.writeFileSync(__dirname+'/artifacts/startup.json',JSON.stringify(out,null,2));console.log(JSON.stringify(out));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});

