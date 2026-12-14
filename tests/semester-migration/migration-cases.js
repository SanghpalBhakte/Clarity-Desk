const sampleCloud=JSON.parse(JSON.stringify(legacyFixture));
testButton('Migration · seed legacy only',async()=>{
 if(termMeta() || await activeDoc() || await server())throw Error('Use a fresh run');
 await userDoc.set(sampleCloud);
 say(migrationSame(await server(),sampleCloud)&&!await activeDoc(),'M02 original only, no active record');
});
testButton('Migration · review',async()=>{
 stopSemesterSession();
 const outcome=await startMigrationSession(db,currentUser.uid,record,migrationQuestion);
 record('Migration outcome',outcome);
 if(outcome==='cancelled')say(!await activeDoc()&&!termMeta(),'M04 Cancel preserved original');
 else if(outcome==='migrated'){
  const active=await activeDoc(),backup=await serverValue(migrationRefs(db,currentUser.uid).backup);
  say(totals()==='35/46' && active.copy.profile.batch==='A2' && migrationSame(await server(),sampleCloud) &&
    migrationSame(backup.root,sampleCloud)&&migrationSame(active.copy.attendance,sampleCloud.attendance)&&
    migrationSame(active.copy.customTasks,sampleCloud.customTasks)&&migrationSame(active.copy.customLinks,sampleCloud.customLinks),'M02 server backup and 35/46, group, tasks and Vault');
  say(await reviewMigration(db,currentUser.uid,async()=>false)==='active'&&(await activeDoc()).token===active.token,'M03 retry unchanged');
 }
});
testButton('Migration · rollback',async()=>{
 const result=await rollbackMigration(db,currentUser.uid);
 record('Rollback',result);
 say(result==='paused' && !termMeta() && migrationSame(await server(),sampleCloud),'M16 preserved original, local recovery paused');
});
testButton('Migration · new term',async()=>{
 if(!termMeta()||totals()!=='35/46')throw Error('Review the legacy desk first');
 rollover();say(totals()==='0/0','M07 fresh term');
 for(const row of loadTimetable()[1])mark(attendanceKeyFor(row),'attended');
 await acknowledged();say(totals()==='2/2'&&countData((await activeDoc()).copy)===2,'M07 two new marks');
});
testButton('Migration · older device',async()=>{
 if(totals()!=='2/2')throw Error('Create a new term first');
 const old=await server();
 old.customTasks[0].dueDate='2026-11-20';old.customTasks[0].updatedAt+=10000;
 old.customLinks[0].resources.push({label:'Added',url:'https://example.edu/new',icon:'link'});
 await userDoc.set(old,{merge:true});
 await until(()=>deskCloudCopy().customTasks[0]?.dueDate==='2026-11-20' && deskCloudCopy().customLinks[0]?.resources.length===3);
 const d=await activeDoc();
 say(isClean(d)&&countData(d.copy)===2&&totals()==='2/2'&&d.copy.customTasks[0].dueDate==='2026-11-20'&&d.copy.customLinks[0].resources.length===3,'M05 M08 protected 2/2, deadline and link synced');
 say(await reconcileLegacy(semesterChannel)==='unchanged' && d.token===(await activeDoc()).token,'M08 no duplicate write');
 say(await rollbackMigration(db,currentUser.uid)==='review','M16 newer version protected');
});
testButton('Migration · stale task replay',async()=>{
 const old=await server(),task=old.customTasks.pop();
 old.tombstones.push({id:task.id,deletedAt:1794220000000});
 await userDoc.set(old,{merge:true});
 await until(()=>deskCloudCopy().customTasks.length===2);
 const token=(await activeDoc()).token;
 old.tombstones=[];old.customTasks.push(task);await userDoc.set(old,{merge:true});
 say(await reconcileLegacy(semesterChannel)==='review' && (await activeDoc()).token===token && deskCloudCopy().customTasks.length===2,'M09 deleted record stayed deleted');
});

testButton('Migration · first setup',async()=>{
 stopSemesterSession();
 say(await reviewMigration(db,currentUser.uid,()=>{throw Error('Unexpected prompt')})==='empty' && !(await server()) && !(await activeDoc()),'M01 no writes on empty account');
});
testButton('Migration · interrupted acknowledgment',async()=>{
 stopSemesterSession();
 const client={app:db.app,collection:k=>db.collection(k),runTransaction:async fn=>{
   await db.runTransaction(fn);
   throw Error('Injected after commit');
 }};
 try {await reviewMigration(client,currentUser.uid,async()=>true)}catch(err){if(err.message!=='Injected after commit')throw err}
 const prior=await activeDoc();
 say(!termMeta()&&migrationState(currentUser.uid)?.phase==='prepared'&&prior.token,'M12 committed before local install');
 const outcome=await reviewMigration(db,currentUser.uid,()=>false);
 say(outcome==='migrated'&&totals()==='35/46'&&(await activeDoc()).token===prior.token,'M12 retry recovered same server version');
});
testButton('Migration · competing device',async()=>{
 stopSemesterSession();
 const refs=migrationRefs(db,currentUser.uid);
 const competing={app:db.app,collection:k=>db.collection(k),runTransaction:async fn=>{
   const copy={...legacyFixture,semesterHead:{id:termId(),revision:termId(),version:1,parent:null,ancestors:[]}};
   const winner={schema:1,term:copy.semesterHead.id,token:termId(),copy};
   await db.runTransaction(async tx=>{
    const src=await tx.get(refs.root),dst=await tx.get(refs.active);
    if(dst.exists||!src.exists)throw Error('Use fresh legacy account');
    tx.set(refs.active,winner);tx.set(refs.backup,{root:src.data(),token:winner.token});
    tx.set(refs.bridge,{version:1,base:sharedFields(src.data()),blocked:[]});
   });
   try{await db.runTransaction(fn)}finally{say(migrationSame(await activeDoc(),winner),'M11 competing commit retained')}
 }};
 try{await reviewMigration(competing,currentUser.uid,async()=>true)}catch(e){if(!e.message.includes('Desk changed'))throw e}
 say(!termMeta() && (await serverValue(refs.backup)).token===(await activeDoc()).token,'M11 no partial local result');
});
testButton('Migration · account switch',async()=>{
 const uid=currentUser.uid;
 if(!termMeta())throw Error('First import a legacy desk');
 setSemesterOffline(true);enqueueSemester();
 const op=deliveryState();stopSemesterSession();
 const second=firebase.initializeApp({projectId,apiKey:'demo-local',appId:'1:123:web:456'},'other'+runId);
 const bAuth=second.auth(),bDb=second.firestore();
 bAuth.useEmulator('http://127.0.0.1:19099',{disableWarnings:true});bDb.useEmulator('127.0.0.1',18080);
 try{
  currentUser=(await bAuth.signInAnonymously()).user;
  let blocked=false;
  try{await startMigrationSession(bDb,currentUser.uid,record,()=>false)}catch(e){blocked=e.message.includes('Other account')}
  const refs=migrationRefs(bDb,currentUser.uid);
  say(blocked && !semesterChannel && migrationSame(deliveryState(),op) && !(await serverValue(refs.active)) && !(await serverValue(refs.root)),'M13 B blocked with A pending in same storage');
  let denied=false;
  try{await serverValue(migrationRefs(bDb,uid).active)}catch(e){denied=e.code==='permission-denied'}
  say(denied,'M10 owner rules denied foreign read');
 }finally{currentUser=auth.currentUser;await second.delete()}
 await startMigrationSession(db,uid,record,()=>false);await acknowledged();
 say((await activeDoc()).token===op.pending && totals()==='35/46','M13 A pending version delivered only to A');
});
testButton('Migration · mixed summary',async()=>{
 if(await server() || termMeta() || await activeDoc())throw Error('Use fresh run');
 stopSemesterSession();
 const mixed=structuredClone(legacyFixture);
 mixed.attSummary={...mixed.attSummary,attended:37,held:48};await userDoc.set(mixed);
 const result=await reviewMigration(db,currentUser.uid,()=>true);
 say(result==='review' && !(await activeDoc()) && !termMeta() && migrationSame(await server(),mixed),'M06 inconsistent 37/48 held without edits');
});
testButton('Migration · unsent assignment',async()=>{
 if(!await server() || termMeta() || await activeDoc())throw Error('Seed legacy first');
 stopSemesterSession();
 const draft=JSON.stringify({localDraft:'pending'});
 localStorage.setItem(KEY_ASSIGNMENTS,draft);
 const result=await reviewMigration(db,currentUser.uid,()=>true);
 say(result==='review' && !(await activeDoc()) && termRead(KEY_ASSIGNMENTS)===draft && migrationSame(await server(),legacyFixture),'M04 local assignment and source preserved');
});
testButton('Migration · identical desk',async()=>{
 if(!await server() || termMeta() || await activeDoc())throw Error('Seed legacy first');
 stopSemesterSession();
 for(const [k,v] of Object.entries(seed))localStorage.setItem(k,v);
 state.customTasks=loadCustomTasks();state.assignments=loadAssignments();Object.assign(liveProfile,loadProfile());
 const result=await reviewMigration(db,currentUser.uid,()=>{throw Error('Unexpected confirmation')});
 say(result==='migrated' && totals()==='35/46' && termRead(KEY_CUSTOM_LINKS)===seed[KEY_CUSTOM_LINKS] && migrationSame((await activeDoc()).copy.customLinks,legacyFixture.customLinks),'M03 identical local file preserved, cloud placeholder only');
});
