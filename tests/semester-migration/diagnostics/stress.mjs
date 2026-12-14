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
function trial(name,fn){try{fn();console.log('PASS',name)}catch(e){process.exitCode=1;console.log('FAIL',name,e.message.slice(0,160))}}
const src=make();start(src);const first=clone(src.deskCloudCopy()),legacy=clone(make().deskCloudCopy());
const key=src.attendanceKeyFor(first.customTimetable[1][0]);
const mark=(s,kind)=>s.store.cos_attendance=json({'2026-11-09':{[key]:kind}});
mark(src,'attended');const second=clone(src.deskCloudCopy());
mark(src,'skipped');const third=clone(src.deskCloudCopy());
for(const [name,apply] of [['direct',(p,d)=>p.applyDeskFromCloud(d)],['cache',(p,d)=>p.applyCloudDataToLocalState(d,'cache')],['server',(p,d)=>p.applyCloudDataToLocalState(d,'server')]]){
 for(const [label,seq,want] of [['initial mark',[second],[1,1]],['sequential',[first,second,third],[0,1]],['missed middle',[first,third],[0,1]],['old replay',[first,second,legacy],[1,1]],['reordered',[first,third,second,third],[0,1]]]){
 trial(name+' '+label,()=>{const p=make({});for(const d of seq)apply(p,clone(d));console.log('observed',percent(p),p.termMeta()?.history.map(h=>h.reason));eq(percent(p),want)})
 }
}
trial('replaying old device 100 times',()=>{const t=make();start(t);for(let i=0;i<100;i++)t.applyDeskFromCloud(clone(legacy));eq(percent(t),[0,0]);eq(t.termMeta().history.length,1)})
trial('12 terms with restarts and backup',()=>{let t=make();for(let i=0;i<12;i++){start(t);t=make(t.store);eq(percent(t),[0,0]);eq(t.termMeta().history.length,i+1);mark(t,'attended')}console.log('bytes',Buffer.byteLength(json(t.deskBackupSnapshot())))})
const saved=clone(src.deskBackupSnapshot());
let faults=0,failures=[];
for(let n=1;n<100;n++){
 const f=make(),orig=clone(f.store),store=f.eval('localStorage');let at=0,interrupted,fault,thrown=false;
 for(const k of ['setItem','removeItem']){
 const fn=store[k];store[k]=(...args)=>{if(++at===n){interrupted=clone(f.store);fault=k+' '+args[0];throw Error('injected interruption')}return fn(...args)};
 }
 try{await f.restoreDeskFromBackup(clone(saved),true)}catch{thrown=true}
 if(!interrupted)break;
 faults++;
 const reload=make(interrupted);
 const dif=t=>[...new Set([...Object.keys(orig),...Object.keys(t.store)])].filter(k=>t.store[k]!==orig[k]);
 if(!thrown||dif(f).length||dif(reload).length)failures.push({n,fault,thrown,immediate:dif(f),reload:dif(reload),attendance:percent(f)});
}
console.log('restore faults',faults,'anomalies',failures.length,json(failures));
assert.equal(failures.length,0);assert.equal(faults,53)
