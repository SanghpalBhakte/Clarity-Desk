import {loadApp} from './work/tests/app-loader.mjs';
import {SAMPLE_DESK,DS,LAB} from './work/tests/sample-desk.mjs';
import assert from 'node:assert/strict';
globalThis.CD_SEMESTER_LOCAL=true;globalThis.location={origin:'http://127.0.0.1:4199'};
const clone=structuredClone, eq=assert.deepEqual;
const make=(store={})=>{
 const a=loadApp(['deskCloudCopy','termStart','termMeta','carryClassIds','getOverallAttendance','connectSemesterEmulator','attendanceKeyFor','loadTimetable','sendSemester','reviewMigration','rollbackMigration','deliveryState','reconcileLegacy'],{store:clone(store)});
 a.eval("state.currentPage='none';renderPage=()=>{};showSigninReviewModal=()=>{};showStaleSubjectsModal=()=>{};currentUser={uid:'A'}");return a;
};
const root='users/A',dest=root+'/semesterV1/active',old=make(SAMPLE_DESK),legacy=clone(old.deskCloudCopy());
const totals=a=>[a.getOverallAttendance().attended,a.getOverallAttendance().total];
function db(data=legacy){
 const docs=new Map(data?[[root,clone(data)]]:[]),listeners=new Map();
 const snap=k=>({exists:docs.has(k),metadata:{fromCache:!!client.cache,hasPendingWrites:false},data:()=>clone(docs.get(k))});
 function ref(path){return {path,collection:k=>ref(path+'/'+k),doc:k=>ref(path+'/'+k),get:async()=>{if(client.deny)throw Error('denied');return snap(path)},onSnapshot(_,fn){listeners.set(path,fn);fn(snap(path));return ()=>listeners.delete(path)}}}
 const client={docs,listeners,app:{options:{projectId:'demo-clarity-verification'}},collection:k=>ref(k),async runTransaction(fn){
 client.hook?.();let writes=[];const result=await fn({get:r=>r.get(),set:(r,v)=>writes.push([r.path,clone(v)])});if(client.fail)throw Error('cut');for(const [k,v] of writes)docs.set(k,v);if(client.lost)throw Error('ack');return result}};
 return client;
}
const review=(a,c,ok=false)=>a.reviewMigration(c,'A',async()=>ok);
const c=db(),a=make();
eq(await review(make(),db(null)),'empty');
eq(await review(a,c),'cancelled');eq(c.docs.size,1);eq(totals(a),[0,0]);
eq(await review(a,c,true),'migrated');eq(totals(a),[35,46]);eq(c.docs.get(root),legacy);
const active=clone(c.docs.get(dest));eq(active.copy.attendance,legacy.attendance);eq(active.copy.profile.batch,'A2');eq(active.copy.customTasks,legacy.customTasks);eq(active.copy.customLinks,legacy.customLinks);
eq(await review(a,c),'active');eq(c.docs.get(dest),active);console.log('PASS M01/M02 migration, cancel, source, retry');
const same=make(SAMPLE_DESK),sameCloud=db();eq(await review(same,sameCloud),'migrated');eq(totals(same),[35,46]);eq(same.store.cos_custom_links,SAMPLE_DESK.cos_custom_links);console.log('PASS M03 identical desk');
const diff=make({...SAMPLE_DESK,cos_attendance:'{}'}),prior=clone(diff.store);eq(await review(diff,db(),true),'review');eq(diff.store,prior);
for(const bad of [{...legacy,attendance:null},{...legacy,semesterHead:{}},{...legacy,attendanceBaseline:{DS:{present:-1}}},{...legacy,customTasks:[...legacy.customTasks,legacy.customTasks[0]]}])eq(await review(make(),db(bad),true),'review');
console.log('PASS M04/M06 conflict and malformed records held');
for(const flag of ['cache','deny','fail','lost']){
 const cc=db(),aa=make();cc[flag]=true;await assert.rejects(review(aa,cc,true));eq(totals(aa),[0,0]);eq(cc.docs.has(dest),flag==='lost');cc[flag]=false;await review(aa,cc,true);eq(totals(aa),[35,46]);
}
const quota=make(),qc=db();quota.eval("localStorage.setItem=()=>{throw Error('full')}");await assert.rejects(review(quota,qc,true));eq(qc.docs.size,1);
const race=db();race.hook=()=>race.docs.get(root).profile.batch='A1';await assert.rejects(review(make(),race,true));eq(race.docs.has(dest),false);
const twin=db();twin.hook=()=>twin.docs.set(dest,clone(active));await assert.rejects(review(make(),twin,true));eq(twin.docs.get(dest),active);
console.log('PASS M10/M11/M12 cache, denial, quota, changed source/destination, interrupted ack');
const ch=await a.connectSemesterEmulator(c,'A',()=>{},false);
const rows={1:[DS,LAB],2:[],3:[],4:[],5:[],6:[],0:[]};a.carryClassIds(rows,null);a.termStart(rows,'A2');eq(totals(a),[0,0]);eq(a.termMeta().history.length,1);
a.store.cos_attendance=JSON.stringify({'2026-11-09':Object.fromEntries(rows[1].map(r=>[a.attendanceKeyFor(r),'attended']))});a.eval('enqueueSemester()');await a.sendSemester();eq(totals(a),[2,2]);
const oldDesk=c.docs.get(root),base=clone(c.docs.get(dest));
oldDesk.customTasks[0].dueDate='2026-11-20';oldDesk.customTasks[0].updatedAt+=10000;
oldDesk.customLinks[0].resources.push({label:'Added',icon:'link',url:'https://example.edu/new'});
eq(await a.reconcileLegacy(ch),'updated');const changed=clone(c.docs.get(dest));
eq(changed.copy.attendance,base.copy.attendance);eq(changed.copy.attendanceBaseline,{});eq(changed.copy.customLinks[0].resources.length,3);eq(changed.copy.customTasks[0].dueDate,'2026-11-20');
eq(await a.reconcileLegacy(ch),'unchanged');eq(c.docs.get(dest),changed);
const fresh=make();await fresh.connectSemesterEmulator(c,'A',()=>{},false);eq(totals(fresh),[2,2]);eq(fresh.deskCloudCopy().customTasks[0].dueDate,'2026-11-20');eq(fresh.termMeta().history.length,0);
console.log('PASS M05/M07/M08 rollover, older-device deadline, link, replay, fresh sign-in');
const removed=oldDesk.customTasks.pop();oldDesk.tombstones.push({id:removed.id,deletedAt:1794220000000});eq(await a.reconcileLegacy(ch),'updated');
oldDesk.tombstones=[];oldDesk.customTasks.push(removed);eq(await a.reconcileLegacy(ch),'review');eq(c.docs.get(dest).copy.customTasks.length,2);
oldDesk.customTasks.pop();oldDesk.customTasks[0].dueDate='2026-11-22';oldDesk.customTasks[0].updatedAt+=20000;c.docs.get(dest).copy.customTasks[0].dueDate='2026-11-21';eq(await a.reconcileLegacy(ch),'review');eq(c.docs.get(dest).copy.customTasks[0].dueDate,'2026-11-21');
console.log('PASS M09 tombstone replay and competing edits');
const aa=make(),cc=db();await review(aa,cc,true);await aa.connectSemesterEmulator(cc,'A',()=>{},false);aa.eval('enqueueSemester(); currentUser={uid:"B"}');const pending=clone(aa.store);
await assert.rejects(aa.connectSemesterEmulator(cc,'B',()=>{},false));await aa.sendSemester();eq(aa.store,pending);eq([...cc.docs.keys()].some(k=>k.startsWith('users/B')),false);
aa.eval('currentUser={uid:"A"}');await aa.connectSemesterEmulator(cc,'A',()=>{},false);await aa.sendSemester();eq(aa.deliveryState().pending,undefined);
console.log('PASS M13 same namespace switch, A retained');
eq(await aa.rollbackMigration(cc,'A'),'review');
const roll=make(),rc=db();await review(roll,rc,true);eq(await roll.rollbackMigration(rc,'A'),'paused');eq(totals(roll),[0,0]);eq(rc.docs.get(root),legacy);eq(await review(roll,rc),'paused');
console.log('PASS M16 local rollback, newer revision protected');
// Cut the local install at every storage mutation and restart from that image.
let cuts=0;
for(let i=1;i<=90;i++){
 const device=make(),cloud=db(),storage=device.eval('localStorage');
 let n=0,snapshot;
 for(const method of ['setItem','removeItem']){
  const orig=storage[method];storage[method]=(...args)=>{
    if(++n===i){snapshot=clone(device.store);throw Error('cut '+i)}
    return orig(...args);
  }
 }
 try{await review(device,cloud,true)}catch(e){if(!snapshot)throw e}
 if(!snapshot)break;
 const reboot=make(snapshot);const status=await review(reboot,cloud,true);
 eq(totals(reboot),[35,46],'cut '+i+' '+status+' '+Object.keys(snapshot).join(','));
 eq(reboot.termMeta().history.length,0);eq(cloud.docs.get(root),legacy);cuts++;
}
assert(cuts>15);console.log('PASS M12 simulated restart at',cuts,'storage mutation points');
const mixed=clone(legacy);mixed.attSummary.attended=37;mixed.attSummary.held=48;
eq(await review(make(),db(mixed),true),'review');
const latest=clone(legacy);latest.attSummary.updatedAt='2026-12-14T01:00:00.000Z';
eq(await review(make(SAMPLE_DESK),db(latest)),'migrated');
eq(await review(make({cos_assignments:'{"uncommitted":"pending"}'}),db(),true),'review');
console.log('PASS mismatched 37/48, derived timestamps, assignment-only local edit');
const origin=make(),oc=db();await review(origin,oc,true);
const link=await origin.connectSemesterEmulator(oc,'A',()=>{},false);
origin.termStart(clone(rows),'A2');await origin.sendSemester();
const savedTerm=origin.termMeta().id;const beforeMark=clone(origin.store);
const firstKey=origin.attendanceKeyFor(origin.loadTimetable()[1][0]);
const secondKey=origin.attendanceKeyFor(origin.loadTimetable()[1][1]);
window.setAttendance('2026-11-09',firstKey,'attended');await origin.sendSemester();eq(totals(origin),[1,1]);
origin.eval('setSemesterOffline(true)');window.setAttendance('2026-11-09',secondKey,'attended');eq(totals(origin),[2,2]);
const reloaded=make(origin.store);const channel=await reloaded.connectSemesterEmulator(oc,'A',()=>{},true);
eq(Object.keys(oc.docs.get(dest).copy.attendance['2026-11-09']).length,1);assert(reloaded.deliveryState().pending);
reloaded.eval('setSemesterOffline(false)');await reloaded.sendSemester();
eq(Object.keys(oc.docs.get(dest).copy.attendance['2026-11-09']).length,2);eq(reloaded.deliveryState().pending,undefined);
const stale=make(beforeMark);await stale.connectSemesterEmulator(oc,'A',()=>{},true);
reloaded.termStart(clone(rows),'A2');await reloaded.sendSemester();assert.notEqual(savedTerm,reloaded.termMeta().id);
Object.assign(stale.store,reloaded.store);
const unchanged=clone(stale.store);window.setAttendance('2026-11-09',firstKey,'attended');eq(stale.store,unchanged);
eq(oc.docs.get(dest).copy.attendance,{});
console.log('PASS M14 stale mark, M15 paused sender reload and retry with simulated transport');
