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
for(const mode of ['direct','server','cache','signin']){
const p=make({});
p.eval(`globalThis.trace=[]; const originalGuard=guardTermCopy;guardTermCopy=(d)=>{const hadId=!!termMeta(), res=originalGuard(d);globalThis.trace.push({hadId,hasId:!!termMeta(),held:res,history:termMeta()?.history.length});return res}`);
if(mode==='direct')p.applyDeskFromCloud(clone(second));
else if(mode==='signin'){if(!p.signinGate('fake',clone(second)))p.applyCloudDataToLocalState(clone(second),'server')}
else p.applyCloudDataToLocalState(clone(second),mode);
console.log(mode,json(p.eval('globalThis.trace')),percent(p));
}
for(const mode of ['server','cache']){
 const p=make({});p.applyDeskFromCloud(clone(first));p.applyCloudDataToLocalState(clone(second),mode);console.log('seeded',mode,percent(p));p.applyCloudDataToLocalState(clone(legacy),mode);console.log('after old',mode,percent(p))
}
