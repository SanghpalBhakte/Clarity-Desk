// Assemble the demo in a fresh OS temporary directory. No service worker,
// live config, production initialization or downloaded student records.
import {cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {join, resolve} from 'node:path';
import {execFileSync} from 'node:child_process';

const src=fileURLToPath(new URL('.',import.meta.url));
const root=resolve(src,'../..');
const dir=mkdtempSync(join(tmpdir(),'clarity-semester-'));
cpSync(src,dir,{recursive:true});
mkdirSync(join(dir,'logs'));
mkdirSync(join(dir,'work/tests'),{recursive:true});
for(const name of ['app.js','data.js','style.css','desk-assistant.js','scanners.js',
  'syllabus-ui.js','timetable-ocr.js','vault-ui.js','whatsapp-import.js',
  'tests/app-loader.mjs','tests/_toast-dom-shim.mjs','tests/lazy-modules.mjs','tests/sample-desk.mjs']){
  cpSync(join(root,name),join(dir,'work',name));
}
const page=readFileSync(join(root,'index.html'),'utf8');
const start=page.indexOf('<body>',page.indexOf('</head>')),end=page.indexOf('<!-- Firebase Web SDK',start);
const body=page.slice(start,end);
if(start<0 || end<0 || /<script\b/i.test(body)) throw Error('Check demo body boundaries');
writeFileSync(join(dir,'work/index-body.txt'),body);
execFileSync(process.execPath,['build-migration.mjs'],{cwd:dir});
console.log(dir);
