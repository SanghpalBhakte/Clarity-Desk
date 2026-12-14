import fs from 'node:fs';
import {withLazyModules} from './work/tests/lazy-modules.mjs';
import {SAMPLE_DESK,DS,LAB} from './work/tests/sample-desk.mjs';
import {loadApp} from './work/tests/app-loader.mjs';
const read=p=>fs.readFileSync(p,'utf8');
const legacyFixture=loadApp(['deskCloudCopy'],{store:SAMPLE_DESK}).deskCloudCopy();
const app=withLazyModules(read('work/app.js').replace(/^import .*data\.js';/m,()=>read('work/data.js').replace(/^export /gm,'')))
.replaceAll("document.addEventListener('DOMContentLoaded', init);","void 0;")
.replaceAll("'serviceWorker' in navigator","false")
.replace("function trackAppOpen() {","function trackAppOpen() {return;")
.replace("function trackUsage(name, ...parts) {","function trackUsage(name, ...parts) {return;");
const data={seed:SAMPLE_DESK,DSfixture:DS,LABfixture:LAB,legacyFixture,deskBody:read('work/index-body.txt'),deskStyle:read('work/style.css')};
const src=["(async()=>{'use strict';",...Object.entries(data).map(([k,v])=>'const '+k+'='+JSON.stringify(v)+';'),read('prelude.js'),app,"if(options.has('boot')){",read('boot-demo.js'),"}else{",read('cases.js'),read('migration-cases.js'),"}","})().catch(e=>{const el=document.getElementById('log')||document.body;el.append(document.createTextNode('Error '+e.message+' '+e.stack?.slice(0,200)))});"].join('\n');
fs.writeFileSync('sdk/check.js',src);
