import assert from 'node:assert/strict';
import {loadApp} from '../work/tests/app-loader.mjs';
import {SAMPLE_DESK,DS,LAB} from '../work/tests/sample-desk.mjs';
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
function trial(name,fn){try{fn();console.log('PASS',name)}catch(e){console.log('FAIL',name,e.message.slice(0,160))}}
const src=make();start(src);const first=clone(src.deskCloudCopy()),legacy=clone(make().deskCloudCopy());
const key=src.attendanceKeyFor(first.customTimetable[1][0]);
const mark=(s,kind)=>s.store.cos_attendance=json({'2026-11-09':{[key]:kind}});
mark(src,'attended');const second=clone(src.deskCloudCopy());
mark(src,'skipped');const third=clone(src.deskCloudCopy());
for (const path of ['cache','server','signin']){
 const t=make({});
 if(path==='signin')assert.equal(t.signinGate('fake',clone(second)),false);
 assert.equal(t.termMeta(),null);
 t.applyCloudDataToLocalState(clone(second),path==='cache'?path:'server');
 eq(percent(t),[1,1]);eq(t.termMeta().history,[]);eq(t.termMeta().id,second.semesterHead.id);
 const restart=make(t.store);eq(percent(restart),[1,1]);restart.applyCloudDataToLocalState(clone(second),'server');eq(restart.termMeta().history,[]);
 console.log('PASS',path,'clean peer, restart and replay')
}
const changed=make({});changed.applyDeskFromCloud(clone(first));mark(changed,'attended');changed.applyDeskFromCloud(clone(third));eq(percent(changed),[1,1]);eq(changed.termMeta().history.length,1);console.log('PASS competing offline mark protected')
const sender=make(src.store),versions=[third];
for(let i=1;i<=65;i++){mark(sender,i%2?'attended':'skipped');versions.push(clone(sender.deskCloudCopy()))}
for(const n of [63,64,65]){
 const peer=make({});peer.applyDeskFromCloud(clone(third));peer.applyDeskFromCloud(clone(versions[n]));
 assert.equal(peer.termMeta().history.length,n>64?1:0);assert.equal(JSON.parse(peer.store.cos_semester_revision).revision,(n>64?third:versions[n]).semesterHead.revision);
 console.log('PASS revision gap',n)
}
let total=0;
for(let n=1;n<=100;n++){
 const t=make({}),s=t.eval('localStorage');let i=0,at,where;
 for(const m of ['setItem','removeItem']){const fn=s[m];s[m]=(...args)=>{if(++i===n){at=clone(t.store);where=args[0];throw Error('write failed')}return fn(...args)}}
 try{t.applyDeskFromCloud(clone(second))}catch(e){if(!at)throw e}
 if(!at)break;
 total++;
 const reboot=make(at);assert.equal(reboot.termMeta(),null,where);eq(percent(reboot),[0,0]);reboot.applyCloudDataToLocalState(clone(second),'server');eq(percent(reboot),[1,1]);eq(reboot.termMeta().history,[]);
}
assert(total>5);console.log('PASS interrupted first sync, restart and retry',total);
