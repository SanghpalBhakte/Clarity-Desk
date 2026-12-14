import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadApp} from './app-loader.mjs';
import {SAMPLE_DESK,DS,LAB} from './sample-desk.mjs';
const json=JSON.stringify, clone=structuredClone;
const names=['termStart','termMeta','termRecords','termNeedsChoice','termArchive','getOverallAttendance','getSubjectList','deskBackupSnapshot','deskCloudCopy','restoreDeskFromBackup','applyDeskFromCloud','applyCloudDataToLocalState','applySigninChoice','signinGate','undoSignin','pushLocalDataToCloud','subjectTasks','getCalendarItems','carryClassIds','commitExtractedTimetable','attendanceKeyFor','loadTimetable','showUndoToast','recoverSemester'];
globalThis.CD_SEMESTER_LOCAL=true;
const make=(store=SAMPLE_DESK)=>{
 const a=loadApp(names,{store:clone(store)});
 a.eval("state.currentPage='none';renderPage=()=>{};showSigninReviewModal=()=>{};showStaleSubjectsModal=()=>{}");
 return a;
};
const tt=()=>({1:[{...DS,room:'Room 2'},LAB],2:[DS],3:[],4:[],5:[],6:[],0:[]});
const start=a=>{const rows=clone(tt());a.carryClassIds(rows,null);a.termStart(rows,'A2')};
const percent=a=>[a.getOverallAttendance().attended,a.getOverallAttendance().total];
const eq=assert.deepEqual;let count=0;
function pass(x){console.log(++count,'PASS',x)}
const blank=make({});assert(!blank.termNeedsChoice());assert(make({...SAMPLE_DESK,cos_custom_timetable:'{}'}).termNeedsChoice());pass('empty setup vs cleared schedule with marks');
const original=make(),legacy=clone(original.deskCloudCopy()),backup=clone(original.deskBackupSnapshot());
eq(percent(original),[35,46]);assert(!original.termMeta());pass('old desk remains 35/46 with no inferred term');
const a=make();start(a);eq(percent(a),[0,0]);const id=a.termMeta().id;const first=clone(a.termRecords());
eq(a.termMeta().history[0].records.attendanceBaseline,backup.attendanceBaseline);
eq(a.termMeta().history[0].records.attendance,backup.attendance);eq(a.termMeta().history[0].records.group,'A2');
for(const k of ['cos_custom_tasks','cos_custom_links','cos_notif_prefs','cos_theme','cos_accent','cos_att_target'])eq(a.store[k],SAMPLE_DESK[k],k);
assert.equal(a.subjectTasks({name:DS.subject,code:DS.code}).length,0);pass('fresh start, archive, repeated subject, retained tasks, links, preferences');
eq(percent(make(a.store)),[0,0]);pass('reload keeps clean active term');
for(const choice of ['both','cloud','device']){
 const b=make(a.store);assert.equal(b.applySigninChoice(choice,clone(legacy)),'held');eq(percent(b),[0,0]);eq(b.termRecords(),first);pass('old account choice '+choice);
}
for(const src of ['cache','server']){
 const b=make(a.store);b.applyCloudDataToLocalState(clone(legacy),src);b.applyCloudDataToLocalState(clone(legacy),src);
 eq(b.termRecords(),first);eq(percent(b),[0,0]);assert(b.termMeta().history.length<=2);pass('old '+src+' replay twice');
}
const b=make(a.store);assert(b.signinGate('fake',legacy));eq(percent(b),[0,0]);pass('sign-in preflight');
const oldRestore=await b.restoreDeskFromBackup(backup);assert(oldRestore.archived);eq(percent(b),[0,0]);eq(b.termRecords(),first);pass('legacy backup adds history only');
const outgoing=clone(a.deskCloudCopy()),saved=JSON.parse(json(a.deskBackupSnapshot()));assert(!outgoing.semester);assert(outgoing.semesterHead.id===id);assert.equal(saved.semester.history.length,1);
const target=make({});await target.restoreDeskFromBackup(saved);eq(target.termRecords(),first);eq(target.termMeta(),a.termMeta());eq(percent(target),[0,0]);pass('clean recovery with history excluded from routine sync');
const phone=make({});phone.applyDeskFromCloud(outgoing);eq(phone.termRecords(),first);assert.equal(phone.termMeta().id,id);pass('clean simulated device receives current term');
const key=a.attendanceKeyFor(first.customTimetable[1][0]);a.store.cos_attendance=json({'2026-11-09':{[key]:'attended'}});
const newer=clone(a.deskCloudCopy());eq(percent(a),[1,1]);phone.applyDeskFromCloud(newer);eq(percent(phone),[1,1]);pass('new mark counts once and reaches unchanged peer');
phone.applyDeskFromCloud(outgoing);eq(percent(phone),[1,1]);pass('older revision cannot clear new mark');
const edited=make({});edited.applyDeskFromCloud(outgoing);edited.store.cos_attendance=json({'2026-11-09':{[key]:'skipped'}});edited.applyDeskFromCloud(newer);eq(percent(edited),[0,1]);assert(edited.termMeta().history.some(h=>h.reason==='Conflicting edits'));pass('competing edit is retained separately');
start(a);eq(percent(a),[0,0]);assert.equal(a.termMeta().history.length,2);a.applyDeskFromCloud(newer);eq(percent(a),[0,0]);pass('second rollover ignores earlier term');
await a.restoreDeskFromBackup(backup,true);eq(percent(a),[35,46]);assert.notEqual(a.termMeta().id,id);pass('explicit full rollback creates a new identity');
let attempts=0;
for(let n=1;n<60;n++){
 const f=make(),initial=clone(f.store),storage=f.eval('localStorage');let at=0,interrupted;
 for(const k of ['setItem','removeItem']){
  const fn=storage[k];storage[k]=(...args)=>{if(++at===n){interrupted=clone(f.store);throw Error('injected interruption')}return fn(...args)};
 }
 try{start(f)}catch(e){assert.match(e.message,/injected/)}
 if(!interrupted)break;
 attempts++;eq(f.store,initial,'immediate recovery at '+n);const reboot=make(interrupted);eq(reboot.store,initial,'crash recovery at '+n);eq(percent(reboot),[35,46]);
}
assert(attempts>15);pass('crash recovery and write failure at all '+attempts+' mutation points');
const fail=make(a.store),before=clone(fail.store);fail.eval("const prevWrite=localStorage.setItem; let once=true;localStorage.setItem=(k,v)=>{if(once&&k==='cos_attendance_baseline'){once=false;throw Error('quota')}return prevWrite(k,v)}");
await assert.rejects(fail.restoreDeskFromBackup(saved,true));eq(percent(fail),[35,46]);eq(fail.store.cos_semester,before.cos_semester);pass('failed full restore preserves marks and archive');
const broken=clone(saved);broken.semester.history[0].records=null;await assert.rejects(b.restoreDeskFromBackup(broken));eq(b.termRecords(),first);pass('invalid archive refused');
const spy=make(a.store);spy.eval("db={collection(){throw Error('unexpected remote call')}};currentUser={uid:'fake'};signinSeen=()=>true");spy.pushLocalDataToCloud('fake');pass('no legacy cloud writes');
const rules=f=>readFileSync(new URL(f,import.meta.url),'utf8');
assert.equal(rules('./semester-migration/firestore.rules'),rules('../firestore.rules'),'emulator rules must match firestore.rules');pass('emulator tests use the real rules');
console.log('DONE',count);
