import assert from 'node:assert/strict';
import {test} from 'node:test';
import {loadApp} from './app-loader.mjs';
import {SAMPLE_DESK} from './sample-desk.mjs';

const tick = () => new Promise(resolve => setImmediate(resolve));
globalThis.firebase = {firestore:{FieldValue:{serverTimestamp:()=>0, delete:()=>null}, FieldPath:class {constructor(...path){this.path=path}}}};
function phone(store = {}, seed = SAMPLE_DESK) {
  navigator.onLine = true;
  const a = loadApp(['subscribeUserCloudData','syncToCloud','flushPendingSync','deskCloudCopy','rememberSyncBase'], {
    store:{...seed, cos_signin_seen:'["A","B"]', ...store}
  });
  const writes = [], listeners = [], cache = [], deletes = [];
  const queue = list => (data,...rest) => {
    const p = Promise.withResolvers();
    list.push({...p,data,args:[data,...rest]});
    return p.promise;
  };
  const ref = {set:queue(writes), update:queue(deletes), get:queue(cache),
    onSnapshot(options,fn,error) { listeners.push({options,fn,error}); return ()=>{}; }};
  a.eval('client => {db=client; state.currentPage="none"; renderPage=()=>{}; currentUser={uid:"A"}; semesterSwitchRead.add("A"); semesterSwitchRead.add("B");} ')({collection:()=>({doc:()=>ref})});
  const emit = (data,metadata={},listener=listeners.at(-1)) => listener.fn({exists:!!data,data:()=>data,metadata});
  return Object.assign(a,{writes,listeners,cache,deletes,emit,send:()=>a.eval('pushLocalDataToCloud(currentUser.uid)')});
}

test('foreign owner blocks even a seen account and empty remote',()=>{
  const p=phone();
  p.rememberSyncBase('B',p.deskCloudCopy());
  p.subscribeUserCloudData('A');
  if(p.listeners.length) p.emit(null);
  p.syncToCloud(); p.send();
  assert.equal(p.writes.length,0);
  assert.equal(p.listeners.length,0);
  assert.equal(p.eval('vaultCloudReady()'),false);
});

test('offline edits wait past the minute guard and metadata echoes',()=>{
  const p=phone();
  p.subscribeUserCloudData('A');
  const remote=p.deskCloudCopy();
  p.emit(remote);
  navigator.onLine=false;
  p.syncToCloud(); p.send();
  navigator.onLine=true;
  p.eval('localPushPendingAt -= 70000');
  p.flushPendingSync();
  assert.equal(p.writes.length,0);
  assert.equal(p.listeners[0].options.includeMetadataChanges,true);
  p.emit(remote,{fromCache:true}); p.emit(remote,{hasPendingWrites:true});
  assert.ok(p.store.cos_sync_waiting);
  p.emit(remote);
  assert.equal(p.store.cos_sync_waiting,undefined);
});

test('late success cannot clear newer failure or unsent edit',async()=>{
  const p=phone();
  p.syncToCloud(); p.send();
  p.eval('lastPushed=null'); p.syncToCloud(); p.send();
  p.writes[1].reject({code:'unavailable'}); await tick();
  p.writes[0].resolve(); await tick();
  assert.equal(p.eval('cloudPushFailed'),'unavailable');
  p.send(); p.syncToCloud(); p.writes[2].resolve(); await tick();
  assert.ok(p.eval('hasPendingSync()'));
});

test('pagehide twice sends only once, older failure cannot undo newer success',async()=>{
  const p=phone();
  p.syncToCloud();
  p.eval('flushSyncOnBackground(); flushSyncOnBackground()');
  assert.equal(p.writes.length,1);
  p.eval('lastPushed=null'); p.syncToCloud(); p.send();
  p.writes[1].resolve(); await tick();
  p.writes[0].reject({code:'permission-denied'}); await tick();
  assert.equal(p.eval('cloudPushFailed'),null);
  assert.equal(p.store.cos_sync_waiting,undefined);
});

for (const code of ['unavailable','deadline-exceeded','permission-denied','invalid-argument','unknown']) {
  test('offline failure classification '+code,async()=>{
    const p=phone();
    p.syncToCloud(); p.send(); navigator.onLine=false;
    p.writes[0].reject({code}); await tick();
    const transient=['unavailable','deadline-exceeded'].includes(code);
    assert.equal(p.eval('cloudPushFailed'),transient?null:code);
    assert.ok(p.store.cos_sync_waiting);
    if(transient) assert.equal(p.eval('pushRetryTimer'),null);
  });
}

test('semester reconnect resets the delay before retry and refresh',()=>{
  const p=phone();
  p.eval('semesterChannel={offline:true,delay:60000,refresh(){this.refreshed=true}}; setSemesterOffline(false)');
  assert.equal(p.eval('semesterChannel.delay'),1000);
  assert.ok(p.eval('semesterChannel.refreshed'));
});

test('A to B to A ignores old listeners, old debounce and delayed confirmations',async()=>{
  const p=phone();
  p.subscribeUserCloudData('A');
  const old=p.listeners[0], data=p.deskCloudCopy();
  p.emit(data);
  p.syncToCloud(); p.send();
  const delayed=p.timers.find(t=>t.ms===2500).fn;
  p.eval('readSemesterSwitch=async()=>false; changeSyncUser({uid:"B"})');
  assert.ok(p.eval('accountPaused'));
  p.eval('changeSyncUser(null); changeSyncUser({uid:"B"})');
  assert.ok(p.eval('accountPaused'));
  p.eval('changeSyncUser({uid:"A"})');
  await tick();
  p.emit({...data,profile:{name:'Wrong user'}},{},old);
  p.emit(null,{},old);
  delayed();
  p.writes[0].resolve(); await tick();
  assert.equal(p.writes.length,1);
  assert.ok(p.store.cos_sync_waiting);
  assert.doesNotMatch(p.store.cos_profile,/Wrong user/);
  p.emit(data);
  assert.equal(p.store.cos_sync_waiting,undefined);
});

test('reloaded task edit keeps a remote timetable and ignores stale cache',()=>{
  const a=phone();
  const data=a.deskCloudCopy();
  a.rememberSyncBase('A',data);
  const base=a.store.cos_sync_base;
  a.eval('state.customTasks[0].title="New task"; saveCustomTasks()');
  const p=phone(a.store);
  p.subscribeUserCloudData('A');
  const remote={...data,customTimetable:{1:[]}};
  p.emit(remote,{fromCache:true});
  assert.equal(p.store.cos_sync_base,base);
  assert.equal(p.writes.length,0);
  p.emit(remote);
  assert.deepEqual(p.writes[0].data.customTimetable,remote.customTimetable);
  assert.ok(p.writes[0].data.customTasks.some(t=>t.title==='New task'));
});

test('failed merge holds all sends until the same snapshot can be applied',()=>{
  const p=phone();
  const data=p.deskCloudCopy();
  p.rememberSyncBase('A',data);
  p.subscribeUserCloudData('A');
  const remote={...data,customTasks:[{...data.customTasks[0],id:'other',title:'New remote task'}]};
  const restore=p.eval('(()=>{const set=localStorage.setItem;localStorage.setItem=(k,v)=>{if(k==="cos_custom_tasks") throw Error("full");set(k,v)};return ()=>localStorage.setItem=set})()');
  p.emit(remote);
  assert.ok(p.eval('mergeWriteFailed && !lastCloudPayloadHash'));
  p.syncToCloud(); p.send(); p.flushPendingSync(); p.eval('flushSyncOnBackground()');
  assert.equal(p.writes.length,0);
  assert.ok(p.store.cos_sync_waiting);
  restore();
  p.emit(remote);
  assert.match(p.store.cos_custom_tasks,/New remote task/);
  assert.equal(p.writes.length,1);
});

test('a delayed delete holds confirmation and cannot roll back a different session',async()=>{
  const p=phone();
  p.eval('rememberSyncedAttendance({attendance:{old:{key:"missed"}}})');
  p.syncToCloud(); p.send();
  assert.ok(p.deletes.length);
  p.writes[0].resolve(); await tick();
  assert.ok(p.store.cos_sync_waiting);
  p.eval('changeSyncUser(null)');
  const before=p.store.cos_sync_last_pushed;
  p.deletes[0].reject({code:'permission-denied'}); await tick();
  assert.equal(p.store.cos_sync_last_pushed,before);
  assert.equal(p.eval('cloudPushFailed'),null);
});

test('a busy semester transaction is sent once and a newer operation survives',async()=>{
  const p=phone({cos_migration_owner:'A'});
  const tx=Promise.withResolvers();
  const notes=[];
  p.eval('(client,notify)=>{semesterChannel={uid:"A",client,notify,delay:1000}; setDelivery({uid:"A",id:viewedTerm,pending:"one"})}')(
    {runTransaction:()=>tx.promise},m=>notes.push(m));
  p.eval('flushSyncOnBackground();flushSyncOnBackground()');
  assert.ok(p.eval('semesterChannel.busy'));
  p.eval('setDelivery({uid:"A",id:viewedTerm,pending:"two"})');
  tx.resolve('saved'); await tick();
  assert.equal(p.eval('deliveryState().pending'),'two');
  assert.equal(notes.length,0);
  assert.ok(p.timers.some(t=>t.ms===50));
});

test('a profile write failure survives later successful task writes',()=>{
  const p=phone();
  p.subscribeUserCloudData('A');
  const data=p.deskCloudCopy();
  p.emit(data);
  const base=p.store.cos_sync_base;
  p.eval('(()=>{const set=localStorage.setItem;localStorage.setItem=(k,v)=>{if(k==="cos_profile") throw Error("full");set(k,v)}})()');
  p.emit({...data,profile:{...data.profile,name:'Updated'}});
  assert.equal(p.store.cos_sync_base,base);
  assert.ok(p.eval('mergeWriteFailed'));
});

test('server changes during Undo merge before any upload',()=>{
  const p=phone({cos_signin_seen:'[]'});
  const data=p.deskCloudCopy();
  const cloud={...data,customTasks:[{...data.customTasks[0],id:'remote',title:'From cloud'}]};
  p.subscribeUserCloudData('A');
  p.emit(cloud);
  p.eval('window.chooseSigninOption("both")');
  p.emit({...cloud,customTasks:[...cloud.customTasks,{...cloud.customTasks[0],id:'later',title:'During Undo'}]});
  p.eval('flushSyncOnBackground()');
  assert.equal(p.writes.length,0);
  p.eval('closeToast(toastState.visible,true)');
  p.timers.find(t=>t.ms===7500).fn();
  assert.match(p.store.cos_custom_tasks,/During Undo/);
  assert.ok(p.writes[0].data.customTasks.some(t=>t.id==='later'));
});

test('offline accent waits for reconciliation even when the desk hash matches',()=>{
  const p=phone();
  p.subscribeUserCloudData('A');
  const data=p.deskCloudCopy();
  p.emit(data);
  navigator.onLine=false;
  p.eval('recoveringSync=true; setAccent("rose")');
  assert.equal(p.writes.length,0);
  navigator.onLine=true;
  p.emit(data);
  assert.equal(p.writes[0].data.accent,'rose');
});

for (const known of [true,false]) test('a preference cannot send a stale profile, known owner '+known,()=>{
  const p=phone();
  const data=p.deskCloudCopy();
  if(known) p.rememberSyncBase('A',data);
  p.eval('recoveringSync=true');
  p.subscribeUserCloudData('A');
  p.emit({...data,profile:{...data.profile,name:'Stale'}},{fromCache:true});
  p.eval('setAccent("rose")');
  p.emit({...data,profile:{...data.profile,name:'Fresh'}});
  assert.equal(JSON.parse(p.store.cos_profile).name,'Fresh');
  assert.ok(p.writes.some(w=>w.data.accent==='rose'));
  assert.ok(p.writes.every(w=>!w.data.profile || w.data.profile.name==='Fresh'));
});

test('failed download without a baseline is retried as a download',()=>{
  const p=phone();
  const data=p.deskCloudCopy();
  const remote={...data,profile:{...data.profile,name:'Fresh'}};
  p.subscribeUserCloudData('A');
  const restore=p.eval('(()=>{const set=localStorage.setItem;localStorage.setItem=(k,v)=>{if(k==="cos_profile") throw Error("full");set(k,v)};return ()=>localStorage.setItem=set})()');
  p.emit(remote);
  assert.ok(p.eval('mergeWriteFailed'));
  restore();
  p.emit(remote);
  assert.equal(JSON.parse(p.store.cos_profile).name,'Fresh');
  assert.ok(p.writes.every(w=>!w.data.profile || w.data.profile.name==='Fresh'));
});

test('a second push still covers a deletion while the first delete is in flight',async()=>{
  const p=phone();
  p.eval('rememberSyncedAttendance({attendance:{old:{key:"missed"}}})');
  p.syncToCloud(); p.send();
  p.eval('state.customTasks[0].title="Edited"; saveCustomTasks()');
  p.send();
  assert.equal(p.deletes.length,2);
  p.deletes[0].reject({code:'permission-denied'});
  p.writes[1].resolve(); await tick();
  assert.ok(p.store.cos_sync_waiting);
  p.deletes[1].resolve(); await tick();
  assert.equal(p.store.cos_sync_waiting,undefined);
  assert.equal(p.eval('cloudPushFailed'),null);
});

test('empty account initialization owns pending work before its first acknowledgement',()=>{
  const p=phone();
  p.subscribeUserCloudData('A');
  p.emit(null);
  assert.equal(p.writes.length,1);
  assert.ok(p.store.cos_sync_waiting);
  p.eval('changeSyncUser({uid:"B"})');
  assert.ok(p.eval('accountPaused'));
});

for (const code of ['unavailable','deadline-exceeded','permission-denied','unknown']) {
  test('semester transaction while offline: '+code,async()=>{
    const p=phone({cos_migration_owner:'A'});
    const notes=[];
    p.eval('(client,notify)=>{semesterChannel={uid:"A",client,notify,delay:1000}; setDelivery({uid:"A",id:viewedTerm,pending:"one"})}')(
      {runTransaction:async()=>{throw {code}}},m=>notes.push(m));
    navigator.onLine=false;
    await p.eval('sendSemester()');
    assert.equal(p.eval('deliveryState().pending'),'one');
    const transient=['unavailable','deadline-exceeded'].includes(code);
    assert.match(notes.at(-1), transient ? /waiting to sync/ : /blocked|retry pending/);
    assert.equal(p.timers.some(t=>t.ms===1000),!transient);
  });
}

test('a task edit after a failed first download does not claim the stale profile',()=>{
  const p=phone();
  const data=p.deskCloudCopy();
  const remote={...data,profile:{...data.profile,name:'Fresh'}};
  p.subscribeUserCloudData('A');
  const restore=p.eval('(()=>{const set=localStorage.setItem;localStorage.setItem=(k,v)=>{if(k==="cos_profile") throw Error("full");set(k,v)};return ()=>localStorage.setItem=set})()');
  p.emit(remote);
  restore();
  p.eval('state.customTasks[0].title="Edited"; saveCustomTasks()');
  p.emit(remote);
  assert.equal(p.writes[0].data.profile.name,'Fresh');
  assert.ok(p.writes[0].data.customTasks.some(t=>t.title==='Edited'));
});

test('a new mark added during a delete can itself be removed before acknowledgement',()=>{
  const p=phone();
  p.eval('rememberSyncedAttendance({attendance:{day:{A:1,B:1}}}); safeSetStorage(KEY_ATTENDANCE,{day:{A:1,C:1}})');
  p.syncToCloud(); p.send();
  p.eval('safeSetStorage(KEY_ATTENDANCE,{day:{A:1}})');
  p.syncToCloud(); p.send();
  assert.deepEqual(p.deletes[1].data.path.slice(0,2),['attendance','day']);
  assert.equal(p.deletes[1].args.length,4);
});

test('semester delivery and sign-in hold do not count as a confirmed backup',()=>{
  const p=phone();
  p.eval('setDelivery({uid:"A",id:viewedTerm,pending:"new"})');
  assert.notEqual(p.eval('lastBackupLine()'),'Saved to your account');
  p.eval('setDelivery(null); signinHold={uid:"A"}');
  assert.notEqual(p.eval('lastBackupLine()'),'Saved to your account');
});

test('a second failure after interrupted Retry still offers Retry',async()=>{
  const p=phone();
  const failures=[];
  p.eval('record=>{showToast=(msg,kind,options)=>{if(options?.key==="fail:sync:push") record(options)}}')(opts=>failures.push(opts));
  p.syncToCloud(); p.send();
  p.writes[0].reject({code:'unavailable'}); await tick();
  const retry=p.eval('retryCloudPush()');
  navigator.onLine=false;
  p.writes[1].reject({code:'unavailable'}); await retry;
  navigator.onLine=true;
  p.subscribeUserCloudData('A');
  p.emit(null);
  p.writes[2].reject({code:'unavailable'}); await tick();
  assert.equal(failures.length,2);
  assert.equal(failures[1].action.label,'Retry');
});

function failAttendance(p) {
  return p.eval('(()=>{const set=localStorage.setItem;localStorage.setItem=(k,v)=>{if(k==="cos_attendance") throw Error("full");set(k,v)};return ()=>localStorage.setItem=set})()');
}
test('partial first download cannot be claimed by another account after reload',()=>{
  const p=phone({},{});
  p.subscribeUserCloudData('A');
  const restore=failAttendance(p);
  const data=p.deskCloudCopy();
  p.emit({...data,profile:{...data.profile,name:'Private A'}});
  restore();
  assert.ok(p.eval('mergeWriteFailed'));
  const q=phone(p.store,{});
  q.eval('currentUser={uid:"B"}');
  q.subscribeUserCloudData('B');
  if(q.listeners.length) q.emit(null);
  assert.equal(q.writes.length,0);
  assert.ok(q.eval('accountPaused'));
});

test('an edit during switch lookup preserves other server fields',async()=>{
  const p=phone();
  const data=p.deskCloudCopy();
  p.eval('readSemesterSwitch=async()=>false; changeSyncUser({uid:"A"}); state.customTasks[0].title="Edited"; saveCustomTasks()');
  await tick();
  p.emit({...data,profile:{...data.profile,name:'Newer'}});
  assert.equal(p.writes[0].data.profile.name,'Newer');
});

test('partial download then local task edit keeps the newest server profile',()=>{
  const p=phone();
  const data=p.deskCloudCopy();
  p.rememberSyncBase('A',data);
  p.subscribeUserCloudData('A');
  const restore=failAttendance(p);
  p.emit({...data,profile:{...data.profile,name:'Intermediate'}});
  restore();
  assert.ok(p.eval('mergeWriteFailed'));
  p.eval('state.customTasks[0].title="Edited"; saveCustomTasks()');
  p.emit({...data,profile:{...data.profile,name:'Newest'}});
  assert.equal(p.writes[0].data.profile.name,'Newest');
});

function refuseStorageWrites(p, refuses) {
  const storage=p.eval('localStorage');
  const set=storage.setItem;
  storage.setItem=(key,value)=>{
    if (refuses(key,value)) throw Error('full');
    set(key,value);
  };
  return ()=>{storage.setItem=set};
}

test('an interrupted first upload cannot leave the desk available to a second account',async()=>{
  const p=phone();
  p.subscribeUserCloudData('A');
  const restore=refuseStorageWrites(p,(key,value)=>key==='cos_sync_base' && Object.keys(JSON.parse(value).f).length>0);
  p.emit(null);
  p.writes[0].resolve();
  await tick();
  restore();
  const q=phone(p.store,{});
  q.eval('currentUser={uid:"B"}');
  q.subscribeUserCloudData('B');
  if(q.listeners.length) q.emit(null);
  assert.equal(q.writes.length,0);
  assert.ok(q.eval('accountPaused'));
});

test('empty account waits for durable ownership when storage is full',()=>{
  const p=phone();
  p.subscribeUserCloudData('A');
  const restore=refuseStorageWrites(p,key=>key.startsWith('cos_sync_'));
  p.emit(null);
  p.syncToCloud();
  p.eval('flushSyncOnBackground()');
  assert.equal(p.writes.length,0);
  restore();
  p.emit(null);
  assert.equal(p.writes.length,1);
  assert.equal(JSON.parse(p.store.cos_sync_base).uid,'A');
});

test('matching server copy cannot clear the only owner record when storage is full',()=>{
  const p=phone({cos_sync_waiting:'{"uid":"A"}'});
  p.subscribeUserCloudData('A');
  const restore=refuseStorageWrites(p,key=>key==='cos_sync_base');
  p.emit(p.deskCloudCopy());
  assert.ok(p.store.cos_sync_waiting);
  restore();
  p.emit(p.deskCloudCopy());
  assert.equal(JSON.parse(p.store.cos_sync_base).uid,'A');
  assert.equal(p.store.cos_sync_waiting,undefined);
  assert.equal(p.eval('phoneStorageFull'),false);
});

test('a failed Vault download from a previous session stays dismissed after signing back in',async()=>{
  const p=phone();
  p.rememberSyncBase('A',p.deskCloudCopy());
  const read=Promise.withResolvers(), failures=[];
  p.eval(`(request,errors)=>{
    vaultCloudReady=()=>true;
    vaultCloudFilesRef=()=>({doc:()=>({get:()=>request})});
    showToast=(message,type)=>{if(type==="fail") errors.push(message)};
    readSemesterSwitch=async()=>false;
  }`)(read.promise,failures);
  const download=p.eval('window.vaultGetCloudFile("notes")');
  p.eval('changeSyncUser(null); changeSyncUser({uid:"B"}); changeSyncUser({uid:"A"})');
  read.reject({code:'unavailable'});
  await download;
  assert.deepEqual(failures,[]);
});

for (const code of ['permission-denied','unknown']) test('listener failure stays visible until a confirmed read: '+code,()=>{
  const p=phone();
  p.subscribeUserCloudData('A');
  const data=p.deskCloudCopy();
  p.emit(data);
  p.listeners[0].error({code});
  const status=()=>p.eval('updateSyncUI(); document.getElementById("settings-sync-text").textContent');
  const expected=code==='permission-denied'?'Sync blocked · saved here':'Couldn’t sync · saved here';
  assert.equal(status(),expected);
  assert.notEqual(p.eval('lastBackupLine()'),'Saved to your account');
  p.syncToCloud();
  p.eval('flushSyncOnBackground()');
  assert.equal(p.writes.length,0);
  p.subscribeUserCloudData('A');
  p.emit(data,{fromCache:true});
  assert.equal(status(),expected);
  p.emit(data);
  assert.match(status(),/^Synced/);
  assert.equal(p.store.cos_sync_waiting,undefined);
});

for (const existing of [false,true]) test('reload after partial download preserves task and fresh profile, existing base '+existing,()=>{
  const p=phone();
  const data=p.deskCloudCopy();
  if(existing) p.rememberSyncBase('A',data);
  p.subscribeUserCloudData('A');
  const restore=refuseStorageWrites(p,key=>key===(existing?'cos_attendance':'cos_profile'));
  p.emit({...data,profile:{...data.profile,name:'Intermediate'}});
  assert.ok(p.eval('mergeWriteFailed'));
  restore();
  p.eval('state.customTasks[0].title="Edited"; saveCustomTasks()');
  const q=phone(p.store,{});
  q.subscribeUserCloudData('A');
  q.emit({...data,profile:{...data.profile,name:'Fresh'}});
  assert.equal(q.writes[0].data.profile.name,'Fresh');
  assert.ok(q.writes[0].data.customTasks.some(t=>t.title==='Edited'));
});

test('cache fallback while the browser reports online holds uploads through reconnect',()=>{
  const p=phone();
  p.subscribeUserCloudData('A');
  const data=p.deskCloudCopy();
  p.emit(data);
  p.emit(data,{fromCache:true});
  p.eval('state.customTasks[0].title="Edited"; saveCustomTasks(); flushSyncOnBackground()');
  p.send();
  assert.equal(p.writes.length,0);
  p.emit({...data,profile:{...data.profile,name:'Newer'}});
  assert.equal(p.writes[0].data.profile.name,'Newer');
  assert.ok(p.writes[0].data.customTasks.some(t=>t.title==='Edited'));
});

test('a queued sign-in Undo still protects the account past 7.5 seconds',async()=>{
  const p=phone({cos_signin_seen:'[]'});
  const data=p.deskCloudCopy();
  p.subscribeUserCloudData('A');
  p.emit({...data,customTasks:[{...data.customTasks[0],id:'remote',title:'From cloud'}]});
  p.eval('showToast("Waiting","fail"); window.chooseSigninOption("both")');
  assert.ok(p.eval('toastState.ordinaryQueue.some(t=>t.action)'));
  p.timers.find(t=>t.ms===7500).fn();
  p.eval('flushSyncOnBackground()');
  assert.equal(p.writes.length,0);
  p.eval('closeToast(toastState.visible,true); closeToast(toastState.visible,true)');
  await tick();
  assert.equal(p.writes.length,1);
});

test('an edit already waiting before a partial download survives another reload',()=>{
  const p=phone();
  const data=p.deskCloudCopy();
  p.rememberSyncBase('A',data);
  p.eval('state.customTasks[0].title="Edited"; saveCustomTasks()');
  p.subscribeUserCloudData('A');
  const restore=failAttendance(p);
  p.emit({...data,profile:{...data.profile,name:'Intermediate'}});
  restore();
  assert.ok(p.eval('mergeWriteFailed'));
  const q=phone(p.store,{});
  q.subscribeUserCloudData('A');
  q.emit({...data,profile:{...data.profile,name:'Fresh'}});
  assert.equal(q.writes[0].data.profile.name,'Fresh');
  assert.ok(q.writes[0].data.customTasks.some(t=>t.title==='Edited'));
});

test('clicking a paused Undo after the minimum delay cancels the upload',async()=>{
  const p=phone({cos_signin_seen:'[]'});
  const data=p.deskCloudCopy();
  p.subscribeUserCloudData('A');
  p.emit({...data,customTasks:[{...data.customTasks[0],id:'remote',title:'From cloud'}]});
  p.eval('window.chooseSigninOption("both"); toastPause(toastState.visible,"focus")');
  p.timers.find(t=>t.ms===7500).fn();
  p.eval('(()=>{const t=toastState.visible;closeToast(t,true);t.action.fn()})()');
  await tick();
  p.eval('flushSyncOnBackground()');
  assert.equal(p.writes.length,0);
  assert.ok(p.eval('signinHeld("A")'));
});

test('owner without fingerprints protects newer server fields during startup',()=>{
  const p=phone({cos_sync_base:'{"uid":"A","f":{}}'});
  const data=p.deskCloudCopy();
  p.subscribeUserCloudData('A');
  p.eval('state.customTasks[0].title="Edited"; saveCustomTasks()');
  p.emit({...data,profile:{...data.profile,name:'Fresh'}});
  p.send();
  assert.equal(p.writes[0].data.profile.name,'Fresh');
  assert.ok(p.writes[0].data.customTasks.some(t=>t.title==='Edited'));
});

test('verified semester retry releases queued appearance and backup status',()=>{
  const term='a'.repeat(32), token='b'.repeat(32);
  const p=phone({cos_semester_switch:'{"uid":"A","on":true}',cos_migration_owner:'A',cos_semester:JSON.stringify({version:1,id:term,revision:token,history:[],priorTasks:[],priorSubjects:[]})},{});
  p.eval('semesterChannel={uid:"A",notify:()=>{}}');
  const data={schema:1,term,token,copy:{...p.deskCloudCopy(),...p.eval("termRecords()")}}; data.copy.customTasks=[{id:"new",title:"Fresh"}];
  const receive=p.eval('snap=>receiveSemester(semesterChannel,snap)');
  const snap={exists:true,metadata:{},data:()=>data};
  assert.ok(p.eval('d=>validActive(d)')(data));
  // A semester write uses the recovery journal and throws on quota failure.
  p.eval('recoveringSync=true');
  const restore=refuseStorageWrites(p,key=>key==='cos_custom_tasks');
  assert.throws(()=>receive(snap),/full/);
  restore();
  assert.equal(p.eval('deliveryState()?.base'),undefined);
  p.eval('syncPreference("accent","rose")');
  assert.equal(p.writes.length,0);
  receive(snap);
  assert.equal(p.eval('deliveryState()?.base'),token);
  assert.equal(p.eval('lastBackupLine()'),'Saved to your account');
  assert.equal(p.writes[0].data.accent,'rose');
});

test('offline reload before first server response preserves the startup comparison',()=>{
  const p=phone();
  const data=p.deskCloudCopy();
  p.subscribeUserCloudData('A');
  navigator.onLine=false;
  p.eval('state.customTasks[0].title="Offline edit"; saveCustomTasks()');
  const q=phone(p.store,{});
  q.subscribeUserCloudData('A');
  q.emit({...data,profile:{...data.profile,name:'Fresh'}});
  assert.equal(q.writes[0].data.profile.name,'Fresh');
  assert.ok(q.writes[0].data.customTasks.some(t=>t.title==='Offline edit'));
});

test('Undo on an unowned desk allows normal review with a different account',()=>{
  const p=phone({cos_signin_seen:'[]'});
  const data=p.deskCloudCopy();
  const remote={...data,customTasks:[{...data.customTasks[0],id:'remote',title:'From cloud'}]};
  p.subscribeUserCloudData('A');
  p.emit(remote);
  p.eval('window.chooseSigninOption("both")');
  assert.ok(p.eval('undoSignin()'));
  assert.equal(p.store.cos_sync_base,undefined);
  assert.equal(p.store.cos_sync_waiting,undefined);
  p.eval('changeSyncUser(null);currentUser={uid:"B"};semesterSwitchRead.add("B")');
  p.subscribeUserCloudData('B');
  p.emit(remote);
  assert.ok(p.eval('signinHeld("B") && !accountPaused'));
});

test('cache fallback updates both sync labels until confirmation',()=>{
  const p=phone();
  p.subscribeUserCloudData('A');
  const data=p.deskCloudCopy();
  p.emit(data);
  p.emit(data,{fromCache:true});
  assert.equal(p.eval('document.getElementById("settings-sync-text").textContent'),'Syncing…');
  assert.equal(p.eval('whereSavedLine()'),'Saved here · syncing to your account');
  p.emit(data);
  assert.match(p.eval('document.getElementById("settings-sync-text").textContent'),/^Synced/);
});

function interruptedFirstEdit(edit) {
  const p=phone({cos_sync_base:'{"uid":"A","f":{}}'});
  const data=p.deskCloudCopy();
  p.subscribeUserCloudData('A');
  navigator.onLine=false;
  const restore=refuseStorageWrites(p,key=>key==='cos_sync_base');
  p.eval(edit);
  restore();
  assert.deepEqual(JSON.parse(p.store.cos_sync_base),{uid:'A',f:{}});
  assert.deepEqual(JSON.parse(p.store.cos_sync_waiting),{uid:'A'});
  return {store:p.store,data};
}

for(const extra of [false,true]) test('quota lost the startup comparison: review before sending the offline task, changed schedule '+extra,()=>{
  const {store,data}=interruptedFirstEdit('state.customTasks[0].title="Edited"; saveCustomTasks()');
  const remote={...data,profile:{...data.profile,name:'Fresh'}};
  if(extra) {
    remote.customTimetable={1:[]};
    remote.attendance={'2026-11-09':{DS_1000:'skipped'}};
  }
  const q=phone(store,{});
  q.subscribeUserCloudData('A');
  q.emit(remote);
  q.eval('flushSyncOnBackground()');
  assert.equal(q.writes.length,0,'unexpected upload of '+q.writes[0]?.data.profile.name);
  assert.ok(q.eval('signinHeld("A")'));
  assert.match(q.store.cos_custom_tasks,/Edited/);
  q.eval('window.chooseSigninOption("both"); closeToast(toastState.visible,true)');
  q.timers.find(t=>t.ms===7500).fn();
  assert.equal(q.writes.length,1);
  const sent=q.writes[0].data;
  assert.equal(sent.profile.name,'Fresh');
  assert.deepEqual(sent.customTimetable,remote.customTimetable);
  assert.deepEqual(sent.attendance,remote.attendance);
  assert.ok(sent.customTasks.some(t=>t.title==='Edited'));
  assert.ok(JSON.parse(q.store.cos_sync_base).f.profile);
});

test('a lost startup comparison cannot transfer pending edits to B or silently discard a profile edit',()=>{
  const {store,data}=interruptedFirstEdit('safeSetStorage(KEY_PROFILE,{...deskCloudCopy().profile,name:"Mine"}); syncToCloud()');
  const b=phone(store,{});
  b.eval('currentUser={uid:"B"}');
  b.subscribeUserCloudData('B');
  assert.equal(b.listeners.length,0);
  const q=phone(store,{});
  q.subscribeUserCloudData('A');
  q.emit(data);
  assert.equal(q.writes.length,0);
  assert.match(q.store.cos_profile,/Mine/);
  assert.ok(q.eval('signinHeld("A")'));
});

test('a pending edit with no comparison waits for space for the safety copy',()=>{
  const {store,data}=interruptedFirstEdit('safeSetStorage(KEY_PROFILE,{...deskCloudCopy().profile,name:"Mine"}); syncToCloud()');
  const q=phone(store,{});
  q.subscribeUserCloudData('A');
  const restore=refuseStorageWrites(q,key=>key==='cos_signin_backup');
  q.emit(data);
  q.eval('window.chooseSigninOption("both")');
  assert.match(q.store.cos_profile,/Mine/);
  assert.ok(q.store.cos_sync_waiting);
  assert.equal(q.writes.length,0);
  restore();
  q.emit(data);
  q.eval('window.chooseSigninOption("device"); closeToast(toastState.visible,true)');
  q.timers.find(t=>t.ms===7500).fn();
  assert.equal(q.writes[0].data.profile.name,'Mine');
});

test('Undo still requires a safety copy before replacing an uncertain edit',()=>{
  const {store,data}=interruptedFirstEdit('safeSetStorage(KEY_PROFILE,{...deskCloudCopy().profile,name:"Mine"}); syncToCloud()');
  const q=phone(store,{});
  q.subscribeUserCloudData('A');
  q.emit(data);
  q.eval('window.chooseSigninOption("both")');
  assert.ok(q.eval('undoSignin()'));
  const restore=refuseStorageWrites(q,key=>key==='cos_signin_backup');
  q.eval('window.chooseSigninOption("both"); flushSyncOnBackground()');
  restore();
  assert.ok(q.eval('signinHeld("A")'));
  assert.match(q.store.cos_profile,/Mine/);
  assert.equal(q.writes.length,0);
});

test('choosing a matching account copy settles the lost comparison after Undo expires',()=>{
  const q=phone({cos_sync_base:'{"uid":"A","f":{}}',cos_sync_waiting:'{"uid":"A"}'},{});
  const data=q.deskCloudCopy(); data.profile={...data.profile,name:'Fresh'};
  q.subscribeUserCloudData('A');
  q.eval('semesterCatchUp="A"; startSemesterSync=()=>{}');
  q.emit(data);
  q.eval('window.chooseSigninOption("both"); closeToast(toastState.visible,true)');
  assert.ok(q.store.cos_sync_waiting);
  q.timers.find(t=>t.ms===7500).fn();
  assert.equal(q.writes.length,0);
  assert.equal(q.store.cos_sync_waiting,undefined);
  assert.equal(q.eval('syncLooksPending()'),false);
  assert.ok(q.eval('semesterCatchUpDone.has("A")'));
});

test('choosing the device keeps unsent settings as well as profile',()=>{
  const {store,data}=interruptedFirstEdit('safeSetStorage(KEY_HIDDEN_SUBJECTS,["Mine"]); syncToCloud()');
  const q=phone(store,{});
  q.subscribeUserCloudData('A');
  q.emit(data);
  q.eval('window.chooseSigninOption("device"); closeToast(toastState.visible,true)');
  q.timers.find(t=>t.ms===7500).fn();
  assert.deepEqual(q.writes[0].data.hiddenSubjects,['Mine']);
});

test('a legacy waiting mark without any owner base still catches up before migration',()=>{
  const q=phone({cos_sync_waiting:'{"uid":"A"}'});
  const data=q.deskCloudCopy();
  q.subscribeUserCloudData('A');
  q.eval('semesterCatchUp="A"');
  q.emit({...data,attendance:{}});
  assert.equal(q.eval('signinHeld("A")'),false);
  assert.deepEqual(q.writes[0].data.attendance,data.attendance);
});

// ---- The new sync (semester): what a mark does before it connects, and the label ----
const TERM='a'.repeat(32), TOKEN='b'.repeat(32), ticks=async()=>{for(let i=0;i<4;i++) await tick();};
function semesterPhone(extra={}) {
  const p=phone({cos_semester_switch:'{"uid":"A","on":true}',cos_migration_owner:'A',cos_migration_v1_A:'{"uid":"A","phase":"complete"}',
    cos_semester:JSON.stringify({version:1,id:TERM,revision:TOKEN,history:[],priorTasks:[],priorSubjects:[]}),
    cos_semester_delivery:JSON.stringify({uid:'A',id:TERM,base:TOKEN}),...extra});
  const heard=[];
  const ref={onSnapshot:(o,fn,error)=>{heard.push({fn,error});return ()=>{};},collection:()=>({doc:()=>ref})};
  p.eval('client=>{db=client;getFirebaseConfig=()=>({projectId:"p"});reviewMigration=async()=>"active";recoveringSync=true;updateSyncUI();}')(
    {app:{options:{projectId:'p'}},collection:()=>({doc:()=>ref}),runTransaction:async()=>'saved'});
  return Object.assign(p,{heard,pending:()=>p.eval('deliveryState()?.pending'),connect:async()=>{p.subscribeUserCloudData('A');await ticks();},
    label:()=>p.eval('document.getElementById("settings-sync-text").textContent')});
}

test('semester: the label leaves Syncing once connected, also with an old waiting mark',async()=>{
  for (const extra of [{},{cos_sync_waiting:'{"uid":"A"}'}]) {
    const p=semesterPhone(extra);
    assert.equal(p.label(),'Syncing…');
    await p.connect();
    assert.match(p.label(),/^Synced/);
    p.subscribeUserCloudData('A');   // the app comes back to the front
    p.eval('updateSyncUI()');
    assert.match(p.label(),/^Synced/);
  }
});

test('semester: a mark made before connecting, or before sign-in is back, waits and is sent',async()=>{
  for (const user of ['{uid:"A"}','null']) {
    const p=semesterPhone();
    p.eval(`currentUser=${user}`);
    p.syncToCloud();
    assert.ok(p.pending());
    p.eval('currentUser={uid:"A"}');
    await p.connect();
    assert.equal(p.label(),'Syncing…');
    p.timers.findLast(t=>t.ms===0).fn(); await ticks();
    assert.equal(p.pending(),undefined);
    assert.match(p.label(),/^Synced/);
  }
});

test('semester: nothing is queued for another account or a device that never joined',()=>{
  const other=semesterPhone();
  other.eval('currentUser={uid:"B"}'); other.syncToCloud();
  assert.equal(other.pending(),undefined);
  const fresh=semesterPhone({cos_semester_delivery:'null'});
  fresh.syncToCloud();
  assert.equal(fresh.eval('deliveryState()'),null);
});

test('semester: marks an earlier version never queued are found on connecting',async()=>{
  const p=semesterPhone();
  p.eval('rememberShared(deliveryState().base,deskCloudCopy())');
  await p.connect();
  assert.equal(p.pending(),undefined);
  p.eval('semesterChannel=null;safeSetStorage(KEY_ATTENDANCE,{"2026-11-09":{x:"skipped"}})');
  await p.connect();
  assert.ok(p.pending());
});

test('semester: an ended listener says so and connects again',async()=>{
  const p=semesterPhone();
  await p.connect();
  const before=p.heard.length;
  p.heard[0].error({code:'resource-exhausted'});
  assert.match(p.label(),/^Couldn’t sync/);
  p.timers.findLast(t=>t.ms===60000).fn(); await ticks();
  assert.ok(p.heard.length>before);
  assert.match(p.label(),/^Synced/);
});

test('semester: two desks waiting for a choice never read as synced or syncing',async()=>{
  const p=semesterPhone();
  await p.connect();
  p.eval('holdDeskConflict("A",{term:"x",copy:{}})');
  assert.match(p.label(),/^Sync paused/);
});
