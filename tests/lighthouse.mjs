import fs from 'node:fs/promises';
import lighthouse from 'lighthouse';
import * as chromeLauncher from 'chrome-launcher';
const edge=process.env.CHROME_PATH || (process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':undefined);
const reports=[];await fs.mkdir('tests/artifacts/lighthouse',{recursive:true});
for(let i=1;i<=3;i++){
 const chrome=await chromeLauncher.launch({chromePath:edge,chromeFlags:['--headless=new','--no-first-run','--disable-extensions']});
 try{
  const result=await lighthouse((process.env.BASE_URL||'http://127.0.0.1:8767')+'/#consulta?origen=Riobamba&destino=Quito',{port:chrome.port,output:['html','json'],logLevel:'error',onlyCategories:['performance','accessibility','best-practices','seo'],formFactor:'mobile',screenEmulation:{mobile:true,width:390,height:844,deviceScaleFactor:2,disabled:false}});
  await fs.writeFile(`tests/artifacts/lighthouse/run${i}.html`,result.report[0]);await fs.writeFile(`tests/artifacts/lighthouse/run${i}.json`,result.report[1]);
  const r=result.lhr;reports.push({run:i,date:r.fetchTime,lighthouseVersion:r.lighthouseVersion,browser:r.environment.hostUserAgent,throttling:r.configSettings.throttling,formFactor:r.configSettings.formFactor,scores:Object.fromEntries(Object.entries(r.categories).map(([k,v])=>[k,v.score*100])),metrics:Object.fromEntries(['first-contentful-paint','largest-contentful-paint','total-blocking-time','cumulative-layout-shift','speed-index'].map(k=>[k,r.audits[k]?.numericValue]))});console.log('Run',i,JSON.stringify(reports.at(-1)));
 }finally{await chrome.kill()}
}
await fs.writeFile('tests/artifacts/lighthouse/summary.json',JSON.stringify(reports,null,2));
