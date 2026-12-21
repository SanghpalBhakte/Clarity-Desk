import assert from 'node:assert/strict';
import {test} from 'node:test';
import {loadApp} from './app-loader.mjs';
import {SAMPLE_DESK} from './sample-desk.mjs';

const tick = () => new Promise(resolve => setImmediate(resolve));
globalThis.firebase = {firestore:{FieldValue:{serverTimestamp:()=>0, delete:()=>null}, FieldPath:class {}}};
function phone(store = {}) {
  navigator.onLine = true;
  const a = loadApp(['subscribeUserCloudData','syncToCloud','flushPendingSync','deskCloudCopy','rememberSyncBase'], {
    store:{...SAMPLE_DESK, cos_signin_seen:'["A","B"]', ...store}
  });
  const writes = [], listeners = [], cache = [], deletes = [];
  const queue = list => data => {
    const p = Promise.withResolvers();
    list.push({...p,data});
    return p.promise;
  };
  const ref = {set:queue(writes), update:queue(deletes), get:queue(cache),
    onSnapshot(options,fn) { listeners.push({options,fn}); return ()=>{}; }};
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
