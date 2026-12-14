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
import fs from 'node:fs';
const x=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const app=make({});await app.restoreDeskFromBackup(clone(x));eq(percent(app),[1,1]);eq(app.termMeta().history.length,1);const reload=make(app.store);eq(percent(reload),[1,1]);eq(reload.termMeta().history[0].records.attendanceBaseline,make().deskBackupSnapshot().attendanceBaseline);reload.applyCloudDataToLocalState(make().deskCloudCopy(),'server');eq(percent(reload),[1,1]);eq(reload.termMeta().history.length,1);console.log('PASS 1/1 after restore, reload, stale replay. One archive with original baseline.');
