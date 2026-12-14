state.currentPage='none';
const say=(v,message)=>{if(!v)throw Error(message);record('PASS',message)};
const totals=()=>{const t=getOverallAttendance();return t.attended+'/'+t.total};
const status=()=>record('Desk',totals(),'history',termMeta()?.history.length||0,'raw marks',Object.values(termRecords().attendance).flatMap(v=>Object.keys(v)).length);
const testButton=(name,action)=>{const btn=document.createElement('button');btn.textContent=name;btn.onclick=async()=>{btn.disabled=true;try{await action();status()}catch(e){record('FAIL',name,e.message,e.stack?.slice(0,240))}finally{btn.disabled=false}};document.querySelector('section').append(btn)};
const projectId='demo-clarity-verification';
const project=firebase.initializeApp({projectId,apiKey:'demo-local',appId:'1:123:web:456'},'qa'+runId);
auth=project.auth();auth.useEmulator('http://127.0.0.1:19099',{disableWarnings:true});
db=project.firestore();db.useEmulator('127.0.0.1',18080);
record('SDK',firebase.SDK_VERSION,'app persistence API',typeof firebase.firestore.persistentLocalCache);
const persistent=!options.has('memory') && await enableSemesterCache(db);
record('Persistence',persistent);
await new Promise((ok,fail)=>{const off=auth.onAuthStateChanged(u=>{off();ok()},fail)});
currentUser=auth.currentUser||(await auth.signInAnonymously()).user;
const userDoc=db.collection('users').doc(currentUser.uid);
const cleanCopy=()=>JSON.parse(JSON.stringify(deskCloudCopy()));
const rollover=()=>{let t={1:[{...DSfixture},{...LABfixture}],2:[],3:[],4:[],5:[],6:[],0:[]};carryClassIds(t,null);termStart(t,'A2')};
const heldKey=attendanceKeyFor(loadTimetable()?.[1]?.[0]||DSfixture),heldId=termMeta()?.id;
const mark=(k,s)=>window.setAttendance('2026-11-09',k,s);
const server=async()=>{const doc=await userDoc.get({source:'server'});return doc.data()};
const countData=d=>Object.values(d.attendance||{}).flatMap(v=>Object.keys(v)).length;
const cache=async()=>{try{const d=await userDoc.get({source:'cache'});record('Cached document',d.exists,'pending',d.metadata.hasPendingWrites,'marks',d.exists?countData(d.data()):0)}catch(e){record('Cache miss',e.code)}};
const until=async fn=>{for(let i=0;i<75;i++){if(fn())return;await new Promise(r=>setTimeout(r,80))}throw Error('Timed out waiting for listener')};

const paused=store.getItem(prefix+'disconnected')==='1';
if(paused)await db.disableNetwork();
if(migrationState(currentUser.uid)?.phase==='paused'){
 record('Rollback preserved. Sync paused. Original local desk retained.');status();
 const saved=await serverValue(migrationRefs(db,currentUser.uid).backup);
 say(migrationSame(saved?.root,await server())&&!semesterChannel,'M16 reload remains paused without writes');
 return;
}
const ch=await connectSemesterEmulator(db,currentUser.uid,record,paused);
if(paused)record('Reloaded while disconnected, pending:',!!deliveryState()?.pending);
const activeDoc=async()=> (await ch.ref.get({source:'server'})).data();
const acknowledged=async()=>{await sendSemester();await until(()=>!deliveryState()?.pending)};
const isClean=d=>d.term===termMeta()?.id&&d.copy.semesterHead.id===d.term&&Object.keys(d.copy.attendanceBaseline).length===0;
record('Ready',runId);status();
testButton('Seed and sync',async()=>{
 if(termMeta())throw Error('Use a fresh run');
 for(const [k,v] of Object.entries(seed))localStorage.setItem(k,v);
 say(totals()==='35/46','starting attendance');
 const legacy=cleanCopy();store.setItem(prefix+'legacy',JSON.stringify(legacy));
 rollover();say(totals()==='0/0','empty term');
 mark(attendanceKeyFor(loadTimetable()[1][0]),'attended');
 await acknowledged();const d=await activeDoc();say(isClean(d)&&countData(d.copy)===1&&totals()==='1/1','first mark acknowledged');
 say(!(await server()),'legacy document untouched')
});
testButton('Offline edit',async()=>{
 store.setItem(prefix+'disconnected','1');setSemesterOffline(true);await db.disableNetwork();
 mark(attendanceKeyFor(loadTimetable()[1][1]),'attended');
 say(!!deliveryState()?.pending&&totals()==='2/2','2/2 saved with durable delivery marker');
});
testButton('Reconnect',async()=>{
 const wasPaused=ch.offline;
 await db.enableNetwork();
 if(wasPaused){
  const prior=await activeDoc();
  say(countData(prior.copy)===1 && !!deliveryState()?.pending,'server still at 1 before queued retry');
  store.removeItem(prefix+'disconnected');setSemesterOffline(false);
  await until(()=>!deliveryState()?.pending);
 }else await acknowledged();
 const d=await activeDoc();say(isClean(d)&&countData(d.copy)===2&&totals()==='2/2','2/2 server and desk agree');
});
testButton('Old device merge',async()=>{
 const old=JSON.parse(store.getItem(prefix+'legacy'));const before=await activeDoc();
 await userDoc.set(old,{merge:true});const merged=await server();const after=await activeDoc();
 say(Object.keys(merged.attendanceBaseline).length===2,'legacy write reached old path');
 say(before.token===after.token&&isClean(after)&&countData(after.copy)===2,'active record isolated');
});
testButton('Read as blank desk',async()=>{
 const d=await activeDoc();ch.stop();clearTimeout(ch.timer);
 for(const k of Object.keys(store).filter(k=>k.startsWith(prefix+'cos_')))store.removeItem(k);
 attV2Cache={sig:null,value:null};state.customTasks=[];state.assignments=[];viewedTerm=null;
 await connectSemesterEmulator(db,currentUser.uid,record);
 await until(()=>!!termMeta());
 say(termMeta().id===d.term && totals()==='2/2' && termMeta().history.length===0,'clean sign-in restored 2/2 without legacy data');
});
testButton('Inspect',async()=>{record('View current',currentSemesterView(),'pending',!!deliveryState()?.pending);const d=await activeDoc();record('Server marks',countData(d.copy),'active match',d.term===termMeta()?.id)});
testButton('Next semester',async()=>{
 store.setItem(prefix+'oldop',JSON.stringify(deliveryState()));
 rollover();await acknowledged();say(totals()==='0/0'&&countData((await activeDoc()).copy)===0,'new semester stays clean')
});
testButton('Use old open class',async()=>{
 say(!!heldId&&heldId!==termMeta()?.id,'tab still held prior class');
 const before=JSON.stringify(termRecords());mark(heldKey,'attended');
 say(before===JSON.stringify(termRecords())&&totals()==='0/0'&&!deliveryState().pending,'stale mark rejected before write');
});
let undo;
testButton('Prepare undo',async()=>{
 const prev=showToast;showToast=(msg,kind,opts)=>{if(opts?.action?.label==='Undo')undo=opts.action.fn};
 try{mark(heldKey,'skipped')}finally{showToast=prev}
 await acknowledged();say(typeof undo==='function','old undo captured')
});
testButton('Invoke stale undo',async()=>{
 const before=JSON.stringify(termRecords());undo();say(before===JSON.stringify(termRecords())&&totals()==='0/0','old undo did not mutate new term')
});
testButton('Late write conflict',async()=>{
 const before=await activeDoc();const old=JSON.parse(store.getItem(prefix+'oldop'));
 const current=deliveryState();say(old.base!==before.token,'previous generation is stale');
 setDelivery({...current,base:old.base,pending:termId(),chain:[]});
 await sendSemester();const after=await activeDoc();
 say(after.token===before.token&&!!deliveryState().pending,'retired base rejected without overwrite');
 setDelivery(current)
});

testButton('Server while paused',async()=>{
 say(ch.offline && !!deliveryState()?.pending,'pending local delivery');
 await db.enableNetwork();const d=await activeDoc();await db.disableNetwork();
 say(countData(d.copy)===1 && totals()==='2/2','server 1 and local 2 before reload')
});
