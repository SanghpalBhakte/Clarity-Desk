const {JSDOM,VirtualConsole}=require('jsdom'),fs=require('fs'),assert=require('node:assert/strict');
const script=fs.readFileSync('sdk/check.js','utf8');
const wait=async test=>{for(let i=0;i<150;i++){if(test())return;await new Promise(r=>setTimeout(r,20))}throw Error('Timeout')};
const docs=new Map();
async function run(boot,width) {
 let currentUser=null;const callbacks=new Set(),listeners=new Map();
 const emit=()=>{for(const f of callbacks)f(currentUser)};
 const auth={get currentUser(){return currentUser},useEmulator:url=>assert.equal(url,'http://127.0.0.1:19099'),onAuthStateChanged:f=>{callbacks.add(f);queueMicrotask(()=>f(currentUser));return()=>callbacks.delete(f)},signInAnonymously:async()=>{currentUser={uid:'A',isAnonymous:true};emit();return{user:currentUser}},signOut:async()=>{currentUser=null;emit()}};
 const snap=k=>({exists:docs.has(k),metadata:{fromCache:false,hasPendingWrites:false},data:()=>structuredClone(docs.get(k))});
 function ref(path){return {path,collection:k=>ref(path+'/'+k),doc:k=>ref(path+'/'+k),get:async()=>snap(path),set:async v=>{docs.set(path,structuredClone(v));listeners.get(path)?.(snap(path))},onSnapshot(_,f){listeners.set(path,f);queueMicrotask(()=>f(snap(path)));return()=>listeners.delete(path)}}}
 const db={collection:k=>ref(k),useEmulator:(h,p)=>{assert.equal(h,'127.0.0.1');assert.equal(p,18080)},enablePersistence:async()=>{},async runTransaction(fn){
 let writes=[];const result=await fn({get:r=>r.get(),set:(r,v)=>writes.push([r.path,structuredClone(v)])});for(const [k,v] of writes)docs.set(k,v);setTimeout(()=>{for(const [k] of writes)listeners.get(k)?.(snap(k))},0);return result}};
 const firebase={apps:[],SDK_VERSION:'simulated',firestore(){throw Error('wrong client')},initializeApp(options){assert.equal(options.projectId,'demo-clarity-verification');const app={options,auth:()=>auth,firestore:()=>db};db.app=app;firebase.apps.push(app);return app}};
 const vc=new VirtualConsole();vc.on('jsdomError',e=>{if(e.type!=='css-parsing')console.error('DOM',e.cause?.stack?.slice(0,480)||e.message.slice(0,160))});
 const sim=new JSDOM(fs.readFileSync('sdk/index.html','utf8'),{url:'http://127.0.0.1:4199/?run=trial'+(boot?'&boot=1':''),pretendToBeVisual:true,runScripts:'outside-only',virtualConsole:vc});
 const w=sim.window,d=w.document;
 const observers=[];
 w.MutationObserver=class extends w.MutationObserver{constructor(fn){super(fn);observers.push(this)}};
 Object.assign(w,{firebase,structuredClone,TextEncoder,TextDecoder,innerWidth:width,scrollTo(){},fetch:()=>Promise.reject(Error('no network')),CSS:{escape:s=>s,supports:()=>true},ResizeObserver:class{observe(){}disconnect(){}},matchMedia(){return {matches:false,addListener(){},addEventListener(){}}}});
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(v){this.returnValue=v;this.open=false;this.dispatchEvent(new w.Event('close'))};
 w.Element.prototype.scrollIntoView=()=>{};w.Element.prototype.animate=()=>({finished:Promise.resolve()});w.HTMLCanvasElement.prototype.getContext=()=>({measureText:s=>({width:s.length*7})});
 const button=s=>[...d.querySelectorAll('button')].find(b=>b.textContent.trim()===s);
 const doTest=async name=>{const b=button('Migration · '+name);assert(b,name);b.click();await wait(()=>!b.disabled);assert(!d.querySelector('#log').textContent.includes('FAIL'))};
 try{
 await w.eval(script);
 if(!boot){
  await doTest('seed legacy only');
  button('Migration · review').click();await wait(()=>d.querySelector('dialog[open]'));d.querySelector('dialog button').click();await wait(()=>!button('Migration · review').disabled);
  button('Migration · review').click();await wait(()=>d.querySelector('dialog[open]'));assert(d.querySelector('dialog').textContent.includes('35/46'));button('Continue semester').click();await wait(()=>!button('Migration · review').disabled);
  for(const t of ['new term','older device','stale task replay'])await doTest(t);
  console.log(d.querySelector('#log').textContent);
 }else{
  await wait(()=>button('Demo sign in'));button('Demo sign in').click();await wait(()=>listeners.size===2);
  await wait(()=>w.localStorage.getItem('sdk-trial-cos_semester'));button('Inspect').click();
  assert(d.body.textContent.includes('signed in · connected · 2/2'));
  button('Demo sign out').click();await wait(()=>!listeners.size);
  console.log('PASS simulated app init, demo sign-in, restore and sign-out',width);
 }
 }catch(e){console.error(d.querySelector('#log')?.textContent,d.body.textContent.slice(-600));throw e}finally{observers.forEach(o=>o.disconnect());w.close()}
}
(async()=>{await run(false,390);await run(true,390);await run(true,1366)})().catch(e=>{console.error(e);process.exitCode=1});
