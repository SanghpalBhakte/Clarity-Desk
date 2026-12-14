const demo=firebase.initializeApp({projectId:'demo-clarity-verification',apiKey:'demo-local',appId:'1:123:web:456'},'qa'+runId);
demo.auth().useEmulator('http://127.0.0.1:19099',{disableWarnings:true});
demo.firestore().useEmulator('127.0.0.1',18080);
window.cdLocalApp=demo;
const styles=document.createElement('style'); styles.textContent=deskStyle;document.head.append(styles);
document.body.innerHTML=deskBody.replace(/^<body>/,'');
const controls=document.createElement('div');
controls.style.cssText='position:fixed;bottom:0;right:0;background:white;color:#183a35;font-size:12px;z-index:100000;max-width:100vw';
const info=document.createElement('span');
const action=(label,fn)=>{const el=document.createElement('button');el.textContent=label;el.onclick=()=>Promise.resolve(fn()).catch(e=>{info.textContent=e.message});controls.append(el)};
action('Demo sign in',()=>demo.auth().signInAnonymously());
action('Demo sign out',()=>demo.auth().signOut());
// One fixed emulator account, so two browser profiles act as two phones on the same account.
action('Test student',async()=>{
  const a=demo.auth(),email='student@demo.test',pass='demo-pass-123';
  try{await a.createUserWithEmailAndPassword(email,pass);}
  catch(e){if(e.code!=='auth/email-already-in-use')throw e;await a.signInWithEmailAndPassword(email,pass);}
  info.textContent='Signed in as the test student';
});
// Acts as an older app version on another phone: writes a mark to the old record only.
action('Old app mark',async()=>{
  if(!currentUser)throw Error('Sign in first');
  const ref=demo.firestore().collection('users').doc(currentUser.uid), snap=await ref.get();
  const d=snap.exists?snap.data():deskCloudCopy();
  delete d.attSummary;delete d.semesterHead;delete d.semester;
  if(!snap.exists){await ref.set(d);info.textContent='Old record created. Tap Old app mark again.';return;}
  const cls=Object.values(loadTimetable()).find(day=>Array.isArray(day)&&day.length)?.[0];
  if(!cls)throw Error('Add a class to the timetable first');
  d.attendance={...d.attendance,[todayStr()]:{...(d.attendance?.[todayStr()]||{}),[attendanceKeyFor(cls)]:d.attendance?.[todayStr()]?.[attendanceKeyFor(cls)]==='attended'?'skipped':'attended'}};
  await ref.set(d);info.textContent='Old app mark written to the old record';
});
// Diagnostics for the laptop check: why the old-phone notice did or didn't show.
action('Diag',async()=>{
  const ch=semesterChannel;
  const before={pending:!!deliveryState()?.pending,offline:!!ch?.offline,busy:!!ch?.busy,valid:!!ch&&validDelivery(ch),phase:currentUser?migrationState(currentUser.uid)?.phase||null:null};
  let outcome;try{outcome=ch?await reconcileLegacy(ch):'no channel'}catch(e){outcome='error '+e.message}
  info.textContent='diag '+JSON.stringify({...before,outcome,oldMarks:!!ch?.oldMarks});
});
action('History',()=>window.showSemesterHistory());
action('Inspect',()=>{info.textContent=[currentUser?'signed in':'signed out',semesterChannel?'connected':'paused',getOverallAttendance().attended+'/'+getOverallAttendance().total,innerWidth+' px',Math.max(0,document.documentElement.scrollWidth-innerWidth)+' px overflow'].join(' · ')});
controls.append(info);document.body.append(controls);
init();
