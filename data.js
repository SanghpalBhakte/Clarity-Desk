// ============================================================
// Clarity Desk — Personal Data
// Official SY-AIDS Timetable (W.E.F 30/07/2026) — SF-31
// ============================================================

// Default profile — overridden by Settings (localStorage)
export const STUDENT = {
  name:    "",
  branch:  "",
  year:    "",
  college: "",
  rollNo:  "",
};

// ── Timetable ─────────────────────────────────────────────────
export const EMPTY_TIMETABLE = {
  0: [],
  1: [],
  2: [],
  3: [],
  4: [],
  5: [],
  6: []
};

// Official SY-AIDS Timetable (W.E.F 30/07/2026) — Lecture Hall SF-31
// Days: 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat
export const TIMETABLE = {
  1: [ // Monday
    { time: "10:00", end: "11:00", subject: "DEMP",                          code: "DEMP", room: "SF-31",        teacher: "Prof. VAK",        type: "lecture" },
    { time: "11:00", end: "12:00", subject: "Data Structure (DS)",          code: "DS",   room: "SF-31",        teacher: "Prof. VJM",        type: "lecture" },
    { time: "12:00", end: "12:45", subject: "Recess",                        code: "REC",  room: "—",           teacher: "—",                type: "off", isBreak: true },
    { time: "12:45", end: "14:45", subject: "Open Elective 1 (OE-1)",        code: "OE-1", room: "SF-31",        teacher: "Faculty",          type: "lecture" },
    { time: "14:45", end: "15:00", subject: "Recess",                        code: "REC",  room: "—",           teacher: "—",                type: "off", isBreak: true },
    { time: "15:00", end: "17:00", subject: "Multi Disciplinary Minor (MDM)",code: "MDM",  room: "SF-31",        teacher: "Faculty",          type: "lecture" },
  ],
  2: [ // Tuesday
    { time: "10:00", end: "12:00", subject: "DS-AI-A2 (VJM) + WEB DEV.-AI-C2 (MKP)", code: "LAB", room: "FF-28 / FF-40", teacher: "Prof. VJM / MKP", type: "lab" },
    { time: "12:00", end: "12:45", subject: "Recess",                           code: "REC",  room: "—",            teacher: "—",                type: "off", isBreak: true },
    { time: "12:45", end: "14:45", subject: "Open Elective 2 (OE-2)",           code: "OE-2", room: "SF-31",        teacher: "Faculty",          type: "lecture" },
    { time: "14:45", end: "15:00", subject: "Recess",                           code: "REC",  room: "—",            teacher: "—",                type: "off", isBreak: true },
    { time: "15:00", end: "17:00", subject: "DEMP-AI-D2 (VAK)",                 code: "DEMP", room: "DMP Lab (FF-38)", teacher: "Prof. VAK",      type: "lab" },
  ],
  3: [ // Wednesday
    { time: "10:00", end: "12:00", subject: "Community Engagement (AI-C2, D2)", code: "CE",   room: "SF-31",        teacher: "Prof. SDJ",        type: "lab" },
    { time: "12:00", end: "12:45", subject: "Recess",                           code: "REC",  room: "—",            teacher: "—",                type: "off", isBreak: true },
    { time: "12:45", end: "13:45", subject: "Data Structure (DS)",             code: "DS",   room: "SF-31",        teacher: "Prof. VJM",        type: "lecture" },
    { time: "13:45", end: "14:45", subject: "DEMP",                             code: "DEMP", room: "SF-31",        teacher: "Prof. VAK",        type: "lecture" },
    { time: "14:45", end: "15:00", subject: "Recess",                           code: "REC",  room: "—",            teacher: "—",                type: "off", isBreak: true },
    { time: "15:00", end: "17:00", subject: "DEMP-AI-A2 (VAK) + DS-AI-B2 (VJM) + WEB DEV.-AI-D2 (MKP)", code: "LAB", room: "FF-38 / FF-28 / FF-40", teacher: "Prof. VAK / VJM / MKP", type: "lab" },
  ],
  4: [ // Thursday
    { time: "10:00", end: "12:00", subject: "DEMP-AI-B2 (VAK) + DS-AI-C2 (VJM) + WEB DEV.-AI-A2 (MKP)", code: "LAB", room: "FF-38 / FF-28 / FF-40", teacher: "Prof. VAK / VJM / MKP", type: "lab" },
    { time: "12:00", end: "12:45", subject: "Recess",                           code: "REC",  room: "—",            teacher: "—",                type: "off", isBreak: true },
    { time: "12:45", end: "14:45", subject: "Probability & Statistics (PBST)",  code: "PBST", room: "SF-31",        teacher: "Prof. SDJ",        type: "lecture" },
    { time: "14:45", end: "15:00", subject: "Recess",                           code: "REC",  room: "—",            teacher: "—",                type: "off", isBreak: true },
  ],
  5: [ // Friday
    { time: "10:00", end: "12:00", subject: "DEMP-AI-C2 (VAK) + WEB DEV.-AI-B2 (MKP) + DS-D2 (VJM)", code: "LAB", room: "FF-38 / FF-40 / FF-28", teacher: "Prof. VAK / MKP / VJM", type: "lab" },
    { time: "12:00", end: "12:45", subject: "Recess",                           code: "REC",  room: "—",            teacher: "—",                type: "off", isBreak: true },
    { time: "12:45", end: "14:45", subject: "Business Management & Financial Account (BMFA)", code: "BMFA", room: "SF-31", teacher: "Faculty",          type: "lecture" },
    { time: "14:45", end: "15:00", subject: "Recess",                           code: "REC",  room: "—",            teacher: "—",                type: "off", isBreak: true },
    { time: "15:00", end: "17:00", subject: "Community Engagement (AI-A2, B2, C2, D2)", code: "CE", room: "SF-31", teacher: "Prof. SDJ",        type: "lab" },
  ],
  6: [ // Saturday
    { time: "10:00", end: "12:00", subject: "Constitution of India (COI)",      code: "COI",  room: "SF-31",        teacher: "Adv. Vrushali Joshi", type: "lecture" },
    { time: "12:00", end: "12:45", subject: "Recess",                           code: "REC",  room: "—",            teacher: "—",                type: "off", isBreak: true },
    { time: "12:45", end: "14:45", subject: "Community Engagement (AI-A2, B2)", code: "CE",   room: "SF-31",        teacher: "Prof. SDJ",        type: "lab" },
    { time: "14:45", end: "15:00", subject: "Recess",                           code: "REC",  room: "—",            teacher: "—",                type: "off", isBreak: true },
  ],
  0: [], // Sunday
};

// ── Assignments ───────────────────────────────────────────────
export const ASSIGNMENTS = [];

// ── Quick Links ───────────────────────────────────────────────
export const QUICK_LINKS = [
  {
    subject: "Data Structures",
    code: "DS",
    color: "#394B63",
    resources: [
      { label: "GFG DSA Sheet",         url: "https://www.geeksforgeeks.org/dsa-sheet-by-love-babbar/", icon: "list" },
      { label: "Striver's SDE Sheet",   url: "https://takeuforward.org/interviews/strivers-sde-sheet-top-coding-interview-problems/", icon: "code" },
      { label: "Visualgo",              url: "https://visualgo.net/en", icon: "eye" },
    ],
  },
  {
    subject: "Digital Electronics and Microprocessors",
    code: "DEMP",
    color: "#5A6F8F",
    resources: [
      { label: "NPTEL Digital Circuits", url: "https://nptel.ac.in/courses/108105132", icon: "video" },
      { label: "8085 Microprocessor Notes", url: "https://www.geeksforgeeks.org/microprocessor-tutorial/", icon: "book-open" },
      { label: "Circuit Simulator",     url: "https://www.falstad.com/circuit/", icon: "cpu" },
    ],
  },
  {
    subject: "Web Development",
    code: "WD",
    color: "#4E7A5D",
    resources: [
      { label: "MDN Web Docs",          url: "https://developer.mozilla.org/", icon: "book-open" },
      { label: "W3Schools HTML/CSS/JS", url: "https://www.w3schools.com/", icon: "code" },
      { label: "Frontend Mentor",       url: "https://www.frontendmentor.io/", icon: "graduation-cap" },
    ],
  },
  {
    subject: "Probability and Statistics",
    code: "PBST",
    color: "#B48852",
    resources: [
      { label: "StatQuest (YouTube)",   url: "https://www.youtube.com/@statquest", icon: "video" },
      { label: "Seeing Theory",         url: "https://seeing-theory.brown.edu/", icon: "eye" },
      { label: "Khan Academy Stats",    url: "https://www.khanacademy.org/math/statistics-probability", icon: "graduation-cap" },
    ],
  },
  {
    subject: "Multi Disciplinary Minor",
    code: "MDM",
    color: "#A34B43",
    resources: [
      { label: "NPTEL DBMS",            url: "https://nptel.ac.in/courses/106105175", icon: "video" },
      { label: "SQLZoo Practice",       url: "https://sqlzoo.net/", icon: "database" },
      { label: "MongoDB University",    url: "https://learn.mongodb.com/", icon: "database" },
    ],
  },
  {
    subject: "Constitution of India",
    code: "COI",
    color: "#6B5E52",
    resources: [
      { label: "India Code - Constitution", url: "https://www.indiacode.nic.in/constitution", icon: "book-open" },
      { label: "Constitution Notes",        url: "https://www.clearias.com/constitution-of-india/", icon: "list" },
    ],
  },
  {
    subject: "Business Management and Financial Accounting",
    code: "BMFA",
    color: "#7E9C8D",
    resources: [
      { label: "Investopedia Basics",   url: "https://www.investopedia.com/financial-accounting-4689738", icon: "book-open" },
      { label: "AccountingCoach",       url: "https://www.accountingcoach.com/", icon: "graduation-cap" },
    ],
  },
  {
    subject: "Open Electives (OE-1 / OE-2)",
    code: "OE",
    color: "#90A3BE",
    resources: [
      { label: "NPTEL Online Courses",  url: "https://nptel.ac.in/", icon: "video" },
      { label: "SWAYAM Portal",         url: "https://swayam.gov.in/", icon: "graduation-cap" },
    ],
  },
  {
    subject: "Community Engagement",
    code: "CE",
    color: "#5E5449",
    resources: [
      { label: "Community Service Guidelines", url: "https://nss.gov.in/", icon: "book-open" },
    ],
  },
];

// ── Dev Notes ────────────────────────────────────────────────
// Regenerated by `npm run devnotes` (scripts/generate-devnotes.mjs), which
// appends real entries from git commit history so this never goes stale.
// Entries below this comment were hand-authored before that script existed;
// new ones are inserted above them.
export const DEV_UPDATES = [
  {
    id: "u582",
    date: "2026-12-21",
    title: "Protect offline edits when storage fills before sync",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Protect offline edits when storage fills before sync",
    points: [

    ]
  },
  {
    id: "u581",
    date: "2026-12-21",
    title: "Restore account ownership on Undo and protect edits before the first sync",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Restore account ownership on Undo and protect edits before the first sync",
    points: [

    ]
  },
  {
    id: "u580",
    date: "2026-12-21",
    title: "Keep newer account details at startup and resume sync after semester recovery",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep newer account details at startup and resume sync after semester recovery",
    points: [

    ]
  },
  {
    id: "u579",
    date: "2026-12-21",
    title: "Keep edits safe through interrupted downloads and wait for sign-in Undo to close",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep edits safe through interrupted downloads and wait for sign-in Undo to close",
    points: [

    ]
  },
  {
    id: "u578",
    date: "2026-12-21",
    title: "Keep sync failures visible until the account responds again",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep sync failures visible until the account responds again",
    points: [

    ]
  },
  {
    id: "u577",
    date: "2026-12-21",
    title: "Ignore old Vault download errors after switching accounts",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Ignore old Vault download errors after switching accounts",
    points: [

    ]
  },
  {
    id: "u576",
    date: "2026-12-21",
    title: "Keep this desk with its account when storage fills up",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep this desk with its account when storage fills up",
    points: [

    ]
  },
  {
    id: "u575",
    date: "2026-12-21",
    title: "Ask the browser to keep installed desks available offline",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Ask the browser to keep installed desks available offline",
    points: [

    ]
  },
  {
    id: "u574",
    date: "2026-12-21",
    title: "Keep a partially downloaded desk with its original account",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep a partially downloaded desk with its original account",
    points: [

    ]
  },
  {
    id: "u573",
    date: "2026-12-21",
    title: "Keep attendance edits and failed downloads safe when saves overlap",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep attendance edits and failed downloads safe when saves overlap",
    points: [

    ]
  },
  {
    id: "u572",
    date: "2026-12-21",
    title: "Keep cached data and colour changes from replacing newer schoolwork",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep cached data and colour changes from replacing newer schoolwork",
    points: [

    ]
  },
  {
    id: "u571",
    date: "2026-12-21",
    title: "Reconcile changes received during Undo and reconnect before sending",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Reconcile changes received during Undo and reconnect before sending",
    points: [

    ]
  },
  {
    id: "u570",
    date: "2026-12-21",
    title: "Keep unsent changes visible until every write is confirmed",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep unsent changes visible until every write is confirmed",
    points: [

    ]
  },
  {
    id: "u569",
    date: "2026-12-21",
    title: "Check the account copy before sending offline changes",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Check the account copy before sending offline changes",
    points: [

    ]
  },
  {
    id: "u568",
    date: "2026-12-21",
    title: "Keep this device’s desk separate when accounts change",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep this device’s desk separate when accounts change",
    points: [

    ]
  },
  {
    id: "u567",
    date: "2026-12-21",
    title: "Keep chosen dates when late tasks stay open or two actions are undone",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep chosen dates when late tasks stay open or two actions are undone",
    points: [

    ]
  },
  {
    id: "u566",
    date: "2026-12-21",
    title: "Keep the due date visible beside long subject names",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep the due date visible beside long subject names",
    points: [

    ]
  },
  {
    id: "u565",
    date: "2026-12-21",
    title: "Keep later task edits when undoing a move and clarify shared reminders",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep later task edits when undoing a move and clarify shared reminders",
    points: [

    ]
  },
  {
    id: "u564",
    date: "2026-12-21",
    title: "Move late tasks to tomorrow, pick due dates faster and quiet Calm reminders",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Move late tasks to tomorrow, pick due dates faster and quiet Calm reminders",
    points: [

    ]
  },
  {
    id: "u563",
    date: "2026-12-21",
    title: "Show waiting cards after class even if you leave Today",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Show waiting cards after class even if you leave Today",
    points: [

    ]
  },
  {
    id: "u562",
    date: "2026-12-21",
    title: "Wait until you return to Today if class ends in the background",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Wait until you return to Today if class ends in the background",
    points: [

    ]
  },
  {
    id: "u561",
    date: "2026-12-21",
    title: "Keep unseen countdowns after a reload and skip outdated celebrations",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep unseen countdowns after a reload and skip outdated celebrations",
    points: [

    ]
  },
  {
    id: "u560",
    date: "2026-12-21",
    title: "Keep Today clear until you mark your class or it ends",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep Today clear until you mark your class or it ends",
    points: [

    ]
  },
  {
    id: "u559",
    date: "2026-12-21",
    title: "Keep the Vault viewer's whole × tappable on a phone",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The full-screen Vault viewer cut off part of the bigger close button at the screen edge, leaving about 36 px to tap; now all 44 px fit.",
    points: [

    ]
  },
  {
    id: "u558",
    date: "2026-12-21",
    title: "Make the × that closes a sheet easier to tap on a phone",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Every sheet's close button now has a 44 px tap area round its icon, which stays on the sheet's top-right edge.",
    points: [
      "Part of #684"
    ]
  },
  {
    id: "u557",
    date: "2026-12-20",
    title: "An old Backup keeps the Lab group you set, even before you add any classes",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "An old Backup keeps the Lab group you set, even before you add any classes",
    points: [

    ]
  },
  {
    id: "u556",
    date: "2026-12-20",
    title: "A Backup that says \"no break\" or \"no aim\" turns them off when you restore your entire desk",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A Backup that says \"no break\" or \"no aim\" turns them off when you restore your entire desk",
    points: [

    ]
  },
  {
    id: "u555",
    date: "2026-12-20",
    title: "Restore entire desk keeps the delete markers of tasks removed on this phone, and old Backups never change your Lab group",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Task and Vault delete markers stay, as at a New semester, so a task deleted here doesn't come back from your account after a restore.",
    points: [
      "A Backup from before 22 September keeps the Lab group of the desk in use, even when its profile has none."
    ]
  },
  {
    id: "u554",
    date: "2026-12-20",
    title: "Old Backups restore with New semester on, and Restore entire desk keeps the settings a Backup doesn't hold",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Backups from before 22 September (no timetable or attendance) now restore and leave this semester alone.",
    points: [
      "\"Restore entire desk\" brings a semester's timetable, Lab group and attendance back together, and keeps aims, holiday, hidden subjects and strip labels when the Backup lacks them.",
      "Closes #675, closes #679. Part of #680."
    ]
  },
  {
    id: "u553",
    date: "2026-12-20",
    title: "A break inside your own lab is caught before saving, whatever the tag's case",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Refs #674",
    points: [

    ]
  },
  {
    id: "u552",
    date: "2026-12-20",
    title: "Backups now say which format they are, and every format still restores",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A new Backup file carries a format number.",
    points: [
      "Files without one, and files from newer versions, restore as before: nothing is refused for its format. Recorded in ADR 0004.",
      "Closes #673"
    ]
  },
  {
    id: "u551",
    date: "2026-12-20",
    title: "Labs tagged in small letters now show for their own Lab group",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A lab the online reader tagged as b2 was hidden from B2 students and left out when the timetable was saved, and a lab tagged \"B2, C2\" in one piece also showed for B1.",
    points: [
      "Tags are now read one by one, in capitals.",
      "Closes #670 Closes #674"
    ]
  },
  {
    id: "u550",
    date: "2026-12-19",
    title: "Your first deadline keeps its time, asks when a date is unclear, and comes back after a refresh",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Your first deadline keeps its time, asks when a date is unclear, and comes back after a refresh",
    points: [
      "\"Lab report Friday at 5 PM\" fills in Due time; ranges and unsure times stay in the title.",
      "A missing or two-way date (like 04/05) is left blank with both choices shown; pick one or Ongoing.",
      "An unfinished first deadline survives a refresh in the same tab, and is never saved or synced.",
      "The first review shows title, date, time and Ongoing; subject, first step and more sit behind one line.",
      "Welcome reads \"Task or deadline\", with Example day one tap away and both tours under More options.",
      "Empty Today starts with Add timetable and Add a deadline; attendance and the example stay as links.",
      "The install card waits for three opens and a saved dated task or class."
    ]
  },
  {
    id: "u549",
    date: "2026-12-19",
    title: "Keep the fallback page in sync and clean scanner lint",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep the fallback page in sync and clean scanner lint",
    points: [

    ]
  },
  {
    id: "u548",
    date: "2026-12-19",
    title: "Highlighter's sheets, fields and buttons lose the old green tint, Lo-fi light's text and cards match its plum, and muted text follows each Theme",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Highlighter's sheets, fields and buttons lose the old green tint, Lo-fi light's text and cards match its plum, and muted text follows each Theme",
    points: [

    ]
  },
  {
    id: "u547",
    date: "2026-12-18",
    title: "Attendance words always match the percentage shown, so 75% never says 'above 75%'",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Attendance words always match the percentage shown, so 75% never says 'above 75%'",
    points: [

    ]
  },
  {
    id: "u546",
    date: "2026-12-18",
    title: "Present and safe keep one green in every Theme, as the design rules say",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Present and safe keep one green in every Theme, as the design rules say",
    points: [

    ]
  },
  {
    id: "u545",
    date: "2026-12-18",
    title: "A class marked while it is still on keeps a clear present dot or missed ring on Today's strip",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A class marked while it is still on keeps a clear present dot or missed ring on Today's strip",
    points: [

    ]
  },
  {
    id: "u544",
    date: "2026-12-18",
    title: "Subjects and 'Can I skip this?' no longer say 'on the line' when you are above 75% with no class to spare",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Subjects and 'Can I skip this?' no longer say 'on the line' when you are above 75% with no class to spare",
    points: [

    ]
  },
  {
    id: "u543",
    date: "2026-12-18",
    title: "Red 'at risk' attendance figures are a shade deeper, so they stay readable on a selected row on a laptop",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Red 'at risk' attendance figures are a shade deeper, so they stay readable on a selected row on a laptop",
    points: [

    ]
  },
  {
    id: "u542",
    date: "2026-12-18",
    title: "Attendance above 75% with no class to spare now says so, instead of 'right on 75%'",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Attendance above 75% with no class to spare now says so, instead of 'right on 75%'",
    points: [

    ]
  },
  {
    id: "u541",
    date: "2026-12-18",
    title: "Lo-fi: the dotted 'now' line on Today's strip runs behind the classes, not through their names",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Lo-fi: the dotted 'now' line on Today's strip runs behind the classes, not through their names",
    points: [

    ]
  },
  {
    id: "u540",
    date: "2026-12-18",
    title: "Today's strip and attendance colours follow your Theme, and a missed class shows as a ring, not just red",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today's strip and attendance colours follow your Theme, and a missed class shows as a ring, not just red",
    points: [

    ]
  },
  {
    id: "u539",
    date: "2026-12-18",
    title: "Highlighter: Save, Add and the + button use the theme's charcoal, not the old green",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Highlighter: Save, Add and the + button use the theme's charcoal, not the old green",
    points: [

    ]
  },
  {
    id: "u538",
    date: "2026-12-18",
    title: "Lo-fi light: the page and text now take the theme's lavender-grey and plum, not teal",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Lo-fi light: the page and text now take the theme's lavender-grey and plum, not teal",
    points: [

    ]
  },
  {
    id: "u537",
    date: "2026-12-18",
    title: "Highlighter dark: the class on now in Today's day strip is easier to read",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Highlighter dark: the class on now in Today's day strip is easier to read",
    points: [

    ]
  },
  {
    id: "u536",
    date: "2026-12-18",
    title: "The phone's top bar shows the new Theme colours from the first moment the app opens",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The phone's top bar shows the new Theme colours from the first moment the app opens",
    points: [

    ]
  },
  {
    id: "u535",
    date: "2026-12-18",
    title: "Lo-fi: the class you're in, today's date and your name now glow lavender instead of amber",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Lo-fi: the class you're in, today's date and your name now glow lavender instead of amber",
    points: [

    ]
  },
  {
    id: "u534",
    date: "2026-12-18",
    title: "Campus Sunset and Lo-fi in Dark: Settings, forms and the welcome screen now match their Theme (navy and plum instead of teal-grey)",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Campus Sunset and Lo-fi in Dark: Settings, forms and the welcome screen now match their Theme (navy and plum instead of teal-grey)",
    points: [

    ]
  },
  {
    id: "u533",
    date: "2026-12-18",
    title: "Fresher colours for three Themes: Campus Sunset is now blue and pink, Lo-fi is plum and lavender, and Old Campus has a warmer brick red",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Fresher colours for three Themes: Campus Sunset is now blue and pink, Lo-fi is plum and lavender, and Old Campus has a warmer brick red",
    points: [
      "Campus Sunset: Wada 314 (Deep Lyons Blue + Eosine Pink), so it no longer looks like a blue Highlighter.",
      "Lo-fi: Wada 307 (Cotinga Purple + Grayish Lavender). In Dark, buttons take a soft violet so lavender only marks \"now\".",
      "Old Campus: Wada 124 (Pale Burnt Lake + Olive Yellow), including the welcome screen button.",
      "Dark pages lean toward each Theme's own colour; Highlighter stays neutral.",
      "Ticks in sheets and focus rings on light pages use a deeper shade of each accent so they are easy to see (3:1). This also fixes Highlighter and Lo-fi, which were below that before.",
      "Settings swatches show the new colours."
    ]
  },
  {
    id: "u532",
    date: "2026-12-17",
    title: "Deadline import: \"hasn't been cancelled\" or \"isn't cancelled\" no longer unticks the earlier deadline",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Deadline import: \"hasn't been cancelled\" or \"isn't cancelled\" no longer unticks the earlier deadline",
    points: [

    ]
  },
  {
    id: "u531",
    date: "2026-12-17",
    title: "Deadline import: only the teacher's own matching cancellation calls off an earlier deadline, and bullet notes under one deadline stay one row",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Deadline import: only the teacher's own matching cancellation calls off an earlier deadline, and bullet notes under one deadline stay one row",
    points: [
      "A cancellation must come from the same sender, be about the same kind of deadline (a quiz is not a lab exam), and not be a question or \"not cancelled\".",
      "Same-day lists split only when each item names a different subject, or a \"Submissions:\" heading lists bare names.",
      "\"from 5 pm on 20 Dec to 8 pm on 22 Dec\" reads 22 Dec, 8 pm.",
      "Timetable review: the scan's doubt about a break is kept apart from class rows, so switching a doubtful class to Off and back still asks for a check."
    ]
  },
  {
    id: "u530",
    date: "2026-12-17",
    title: "Deadline import: a cancelled or re-timed deadline no longer stays ticked, and scan breaks the photo reader was unsure of ask for a check",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Deadline import: a cancelled or re-timed deadline no longer stays ticked, and scan breaks the photo reader was unsure of ask for a check",
    points: [
      "A later \"cancelled\" message unticks the earlier matching quiz or submission too.",
      "A new time on the same day ticks only the new time (\"Moved to 3:00 PM\").",
      "\"Check which deadline moved\" starts unticked.",
      "\"DBMS assignment extended\" with assignments 1 and 2 earlier marks both \"May have moved\".",
      "\"from 20 Dec at 5 pm to 22 Dec at 8 pm\" reads 8 pm; \"05:30\" stays morning.",
      "Numbered lists of submissions on the same day become separate rows.",
      "\"from Monday to Tuesday\", \"from 20.12 to 22.12\", \"preponed\" and a pasted \"(extended till …)\" line read correctly.",
      "Timetable review: a break the scan was unsure of shows Check instead of \"Nothing flagged\"."
    ]
  },
  {
    id: "u529",
    date: "2026-12-17",
    title: "Keep the right deadlines ticked when a teacher extends twice",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A second extension now also marks the first one as moved, so only the latest date starts ticked.",
    points: [
      "\"Kal ke liye\" is read as tomorrow again, a changed time is kept when you swap the day, and a \"DBMS\" extension no longer flags an unrelated Computer Networks deadline."
    ]
  },
  {
    id: "u528",
    date: "2026-12-17",
    title: "Match \"CN\" to \"Computer Networks\" when a deadline moves",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When a teacher moves a deadline using a short name and the first message used the full name, the app now uses your subjects to link them.",
    points: [
      "If it still cannot tell which deadline moved, the new message says \"Check which deadline moved\" and the ones it could mean start unticked."
    ]
  },
  {
    id: "u527",
    date: "2026-12-17",
    title: "Flag deadlines the app is not sure about instead of guessing silently",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "\"next Friday\", \"kal\" and \"parso\" can mean two days: the likelier one is shown with \"Check the day\" and a one-tap button for the other, and the row starts unticked.",
    points: [
      "\"Submit by 21.12\" is now read as 21 December. A moved deadline is only linked when the subject clearly matches, and the message that moved it is shown. When a message like \"Assignment extended to Monday\" names no subject and more than one deadline could be meant, each says \"May have moved\" and starts unticked."
    ]
  },
  {
    id: "u526",
    date: "2026-12-17",
    title: "Spot moved and cancelled deadlines when reading class messages",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When a later message moves a deadline, the old row now says \"Moved to\" the new day and starts unticked; a cancelled test or submission says \"Cancelled\" and starts unticked too.",
    points: [
      "\"EOD\" and \"by midnight\" mean 11:59 pm, polls are skipped, and a list of deadlines in one message gives one row each. More date styles are read (21-Dec-2026, 2026-12-21, Tues, Thurs, \"22 tarikh\", 23:59, \"till 6 today\"), and page, unit and section numbers are no longer mistaken for dates."
    ]
  },
  {
    id: "u525",
    date: "2026-12-17",
    title: "Read moved and multi-day deadlines from class messages correctly",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "\"Extended from 18 Dec to 22 Dec\" and \"postponed from 19/12 to 23/12\" now give the new date.",
    points: [
      "\"12-14 Jan\" exams are found and start on the 12th. \"On 15th Dec\" stays in December, \"due in 2 days\" is read, and the \"This message was edited\" note no longer ends up in task titles."
    ]
  },
  {
    id: "u524",
    date: "2026-12-17",
    title: "Timetable photo review shows an unreadable time as plain text",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "If a scan returned a time it could not read, the review put that text straight into the page.",
    points: [
      "It is now always shown as plain text."
    ]
  },
  {
    id: "u523",
    date: "2026-12-17",
    title: "Today suggests catch-up work and scan review flags joined subject names",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Free periods on Today suggest the nearest task you can do then, and tasks due today show their time.",
    points: [
      "Pasted submission messages can offer a shorter title only when the rest is just the deadline. Timetable photo review flags possibly joined subject names, including ones read on the phone, and \"Name looks right\" confirms the name without clearing other scan doubts."
    ]
  },
  {
    id: "u522",
    date: "2026-12-16",
    title: "A nearly full device can still choose a desk, and startup problems say what they are",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A nearly full device can still choose a desk, and startup problems say what they are",
    points: [

    ]
  },
  {
    id: "u521",
    date: "2026-12-16",
    title: "Choosing a desk is safe even if the device shuts down halfway",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "If the app is closed by a crash or power loss in the middle of choosing a desk, it comes back as it was and offers the choice again.",
    points: [
      "A failed choice now says \"Nothing changed. Try again.\", and a device too full to finish restoring says so instead of showing an app that does not respond."
    ]
  },
  {
    id: "u520",
    date: "2026-12-16",
    title: "Choosing your account's desk always keeps this device's desk for Undo",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Choosing your account's desk always keeps this device's desk for Undo",
    points: [

    ]
  },
  {
    id: "u519",
    date: "2026-12-16",
    title: "Undo right after choosing your account's desk works even while a send waits",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Undo right after choosing your account's desk works even while a send waits",
    points: [

    ]
  },
  {
    id: "u518",
    date: "2026-12-16",
    title: "A sync that waits for storage space now retries on its own",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A sync that waits for storage space now retries on its own",
    points: [

    ]
  },
  {
    id: "u517",
    date: "2026-12-16",
    title: "Choosing your account's desk still sends tasks only this device has",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Choosing your account's desk still sends tasks only this device has",
    points: [

    ]
  },
  {
    id: "u516",
    date: "2026-12-16",
    title: "Signing in on a new device and choosing a desk no longer gets stuck",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When a device signs in for the first time and its desk differs from your account's, choosing a desk also answers the sign-in question.",
    points: [
      "A safety copy of the device as it was is kept first, and tasks from both sides stay."
    ]
  },
  {
    id: "u515",
    date: "2026-12-16",
    title: "A failed desk choice can always be finished safely after a reload",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "If putting things back after a failed desk choice runs out of space, the earlier copy is kept in the recovery record and restored when the app next starts.",
    points: [
      "A desk choice also waits until you answer the first sign-in question."
    ]
  },
  {
    id: "u514",
    date: "2026-12-16",
    title: "Choosing a desk offers Undo only when it can undo, and shows merged tasks",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Undo after choosing a desk now appears only when there is an earlier desk to go back to, and a task or link the choice removed is offered back with the usual \"Undo last merge\" note.",
    points: [

    ]
  },
  {
    id: "u513",
    date: "2026-12-16",
    title: "A device that lost track of its last sync now gets the desk choice",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Within one semester, a device that could not save what it last agreed with your account no longer waits forever: it offers the desk choice, and taking your account's desk replaces its scans exactly instead of mixing them.",
    points: [

    ]
  },
  {
    id: "u512",
    date: "2026-12-16",
    title: "\"This device\" now always keeps this device's settings too",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Choosing this device's desk sends its settings even when the timetable and attendance on both sides already match, and a desk choice that fails on a nearly full device restores everything safely.",
    points: [

    ]
  },
  {
    id: "u511",
    date: "2026-12-16",
    title: "If choosing a desk fails part way, everything goes back as it was",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A desk choice that fails part way, for example because the device is full, now puts back your timetable, attendance, tasks and links exactly as they were, and offers the choice again.",
    points: [

    ]
  },
  {
    id: "u510",
    date: "2026-12-16",
    title: "A full device waits instead of sending an incomplete task list",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When a device cannot save an update because it is full, it now waits and sends nothing until there is room, so your account's tasks stay safe.",
    points: [
      "If choosing your account's desk fails for lack of space, nothing changes and the choice stays on screen to try again."
    ]
  },
  {
    id: "u509",
    date: "2026-12-16",
    title: "A device that runs out of space never overwrites your other devices' tasks",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When saving an update from your account fails because the device is full, it is no longer treated as synced: the next update tries again, and changes made meanwhile merge instead of replacing your account's tasks.",
    points: [
      "A deleted task or link can no longer come back because its delete note failed to save."
    ]
  },
  {
    id: "u508",
    date: "2026-12-16",
    title: "Switching desks on a full phone never loses or overwrites tasks",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "If your device runs out of space while choosing a desk, it no longer sends an incomplete task list over your account's, and a switch that fails puts your tasks and links back exactly as they were.",
    points: [

    ]
  },
  {
    id: "u507",
    date: "2026-12-16",
    title: "Choosing this device's desk keeps tasks your other devices added",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "\"This device\" now merges your account's tasks and links in before it sends, so a task added on your phone is not lost.",
    points: [
      "If your device runs out of space while switching, nothing it has not sent yet is dropped."
    ]
  },
  {
    id: "u506",
    date: "2026-12-16",
    title: "Choosing your account's desk keeps tasks and links added on either device",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When a device stuck on unsent changes takes your account's desk, tasks and links merge as they do for any update, and anything it never sent goes out once.",
    points: [
      "A change that reached your account just before a new semester began no longer leaves the device waiting forever."
    ]
  },
  {
    id: "u505",
    date: "2026-12-16",
    title: "A device stuck on \"Still syncing\" can now choose your account's desk",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A device that made changes on an old desk, after your phone started a new semester, could never send them, and \"Choose one desk\" kept saying \"Still syncing\".",
    points: [
      "It now asks you to choose, and either choice works: \"Your account\" keeps this device's desk (with those changes) in Past semesters, and \"This device\" sends it to your other devices. Taking your account's desk no longer writes anything to your account."
    ]
  },
  {
    id: "u504",
    date: "2026-12-16",
    title: "A laptop joining a new semester resets its attendance in two more cases",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When the sign-in question was open as the new semester arrived, or the laptop still had an old \"waiting to sync\" mark, it kept last term's scans or attendance after joining.",
    points: [
      "Both now reset to the new semester. A laptop's old timetable is not added to Past semesters when only the timetable changed; it stays in the backup taken when the account moved."
    ]
  },
  {
    id: "u503",
    date: "2026-12-16",
    title: "Clearer \"Choose one desk\" sheet and calmer message swipes",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The \"Choose one desk\" sheet now also names mark subjects only one side has, and a full phone says \"No space to switch. Nothing changed.\"",
    points: [
      "Swiping a message away uses the app's own speed and curve."
    ]
  },
  {
    id: "u502",
    date: "2026-12-16",
    title: "Earlier weeks: keyboard focus starts on Close, and on narrow tablets a message beside the sheet stays fully on screen",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Earlier weeks: keyboard focus starts on Close, and on narrow tablets a message beside the sheet stays fully on screen",
    points: [

    ]
  },
  {
    id: "u501",
    date: "2026-12-16",
    title: "Subject page: Earlier weeks shows each past week's count and names the classes you missed",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A quiet \"Earlier weeks\" link under a subject's This week strip opens a sheet: one line per past week (\"2 of 4\"), with only missed classes and waiting ODs named by day and time.",
    points: [
      "Labs are counted on their own. Weeks your ERP figures already include are left out, with one line saying so. It only reads your marks; nothing is saved or changed.",
      "A countdown or other message no longer covers an open sheet: on a phone it moves above it, on a laptop it sits beside the panel."
    ]
  },
  {
    id: "u500",
    date: "2026-12-16",
    title: "This week names the right weekday for a task due later in the week, even across a clock change",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "This week names the right weekday for a task due later in the week, even across a clock change",
    points: [

    ]
  },
  {
    id: "u499",
    date: "2026-12-16",
    title: "Only a new semester or a chosen desk resets scans on another device",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Old scans and mark subjects are now replaced only when a device takes another semester or a desk chosen on another device.",
    points: [
      "Within one semester they still combine as before, so nothing changes for students on the old sync. The \"Choose one desk\" sheet now names the first four subjects and \"and N more\" instead of listing every subject."
    ]
  },
  {
    id: "u498",
    date: "2026-12-16",
    title: "This week page: the next deadline or exam leads, and nothing repeats Today; Today's late line is quieter",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The Daily Briefing page is now This week: the next thing due or the exams first, then what's due, days to exams and the week's classes, in one column.",
    points: [
      "Overall attendance, subjects at risk and Late stay on Today. Today's Late line shows just the count and Look through."
    ]
  },
  {
    id: "u497",
    date: "2026-12-16",
    title: "Messages can be swiped away and keep their time under a finger or mouse",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Swipe a message left or right to close it, a failure too.",
    points: [
      "A short drag springs back. A message no longer stops its countdown when the mouse is over it or a finger rests on it; keyboard focus still holds it. A message shown while a sheet is opening no longer ends up over the sheet's main button."
    ]
  },
  {
    id: "u496",
    date: "2026-12-16",
    title: "A laptop stuck on last semester can now catch up with your phone",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When a device's desk is already in your account (every mark, scan and count it has is in the account's semester or the backup taken at the move), it now joins with no question, and a new semester started on another device resets its attendance, scans and mark subjects too.",
    points: [
      "When the two desks really differ, Today and Settings show one line: \"This device and your account have different desks. Choose one.\" It opens a sheet with both sides (subjects, marks, last mark, what only that side has). The one you pick is used on every device; the other goes to Past semesters, and Undo brings it back. Past semesters entries from another device get a \"Use this copy\" button. The dead-end \"Review required\" and \"Older device conflict\" messages are gone; an older app version writing marks now shows \"A device is on an old version. Open it and refresh.\" once.",
      "For the owner: cdSemesterDiff() in the console lists what differs, read-only."
    ]
  },
  {
    id: "u495",
    date: "2026-12-15",
    title: "Today's overall attendance line shows a whole number like Subjects and Briefing; on a laptop it shows once, as the exact ERP figure",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today's overall attendance line shows a whole number like Subjects and Briefing; on a laptop it shows once, as the exact ERP figure",
    points: [

    ]
  },
  {
    id: "u494",
    date: "2026-12-15",
    title: "The 7-days-to-exams note no longer covers the Present button on Today",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The 7-days-to-exams note no longer covers the Present button on Today",
    points: [

    ]
  },
  {
    id: "u493",
    date: "2026-12-15",
    title: "Past-semester copies on a stuck device are kept unless they are exact duplicates",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Past-semester copies on a stuck device are kept unless they are exact duplicates",
    points: [

    ]
  },
  {
    id: "u492",
    date: "2026-12-15",
    title: "A laptop or phone stuck before the last update now joins the new semester sync",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A laptop or phone stuck before the last update now joins the new semester sync",
    points: [

    ]
  },
  {
    id: "u491",
    date: "2026-12-15",
    title: "A change made while a device is joining the new semester sync is never overwritten",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A change made while a device is joining the new semester sync is never overwritten",
    points: [

    ]
  },
  {
    id: "u490",
    date: "2026-12-15",
    title: "A second phone or laptop now picks up the new semester sync instead of keeping its old timetable",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When one device had already moved to the new sync, another device that still had a timetable and marks refused the account's copy and kept its own.",
    points: [
      "It now joins when its records match the account's last old copy, and a device stuck from an earlier try is cleaned up on its next start. A device with different records is still never overwritten."
    ]
  },
  {
    id: "u489",
    date: "2026-12-15",
    title: "Undo after a new semester never brings a deleted task back, and catch-up sends kept marks",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Undo is refused once anything it would put back changed, including a task deleted since.",
    points: [
      "During the catch-up before the new sync, a phone that kept marks the account lacks now sends them, so the move can finish."
    ]
  },
  {
    id: "u488",
    date: "2026-12-15",
    title: "Removed old marks stay out of Settings if another phone brings them back",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Takes back the sign-in change from the last commit: it could drop marks whose earlier send never reached the account.",
    points: [
      "Instead, marks you removed stay hidden on that phone if another phone's older copy restores them. They never count either way."
    ]
  },
  {
    id: "u487",
    date: "2026-12-15",
    title: "Marks removed on one phone stay removed when another phone signs back in",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A phone that keeps its own attendance on sign-in, because it holds a mark the account never got, now also drops the marks your other phone deleted since the last sync, unless they were changed on this phone.",
    points: [

    ]
  },
  {
    id: "u486",
    date: "2026-12-15",
    title: "Safer sign-in after switching accounts, and Undo no longer erases newer marks",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A change waiting for one account is no longer sent into it when the phone last synced with a different account.",
    points: [
      "Undo after starting a new semester is refused once something changed since, so a mark made meanwhile is never wiped. Removing the only old marks on a desk also removes them from the account."
    ]
  },
  {
    id: "u485",
    date: "2026-12-15",
    title: "Old marks in Settings fold to one line, and can be removed or hidden",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The list of marks that match no subject now sits behind one line, \"3 old marks aren't counted · Review\".",
    points: [
      "Inside, \"Remove all\" deletes them for good (they never counted, so no percentage changes) with Undo, and \"Hide from Settings\" takes the line away on this device until a new one appears."
    ]
  },
  {
    id: "u484",
    date: "2026-12-15",
    title: "Marks made while signed out are no longer replaced when you sign back in",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A change made while signed out now waits for the account this phone last synced with, so signing back in keeps it and sends it, instead of taking the account's older copy.",
    points: [

    ]
  },
  {
    id: "u483",
    date: "2026-12-15",
    title: "A phone that differs from your account no longer stops syncing when the new semester sync is switched on",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Before moving, the phone now does one normal sync round: it takes the account's newer changes, sends its own (also marks made while signed out), and moves once both match.",
    points: [
      "If it still can't move, it keeps syncing the old way and tries again next time, with no question."
    ]
  },
  {
    id: "u482",
    date: "2026-12-15",
    title: "Undo after starting a new semester, and move last semester's marks from Settings",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Undo after starting a new semester, and move last semester's marks from Settings",
    points: [
      "\"New semester started\" now has Undo, so a wrong pick can be taken back.",
      "Settings: under old marks that need a subject, \"From last semester?\" moves marks and ERP scans from before the day this semester started into Past semesters. Manual adjustments stay. Undo puts them back.",
      "A backup restored onto an empty phone now simply becomes the desk.",
      "Only where the new semester flow is switched on."
    ]
  },
  {
    id: "u481",
    date: "2026-12-15",
    title: "Keep the semester question off for phones that never signed in, for now",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Only accounts switched on from the console get the question in this step, so every first use can be turned off without a new version.",
    points: [
      "Phones that never signed in get it in a later update, after a day of testing on a real account."
    ]
  },
  {
    id: "u480",
    date: "2026-12-14",
    title: "Update three browser checks for the semester question",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A fresh test page is a phone that never signed in, so it now asks \"What are you saving?\" before replacing a timetable with marks, and a restored backup first lands in Past semesters.",
    points: [
      "The checks pick \"Changes for this semester\" and \"Restore entire desk\" where those now show."
    ]
  },
  {
    id: "u479",
    date: "2026-12-14",
    title: "Turn the new semester question on for everyone",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Phones that never signed in now get the \"What are you saving?\" question when a new timetable is saved over old marks, so last semester's marks move to Past semesters instead of cluttering Settings.",
    points: [
      "Accounts get it through one console switch for everyone (semesterSwitch/all); an account's own switch still wins, and turning it off sends phones back to the old sync with every mark.",
      "The app reads both switches at once, so starting up waits for one round trip."
    ]
  },
  {
    id: "u478",
    date: "2026-12-14",
    title: "Today's way back card uses the same text sizes as the rest of Today",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today's way back card uses the same text sizes as the rest of Today",
    points: [

    ]
  },
  {
    id: "u477",
    date: "2026-12-14",
    title: "Today shows the classes that get you back to 75%, with dates, in place of the ring",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When a lecture is under 75%, the class card on Today now lists your next classes for that subject and the day you are back above 75% if you go to them.",
    points: [
      "Tap it to see your next 10 classes, the percent after each one, and what skipping any of them would cost. Nothing you try there is saved."
    ]
  },
  {
    id: "u476",
    date: "2026-12-14",
    title: "Card reader: split names glued to \"and\"; kits can set their own floors",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "OCR glued \"Digital Electronicsand\" next to the % pill on real JUNO screenshots.",
    points: [
      "The kit test now reads an optional floors.json from the kit, so a kit with real answers fails on a regression instead of passing at 0%."
    ]
  },
  {
    id: "u475",
    date: "2026-12-14",
    title: "Every open phone now shows the update-your-other-phone notice, not just the first one",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Every open phone now shows the update-your-other-phone notice, not just the first one",
    points: [

    ]
  },
  {
    id: "u474",
    date: "2026-12-14",
    title: "Card reader: a class total read as \"l9\" still counts",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Card reader: a class total read as \"l9\" still counts",
    points: [

    ]
  },
  {
    id: "u473",
    date: "2026-12-14",
    title: "Card reader: read JUNO cards from real phone OCR",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Tesseract on real screenshots drops the \"P: 18\" chip and reads only \"A: l 19 classes\", swaps O and 0 in course codes, and leaves stray lines from the card icons.",
    points: [
      "Present now comes from the class total when P is missing, l/I/| read as 1, and 11-character JUNO codes get each character put back in its letter or digit slot."
    ]
  },
  {
    id: "u472",
    date: "2026-12-14",
    title: "Kit test: --dump-ocr shows what Tesseract read from each image",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Kit test: --dump-ocr shows what Tesseract read from each image",
    points: [

    ]
  },
  {
    id: "u471",
    date: "2026-12-14",
    title: "Tell students to update their other phone when an older app version there makes marks",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Marks made by an older version are left where they are and never copied into the new sync.",
    points: [
      "Tasks and links from it still arrive as before."
    ]
  },
  {
    id: "u470",
    date: "2026-12-14",
    title: "Let students choose which device's timetable or settings to keep when both changed",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When the timetable, group, counts or another setting changed differently on two devices while offline, Today now says so and a sheet offers this device's version or the other device's.",
    points: [
      "Only the parts changed on both follow the choice; every other change from both devices is kept."
    ]
  },
  {
    id: "u469",
    date: "2026-12-14",
    title: "Let each account's new sync be switched on and off safely, keeping every mark",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The new semester sync stays off unless this account is switched on.",
    points: [
      "Switching it off hands the newest desk back to the old record once, or asks which copy to keep when a phone still has unsent marks. Undo keeps a phone on the old sync. The first backup of the old record can be made once and never changed."
    ]
  },
  {
    id: "u468",
    date: "2026-12-14",
    title: "Attendance scan reads JUNO's new course cards",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "JUNO's app now shows each course as a card instead of a table.",
    points: [
      "Scanned on the phone, every course came out named \"classes\" and the \"attend the next N classes\" line turned into a fake course. The scan now reads each card's name, code and counts, and skips a card cut off at the top of the screenshot."
    ]
  },
  {
    id: "u467",
    date: "2026-12-14",
    title: "Stop retrying sync when the desk is too big for the cloud, and send again once it fits",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Stop retrying sync when the desk is too big for the cloud, and send again once it fits",
    points: [

    ]
  },
  {
    id: "u466",
    date: "2026-12-14",
    title: "Let students pick the right answer when two devices mark the same class differently",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When the same class was marked differently on two devices while offline, Today now shows it as \"Two answers\" and the class sheet lets the student keep one of them, or a different answer.",
    points: [
      "The pick then syncs like any other combined change. Only on the local test setup for now; nothing changes for students yet."
    ]
  },
  {
    id: "u465",
    date: "2026-12-14",
    title: "Combine two devices' offline attendance when they marked different classes",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Each device keeps the copy it last agreed with the server on and does a three-way merge per class and date.",
    points: [
      "The same class changed differently on both, or a timetable or group changed on both, still stays on the device for review. Emulator transport only."
    ]
  },
  {
    id: "u464",
    date: "2026-12-14",
    title: "Keep the semester path dormant in the live app so a restored backup never stops account sync",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "semesterLocal() is now true only in the local demo.",
    points: [
      "Outside it a backup restores in place exactly as before this PR, and any past semesters it carries stay on the device. ordinary-startup.mjs covers this and runs in npm test."
    ]
  },
  {
    id: "u463",
    date: "2026-12-14",
    title: "Second device joins the semester after a simultaneous first sync, and a device whose save already landed stops showing a false conflict",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The device that loses a simultaneous first migration now drops its staged import (it never landed) and receives the winner's semester.",
    points: [
      "The active document keeps the last 64 accepted tokens in 'landed', so a device whose acknowledgment was lost sees its write already arrived and takes the newer copy instead of staying pending. Emulator-only path; live app unchanged."
    ]
  },
  {
    id: "u462",
    date: "2026-12-14",
    title: "Document draft PR #636 verification, reproduction and remaining release gates for Claude Code",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Document draft PR #636 verification, reproduction and remaining release gates for Claude Code",
    points: [

    ]
  },
  {
    id: "u461",
    date: "2026-12-14",
    title: "Checkpoint semester rollover, recoverable migration and emulator-only compatibility tests",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Checkpoint semester rollover, recoverable migration and emulator-only compatibility tests",
    points: [

    ]
  },
  {
    id: "u460",
    date: "2026-12-13",
    title: "Keep flash-lite-latest as main, add Gemini 3.5 Flash-Lite as first fallback",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Full-pipeline kit run with 3.5 first passed 3/4, the live chain passed 4/4, so accuracy is a wash and the live main model stays.",
    points: [
      "3.5 adds its own free reads as the first fallback. The kit now counts a full subject name from the sample's legend (e.g. Engineering Chemistry D1) as that subject's code, and the test kit README no longer lists Mistral as free."
    ]
  },
  {
    id: "u459",
    date: "2026-12-13",
    title: "Take Mistral out: its API is no longer free",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A new free Mistral account's key answers every chat and OCR call with 'You need a subscription to access this API' (seen on the owner's kit run, 2026-12-13).",
    points: [
      "The PR keeps Gemini 3.5 Flash-Lite as the main model, the 'served by' and 'why' kit lines, and the local-proxy kit fix."
    ]
  },
  {
    id: "u458",
    date: "2026-12-13",
    title: "Kit: reach a local wrangler dev proxy through the page's own address",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Chromium's Local Network Access blocks the kit page (served as the real site) from calling http://localhost, so every Mistral call failed with 'Failed to fetch'.",
    points: [
      "Local proxy calls now go same-origin to /__localproxy and are forwarded from Node. The why: line skips legs turned off by --provider so it shows the real error."
    ]
  },
  {
    id: "u457",
    date: "2026-12-13",
    title: "Add a script that scores Gemini 3.5 and Mistral on the owner's PC",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "score-scanners.ps1 runs the full kit on the live proxy, then asks for a Mistral key (hidden input, saved only to ai-proxy/.dev.vars), starts wrangler dev and scores both Mistral legs into scanner-scores.txt.",
    points: [

    ]
  },
  {
    id: "u456",
    date: "2026-12-13",
    title: "Make Gemini 3.5 Flash-Lite the main scan model",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Kit with Gemini alone on 2026-12-13: 3.5 passed 4/4 (sample-03 85%), flash-lite-latest passed 3/4 (sample-03 73%, failed).",
    points: [
      "Same speed or faster. flash-lite-latest becomes the first fallback."
    ]
  },
  {
    id: "u455",
    date: "2026-12-13",
    title: "Add Mistral and Gemini 3.5 Flash-Lite as scoreable scan options (off the live path)",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "Mistral vision and Mistral OCR legs route through the AI proxy (new /v1/mistral and /v1/mistral-ocr, allow-listed by MISTRAL_MODELS) and stay out of the scan rotation until MISTRAL_IN_ROTATION is turned on.",
    points: [
      "Gemini 3.5 Flash-Lite leads the fallback list; the kit now prints which model actually served a Gemini alias and why an AI leg failed."
    ]
  },
  {
    id: "u454",
    date: "2026-12-13",
    title: "Timetable photos: read again any class the AI skipped, and straighten tilted grids first",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "After the AI reads a timetable photo, the app now looks for boxes that have writing in them but got no class from the AI.",
    points: [
      "Those boxes are cut out of the photo and read again together in one small extra AI call, which only happens when something was skipped. The table lines are also straightened before they are measured, so photos tilted a couple of degrees either way get their long classes fixed too."
    ]
  },
  {
    id: "u453",
    date: "2026-12-12",
    title: "Let the printed table lines set how long each class runs on a photo",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The AI often read a lab or elective that spans several hours as only its first hour.",
    points: [
      "After the AI reads a photo, the app now finds the ruled boxes in the picture and stretches each class to the full box it was written in. It only ever lengthens a class, and if the table's lines don't line up clearly it leaves the AI's reading untouched."
    ]
  },
  {
    id: "u452",
    date: "2026-12-12",
    title: "Fix classes that cover several hours on a timetable photo being read as one hour",
    category: "Fix",
    tag: "Fix",
    tagColor: "var(--red)",
    summary: "The AI now also writes, for every day, what covers each hour column.",
    points: [
      "When the same cell shows up under several columns in a row, the app stretches that class over all of them, and joins a lab block it read as two separate hours. It never adds a class the AI didn't read."
    ]
  },
  {
    id: "u451",
    date: "2026-12-12",
    title: "Help the AI read tilted timetable photos: follow the grid lines, list every batch in a lab cell, and give long cells their full span",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Also lets the test kit accept the full subject names from the legend on sample-07, so a correct name is no longer scored as a miss.",
    points: [

    ]
  },
  {
    id: "u450",
    date: "2026-12-12",
    title: "Take Gemma 4 31B back out of the photo reading list: it took over 45 seconds and never answered",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Take Gemma 4 31B back out of the photo reading list: it took over 45 seconds and never answered",
    points: [

    ]
  },
  {
    id: "u449",
    date: "2026-12-12",
    title: "Keep timetable photo scans working after the flash allowance runs out",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Each Gemini flash model allows about 20 free requests a day, shared by every student through the one proxy key, so scans dropped to weaker readers after a few dozen a day.",
    points: [
      "Gemma 4 (free on the Gemini API, much larger daily allowance, reads images) now comes right after the two flash-lite models. Gemma requests leave out JSON mode, which Gemma rejects, and thought parts are skipped when reading the answer.",
      "The photo sent to the AI is capped at 1600px on its long side (the on-device reader keeps 2000px), which cuts image tokens for camera photos and leaves WhatsApp photos unchanged.",
      "Adds the Dec 2026 SY-AIDS phone photo (sample-07) to the timetable test kit, with three batches per lab cell."
    ]
  },
  {
    id: "u448",
    date: "2026-12-12",
    title: "Calmer motion: every animation uses the same few speeds, and hints stop moving after a few turns",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Calmer motion: every animation uses the same few speeds, and hints stop moving after a few turns",
    points: [
      "One set of motion speeds (fast, normal, slow) and one easing curve, written into the polish rules",
      "Buttons and chips animate only what changes on a tap, so older phones stay smooth",
      "The \"Slide me sideways\" hint, the holiday picture and the onboarding arrow move a few times, then rest",
      "Two unused \"now\" pulses removed",
      "The style check now blocks \"transition: all\" and new loose animation speeds"
    ]
  },
  {
    id: "u447",
    date: "2026-12-12",
    title: "Fix small spelling slips when a timetable is read on the phone",
    category: "Fix",
    tag: "Fix",
    tagColor: "var(--red)",
    summary: "Fix small spelling slips when a timetable is read on the phone",
    points: [

    ]
  },
  {
    id: "u446",
    date: "2026-12-12",
    title: "Read on this phone now reads MDM correctly",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Read on this phone now reads MDM correctly",
    points: [

    ]
  },
  {
    id: "u445",
    date: "2026-12-12",
    title: "Keep subject numbers, and only take subject names from the list under the timetable",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep subject numbers, and only take subject names from the list under the timetable",
    points: [

    ]
  },
  {
    id: "u444",
    date: "2026-12-12",
    title: "Stop reading the table as soon as the scan is cancelled",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Stop reading the table as soon as the scan is cancelled",
    points: [

    ]
  },
  {
    id: "u443",
    date: "2026-12-12",
    title: "Read on this phone now handles timetables drawn as a table with lines",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Read on this phone now handles timetables drawn as a table with lines",
    points: [

    ]
  },
  {
    id: "u442",
    date: "2026-12-11",
    title: "A timetable scan no longer adds a break inside a class, and saving a scan over your timetable first shows what changes",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A timetable scan no longer adds a break inside a class, and saving a scan over your timetable first shows what changes",
    points: [

    ]
  },
  {
    id: "u441",
    date: "2026-12-11",
    title: "Marking a lab shows the lab's own attendance, not the lecture's, and Today says how many classes bring your count to 75%",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Marking a lab shows the lab's own attendance, not the lecture's, and Today says how many classes bring your count to 75%",
    points: [

    ]
  },
  {
    id: "u440",
    date: "2026-12-11",
    title: "Deadlines pasted from a message keep their PM time: \"at 5:00 PM\" no longer saves as 5:00 AM, and a task can have an optional due time you can change or clear",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Deadlines pasted from a message keep their PM time: \"at 5:00 PM\" no longer saves as 5:00 AM, and a task can have an optional due time you can change or clear",
    points: [

    ]
  },
  {
    id: "u439",
    date: "2026-12-11",
    title: "Reminders keep the Clarity Desk C in the phone's top bar: the app now always keeps a saved copy of that small icon, and fetches it again if the copy went missing",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Reminders keep the Clarity Desk C in the phone's top bar: the app now always keeps a saved copy of that small icon, and fetches it again if the copy went missing",
    points: [

    ]
  },
  {
    id: "u438",
    date: "2026-12-10",
    title: "ERP figures saved on one phone are no longer replaced by older figures from another phone",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When your phones sync, each subject's ERP figures now keep whichever were saved last, and a subject you cleared stays cleared.",
    points: [
      "Before, the whole set of figures from the phone that synced last replaced the others."
    ]
  },
  {
    id: "u437",
    date: "2026-12-10",
    title: "Saving ERP figures for a lab no longer clears the +1 taps on its theory class, and you can undo a save",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Taps are cleared only when the attendance numbers count them for the subject whose figures were saved, so a theory and its lab (or two subjects) that share a course code keep their own taps.",
    points: [
      "The toast after an ERP scan or Portal counts save now has Undo, which puts back the figures it replaced and the taps it cleared."
    ]
  },
  {
    id: "u436",
    date: "2026-12-10",
    title: "Typed Portal counts no longer count your +1 taps twice or lose your semester total",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "ERP figures are now saved in one place (planErpFigures / saveErpFigures / clearErpFigures in app.js).",
    points: [
      "The ERP scan, Portal counts and Clear go through it. Portal counts now clear the +1 / Missed taps the typed counts already include, and keep the planned Total Sessions when that box is left blank, as a scan does. Typed counts still save without the \"looks older\" step."
    ]
  },
  {
    id: "u435",
    date: "2026-12-10",
    title: "Ask Desk's \"attend N more\" now counts Not Entered classes, so it matches Subjects and your ERP",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Attendance guidance (safe skips, classes to attend, \"Can I skip this?\") now comes from getSubjectAttendance / getOverallAttendance, worked out once on the ERP numbers.",
    points: [
      "Today, Briefing, Ask Desk and the skip sheet read it instead of adding up the counts again. Ask Desk's at-risk list had left out Not Entered and waiting OD classes and used the overall target instead of the subject's own."
    ]
  },
  {
    id: "u434",
    date: "2026-12-10",
    title: "Settings on a small phone: jumping to a section keeps the tabs around it in view",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "At 320 px, tapping Data slid the section tabs to their very end, so Look sat on a hard left edge and nothing showed that Profile and Classes were still there.",
    points: [
      "The tab you jump to now sits in the middle, and the edge with hidden tabs fades so it reads as \"more this way\".",
      "Part of #578."
    ]
  },
  {
    id: "u433",
    date: "2026-12-10",
    title: "Send your timetable to your class with one link, so only one person has to scan it",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "One student scans the class timetable, taps \"Send to your class\" and shares the link in the class group.",
    points: [
      "Classmates open it and get the same check-before- saving screen as a scan, without scanning. The link holds only the classes (no attendance, no name), and it says when a classmate's lab group isn't in it. A link can also be pasted into \"Paste a message or circular\"."
    ]
  },
  {
    id: "u432",
    date: "2026-12-10",
    title: "Photo scans wait a few seconds and try the best reader again when many students scan at once",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When Gemini says it is busy for the next few seconds (its per-minute limit), the scan now waits the time Google asks for (up to 20 s) and asks the same model once more, instead of moving on to a backup reader that reads timetables and attendance less well.",
    points: [
      "Daily limits are not retried."
    ]
  },
  {
    id: "u431",
    date: "2026-12-10",
    title: "Measure how fast the app loads on real phones (can be turned off with Share anonymous usage counts)",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Measure how fast the app loads on real phones (can be turned off with Share anonymous usage counts)",
    points: [

    ]
  },
  {
    id: "u430",
    date: "2026-12-09",
    title: "Changes made right after a page is drawn now always show",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A tick, a mark or a delete made within 50 ms of the page being drawn could be skipped, leaving the old screen up (for example \"2 Late\" after ticking a task).",
    points: [
      "That draw now runs as the 50 ms ends instead."
    ]
  },
  {
    id: "u429",
    date: "2026-12-09",
    title: "Tapping a subject right after Subjects opens now opens that subject",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The page skipped a second draw within 50 ms to avoid double taps, but it treated the Subjects list and one subject's page as the same thing, so a quick tap left the list on screen.",
    points: [
      "Fixes the flaky Subject Hub ring test (#603)."
    ]
  },
  {
    id: "u428",
    date: "2026-12-09",
    title: "Signed-in phones no longer sometimes open signed out with sync off",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When the app started while the sign-in code was still downloading, it gave up on sign-in for that visit (firebase.auth is not a function) and only tried again after going offline and back online.",
    points: [
      "It now waits for the whole download."
    ]
  },
  {
    id: "u427",
    date: "2026-12-09",
    title: "Tapping Refresh on \"New version ready\" now always switches to the new version",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Chrome could leave a downloaded update waiting if the page was reloading while it installed, and Refresh only reloaded the page, so it changed nothing until the app was fully closed.",
    points: [
      "Refresh and every app start now ask a waiting version to take over (sw.js answers a 'skip-waiting' message). First visits are untouched. The update test no longer fails when a reload is cut short, and two new tests hold a version waiting and check that Refresh and the next start both bring it in (#598)."
    ]
  },
  {
    id: "u426",
    date: "2026-12-08",
    title: "Messages that pop up as a sheet opens no longer cover its title, and the old-timetable list fits small phones without a second scroll",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Messages that pop up as a sheet opens no longer cover its title, and the old-timetable list fits small phones without a second scroll",
    points: [

    ]
  },
  {
    id: "u425",
    date: "2026-12-08",
    title: "The \"From your old timetable\" list no longer squashes subjects on top of each other after you clear or change your timetable",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The \"From your old timetable\" list no longer squashes subjects on top of each other after you clear or change your timetable",
    points: [

    ]
  },
  {
    id: "u424",
    date: "2026-12-08",
    title: "The evening lamp stays under sheets and pop-ups so their colours stay true, and red and green labels keep their contrast under it",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The evening lamp stays under sheets and pop-ups so their colours stay true, and red and green labels keep their contrast under it",
    points: [

    ]
  },
  {
    id: "u423",
    date: "2026-12-08",
    title: "In the evening, Today is lit like a desk under a lamp across the whole screen, not just behind the heading",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "In the evening, Today is lit like a desk under a lamp across the whole screen, not just behind the heading",
    points: [

    ]
  },
  {
    id: "u422",
    date: "2026-12-07",
    title: "A calmer, friendlier first screen, and a short tour of Today",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A calmer, friendlier first screen, and a short tour of Today",
    points: [
      "The welcome opens with the Clarity Desk logo drawing itself, today's day and time, and \"What's due next?\". Type a deadline and it shows the day it found before you review it.",
      "\"Look around first\" now walks you through Today, and \"Log in\" sits at the top. Timetable has its own row, and the rest is under \"More setup options\".",
      "On Today, the add field shows the day your task will be saved for while you type, and evenings get a soft warm corner.",
      "Clearer examples (\"Assignment due Friday\") and wording that fits Indian colleges."
    ]
  },
  {
    id: "u421",
    date: "2026-12-06",
    title: "Portal counts: typing counts for one of two subjects with the same code no longer overwrites the other",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When a class was replaced by a new course with the same code, Portal counts couldn't tell the two subjects apart: saving one overwrote the other's figures and Clear removed them.",
    points: [
      "Each subject now keeps its own, and the subject page opens Portal counts on that subject."
    ]
  },
  {
    id: "u420",
    date: "2026-12-06",
    title: "Attendance scans: an unclear photo read on your phone asks you to retake instead of offering Save",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When reading on your phone couldn't make out any subject or count, the review still looked routine and offered to save.",
    points: [
      "Now it says the photo didn't read clearly and offers Retake, Read this photo online (just this photo; your setting stays) or Enter manually. The save button now reads \"Save counts\"."
    ]
  },
  {
    id: "u419",
    date: "2026-12-06",
    title: "The install card no longer covers the More menu or an open window",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The \"Install Clarity Desk\" card sat on top of the More menu, so tapping Settings hit the card instead.",
    points: [
      "Now it steps aside while More or a window is open and comes back when it closes; once you tap \"Not now\" it stays away."
    ]
  },
  {
    id: "u418",
    date: "2026-12-06",
    title: "Attendance scans: a course code two subjects share no longer puts counts on the wrong one",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When a class was replaced by a new course with the same code, a scanned ERP row went to whichever subject came first.",
    points: [
      "Now the exact name decides; if it can't, the row asks you to pick a subject before saving, and each subject keeps its own saved figures."
    ]
  },
  {
    id: "u417",
    date: "2026-12-06",
    title: "On the narrowest phones (320 px) the bottom bar's tabs fit too, and a too-wide label now shortens instead of pushing a tab out",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "On the narrowest phones (320 px) the bottom bar's tabs fit too, and a too-wide label now shortens instead of pushing a tab out",
    points: [

    ]
  },
  {
    id: "u416",
    date: "2026-12-06",
    title: "On narrower phones (360-389 px) the bottom bar's tabs stay inside the bar when Timetable is open",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The open tab shows its label and Timetable is the longest, so with the wider spacing the five tabs needed ~335 px in a 314 px bar: More stuck out past the bar (359 px on a Mac, 365 px on Linux, past a 360 px screen).",
    points: [
      "The tighter spacing already used below 360 px now applies up to 389 px. New test: every tab stays inside the bar at 320/360/375/412 px with each tab open. mobile-layout.spec.ts now runs in test:sync-flows. Fixes #573."
    ]
  },
  {
    id: "u415",
    date: "2026-12-06",
    title: "The one-time 'what changed' sheet names Not Entered as the reason when that is what moved a subject",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The one-time 'what changed' sheet names Not Entered as the reason when that is what moved a subject",
    points: [

    ]
  },
  {
    id: "u414",
    date: "2026-12-06",
    title: "Classes marked Not Entered now count until your teacher marks them, so each subject's % matches the ERP",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The ERP's Total Count is Present + Absent + Not Entered, and its % is Present / Total Count (real ERP: 19 P, 5 A, 1 NE = 19/25 = 76.00).",
    points: [
      "The app left Not Entered out and showed 79.17. Fixed in the subject and overall maths, the scan review row, and the Portal counts form. Tests: the v167 rule (6/7) corrected to 6/8; the real-ERP rows stored Absent as Total - Present (6), corrected to the ERP's 5; older-scans, figures-up-to, class-ids and one-attendance-maths now run in CI (test:sync-flows). Owner decision 6 Dec 2026, #559."
    ]
  },
  {
    id: "u413",
    date: "2026-12-06",
    title: "Google sign-in works again on phones that were signed out",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Since v323 the security policy also covered the service worker, and its list of allowed fetch hosts left out where the sign-in library comes from, so a signed-out phone could not start sign-in.",
    points: [
      "connect-src now lists www.gstatic.com, apis.google.com and static.cloudflareinsights.com, which script-src already allowed. New test: a signed-out phone with the worker in charge opens the Google sign-in window."
    ]
  },
  {
    id: "u412",
    date: "2026-12-06",
    title: "A subject you delete stays deleted on your other devices",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Deleting a subject (or tidying away old ones) now reaches your other signed-in devices too, so it no longer comes back there as \"At risk\" and lowers your overall attendance.",
    points: [

    ]
  },
  {
    id: "u411",
    date: "2026-12-06",
    title: "Tidying duplicate subjects keeps the classes you already marked in the right subject",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When \"Declutter my desk\" merges a short-named copy of a subject (like \"Disc Math\") into the real one, the classes you had already marked now count in that subject instead of on a leftover card.",
    points: [
      "Bringing back the earlier setup puts them back as they were."
    ]
  },
  {
    id: "u410",
    date: "2026-12-06",
    title: "Timetable scan review fits every screen: no sideways scrolling, no cut-off times or names",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "On a laptop the review table scrolled sideways at every width and cut off the day, times, subject and faculty.",
    points: [
      "From 1280 px the sheet now widens and each column is sized to fit its content, with the subject taking the rest. Below 1280 px (tablets, small or zoomed laptops) it uses the same day-by-day list as phones. What gets read and saved is unchanged."
    ]
  },
  {
    id: "u409",
    date: "2026-12-06",
    title: "Check a scanned timetable on a phone: classes grouped by day, tap one to fix it",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "On a phone the scan review was a wide table you had to scroll sideways.",
    points: [
      "Now each day lists its classes in two short lines (time, name, Ready or Check); tap a class to edit it with full-size fields. Rows that need a check open by themselves, and Cancel / Confirm stay in view above the keyboard. Laptops keep the table. What gets read and saved is unchanged.",
      "Also adds a scan-review screen and --phones to ui:shots.",
      "Closes #539"
    ]
  },
  {
    id: "u408",
    date: "2026-12-06",
    title: "An older ERP screenshot no longer overwrites newer numbers: subjects that look older are shown side by side with what you saved, and you choose",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "An older ERP screenshot no longer overwrites newer numbers: subjects that look older are shown side by side with what you saved, and you choose",
    points: [

    ]
  },
  {
    id: "u407",
    date: "2026-12-06",
    title: "Every phone now works out attendance the way your college ERP does; a phone still on the old numbers shows what changed, once",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Closes #558",
    points: [

    ]
  },
  {
    id: "u406",
    date: "2026-12-05",
    title: "Counts typed in the morning no longer hide the classes you mark later that day",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Counts typed in the morning no longer hide the classes you mark later that day",
    points: [

    ]
  },
  {
    id: "u405",
    date: "2026-12-05",
    title: "Each ERP scan and Portal counts now say which day their numbers go up to, so classes you mark after that day add on top instead of disappearing",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Closes #536",
    points: [

    ]
  },
  {
    id: "u404",
    date: "2026-12-05",
    title: "Signing in with Google on a phone keeps working under the new security policy",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Signing in with Google on a phone keeps working under the new security policy",
    points: [

    ]
  },
  {
    id: "u403",
    date: "2026-12-05",
    title: "After you replace a class, the old subject keeps the classes you marked for it, and the new subject starts at nothing",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Each mark now also remembers which subject it was for, so Subjects, the Subject Hub and the Weekly Review count it for that subject even after the timetable changes.",
    points: [
      "Marks you made before count exactly as they did."
    ]
  },
  {
    id: "u402",
    date: "2026-12-05",
    title: "A class that replaces another in the same time slot starts unmarked, and two classes at the same time keep their own marks",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Each class you add gets its own id, kept when you edit it, so a mark stays with that class.",
    points: [
      "Marks you made before stay exactly as they were. Re-scanning an unchanged timetable keeps today's marks."
    ]
  },
  {
    id: "u401",
    date: "2026-12-05",
    title: "Timetable and syllabus photos follow your photo choice: read on this phone sends nothing online, and you still get a preview to check",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Your first timetable or syllabus photo asks how it should be read (same choice as the attendance photo, kept on this device).",
    points: [
      "Read on this phone never sends the photo or the text read from it; syllabus photos are now read on the phone too. A PDF syllabus needs Read online."
    ]
  },
  {
    id: "u400",
    date: "2026-12-05",
    title: "A class that ends before it starts can no longer be saved, and the timetable save message counts classes, not breaks",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Add class, Edit class and the timetable scan preview show an inline error for an end time at or before the start time.",
    points: [
      "The scan preview and its save message say \"4 classes and 2 breaks\" instead of counting breaks as classes, and no longer claim \"All rows read clearly\". Log files are kept out of the published site."
    ]
  },
  {
    id: "u399",
    date: "2026-12-05",
    title: "Before your first attendance photo scan, you choose how it is read: on this phone (nothing is sent), online (more accurate, the photo is sent), or type the numbers yourself",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The choice is remembered on this device and can be changed in Settings → About → Privacy.",
    points: [
      "Offline, an online choice reads the photo on the phone and says so."
    ]
  },
  {
    id: "u398",
    date: "2026-12-05",
    title: "The attendance photo picker now says your photo is sent online to read the numbers, and asks for a screenshot instead of a PDF",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The attendance photo picker now says your photo is sent online to read the numbers, and asks for a screenshot instead of a PDF",
    points: [

    ]
  },
  {
    id: "u397",
    date: "2026-12-05",
    title: "The site's security policy is now switched on: the browser refuses scripts and styles from unknown sites and framing by other sites",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Closes #498",
    points: [

    ]
  },
  {
    id: "u396",
    date: "2026-12-05",
    title: "On a laptop the save badge says \"this computer\" from the start",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "On a laptop the save badge says \"this computer\" from the start",
    points: [

    ]
  },
  {
    id: "u395",
    date: "2026-12-05",
    title: "Laptop: Daily Briefing in the sidebar, and the app says \"this computer\" instead of \"this phone\"",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Laptop: Daily Briefing in the sidebar, and the app says \"this computer\" instead of \"this phone\"",
    points: [

    ]
  },
  {
    id: "u394",
    date: "2026-12-05",
    title: "Ticking a task that is more than two weeks late no longer deletes it at once, so Undo works",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Done tasks are tidied away 14 days after the day you marked them done, not 14 days after their due date.",
    points: [
      "Before, marking an old Late task done removed it straight away, Undo said it was removed, and the Weekly Review could not count it."
    ]
  },
  {
    id: "u393",
    date: "2026-12-05",
    title: "Settings tabs fade at the edge on phones, and the 75% marker on a subject ring shows only while you are below it",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "On a phone the Settings tabs scroll sideways; the tab cut off at the edge now fades out instead of looking clipped, and the last tab still shows in full when you scroll to the end.",
    points: [
      "In a subject's page, the small marker for your attendance line was easy to mistake for a scratch on a full ring, so it now shows only while you are below your line."
    ]
  },
  {
    id: "u392",
    date: "2026-12-05",
    title: "Typing \"CN quiz tomorrow\" in Tasks now fills the title as \"CN quiz\"",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The date you type still goes into Due Date, and the form still opens so you can check it before saving.",
    points: [
      "Words like \"tomorrow\", \"on 13 Nov\" or \"by Friday\" no longer stay in the title."
    ]
  },
  {
    id: "u391",
    date: "2026-12-05",
    title: "On a laptop, the Install card waits for Today instead of covering the Tasks and Subjects panel",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "On a laptop, the Install card waits for Today instead of covering the Tasks and Subjects panel",
    points: [

    ]
  },
  {
    id: "u390",
    date: "2026-12-05",
    title: "Tidier forms and fewer overlaps: short placeholders, one-line attendance labels, toasts above the Add Task button",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Tidier forms and fewer overlaps: short placeholders, one-line attendance labels, toasts above the Add Task button",
    points: [
      "Placeholders in Settings, Add class and Quick check are short enough to show in full on a phone.",
      "In the attendance counts form, \"Leave\" and \"Not entered\" fit on one line like Present and Absent; \"optional\" moves into the box.",
      "On a laptop, toasts sit above the Add Task button instead of on it.",
      "The \"Danger zone\" tab in Settings is red in every Theme.",
      "The red dot on the open Tasks tab no longer touches the word \"Tasks\"."
    ]
  },
  {
    id: "u389",
    date: "2026-12-05",
    title: "Weekly Review counts what you finished this week, and two deadlines in one message both show up",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Weekly Review counts what you finished this week, and two deadlines in one message both show up",
    points: [
      "The Weekly Review counts a task on the day you mark it Done, not on its due date, and shows this week next to your overall attendance.",
      "A class you already marked shows your mark, not \"Can I skip this?\".",
      "A pasted message with two dated sentences gives two deadlines, each with its own type.",
      "The class and task sheets have a close button; the sidebar icons have names for screen readers; an empty \"Add deadline\" on the welcome screen says what to type."
    ]
  },
  {
    id: "u388",
    date: "2026-12-03",
    title: "Clearing your timetable now sticks on every device, and you can hide the old subjects too",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A timetable cleared on one device could come back if your other device had its own change waiting to sync (a tick, a mark, a new task), or if it was closed before that change was sent.",
    points: [
      "That device now takes the clear and only keeps the things it changed itself. After clearing, a sheet offers to hide the subjects the old timetable added; attendance and vault files are kept."
    ]
  },
  {
    id: "u387",
    date: "2026-12-03",
    title: "Today: more room at the edges, and rows that line up",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today: more room at the edges, and rows that line up",
    points: [
      "Side gutter 20 on phones (16 on a 320px phone), as docs/POLISH.md says; it was 12.",
      "Sections and the smart line 32 apart; rows 58 tall with 8px padding.",
      "Task circles start on the gutter; due dates end on the same edge as \"All tasks\".",
      "\"3 Late\" sits on the same baseline as the rest of its line.",
      "A class name a fraction of a pixel too wide now switches to its short name instead of showing \"…\"."
    ]
  },
  {
    id: "u386",
    date: "2026-12-03",
    title: "Ask Desk is now called Quick check, and says plainly that it looks things up in your own classes, tasks and attendance on this phone. Task reminders now start with \"Pick it up\"",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Ask Desk is now called Quick check, and says plainly that it looks things up in your own classes, tasks and attendance on this phone. Task reminders now start with \"Pick it up\"",
    points: [

    ]
  },
  {
    id: "u385",
    date: "2026-12-03",
    title: "Subjects now shows \"Last ERP scan: N days ago\" with a Scan again button when your ERP numbers are 2+ weeks old and you have marked classes since",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Subjects now shows \"Last ERP scan: N days ago\" with a Scan again button when your ERP numbers are 2+ weeks old and you have marked classes since",
    points: [

    ]
  },
  {
    id: "u384",
    date: "2026-12-03",
    title: "The morning notification is now called Daily Briefing, the same name as its page and its Settings time, and the holiday one is Holiday Briefing",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The morning notification is now called Daily Briefing, the same name as its page and its Settings time, and the holiday one is Holiday Briefing",
    points: [

    ]
  },
  {
    id: "u383",
    date: "2026-12-02",
    title: "On exam breaks and days with no timetable, Today sits beside the sidebar on wide screens, and the laptop date shows the day number",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "On exam breaks and days with no timetable, Today sits beside the sidebar on wide screens, and the laptop date shows the day number",
    points: [

    ]
  },
  {
    id: "u382",
    date: "2026-12-01",
    title: "Make the exam break screen easier to read",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Make the exam break screen easier to read",
    points: [

    ]
  },
  {
    id: "u381",
    date: "2026-12-02",
    title: "New look for Settings → Look, a highlighter-tip marker for Highlighter, no lines on Old Campus titles, and new students start on Highlighter",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "Look lists each Theme with a small colour swatch and a tick, then one Light / Dark / Auto switch.",
    points: [
      "Highlighter marks now with a see-through marker nib instead of the round dot. Old Campus loses its notebook and margin lines on Today. Anyone with a saved Theme keeps it. Lint now skips .claude/ (other sessions' worktrees)."
    ]
  },
  {
    id: "u380",
    date: "2026-12-02",
    title: "Reminders now always show the Clarity Desk C in the phone's top bar, not a generic square, even after days away or on a slow network",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Reminders now always show the Clarity Desk C in the phone's top bar, not a generic square, even after days away or on a slow network",
    points: [

    ]
  },
  {
    id: "u379",
    date: "2026-12-02",
    title: "Scanning a timetable now lets you pick a photo or screenshot from your gallery, not only take a new one",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Scanning a timetable now lets you pick a photo or screenshot from your gallery, not only take a new one",
    points: [

    ]
  },
  {
    id: "u378",
    date: "2026-11-29",
    title: "New here? The welcome now opens as soon as the app is ready, about 0.4 s sooner, without a blank Today showing first",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "New here? The welcome now opens as soon as the app is ready, about 0.4 s sooner, without a blank Today showing first",
    points: [

    ]
  },
  {
    id: "u377",
    date: "2026-11-29",
    title: "Holiday Briefing on a laptop stays a readable 720 px wide instead of stretching across the screen",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Holiday Briefing on a laptop stays a readable 720 px wide instead of stretching across the screen",
    points: [

    ]
  },
  {
    id: "u376",
    date: "2026-11-28",
    title: "Daily Briefing on a laptop: your numbers on the left, the rest of the day beside them, three columns on a big screen",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Daily Briefing on a laptop: your numbers on the left, the rest of the day beside them, three columns on a big screen",
    points: [

    ]
  },
  {
    id: "u375",
    date: "2026-11-28",
    title: "Settings on a laptop: a small picture of your Today sits beside the form and shows the Theme you pick",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Closes #479",
    points: [

    ]
  },
  {
    id: "u374",
    date: "2026-11-28",
    title: "Subjects on a laptop: the subject you open now sits beside the list",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Closes #478",
    points: [

    ]
  },
  {
    id: "u373",
    date: "2026-11-28",
    title: "Tasks on a laptop: the task you open now sits beside the list, with Done and Move",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Closes #477",
    points: [

    ]
  },
  {
    id: "u372",
    date: "2026-11-28",
    title: "Settings and Daily Briefing are calmer: short labels, and the Briefing as a column of numbers",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Settings: field names are short (\"Roll no.\", \"College\", \"Branch\", \"Year\", \"Batch\"), the \"01\" to \"06\" numbers are gone, and the per-subject aim list shows short subject names instead of course codes.",
    points: [
      "Text sizes follow the same scale as the rest of the app. Backup and restore work as before.",
      "Daily Briefing: under the headline, one number and one line per fact: Overall %, subjects at risk, Late (with Look through), due this week, goals, and days to your exam. Then the rest of today, one line per class with short names, and the week chart.",
      "Closes #463"
    ]
  },
  {
    id: "u371",
    date: "2026-11-28",
    title: "Subjects is calmer: your % first, At risk then Safe, one line of status",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Subjects now opens with \"76% overall · 5 at risk\".",
    points: [
      "Subjects under your aim are listed first under At risk, then Safe. Each row shows the percentage first, the name (a short name when the full one doesn't fit), and one status like \"At risk · need 8\" or \"Safe · can miss 3\". Tap a subject for its ring, exact percentage, tasks and notes. \"Manage\" is now a quiet \"Edit\" with the same options. Your attendance numbers are unchanged.",
      "Closes #462"
    ]
  },
  {
    id: "u370",
    date: "2026-11-28",
    title: "Tasks is calmer: \"12 to do · 3 Late\", one date per task, short subject names",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The top of Tasks now says how many are left and how many are late, instead of a sentence.",
    points: [
      "Each task is two lines: the tick, the title on one line, then the subject and one date in words (Today, Tomorrow, Fri, 2 Dec, or \"3 days late\"). The separate day column is gone. Subjects without a code now show their short name (UHV) in the filter and on rows. A task's note shows when you open the row. Text sizes follow the same scale as Today.",
      "Closes #461"
    ]
  },
  {
    id: "u369",
    date: "2026-11-28",
    title: "Today is calmer: one line per thing, late work in one line, names that never wrap",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The big title always fits on one line (on a small phone it says Today, with \"Morning, Name\" above it).",
    points: [
      "A subject under your aim is now the line under the title instead of a separate box. Long class names switch to their short name instead of wrapping. Every late task sits in one line, \"3 Late · oldest 104 days · Look through\", above Due. The class card shows the time left at the top. On a phone the big attendance box is gone: the \"Overall 76% · can miss 3\" line under the strip says it. Text sizes follow one scale everywhere.",
      "Closes #460"
    ]
  },
  {
    id: "u368",
    date: "2026-11-24",
    title: "The four Themes now look clearly different, and Settings says Theme and Light / Dark / Auto",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Highlighter marks the class you're in with a see-through marker stroke, Old Campus rules the title like a notebook page, Campus Sunset marks now with a setting sun, and Lo-fi uses dotted tape and square ticks.",
    points: [
      "\"Last Bench\" is now called Campus Sunset. The app loads one font (Lexend) instead of three. Free time on Today is a plain hatched gap in every Theme.",
      "Also adds the polish checks from #459: a messy test desk, clutter checks on five screen sizes in every Theme, a check that keeps loose colours and sizes out of style.css, accessibility checks for every Theme, and docs/POLISH.md.",
      "Closes #459"
    ]
  },
  {
    id: "u367",
    date: "2026-11-24",
    title: "Subjects without a short name show initials from their full name (like APS) instead of a long course code, and you can rename them",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Tasks, Subjects and Today now name a subject by your own short name if you set one, else its usual short code (DS, PBST), else initials made from the full name.",
    points: [
      "Rename it on the Subject page or from a class on Today. Renames stay on this phone and are kept in backups."
    ]
  },
  {
    id: "u366",
    date: "2026-11-24",
    title: "Notifications on OnePlus phones should show the Clarity Desk logo in the status bar instead of a white square",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The main app icon is now just the logo with a see-through background.",
    points: [
      "Some phones (OnePlus, Oppo, Realme) paint that icon in one colour for the status bar, and the old solid tile came out as a white square. The home-screen icon and the \"Install Clarity Desk\" card look the same as before."
    ]
  },
  {
    id: "u365",
    date: "2026-11-24",
    title: "On a holiday the Daily Briefing also shows Late tasks as one line instead of mixing them into the break's deadlines",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "On a holiday the Daily Briefing also shows Late tasks as one line instead of mixing them into the break's deadlines",
    points: [

    ]
  },
  {
    id: "u364",
    date: "2026-11-24",
    title: "Small fixes from the phone review: Settings tabs centred, Daily Briefing named right, greeting follows the clock, Late tasks in one line, Settings once in More, Add topics buttons stay above the keyboard, no repeated task notes or dates",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Small fixes from the phone review: Settings tabs centred, Daily Briefing named right, greeting follows the clock, Late tasks in one line, Settings once in More, Add topics buttons stay above the keyboard, no repeated task notes or dates",
    points: [

    ]
  },
  {
    id: "u363",
    date: "2026-11-24",
    title: "Glossary: \"Theme\" means the colour set, and Light / Dark / Auto is separate",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Glossary: \"Theme\" means the colour set, and Light / Dark / Auto is separate",
    points: [

    ]
  },
  {
    id: "u362",
    date: "2026-11-24",
    title: "Opened from Instagram or WhatsApp? The \"open in your browser\" card now shows right after the welcome",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Before, it appeared behind the welcome screen, so new students never saw it.",
    points: [

    ]
  },
  {
    id: "u361",
    date: "2026-11-23",
    title: "If copying a link fails, the app now shows the link to copy instead of a browser pop-up",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Inside Instagram or WhatsApp the browser pop-up is often blocked, so tapping Copy link did nothing.",
    points: [
      "The timing report also shows local time, not UTC."
    ]
  },
  {
    id: "u360",
    date: "2026-11-23",
    title: "Safer handling of Vault file buttons, and the safety test now checks every app file",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Vault file buttons and the Ask Desk buttons now pass names to the page the same safe way as the rest of the app.",
    points: [
      "The safety test that guards this used to read only two files; it now reads every app file."
    ]
  },
  {
    id: "u359",
    date: "2026-11-23",
    title: "Backup reminder waits a full week after the update for everyone, and never stops the move to the new address",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Backup reminder waits a full week after the update for everyone, and never stops the move to the new address",
    points: [

    ]
  },
  {
    id: "u358",
    date: "2026-11-23",
    title: "Not signed in? Once a month, a gentle reminder to back up, because this phone holds your only copy",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Not signed in? Once a month, a gentle reminder to back up, because this phone holds your only copy",
    points: [

    ]
  },
  {
    id: "u357",
    date: "2026-11-23",
    title: "Signed in but not syncing, Settings shows your last backup date instead of \"Saved to your account\"",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Signed in but not syncing, Settings shows your last backup date instead of \"Saved to your account\"",
    points: [

    ]
  },
  {
    id: "u356",
    date: "2026-11-23",
    title: "Settings now shows when you last made a backup file",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Closes #434",
    points: [

    ]
  },
  {
    id: "u355",
    date: "2026-11-23",
    title: "The evening mark reminder stays quiet once you've marked all of today's classes",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Closes #435",
    points: [

    ]
  },
  {
    id: "u354",
    date: "2026-11-23",
    title: "New in Settings → Reminders: one evening reminder to mark today's classes, off unless you turn it on",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "Closes #433",
    points: [

    ]
  },
  {
    id: "u353",
    date: "2026-11-23",
    title: "A Vault link changed to a new address no longer keeps its old icon",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A Vault link changed to a new address no longer keeps its old icon",
    points: [

    ]
  },
  {
    id: "u352",
    date: "2026-11-23",
    title: "The welcome screens no longer play sounds",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The welcome screens no longer play sounds",
    points: [

    ]
  },
  {
    id: "u351",
    date: "2026-11-23",
    title: "The Vault no longer asks for an icon, and the unused weekly review key is gone",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The Vault no longer asks for an icon, and the unused weekly review key is gone",
    points: [

    ]
  },
  {
    id: "u350",
    date: "2026-11-23",
    title: "The Vault's New subject sheet no longer asks for a color",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The Vault's New subject sheet no longer asks for a color",
    points: [

    ]
  },
  {
    id: "u349",
    date: "2026-11-23",
    title: "The Study Vault opens without a loading pause for students who use it",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The Study Vault opens without a loading pause for students who use it",
    points: [

    ]
  },
  {
    id: "u348",
    date: "2026-11-23",
    title: "Study Vault screens now load from their own file, so the app opens a little faster",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Study Vault screens now load from their own file, so the app opens a little faster",
    points: [

    ]
  },
  {
    id: "u347",
    date: "2026-11-22",
    title: "Syllabus screens now load from their own file, so the app opens a little faster",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Adding topics, editing them and adding a subject move out of app.js into syllabus-ui.js, loaded the first time a syllabus screen is used.",
    points: [
      "The file is saved for offline use, so the syllabus works with no signal."
    ]
  },
  {
    id: "u346",
    date: "2026-11-22",
    title: "Paste a message or circular now loads from its own file, so the app opens a little faster",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The import screen moves out of app.js into whatsapp-import.js, loaded the first time it opens.",
    points: [
      "It and its parser are saved for offline use, so pasting a circular with no signal still works."
    ]
  },
  {
    id: "u345",
    date: "2026-11-22",
    title: "If some saved data was ever damaged, Settings → Backup now says so and lets you download or clear the kept copy",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "If some saved data was ever damaged, Settings → Backup now says so and lets you download or clear the kept copy",
    points: [

    ]
  },
  {
    id: "u344",
    date: "2026-11-21",
    title: "Choosing a wrong file or a too-big photo for an attendance scan now shows a message in the app instead of a pop-up box",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Choosing a wrong file or a too-big photo for an attendance scan now shows a message in the app instead of a pop-up box",
    points: [

    ]
  },
  {
    id: "u343",
    date: "2026-11-21",
    title: "Damaged saved data is kept aside instead of being lost, and a lab group saved as a number reads back correctly",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When a saved list or record is cut off or the wrong type, the app uses an empty one and keeps the original under cos_corrupt_<key>, so the next save no longer erases it.",
    points: [
      "A lab group like \"2\" now comes back as text."
    ]
  },
  {
    id: "u342",
    date: "2026-11-21",
    title: "Redesigned Today: a calmer home screen that shows your day and lets you mark a class with a swipe",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today now shows what is happening now, what is next and what is due, then gets out of the way.",
    points: [
      "New look: Lexend type, four palettes (Highlighter, Old Campus, Last Bench, Lo-fi) and dark mode that follows your phone",
      "Your day as a strip with short subject names (you can choose your own), and simple rows under it",
      "Swipe a class right to mark it Present, or left for Absent and more choices like \"Didn't happen\" and \"On duty\"; tap or hold it for its details, and Undo if you slip",
      "Swipe a deadline to finish it or move it, and add one in a line",
      "The title greets you by name; in the evening Today becomes a wrap-up, and after 9 PM it shows tomorrow",
      "\"Can I skip this?\" gives the right answer near your attendance rule",
      "Your study links sit on the class they belong to",
      "The End-Sem countdown is one quiet line at the bottom",
      "A floating tab bar on phones; on laptops, two calm columns, a calmer sidebar and no top bar"
    ]
  },
  {
    id: "u341",
    date: "2026-11-19",
    title: "Clearer messages when a timetable scan finds nothing, and an honest note on what a WhatsApp import keeps",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When a timetable photo gives no classes, the message no longer blames only the photo.",
    points: [
      "It now says the AI that helps read photos may be busy, so trying again in a few minutes can work, and when you are offline it says so plainly.",
      "The WhatsApp import screen now says exactly what happens: the chat is read on this phone and never uploaded, and only the deadlines you add are kept, each with its message, syncing like your other tasks."
    ]
  },
  {
    id: "u340",
    date: "2026-11-19",
    title: "Clean up desk no longer removes breaks and free slots, and Subject Hubs shows one clean-up prompt",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "\"Declutter my desk\" used to delete a free slot or break when its label looked like scan noise or carried another group's tag, even though the \"Duplicate subject cards found\" banner never flagged it.",
    points: [
      "The cleanup now leaves every non-class row alone, the same rule the banner uses, so the banner, the preview and the cleanup always agree. Classes are cleaned exactly as before.",
      "Subject Hubs no longer shows a red dot on Manage next to the banner that already says the same thing."
    ]
  },
  {
    id: "u339",
    date: "2026-11-18",
    title: "Settings: bigger text for every option, reminder dropdowns show their full label",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Settings: bigger text for every option, reminder dropdowns show their full label",
    points: [

    ]
  },
  {
    id: "u338",
    date: "2026-11-18",
    title: "Laptop and desktop: bigger, easier-to-read text, Settings uses the full width, rows react to the mouse",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Laptop and desktop: bigger, easier-to-read text, Settings uses the full width, rows react to the mouse",
    points: [

    ]
  },
  {
    id: "u337",
    date: "2026-11-18",
    title: "Today on a laptop: the right column starts level with your tasks, no stray scrollbar",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today on a laptop: the right column starts level with your tasks, no stray scrollbar",
    points: [

    ]
  },
  {
    id: "u336",
    date: "2026-11-14",
    title: "The welcome looks calmer in Azuki & Matcha, with small motion and soft tap sounds",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The welcome looks calmer in Azuki & Matcha, with small motion and soft tap sounds",
    points: [

    ]
  },
  {
    id: "u335",
    date: "2026-11-14",
    title: "New students start on the light desk with Azuki & Matcha",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "New students start on the light desk with Azuki & Matcha",
    points: [

    ]
  },
  {
    id: "u334",
    date: "2026-11-14",
    title: "Smoother page changes in the installed app, and a richer install screen",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Smoother page changes in the installed app, and a richer install screen",
    points: [

    ]
  },
  {
    id: "u333",
    date: "2026-11-14",
    title: "Today uses the full width on laptops, and tablets start with the slim sidebar",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today uses the full width on laptops, and tablets start with the slim sidebar",
    points: [

    ]
  },
  {
    id: "u332",
    date: "2026-11-14",
    title: "Today folds away classes you have marked and shows how many are marked",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today folds away classes you have marked and shows how many are marked",
    points: [

    ]
  },
  {
    id: "u331",
    date: "2026-11-14",
    title: "Today is lighter: mark a class and move a late task from the same line",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today is lighter: mark a class and move a late task from the same line",
    points: [

    ]
  },
  {
    id: "u330",
    date: "2026-11-14",
    title: "The first screen now has one clear action: add what's due. Timetable, example day, tour and log in sit under \"Set up more later\"",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The first screen now has one clear action: add what's due. Timetable, example day, tour and log in sit under \"Set up more later\"",
    points: [

    ]
  },
  {
    id: "u329",
    date: "2026-11-14",
    title: "With reduced motion on, the top bar keeps a steady thin line instead of fading it in as you scroll",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "With reduced motion on, the top bar keeps a steady thin line instead of fading it in as you scroll",
    points: [

    ]
  },
  {
    id: "u328",
    date: "2026-11-14",
    title: "Calmer dark themes and no more pink or green for \"now\" in every theme",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Calmer dark themes and no more pink or green for \"now\" in every theme",
    points: [

    ]
  },
  {
    id: "u327",
    date: "2026-11-14",
    title: "Today uses one calm type scale on phones and task rows stay two lines",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today uses one calm type scale on phones and task rows stay two lines",
    points: [

    ]
  },
  {
    id: "u326",
    date: "2026-11-14",
    title: "Shortened class names keep the full name for screen readers",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Shortened class names keep the full name for screen readers",
    points: [

    ]
  },
  {
    id: "u325",
    date: "2026-11-14",
    title: "Long class names on Today are shortened; the full name stays one tap away",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Long class names on Today are shortened; the full name stays one tap away",
    points: [

    ]
  },
  {
    id: "u324",
    date: "2026-11-14",
    title: "Today now says your attendance once, shows one banner at a time and your three most pressing tasks",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today now says your attendance once, shows one banner at a time and your three most pressing tasks",
    points: [

    ]
  },
  {
    id: "u323",
    date: "2026-11-14",
    title: "docs: implementation plan for a calmer Today screen",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "docs: implementation plan for a calmer Today screen",
    points: [

    ]
  },
  {
    id: "u322",
    date: "2026-11-14",
    title: "docs: fold review into the Today calm spec",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "docs: fold review into the Today calm spec",
    points: [

    ]
  },
  {
    id: "u321",
    date: "2026-11-14",
    title: "docs: quips also show when a student reaches a goal",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "docs: quips also show when a student reaches a goal",
    points: [

    ]
  },
  {
    id: "u320",
    date: "2026-11-14",
    title: "docs: spec for a calmer daily Today screen on phones",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "docs: spec for a calmer daily Today screen on phones",
    points: [

    ]
  },
  {
    id: "u319",
    date: "2026-11-14",
    title: "Subject rings hold their colour on light pages, and the phone feels more alive: press feedback, a settling tab icon, a slow glow on the now dot and a top bar line that appears as you scroll",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Subject rings hold their colour on light pages, and the phone feels more alive: press feedback, a settling tab icon, a slow glow on the now dot and a top bar line that appears as you scroll",
    points: [

    ]
  },
  {
    id: "u318",
    date: "2026-11-14",
    title: "Today's attendance number, line and bar now use the same clear red and green as Subjects, and the top bar hides scrolled text better",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today's attendance number, line and bar now use the same clear red and green as Subjects, and the top bar hides scrolled text better",
    points: [

    ]
  },
  {
    id: "u317",
    date: "2026-11-14",
    title: "Subject rings, percentages and status words now use clear red, amber and green, with a soft tint behind each ring",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Subject rings, percentages and status words now use clear red, amber and green, with a soft tint behind each ring",
    points: [

    ]
  },
  {
    id: "u316",
    date: "2026-11-14",
    title: "On phones the Today greeting is one calm title with a small date line above, and the italic is gone",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "On phones the Today greeting is one calm title with a small date line above, and the italic is gone",
    points: [

    ]
  },
  {
    id: "u315",
    date: "2026-11-14",
    title: "In a phone browser, the address bar colour now matches the lighter top bar",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "In a phone browser, the address bar colour now matches the lighter top bar",
    points: [

    ]
  },
  {
    id: "u314",
    date: "2026-11-14",
    title: "On phones the top bar and tab bar are slimmer and blend into the page, so more of the screen is yours",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "On phones the top bar and tab bar are slimmer and blend into the page, so more of the screen is yours",
    points: [

    ]
  },
  {
    id: "u313",
    date: "2026-11-14",
    title: "Links and labels on Ask Desk, Calendar, Subject Hubs and Settings read in plain ink so colour keeps its meaning",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Links and labels on Ask Desk, Calendar, Subject Hubs and Settings read in plain ink so colour keeps its meaning",
    points: [

    ]
  },
  {
    id: "u312",
    date: "2026-11-13",
    title: "Study Vault menus stay reachable, the More menu keeps keyboard focus, and three pages fit when zoomed in",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Study Vault menus stay reachable, the More menu keeps keyboard focus, and three pages fit when zoomed in",
    points: [

    ]
  },
  {
    id: "u311",
    date: "2026-11-13",
    title: "The one-time \"Slide me sideways\" tip no longer covers buttons, and Welcome focus is tested on reopen",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The one-time \"Slide me sideways\" tip no longer covers buttons, and Welcome focus is tested on reopen",
    points: [

    ]
  },
  {
    id: "u310",
    date: "2026-11-13",
    title: "First-run Welcome now keeps Tab on the sheet, and late tasks no longer add extra Tab stops",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "First-run Welcome now keeps Tab on the sheet, and late tasks no longer add extra Tab stops",
    points: [

    ]
  },
  {
    id: "u309",
    date: "2026-11-13",
    title: "Keyboard focus stays visible, reduced motion is calmer, and small buttons and 200% zoom fit better",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keyboard focus stays visible, reduced motion is calmer, and small buttons and 200% zoom fit better",
    points: [

    ]
  },
  {
    id: "u308",
    date: "2026-11-13",
    title: "The page you are on is now marked in white, so the bright colour only ever means the class on right now",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The page you are on is now marked in white, so the bright colour only ever means the class on right now",
    points: [

    ]
  },
  {
    id: "u307",
    date: "2026-11-12",
    title: "Welcome now has one coloured thing on it, the Add button: the timetable link is plain bold text",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Welcome now has one coloured thing on it, the Add button: the timetable link is plain bold text",
    points: [

    ]
  },
  {
    id: "u306",
    date: "2026-11-12",
    title: "Tasks now keeps red for late work only: the headline is plain ink, tick boxes are a simple outline, and today in the two-week strip uses your palette's colour",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Tasks now keeps red for late work only: the headline is plain ink, tick boxes are a simple outline, and today in the two-week strip uses your palette's colour",
    points: [

    ]
  },
  {
    id: "u305",
    date: "2026-11-12",
    title: "Timetable now circles today's date in the week strip, tints the class that is on right now, and shows a marked class as one clear filled button",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Timetable now circles today's date in the week strip, tints the class that is on right now, and shows a marked class as one clear filled button",
    points: [

    ]
  },
  {
    id: "u304",
    date: "2026-11-12",
    title: "Today now highlights only the class that is on right now, in your palette's own colour, and classes you have already marked step back",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today now highlights only the class that is on right now, in your palette's own colour, and classes you have already marked step back",
    points: [

    ]
  },
  {
    id: "u303",
    date: "2026-11-12",
    title: "The app now has a coloured frame around a brighter page: the top bar, sidebar and phone dock take your palette's deep colour, and a small bar marks the page you are on",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The app now has a coloured frame around a brighter page: the top bar, sidebar and phone dock take your palette's deep colour, and a small bar marks the page you are on",
    points: [

    ]
  },
  {
    id: "u302",
    date: "2026-11-12",
    title: "Today's time line now says \"Now\" in words, and Tasks drops filler labels like \"General\" and says \"Nothing needs attention right now\" when only old tasks are left",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today's time line now says \"Now\" in words, and Tasks drops filler labels like \"General\" and says \"Nothing needs attention right now\" when only old tasks are left",
    points: [

    ]
  },
  {
    id: "u301",
    date: "2026-11-12",
    title: "The welcome screen now says who it is for, shows the next due day as a date, and marks the example as not saved",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The welcome screen now says who it is for, shows the next due day as a date, and marks the example as not saved",
    points: [

    ]
  },
  {
    id: "u300",
    date: "2026-11-12",
    title: "Tasks now names the one to start with, folds tasks more than two weeks late into \"Older\", and the add line sits at the end of the list",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Clearing old tasks takes two steps: open \"Older\", then \"Mark these done\", with Undo.",
    points: [
      "On phones the add line no longer floats over your tasks."
    ]
  },
  {
    id: "u299",
    date: "2026-11-12",
    title: "Today is calmer: marked classes fold away behind \"Change\", and the attendance warning is one plain sentence",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Also fixes the spacing in \"Next class\", shortens the add line's example so it fits on phones, and stops a tapped task row staying shaded.",
    points: [

    ]
  },
  {
    id: "u298",
    date: "2026-11-12",
    title: "Today now shows your day as one timeline: each class says if it is next, in progress or not marked yet, and you mark Present or Absent right on it",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Late tasks can be sorted out on their own row, and the attendance line now says when it is based only on your portal counts.",
    points: [

    ]
  },
  {
    id: "u297",
    date: "2026-11-12",
    title: "A fresh look: calm paper, dark green buttons, clearer lettering, and red only for things that are late",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The default look now uses quiet paper and ink with a dark green for buttons, marigold for \"now\" and red only for late or absent.",
    points: [
      "Text uses two new fonts saved inside the app, so they also work offline. The other colour sets (Azuki & Matcha, Ai & Kaki, Tetsu lamp) are unchanged, and your saved choice stays as it is."
    ]
  },
  {
    id: "u296",
    date: "2026-11-12",
    title: "The welcome fits on one phone screen, and the \"New version ready\" strip waits until you close it",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "On phones the privacy line, Show me around and Log in sit at the bottom edge, and shorter phones (375x667) get tighter spacing so nothing needs a scroll.",
    points: [
      "An update strip no longer covers the welcome: it shows once the welcome closes, so a refresh never throws away what you typed."
    ]
  },
  {
    id: "u295",
    date: "2026-11-12",
    title: "Today puts your day first: old tasks wait in one line you can look through, and attendance shows once",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Tasks more than two weeks late no longer fill Today with red \"days overdue\" rows or take over the greeting.",
    points: [
      "They sit in one line (\"4 older tasks from February\") with Look through (Done or Move each) and Mark all done, each with Undo. The attendance question now lives in the Attendance section instead of above the schedule, so today's classes show on the first phone screen."
    ]
  },
  {
    id: "u294",
    date: "2026-11-12",
    title: "Today's Present and Absent buttons and class blocks work with voice control",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today's Present and Absent buttons and class blocks work with voice control",
    points: [

    ]
  },
  {
    id: "u293",
    date: "2026-11-12",
    title: "Faint text in Calendar, Briefing, Tasks and Settings is easier to read, and day and attendance buttons work with voice control",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Faint text in Calendar, Briefing, Tasks and Settings is easier to read, and day and attendance buttons work with voice control",
    points: [

    ]
  },
  {
    id: "u292",
    date: "2026-11-12",
    title: "When a timetable photo can't be read, the message now says how to take one that works",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When a timetable photo can't be read, the message now says how to take one that works",
    points: [

    ]
  },
  {
    id: "u291",
    date: "2026-11-11",
    title: "Tasks: one item in Later reads as its title and date, and the subject line has room to breathe",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Tasks: one item in Later reads as its title and date, and the subject line has room to breathe",
    points: [

    ]
  },
  {
    id: "u290",
    date: "2026-11-11",
    title: "Tasks page is calmer: one list, clearer sections, subject names on the two-week strip",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Tasks page is calmer: one list, clearer sections, subject names on the two-week strip",
    points: [

    ]
  },
  {
    id: "u289",
    date: "2026-11-11",
    title: "Screen readers now read \"Trying again…\" and the form-errors summary on their own, not stuck onto a celebration",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Screen readers now read \"Trying again…\" and the form-errors summary on their own, not stuck onto a celebration",
    points: [

    ]
  },
  {
    id: "u288",
    date: "2026-11-11",
    title: "Changes you made offline are no longer replaced by your account's older copy when the app reopens",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Changes you made offline are no longer replaced by your account's older copy when the app reopens",
    points: [

    ]
  },
  {
    id: "u287",
    date: "2026-11-11",
    title: "Sync now counts as done only when every part of a change has reached your account, and a failed sync keeps showing that a change is waiting",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Sync now counts as done only when every part of a change has reached your account, and a failed sync keeps showing that a change is waiting",
    points: [

    ]
  },
  {
    id: "u286",
    date: "2026-11-11",
    title: "Synced only shows once your latest change is confirmed, Waiting to sync stays after an offline restart, and a mark and its Back on track card are read out together",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Synced only shows once your latest change is confirmed, Waiting to sync stays after an offline restart, and a mark and its Back on track card are read out together",
    points: [

    ]
  },
  {
    id: "u285",
    date: "2026-11-11",
    title: "Error messages now clear once you fix the problem, and a report you retry is sent even after closing the form",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Error messages now clear once you fix the problem, and a report you retry is sent even after closing the form",
    points: [

    ]
  },
  {
    id: "u284",
    date: "2026-11-11",
    title: "Ticking a task now also says where it is saved",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Ticking a task now also says where it is saved",
    points: [

    ]
  },
  {
    id: "u283",
    date: "2026-11-11",
    title: "Milestone cards now show a calm ring instead of an emoji and never cover a problem message",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Milestone cards now show a calm ring instead of an emoji and never cover a problem message",
    points: [

    ]
  },
  {
    id: "u282",
    date: "2026-11-11",
    title: "Sync, backup and report problems now say what happened, that your data is safe, and offer Retry",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Sync, backup and report problems now say what happened, that your data is safe, and offer Retry",
    points: [

    ]
  },
  {
    id: "u281",
    date: "2026-11-11",
    title: "Vault messages now name the file or subject and say where it is saved",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Vault messages now name the file or subject and say where it is saved",
    points: [

    ]
  },
  {
    id: "u280",
    date: "2026-11-11",
    title: "Timetable and holiday messages are shorter and say where the change is saved",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Timetable and holiday messages are shorter and say where the change is saved",
    points: [

    ]
  },
  {
    id: "u279",
    date: "2026-11-11",
    title: "Attendance and subject messages now name the subject and say where it is saved",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Attendance and subject messages now name the subject and say where it is saved",
    points: [

    ]
  },
  {
    id: "u278",
    date: "2026-11-11",
    title: "Task messages now name the task and say where it is saved",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Task messages now name the task and say where it is saved",
    points: [

    ]
  },
  {
    id: "u277",
    date: "2026-11-11",
    title: "Form mistakes now show right under the field, with a hint on how to fix them",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Form mistakes now show right under the field, with a hint on how to fix them",
    points: [

    ]
  },
  {
    id: "u276",
    date: "2026-11-11",
    title: "Messages now appear as a quiet note with a thin line that shows how long they stay",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Messages now appear as a quiet note with a thin line that shows how long they stay",
    points: [

    ]
  },
  {
    id: "u275",
    date: "2026-11-11",
    title: "Every save now says where it is kept: on this phone, waiting to sync, or synced",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Every save now says where it is kept: on this phone, waiting to sync, or synced",
    points: [

    ]
  },
  {
    id: "u274",
    date: "2026-11-11",
    title: "Weekly Review now lists only the classes left to mark, and Study Vault keeps Delete behind a menu",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Weekly Review now lists only the classes left to mark, and Study Vault keeps Delete behind a menu",
    points: [
      "Weekly Review: one name, a short \"To mark\" list with Present / Absent, the full week one tap away.",
      "Today: the exam countdown and syllabus share one line of links.",
      "Study Vault: ruled rows, Edit and Delete behind the dots.",
      "Subject Hubs, empty: three plain ways to start."
    ]
  },
  {
    id: "u273",
    date: "2026-11-10",
    title: "Subject Hubs: \"Duplicate subject cards found\" no longer shows for a lab that is saved only once",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Subject Hubs: \"Duplicate subject cards found\" no longer shows for a lab that is saved only once",
    points: [

    ]
  },
  {
    id: "u272",
    date: "2026-11-10",
    title: "First visit: the welcome can be closed, an empty add stays put, a guessed due date says so, Add Task asks for the title first, sign-in problems are explained in plain words, and Settings can replay the tour",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "First visit: the welcome can be closed, an empty add stays put, a guessed due date says so, Add Task asks for the title first, sign-in problems are explained in plain words, and Settings can replay the tour",
    points: [

    ]
  },
  {
    id: "u271",
    date: "2026-11-10",
    title: "Welcome: choosing \"study without one\" now changes Today straight away",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Welcome: choosing \"study without one\" now changes Today straight away",
    points: [

    ]
  },
  {
    id: "u270",
    date: "2026-11-10",
    title: "Keyboard and screen readers: class rows, subject cards and the Today checkbox now work without a mouse, fields and close buttons have names, and there is a Skip to content link",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keyboard and screen readers: class rows, subject cards and the Today checkbox now work without a mouse, fields and close buttons have names, and there is a Skip to content link",
    points: [

    ]
  },
  {
    id: "u269",
    date: "2026-11-10",
    title: "Today: the unmarked-class note now reads \"Attendance uses marked classes only.\"",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today: the unmarked-class note now reads \"Attendance uses marked classes only.\"",
    points: [

    ]
  },
  {
    id: "u268",
    date: "2026-11-10",
    title: "Attendance toast is shorter and sits above the bottom bar on phones; Today's status line stays on one line on PC",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Attendance toast is shorter and sits above the bottom bar on phones; Today's status line stays on one line on PC",
    points: [

    ]
  },
  {
    id: "u267",
    date: "2026-11-10",
    title: "Today on PC: a tighter header so the third task shows without scrolling",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today on PC: a tighter header so the third task shows without scrolling",
    points: [

    ]
  },
  {
    id: "u266",
    date: "2026-11-10",
    title: "Attendance: after you mark a class, you see where that subject stands (for example 82% and you can miss 3)",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Attendance: after you mark a class, you see where that subject stands (for example 82% and you can miss 3)",
    points: [

    ]
  },
  {
    id: "u265",
    date: "2026-11-10",
    title: "Today: shows the date, and says plainly when a class still needs attendance",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today: shows the date, and says plainly when a class still needs attendance",
    points: [

    ]
  },
  {
    id: "u264",
    date: "2026-11-10",
    title: "Today on a PC: the attendance question moves to the right column so your schedule and tasks stay on the first screen",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today on a PC: the attendance question moves to the right column so your schedule and tasks stay on the first screen",
    points: [

    ]
  },
  {
    id: "u263",
    date: "2026-11-10",
    title: "Today: the class card is the only raised block; the attendance question is now plain text with a rule",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today: the class card is the only raised block; the attendance question is now plain text with a rule",
    points: [

    ]
  },
  {
    id: "u262",
    date: "2026-11-09",
    title: "We can now tell whether students are still using the app after four weeks, without tracking anyone",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "We can now tell whether students are still using the app after four weeks, without tracking anyone",
    points: [

    ]
  },
  {
    id: "u261",
    date: "2026-11-09",
    title: "Subject pages now have a quick \"Something look wrong here?\" link that starts a report with the subject filled in",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Subject pages now have a quick \"Something look wrong here?\" link that starts a report with the subject filled in",
    points: [

    ]
  },
  {
    id: "u260",
    date: "2026-11-09",
    title: "Turning off usage counts now also stops the page-visit count",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Turning off usage counts now also stops the page-visit count",
    points: [

    ]
  },
  {
    id: "u259",
    date: "2026-11-09",
    title: "Settings now says plainly what stays on your device, what syncs, and what is counted",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Settings now says plainly what stays on your device, what syncs, and what is counted",
    points: [

    ]
  },
  {
    id: "u258",
    date: "2026-11-09",
    title: "Today no longer says \"add a task\" twice on a quiet self-study day",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today no longer says \"add a task\" twice on a quiet self-study day",
    points: [

    ]
  },
  {
    id: "u257",
    date: "2026-11-09",
    title: "Today on a quiet day now offers a next step, and the exam line links to Settings",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "With nothing pending, Today suggests adding the next thing that's due (or a syllabus topic).",
    points: [
      "The exam countdown line has \"Change\" and the syllabus line has \"Open\", so you can reach where each one is set."
    ]
  },
  {
    id: "u256",
    date: "2026-11-09",
    title: "Study Shortcuts on Today now show the subject you need first",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The subject of your current or next class comes first, then the subject of your top task.",
    points: [
      "Your Study Vault keeps its own order."
    ]
  },
  {
    id: "u255",
    date: "2026-11-09",
    title: "Tapping a task on Today now opens that task in Tasks & Deadlines",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The task opens with its row expanded and in view, even when a filter or a folded section would hide it.",
    points: [
      "\"Why this order?\" explains the Today list, and ongoing tasks no longer say \"Standing\"."
    ]
  },
  {
    id: "u254",
    date: "2026-11-09",
    title: "An attendance warning on Today now comes before a task that is not due yet, even when the task has a first step",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "An attendance warning on Today now comes before a task that is not due yet, even when the task has a first step",
    points: [

    ]
  },
  {
    id: "u253",
    date: "2026-11-09",
    title: "When a task slips past its date, Today lets you mark it done, move it to tomorrow or pick a new day, each with Undo, and the wording is kinder",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When a task slips past its date, Today lets you mark it done, move it to tomorrow or pick a new day, each with Undo, and the wording is kinder",
    points: [

    ]
  },
  {
    id: "u252",
    date: "2026-11-09",
    title: "Tasks can have a first step (like \"Read the aim, 15 min\"), and Today shows it with a Start button up to 2 days before the deadline",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Tasks can have a first step (like \"Read the aim, 15 min\"), and Today shows it with a Start button up to 2 days before the deadline",
    points: [

    ]
  },
  {
    id: "u251",
    date: "2026-11-09",
    title: "Welcome screen shows today's date, a plain Example label and quieter Show me around / Log in links; the update notice's Refresh button is no longer a second filled button",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Welcome screen shows today's date, a plain Example label and quieter Show me around / Log in links; the update notice's Refresh button is no longer a second filled button",
    points: [

    ]
  },
  {
    id: "u250",
    date: "2026-11-09",
    title: "Your first deadline now saves in one tap",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Your first deadline now saves in one tap",
    points: [
      "New students have no subjects yet, so General is picked for you instead of an error",
      "\"Lab report due Friday\" becomes the title \"Lab report\" with Friday as the due date",
      "Today no longer says \"Classes done for today\" when you haven't added a timetable",
      "On phones, the timetable line now sits under your tasks",
      "The welcome line now says what happens: your deadlines are put in order"
    ]
  },
  {
    id: "u249",
    date: "2026-11-09",
    title: "A calmer first screen: add a deadline first, timetable when you're ready",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A calmer first screen: add a deadline first, timetable when you're ready",
    points: [
      "Welcome sits on the page (no floating card); the field and \"Add deadline\" are one line",
      "\"Paste a class-group message\" and \"Use a photo\" are plain links; the example row is clearly an example",
      "Today: the timetable is one quiet line under your tasks instead of a big card",
      "Sidebar: Desk (Today, Timetable, Tasks), then Study, then Preferences, with lighter lines",
      "Ask Desk and your profile button are quieter in the top bar",
      "Timetable with no classes: \"Your week is still open.\" with Add class, Scan timetable photo, and a study-without-one link"
    ]
  },
  {
    id: "u248",
    date: "2026-11-09",
    title: "Search engines now list only claritydesk.web.app, not the old address",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The old campusos-83365 address keeps working only so students can move their desk.",
    points: [
      "Release checks now use claritydesk.web.app first."
    ]
  },
  {
    id: "u247",
    date: "2026-11-09",
    title: "Google sign-in now runs through claritydesk.web.app on every address",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "First step of retiring the old campusos-83365 addresses: they are no longer needed for signing in.",
    points: [

    ]
  },
  {
    id: "u246",
    date: "2026-11-09",
    title: "In Safari, closing the example day puts you back on the link you tapped",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "In Safari, closing the example day puts you back on the link you tapped",
    points: [

    ]
  },
  {
    id: "u245",
    date: "2026-11-09",
    title: "Tasks: long subject names no longer overlap, every subject shows under By subject, and the add bar has one clean edge while you type",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Tasks: long subject names no longer overlap, every subject shows under By subject, and the add bar has one clean edge while you type",
    points: [

    ]
  },
  {
    id: "u244",
    date: "2026-11-09",
    title: "Google sign-in on claritydesk.web.app keeps working on slow connections",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Google sign-in on claritydesk.web.app keeps working on slow connections",
    points: [

    ]
  },
  {
    id: "u243",
    date: "2026-11-09",
    title: "No timetable yet? Today now has a See an example day link that shows a sample day without saving anything",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "No timetable yet? Today now has a See an example day link that shows a sample day without saving anything",
    points: [

    ]
  },
  {
    id: "u242",
    date: "2026-11-09",
    title: "Long task notes no longer get cut off silently: the notes box now stops at its limit",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Long task notes no longer get cut off silently: the notes box now stops at its limit",
    points: [

    ]
  },
  {
    id: "u241",
    date: "2026-11-09",
    title: "Google sign-in on claritydesk.web.app now stays on the same address, so it works in Safari",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Google sign-in on claritydesk.web.app now stays on the same address, so it works in Safari",
    points: [

    ]
  },
  {
    id: "u240",
    date: "2026-11-09",
    title: "Reminders now have Calm, Balanced and Off presets you can undo",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Reminders now have Calm, Balanced and Off presets you can undo",
    points: [

    ]
  },
  {
    id: "u239",
    date: "2026-11-09",
    title: "The first screen's example row now opens a sample day, and the intro and privacy note are shorter",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The first screen's example row now opens a sample day, and the intro and privacy note are shorter",
    points: [

    ]
  },
  {
    id: "u238",
    date: "2026-11-09",
    title: "The attendance ring marker is thinner and softer",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The attendance ring marker is thinner and softer",
    points: [

    ]
  },
  {
    id: "u237",
    date: "2026-11-09",
    title: "The first screen reads cleaner: clearer setup choices, a calmer example row and tighter spacing",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The first screen reads cleaner: clearer setup choices, a calmer example row and tighter spacing",
    points: [

    ]
  },
  {
    id: "u236",
    date: "2026-11-05",
    title: "Count visits from Reel and LinkedIn links, and tell new students from existing ones",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Adds two anonymous usage counts: ref_visit (only for ?ref=reel, linkedin or insta-story, once per device) and first_open (new or existing, once per device).",
    points: [
      "Nothing else is sent."
    ]
  },
  {
    id: "u235",
    date: "2026-11-09",
    title: "The first screen now lets you add something due right away, or keep a photo of a notice open while you fill in the details",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The first screen now lets you add something due right away, or keep a photo of a notice open while you fill in the details",
    points: [

    ]
  },
  {
    id: "u234",
    date: "2026-11-08",
    title: "Press N on a laptop to add a task, and calendar arrows plus Present/Absent are easier to tap",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Press N on a laptop to add a task, and calendar arrows plus Present/Absent are easier to tap",
    points: [

    ]
  },
  {
    id: "u233",
    date: "2026-11-08",
    title: "Easier taps: the Edit class pencil and Weekly Review button are now easier to hit on a phone",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Easier taps: the Edit class pencil and Weekly Review button are now easier to hit on a phone",
    points: [

    ]
  },
  {
    id: "u232",
    date: "2026-11-08",
    title: "Security: other sites can no longer embed Clarity Desk, and the app shares less info when you open links",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Security: other sites can no longer embed Clarity Desk, and the app shares less info when you open links",
    points: [

    ]
  },
  {
    id: "u231",
    date: "2026-11-07",
    title: "Settings: the Danger zone now says what each Clear removes and what stays",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Settings: the Danger zone now says what each Clear removes and what stays",
    points: [

    ]
  },
  {
    id: "u230",
    date: "2026-11-07",
    title: "Settings: Reminders now say the timing choices start once notifications are on",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Settings: Reminders now say the timing choices start once notifications are on",
    points: [

    ]
  },
  {
    id: "u229",
    date: "2026-11-07",
    title: "Settings: the reminder dropdowns, time pickers and exam date now have names for screen readers",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Settings: the reminder dropdowns, time pickers and exam date now have names for screen readers",
    points: [

    ]
  },
  {
    id: "u228",
    date: "2026-11-07",
    title: "Settings: the cloud copy size now sits on its own line so it doesn't wrap on small phones",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Settings: the cloud copy size now sits on its own line so it doesn't wrap on small phones",
    points: [

    ]
  },
  {
    id: "u227",
    date: "2026-11-07",
    title: "Settings now shows how full your cloud copy is, and a failed attendance delete is retried instead of lost",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Settings now shows how full your cloud copy is, and a failed attendance delete is retried instead of lost",
    points: [

    ]
  },
  {
    id: "u226",
    date: "2026-11-07",
    title: "Fonts now load from Clarity Desk itself, so text looks right on slow campus Wi-Fi and offline",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Fonts now load from Clarity Desk itself, so text looks right on slow campus Wi-Fi and offline",
    points: [

    ]
  },
  {
    id: "u225",
    date: "2026-11-05",
    title: "Holiday mode now follows the newest change across your phones: an older copy from the cloud no longer undoes a break you just started or ended",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Holiday mode now follows the newest change across your phones: an older copy from the cloud no longer undoes a break you just started or ended",
    points: [

    ]
  },
  {
    id: "u224",
    date: "2026-11-05",
    title: "Dropdowns with their own handler no longer close by themselves when the app refreshes in the background",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Dropdowns with their own handler no longer close by themselves when the app refreshes in the background",
    points: [

    ]
  },
  {
    id: "u223",
    date: "2026-11-05",
    title: "Subject Hubs: empty rings are visible, and the duplicate-cards notice is a ruled line instead of a box",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Subject Hubs: empty rings are visible, and the duplicate-cards notice is a ruled line instead of a box",
    points: [

    ]
  },
  {
    id: "u222",
    date: "2026-11-05",
    title: "Laptop sidebar matches the Tasks page: ruled section titles, thin lines between items, and the current page in bold colour",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Laptop sidebar matches the Tasks page: ruled section titles, thin lines between items, and the current page in bold colour",
    points: [

    ]
  },
  {
    id: "u221",
    date: "2026-11-05",
    title: "Tasks: tick boxes are bigger and red on late, due-soon, exam and quiz tasks, sit beside their task on laptops, and the two-week strip shows task names",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Tasks: tick boxes are bigger and red on late, due-soon, exam and quiz tasks, sit beside their task on laptops, and the two-week strip shows task names",
    points: [

    ]
  },
  {
    id: "u220",
    date: "2026-11-05",
    title: "Tasks screen is easier to read: bigger section titles on phones, simpler Done and Goals lines, a tighter two-week strip on laptops, and larger dates in Midnight Ink",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Tasks screen is easier to read: bigger section titles on phones, simpler Done and Goals lines, a tighter two-week strip on laptops, and larger dates in Midnight Ink",
    points: [

    ]
  },
  {
    id: "u219",
    date: "2026-11-05",
    title: "Late tasks on the Tasks two-week strip now show a ! as well as red, and nothing peeks out above the add-task bar on phones",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Late tasks on the Tasks two-week strip now show a ! as well as red, and nothing peeks out above the add-task bar on phones",
    points: [

    ]
  },
  {
    id: "u218",
    date: "2026-11-05",
    title: "On phones, the add-task bar stays fully above the bottom menu, and long task names show on two lines",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "On phones, the add-task bar stays fully above the bottom menu, and long task names show on two lines",
    points: [

    ]
  },
  {
    id: "u217",
    date: "2026-11-05",
    title: "On phones, the Done list is no longer hidden under the add-task bar, and subjects are easier to tap",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "On phones, the Done list is no longer hidden under the add-task bar, and subjects are easier to tap",
    points: [

    ]
  },
  {
    id: "u216",
    date: "2026-11-05",
    title: "New aim: finish your syllabus and tasks by a date. Today shows what's left and how many topics a day it takes",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "New aim: finish your syllabus and tasks by a date. Today shows what's left and how many topics a day it takes",
    points: [

    ]
  },
  {
    id: "u215",
    date: "2026-11-05",
    title: "New aim: keep a rhythm on an ongoing goal. Tap the goal, choose \"Did it today\", and Today shows how many times you have done it this week",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "New aim: keep a rhythm on an ongoing goal. Tap the goal, choose \"Did it today\", and Today shows how many times you have done it this week",
    points: [

    ]
  },
  {
    id: "u214",
    date: "2026-11-05",
    title: "New aim in Settings: show up to a number of classes each week, and Today counts how many you have attended so far",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "New aim in Settings: show up to a number of classes each week, and Today counts how many you have attended so far",
    points: [

    ]
  },
  {
    id: "u213",
    date: "2026-11-05",
    title: "A subject's own attendance line now moves with it when a timetable rescan renames the subject completely",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A subject's own attendance line now moves with it when a timetable rescan renames the subject completely",
    points: [

    ]
  },
  {
    id: "u212",
    date: "2026-11-05",
    title: "Starting the app is back to just your name, and a subject's own attendance line now stays put when a rescan changes its code or name",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Starting the app is back to just your name, and a subject's own attendance line now stays put when a rescan changes its code or name",
    points: [

    ]
  },
  {
    id: "u211",
    date: "2026-11-05",
    title: "Set your aim in Settings: your attendance line, and a different line for one subject if it needs one, and Today shows \"Aim 75% · on track\"",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Set your aim in Settings: your attendance line, and a different line for one subject if it needs one, and Today shows \"Aim 75% · on track\"",
    points: [

    ]
  },
  {
    id: "u210",
    date: "2026-11-05",
    title: "On a laptop, Tasks shows your next two weeks as a strip, with each deadline on its day and a line marking today",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "On a laptop, Tasks shows your next two weeks as a strip, with each deadline on its day and a line marking today",
    points: [

    ]
  },
  {
    id: "u209",
    date: "2026-11-05",
    title: "Your attendance line is now used everywhere: the weekly view no longer assumes 75%, and Settings no longer says \"most colleges\"",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Your attendance line is now used everywhere: the weekly view no longer assumes 75%, and Settings no longer says \"most colleges\"",
    points: [

    ]
  },
  {
    id: "u208",
    date: "2026-11-05",
    title: "Tasks reads like the Daily Briefing: a headline, Now and This week, and a typing bar to add",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The Tasks page now opens with one line (\"Five to do.",
    points: [
      "One is late.\"), shows what is due now and this week, and folds Later, Goals and finished tasks to one line each so it fits a phone screen. The tick sits on the right; tap a task for Edit, Open its subject page or Delete. Type a task in the bar above the bottom menu and press Enter. On a laptop, each subject's next deadline sits beside the list."
    ]
  },
  {
    id: "u207",
    date: "2026-11-04",
    title: "Pasted notices: number ranges like 3-5 are no longer read as dates",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Pasted notices: number ranges like 3-5 are no longer read as dates",
    points: [

    ]
  },
  {
    id: "u206",
    date: "2026-11-04",
    title: "Pasted notices: more dates found, you choose which to keep",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Pasted notices: more dates found, you choose which to keep",
    points: [

    ]
  },
  {
    id: "u205",
    date: "2026-11-04",
    title: "Paste a notice or circular and check its dates before saving",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Tasks › Paste a message or circular now also reads a plain notice or circular, not just WhatsApp chats. You review the dates before anything is saved.",
    points: [

    ]
  },
  {
    id: "u204",
    date: "2026-11-04",
    title: "Laptop sidebar now has a College portal link; unused search styles removed",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Laptop sidebar now has a College portal link; unused search styles removed",
    points: [

    ]
  },
  {
    id: "u203",
    date: "2026-11-04",
    title: "The empty Notices tab is gone; your college portal link now opens from the More menu",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The empty Notices tab is gone; your college portal link now opens from the More menu",
    points: [

    ]
  },
  {
    id: "u202",
    date: "2026-11-04",
    title: "Long-press the app icon to jump straight to Today, Tasks or Timetable",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Long-press the app icon to jump straight to Today, Tasks or Timetable",
    points: [

    ]
  },
  {
    id: "u201",
    date: "2026-11-04",
    title: "Marking a class or ticking a task gives a small buzz and can be undone; the app icon shows how many tasks are due today",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Marking a class or ticking a task gives a small buzz and can be undone; the app icon shows how many tasks are due today",
    points: [

    ]
  },
  {
    id: "u200",
    date: "2026-11-04",
    title: "Settings keeps what you typed even if you close the app right away; clearer words for starting counts and tidying subjects",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Settings keeps what you typed even if you close the app right away; clearer words for starting counts and tidying subjects",
    points: [

    ]
  },
  {
    id: "u199",
    date: "2026-11-04",
    title: "Settings is now six short sections you can jump between, saves as you go, and keeps the clear buttons in a danger zone at the end",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Settings is now six short sections you can jump between, saves as you go, and keeps the clear buttons in a danger zone at the end",
    points: [

    ]
  },
  {
    id: "u198",
    date: "2026-11-04",
    title: "The arrow on Ask Desk's suggestion row now works with the keyboard; unused Notices styles removed",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The arrow on Ask Desk's suggestion row now works with the keyboard; unused Notices styles removed",
    points: [

    ]
  },
  {
    id: "u197",
    date: "2026-11-04",
    title: "Ask Desk opens with a short hello and three questions you can tap; the suggestion row shows it scrolls",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Ask Desk opens with a short hello and three questions you can tap; the suggestion row shows it scrolls",
    points: [

    ]
  },
  {
    id: "u196",
    date: "2026-11-04",
    title: "Notices page is calmer when nothing is posted; Dev Notes moved to Settings → About",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Notices page is calmer when nothing is posted; Dev Notes moved to Settings → About",
    points: [

    ]
  },
  {
    id: "u195",
    date: "2026-11-04",
    title: "An empty Tasks page now shows an example and a line to type into: write \"WD assignment by 13 Nov\" and the date and subject fill in",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "An empty Tasks page now shows an example and a line to type into: write \"WD assignment by 13 Nov\" and the date and subject fill in",
    points: [

    ]
  },
  {
    id: "u194",
    date: "2026-11-04",
    title: "Calendar shows your month at a glance: class marks on every day, deadlines, break days and your exam date",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Calendar shows your month at a glance: class marks on every day, deadlines, break days and your exam date",
    points: [

    ]
  },
  {
    id: "u193",
    date: "2026-11-04",
    title: "Present +1 and Missed +1 now count for subjects that also have a lab, like DS; earlier taps count too",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Present +1 and Missed +1 now count for subjects that also have a lab, like DS; earlier taps count too",
    points: [

    ]
  },
  {
    id: "u192",
    date: "2026-11-04",
    title: "Daily Briefing now looks ahead: what tomorrow holds, your whole week at a glance, what's due and which subject to watch",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Daily Briefing now looks ahead: what tomorrow holds, your whole week at a glance, what's due and which subject to watch",
    points: [

    ]
  },
  {
    id: "u191",
    date: "2026-11-04",
    title: "Each subject's page is now its home: your attendance in one sentence, this week's classes, what's due and your study links",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Each subject's page is now its home: your attendance in one sentence, this week's classes, what's due and your study links",
    points: [

    ]
  },
  {
    id: "u190",
    date: "2026-11-04",
    title: "The sample AI-DS timetable is gone from the app; if you were using it, it is now saved as your own timetable",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The sample AI-DS timetable is gone from the app; if you were using it, it is now saved as your own timetable",
    points: [

    ]
  },
  {
    id: "u189",
    date: "2026-11-04",
    title: "Subject Hubs reads at a glance: each subject's code sits in its attendance ring, and empty rows stay quiet",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Subject Hubs reads at a glance: each subject's code sits in its attendance ring, and empty rows stay quiet",
    points: [
      "Each ring now shows the subject's code (DS, DEMP), and the 75% notch shows even before you mark anything.",
      "Before you mark any class, rows no longer repeat \"Attendance not set yet / No data\". One line at the top explains the rings, with a \"Mark today\" link."
    ]
  },
  {
    id: "u188",
    date: "2026-11-04",
    title: "Mark your whole day in one tap: Today shows a day bar after classes, and your attendance bar shows the 75% line",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Mark your whole day in one tap: Today shows a day bar after classes, and your attendance bar shows the 75% line",
    points: [
      "After your last class, Today shows the day as blocks on a time line. Tap a class to mark it (Present, then Absent), or tap \"I was at all 4\".",
      "The attendance bar now has a notch at your target, so you can see how far above or below the line you are. Before you mark anything it shows your target."
    ]
  },
  {
    id: "u187",
    date: "2026-11-04",
    title: "Clearer buttons and names: typing boxes no longer look red, Present/Absent words on laptops",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Clearer buttons and names: typing boxes no longer look red, Present/Absent words on laptops",
    points: [
      "A box you are typing in now gets a dark ink edge instead of a red one, so it never looks like an error.",
      "The laptop timetable shows \"Present\" and \"Absent\" next to the icons, like phones do.",
      "\"Full timetable →\" style links are easier to tap.",
      "The sidebar says \"Notices\" and \"Settings\", matching the phone menu, and Study Vault has its own icon."
    ]
  },
  {
    id: "u186",
    date: "2026-11-04",
    title: "Pop-ups open without sliding when your phone is set to reduce motion",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Pop-ups open without sliding when your phone is set to reduce motion",
    points: [

    ]
  },
  {
    id: "u185",
    date: "2026-11-04",
    title: "The bouncing tip next to the + button stays still when your phone is set to reduce motion",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The bouncing tip next to the + button stays still when your phone is set to reduce motion",
    points: [

    ]
  },
  {
    id: "u184",
    date: "2026-11-04",
    title: "Ask Desk's subtitle and suggestion hints are a little bigger and easier to read on phones",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Ask Desk's subtitle and suggestion hints are a little bigger and easier to read on phones",
    points: [

    ]
  },
  {
    id: "u183",
    date: "2026-11-04",
    title: "Undo on your very first attendance marks now also takes them off your other devices",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Before, if Undo left this phone with no marks at all, the account kept them and they came back on the next sync.",
    points: [
      "Adds checks for Mark all, attendance Undo and the install card timing."
    ]
  },
  {
    id: "u182",
    date: "2026-11-04",
    title: "Attendance is quicker: Present stands out, Absent is quieter, marks can be undone, and one tap marks all ended classes Present",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Attendance is quicker: Present stands out, Absent is quieter, marks can be undone, and one tap marks all ended classes Present",
    points: [

    ]
  },
  {
    id: "u181",
    date: "2026-11-04",
    title: "Phone search is a magnifier that opens full width, so you can read what you type",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Phone search is a magnifier that opens full width, so you can read what you type",
    points: [

    ]
  },
  {
    id: "u180",
    date: "2026-11-04",
    title: "Today on phones: the Next class card is a compact row, so more of your schedule shows without scrolling",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today on phones: the Next class card is a compact row, so more of your schedule shows without scrolling",
    points: [

    ]
  },
  {
    id: "u179",
    date: "2026-11-04",
    title: "Smaller tap-area overlaps and clipped text fixed: notice descriptions wrap, last tiny labels are readable",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Smaller tap-area overlaps and clipped text fixed: notice descriptions wrap, last tiny labels are readable",
    points: [

    ]
  },
  {
    id: "u178",
    date: "2026-11-04",
    title: "Easier to tap and read: unmarked past classes stay clear, Present/Absent and top-bar buttons are bigger, tiny text is larger",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Easier to tap and read: unmarked past classes stay clear, Present/Absent and top-bar buttons are bigger, tiny text is larger",
    points: [

    ]
  },
  {
    id: "u177",
    date: "2026-11-04",
    title: "Only one banner at a time: the update notice is slimmer, and the install card waits until your third visit",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Only one banner at a time: the update notice is slimmer, and the install card waits until your third visit",
    points: [

    ]
  },
  {
    id: "u176",
    date: "2026-11-04",
    title: "Tidy up: Tomorrow label matches other headings, past classes print clearly",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Tidy up: Tomorrow label matches other headings, past classes print clearly",
    points: [

    ]
  },
  {
    id: "u175",
    date: "2026-11-04",
    title: "Small fixes: no grey edge on pages, past classes stay easy to mark, due dates in plain words",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Small fixes: no grey edge on pages, past classes stay easy to mark, due dates in plain words",
    points: [

    ]
  },
  {
    id: "u174",
    date: "2026-11-04",
    title: "Tea-paper flecks are softer and the lamp glow has rounded edges",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Tea-paper flecks are softer and the lamp glow has rounded edges",
    points: [

    ]
  },
  {
    id: "u173",
    date: "2026-11-04",
    title: "Every palette keeps Clarity Desk's terracotta for your name and the Now marker, and each one gets its own small touch: stitched lines, a lamp glow or tea-paper flecks",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Every palette keeps Clarity Desk's terracotta for your name and the Now marker, and each one gets its own small touch: stitched lines, a lamp glow or tea-paper flecks",
    points: [

    ]
  },
  {
    id: "u172",
    date: "2026-11-04",
    title: "Light palettes look clearly different: Ai & Kaki in indigo, Tetsu lamp in iron teal and Azuki & Matcha in red bean on tea paper",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Light palettes look clearly different: Ai & Kaki in indigo, Tetsu lamp in iron teal and Azuki & Matcha in red bean on tea paper",
    points: [

    ]
  },
  {
    id: "u171",
    date: "2026-11-04",
    title: "Four new colour palettes in Desk Settings: Rikyū (the current look), Ai & Kaki, Tetsu lamp and Azuki & Matcha, each with a light and dark version",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Four new colour palettes in Desk Settings: Rikyū (the current look), Ai & Kaki, Tetsu lamp and Azuki & Matcha, each with a light and dark version",
    points: [

    ]
  },
  {
    id: "u170",
    date: "2026-11-04",
    title: "Daily Briefing's \"nothing urgent\" line is a plain line now, and the one-time drag tip sits beside the + button instead of over your list",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Daily Briefing's \"nothing urgent\" line is a plain line now, and the one-time drag tip sits beside the + button instead of over your list",
    points: [

    ]
  },
  {
    id: "u169",
    date: "2026-11-04",
    title: "Notice Board is calmer: ERP Portal and Dev Notes are small link lines, so your notices come first",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Notice Board is calmer: ERP Portal and Dev Notes are small link lines, so your notices come first",
    points: [

    ]
  },
  {
    id: "u168",
    date: "2026-11-04",
    title: "Subject Hubs are calmer: each subject is a simple line, and only the ring shows its colour",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Subject Hubs are calmer: each subject is a simple line, and only the ring shows its colour",
    points: [

    ]
  },
  {
    id: "u167",
    date: "2026-11-04",
    title: "Dev Notes: the Today update note no longer mentions a change that didn't ship",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Dev Notes: the Today update note no longer mentions a change that didn't ship",
    points: [

    ]
  },
  {
    id: "u166",
    date: "2026-11-04",
    title: "Today keeps the attendance bar and shows every class in the schedule, with the class happening now highlighted",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today keeps the attendance bar and shows every class in the schedule, with the class happening now highlighted",
    points: [

    ]
  },
  {
    id: "u165",
    date: "2026-11-04",
    title: "Pages no longer stretch across wide screens; Today and the rest sit at a comfortable reading width",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Pages no longer stretch across wide screens; Today and the rest sit at a comfortable reading width",
    points: [

    ]
  },
  {
    id: "u164",
    date: "2026-11-04",
    title: "Calmer pages across the app: lists are simple lines, selected days and tabs are underlined, and the Daily Briefing and Weekly Reflection read as short summaries",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Calmer pages across the app: lists are simple lines, selected days and tabs are underlined, and the Daily Briefing and Weekly Reflection read as short summaries",
    points: [

    ]
  },
  {
    id: "u163",
    date: "2026-11-04",
    title: "Today's numbers now use the app's rounded font instead of a coding font, the second Present/Absent pair is smaller, and small labels are easier to read",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today's numbers now use the app's rounded font instead of a coding font, the second Present/Absent pair is smaller, and small labels are easier to read",
    points: [

    ]
  },
  {
    id: "u162",
    date: "2026-11-03",
    title: "Today is calmer: the class to mark sits with the class you're in, and due dates are plain words",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today is calmer: the class to mark sits with the class you're in, and due dates are plain words",
    points: [

    ]
  },
  {
    id: "u161",
    date: "2026-11-03",
    title: "Light mode now sits on a warm paper background instead of pale green, so pages feel calmer and easier on the eyes",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Light mode now sits on a warm paper background instead of pale green, so pages feel calmer and easier on the eyes",
    points: [

    ]
  },
  {
    id: "u160",
    date: "2026-11-03",
    title: "Vault files already on your phone now reach your other devices without waiting for an edit, and wait while data saver is on",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Vault files already on your phone now reach your other devices without waiting for an edit, and wait while data saver is on",
    points: [

    ]
  },
  {
    id: "u159",
    date: "2026-11-03",
    title: "Vault files added on one device can now be downloaded on your other devices when you're signed in",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Vault files added on one device can now be downloaded on your other devices when you're signed in",
    points: [

    ]
  },
  {
    id: "u158",
    date: "2026-11-03",
    title: "Google sign-in, backups with many Vault files and deleting subjects now work in the installed app",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "These used the browser's own pop-up question, which the installed app cancels on its own, so the button did nothing (and a backup with too many Vault files was never made).",
    points: [
      "They now ask with Clarity Desk's own dialog."
    ]
  },
  {
    id: "u157",
    date: "2026-11-03",
    title: "Task names, subjects and timetable notes always show as plain text, and subjects with an apostrophe open again",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Text from typing, WhatsApp imports, photo scans, backups and other devices is now escaped everywhere it is shown, so it can never be read as page code.",
    points: [
      "Buttons for a subject like \"Women's Studies\" no longer break."
    ]
  },
  {
    id: "u156",
    date: "2026-11-03",
    title: "Faster first load: the sign-in and sync code now loads only for students who use sync",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Signed-out students no longer download the ~150 KB Firebase SDK on every visit.",
    points: [
      "Signed-in phones start it alongside app.js as before; sign-in loads it on demand, and the service worker keeps the saved copy across updates so sync still works offline."
    ]
  },
  {
    id: "u155",
    date: "2026-11-03",
    title: "Vault viewer: make Full screen in-app only, add a separate button to hide the browser bars on desktop and tablets",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Vault viewer: make Full screen in-app only, add a separate button to hide the browser bars on desktop and tablets",
    points: [

    ]
  },
  {
    id: "u154",
    date: "2026-11-03",
    title: "Add a Full screen / Minimise button to the Vault file viewer, open it full screen on phones, and tap images to zoom",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "Add a Full screen / Minimise button to the Vault file viewer, open it full screen on phones, and tap images to zoom",
    points: [

    ]
  },
  {
    id: "u153",
    date: "2026-11-03",
    title: "Open Vault files inside the app so it works on Safari, installed PWAs and phones",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Open Vault files inside the app so it works on Safari, installed PWAs and phones",
    points: [

    ]
  },
  {
    id: "u152",
    date: "2026-11-03",
    title: "Open HTML, PDF, image and text files from the Vault in a new tab instead of downloading them",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Open HTML, PDF, image and text files from the Vault in a new tab instead of downloading them",
    points: [

    ]
  },
  {
    id: "u151",
    date: "2026-11-03",
    title: "Fix the drop guard so it works where the page has no drag events",
    category: "Fix",
    tag: "Fix",
    tagColor: "var(--red)",
    summary: "Fix the drop guard so it works where the page has no drag events",
    points: [

    ]
  },
  {
    id: "u150",
    date: "2026-11-03",
    title: "Dropping a file next to the Study Vault no longer makes the browser open it and leave the app",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Dropping a file next to the Study Vault no longer makes the browser open it and leave the app",
    points: [

    ]
  },
  {
    id: "u149",
    date: "2026-11-03",
    title: "You can now drop files or whole folders anywhere on the Study Vault and review them before they are added",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "You can now drop files or whole folders anywhere on the Study Vault and review them before they are added",
    points: [

    ]
  },
  {
    id: "u148",
    date: "2026-11-03",
    title: "You can now drop several files on a subject in the Vault and review them before they are added",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "You can now drop several files on a subject in the Vault and review them before they are added",
    points: [

    ]
  },
  {
    id: "u147",
    date: "2026-11-03",
    title: "You can now drag and drop a file onto the upload box when adding vault material",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "You can now drag and drop a file onto the upload box when adding vault material",
    points: [

    ]
  },
  {
    id: "u146",
    date: "2026-11-03",
    title: "The sync status now shows when your phone last synced, and signing out clears any unanswered sign-in question",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The sync status now shows when your phone last synced, and signing out clears any unanswered sign-in question",
    points: [

    ]
  },
  {
    id: "u145",
    date: "2026-11-03",
    title: "The app keeps working offline after an update that was interrupted by a bad connection, and \"Back online\" no longer mentions cloud sync when you're not signed in",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The app keeps working offline after an update that was interrupted by a bad connection, and \"Back online\" no longer mentions cloud sync when you're not signed in",
    points: [

    ]
  },
  {
    id: "u144",
    date: "2026-11-03",
    title: "Signing in on a phone that already has data can no longer overwrite your account before you choose, even on a slow or lost connection, and Undo now leaves your account as it was",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Signing in on a phone that already has data can no longer overwrite your account before you choose, even on a slow or lost connection, and Undo now leaves your account as it was",
    points: [

    ]
  },
  {
    id: "u143",
    date: "2026-11-03",
    title: "When your phone's storage is full, syncing no longer overwrites your account with older tasks and links, and you get a clear message",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When your phone's storage is full, syncing no longer overwrites your account with older tasks and links, and you get a clear message",
    points: [

    ]
  },
  {
    id: "u142",
    date: "2026-11-03",
    title: "If a sync replaces or removes your tasks or vault items, you can now undo it from a toast or from Settings",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "If a sync replaces or removes your tasks or vault items, you can now undo it from a toast or from Settings",
    points: [

    ]
  },
  {
    id: "u141",
    date: "2026-11-03",
    title: "The sync badge now says when changes are waiting and sends them as soon as you're back online",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The sync badge now says when changes are waiting and sends them as soon as you're back online",
    points: [

    ]
  },
  {
    id: "u140",
    date: "2026-10-31",
    title: "Calendar: you can now add a task on any date, including past days",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Calendar: you can now add a task on any date, including past days",
    points: [

    ]
  },
  {
    id: "u139",
    date: "2026-10-31",
    title: "Removed the 'Next deadline' task card from Today after classes end",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Removed the 'Next deadline' task card from Today after classes end",
    points: [

    ]
  },
  {
    id: "u138",
    date: "2026-10-31",
    title: "Double-clicking or double-tapping a date in the Calendar now opens a card with that day's tasks and an Add button",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Double-clicking or double-tapping a date in the Calendar now opens a card with that day's tasks and an Add button",
    points: [

    ]
  },
  {
    id: "u137",
    date: "2026-10-31",
    title: "Double-tapping a date in the Calendar now reliably opens Add Task or shows that day's list on phones",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Double-tapping a date in the Calendar now reliably opens Add Task or shows that day's list on phones",
    points: [

    ]
  },
  {
    id: "u136",
    date: "2026-10-31",
    title: "Delete, remove and end-holiday buttons now ask inside the app, so they no longer silently do nothing in the installed app",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Delete, remove and end-holiday buttons now ask inside the app, so they no longer silently do nothing in the installed app",
    points: [

    ]
  },
  {
    id: "u135",
    date: "2026-10-31",
    title: "The app now shows the official Clarity Desk logo in the top bar and welcome screen",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The app now shows the official Clarity Desk logo in the top bar and welcome screen",
    points: [

    ]
  },
  {
    id: "u134",
    date: "2026-10-31",
    title: "Clear schedule and Delete class now work in the installed app instead of silently doing nothing",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Clear schedule and Delete class now work in the installed app instead of silently doing nothing",
    points: [

    ]
  },
  {
    id: "u133",
    date: "2026-10-31",
    title: "A cleared timetable no longer comes back when you leave and reopen the app",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A cleared timetable no longer comes back when you leave and reopen the app",
    points: [

    ]
  },
  {
    id: "u132",
    date: "2026-10-31",
    title: "Double-tap a date on the calendar to jump to its list or add something to an empty day",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Double-tap a date on the calendar to jump to its list or add something to an empty day",
    points: [

    ]
  },
  {
    id: "u131",
    date: "2026-10-31",
    title: "Signing in on a phone that already has data now asks before mixing it with your account",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Signing in on a phone that already has data now asks before mixing it with your account",
    points: [

    ]
  },
  {
    id: "u130",
    date: "2026-10-31",
    title: "Syncing between devices no longer risks repeated saves or merged folders",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Syncing between devices no longer risks repeated saves or merged folders",
    points: [

    ]
  },
  {
    id: "u129",
    date: "2026-10-31",
    title: "Your tasks and vault no longer overwrite each other when you use two devices",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Your tasks and vault no longer overwrite each other when you use two devices",
    points: [

    ]
  },
  {
    id: "u128",
    date: "2026-10-31",
    title: "Explain why Google sign-in sometimes shows no account list",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Explain why Google sign-in sometimes shows no account list",
    points: [

    ]
  },
  {
    id: "u127",
    date: "2026-10-30",
    title: "Give the app icon a polished, premium look like native Mac apps",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The home screen, dock, install and browser tab icons now use a smooth squircle with a soft gradient and a thin light edge.",
    points: [
      "The \"C\" and brand colours are the same, and notification icons are unchanged."
    ]
  },
  {
    id: "u126",
    date: "2026-10-30",
    title: "Keep a student's nudge setting if the settings form is missing a field",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep a student's nudge setting if the settings form is missing a field",
    points: [

    ]
  },
  {
    id: "u125",
    date: "2026-10-30",
    title: "Add optional gentle nudges for tasks with no deadline",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "Students can turn on a friendly reminder (every day, every 2 days or weekly, at a time they pick) that suggests one ongoing task at a time.",
    points: [
      "Off by default."
    ]
  },
  {
    id: "u124",
    date: "2026-10-29",
    title: "Link icons in the Study Vault now show the whole chain, not half of it",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Link icons in the Study Vault now show the whole chain, not half of it",
    points: [

    ]
  },
  {
    id: "u123",
    date: "2026-10-29",
    title: "Daily Briefing tells you your day in one line, and the Study Vault is easier to use on phones",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The briefing now opens with a summary like \"2 classes left, 1 task due, nothing urgent\", shows the next class, hides empty sections and zero counts, and adds a Tomorrow card.",
    points: [
      "In the Study Vault, one Add button replaces three, and subjects open and close from their name so long lists fit on a phone."
    ]
  },
  {
    id: "u122",
    date: "2026-10-29",
    title: "Daily Briefing and Study Vault now open as their own pages",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Each page has its own title, the shared tab bar is gone, and only the page you are on is highlighted in the menu.",
    points: [
      "On phones, tapping Study Vault in More after reading the briefing now opens the vault, not the briefing again."
    ]
  },
  {
    id: "u121",
    date: "2026-10-29",
    title: "The tidy up your desk screen now explains itself in plain words.",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The tidy up your desk screen now explains itself in plain words.",
    points: [

    ]
  },
  {
    id: "u120",
    date: "2026-10-29",
    title: "New students now get a quick look around the app and set things up one step at a time.",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "New students now get a quick look around the app and set things up one step at a time.",
    points: [

    ]
  },
  {
    id: "u119",
    date: "2026-10-28",
    title: "Scans now warn you when a backup AI read your timetable, and attendance scans highlight any subject whose counts went down since your last save.",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Scans now warn you when a backup AI read your timetable, and attendance scans highlight any subject whose counts went down since your last save.",
    points: [

    ]
  },
  {
    id: "u118",
    date: "2026-10-28",
    title: "Attendance scans now double-check with a second AI when a subject's counts don't add up to its total, and keep the answer that adds up better.",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Attendance scans now double-check with a second AI when a subject's counts don't add up to its total, and keep the answer that adds up better.",
    points: [

    ]
  },
  {
    id: "u117",
    date: "2026-10-28",
    title: "Timetable scans now show how long they usually take, count the seconds, and can be cancelled. Attendance scans also say how long they usually take.",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Timetable scans now show how long they usually take, count the seconds, and can be cancelled. Attendance scans also say how long they usually take.",
    points: [

    ]
  },
  {
    id: "u116",
    date: "2026-10-28",
    title: "Blurry or very small photos now get a quick warning before scanning, so you can retake them for a better timetable, attendance or syllabus scan, or scan them anyway.",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Blurry or very small photos now get a quick warning before scanning, so you can retake them for a better timetable, attendance or syllabus scan, or scan them anyway.",
    points: [

    ]
  },
  {
    id: "u115",
    date: "2026-10-28",
    title: "Timetable photo scans finish sooner: the AI starts reading the photo while your phone is still checking it, with the same accuracy as before.",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Timetable photo scans finish sooner: the AI starts reading the photo while your phone is still checking it, with the same accuracy as before.",
    points: [

    ]
  },
  {
    id: "u114",
    date: "2026-10-28",
    title: "Red warnings, like overdue tasks and error messages, are easier to read in the light theme with every accent colour.",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Red warnings, like overdue tasks and error messages, are easier to read in the light theme with every accent colour.",
    points: [

    ]
  },
  {
    id: "u113",
    date: "2026-10-28",
    title: "Buttons, chat bubbles, toasts and syllabus ticks are easier to read, especially in dark mode, and the light rose and apricot accents are a little deeper so their text stands out.",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Buttons, chat bubbles, toasts and syllabus ticks are easier to read, especially in dark mode, and the light rose and apricot accents are a little deeper so their text stands out.",
    points: [

    ]
  },
  {
    id: "u112",
    date: "2026-10-28",
    title: "Clarity Desk opens a little faster again: the timetable photo reader now loads the first time you scan a timetable instead of on every start-up. It still works offline and reads timetables exactly as before.",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Clarity Desk opens a little faster again: the timetable photo reader now loads the first time you scan a timetable instead of on every start-up. It still works offline and reads timetables exactly as before.",
    points: [

    ]
  },
  {
    id: "u111",
    date: "2026-10-28",
    title: "Clarity Desk opens a little faster: the attendance photo scan and the syllabus scan now load the first time you use them instead of on every start-up. They still work offline and read photos the same way.",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Clarity Desk opens a little faster: the attendance photo scan and the syllabus scan now load the first time you use them instead of on every start-up. They still work offline and read photos the same way.",
    points: [

    ]
  },
  {
    id: "u110",
    date: "2026-10-28",
    title: "Clarity Desk opens a little faster: Ask Desk now loads the first time you use it instead of on every start-up. It still works offline and gives the same answers.",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Clarity Desk opens a little faster: Ask Desk now loads the first time you use it instead of on every start-up. It still works offline and gives the same answers.",
    points: [

    ]
  },
  {
    id: "u109",
    date: "2026-10-28",
    title: "Deadline labels now read \"Due today\" and \"Due tomorrow\" in plain sentence case across Today, Tasks and the study plan, and some leftover unused code was tidied away.",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Deadline labels now read \"Due today\" and \"Due tomorrow\" in plain sentence case across Today, Tasks and the study plan, and some leftover unused code was tidied away.",
    points: [

    ]
  },
  {
    id: "u108",
    date: "2026-10-28",
    title: "Clarity Desk starts up a little lighter: an old, unused notification system was removed, so the app loads one less script and the offline helper no longer downloads anything extra. Your reminders work exactly as before.",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Clarity Desk starts up a little lighter: an old, unused notification system was removed, so the app loads one less script and the offline helper no longer downloads anything extra. Your reminders work exactly as before.",
    points: [

    ]
  },
  {
    id: "u107",
    date: "2026-10-28",
    title: "Today is calmer and easier to read. The class card now shows just what matters: the class in progress with time left and a progress line, the next class with its start time, or your next deadline once classes are over. Small labels are quieter, red is only used for overdue work, the dots on your class list sit neatly on the line, and greetings have more variety. With reduced motion turned on, pages no longer fade in.",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today is calmer and easier to read. The class card now shows just what matters: the class in progress with time left and a progress line, the next class with its start time, or your next deadline once classes are over. Small labels are quieter, red is only used for overdue work, the dots on your class list sit neatly on the line, and greetings have more variety. With reduced motion turned on, pages no longer fade in.",
    points: [

    ]
  },
  {
    id: "u106",
    date: "2026-10-28",
    title: "The holiday palm now sways smoothly and no longer jumps back when Today refreshes",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The holiday palm now sways smoothly and no longer jumps back when Today refreshes",
    points: [

    ]
  },
  {
    id: "u105",
    date: "2026-10-28",
    title: "Holiday mode feels more like a holiday: a soft sunset on Today, no countdown or notice nudges during the break, and a welcome-back card on your first day back",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Holiday mode feels more like a holiday: a soft sunset on Today, no countdown or notice nudges during the break, and a welcome-back card on your first day back",
    points: [

    ]
  },
  {
    id: "u104",
    date: "2026-10-28",
    title: "Dev Notes are tidier: the version number at the end of each note is gone, and each note still shows its date",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Dev Notes are tidier: the version number at the end of each note is gone, and each note still shows its date",
    points: [

    ]
  },
  {
    id: "u103",
    date: "2026-10-28",
    title: "Holiday mode now has start and end dates, a calm holiday look, an End early button, and a holiday Daily Briefing that still shows every real deadline",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Holiday mode now has start and end dates, a calm holiday look, an End early button, and a holiday Daily Briefing that still shows every real deadline",
    points: [

    ]
  },
  {
    id: "u102",
    date: "2026-10-28",
    title: "Fix: reports now show the right app version, and a report saved offline is kept (with a small screenshot) until it is sent",
    category: "Fix",
    tag: "Fix",
    tagColor: "var(--red)",
    summary: "Fix: reports now show the right app version, and a report saved offline is kept (with a small screenshot) until it is sent",
    points: [

    ]
  },
  {
    id: "u101",
    date: "2026-10-28",
    title: "New: Report a problem now sends your message straight to the developer",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "New: Report a problem now sends your message straight to the developer",
    points: [

    ]
  },
  {
    id: "u100",
    date: "2026-10-28",
    title: "New: Report a problem now opens a small form (bug, feedback or idea, with an optional screenshot) that goes straight to the developer",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "New: Report a problem now opens a small form (bug, feedback or idea, with an optional screenshot) that goes straight to the developer",
    points: [

    ]
  },
  {
    id: "u99",
    date: "2026-10-28",
    title: "New: the welcome screen now pops in with a small animation and a nudging arrow, and the tour cards slide in as you swipe",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "New: the welcome screen now pops in with a small animation and a nudging arrow, and the tour cards slide in as you swipe",
    points: [

    ]
  },
  {
    id: "u98",
    date: "2026-10-28",
    title: "New: simpler welcome screen with Explore and Log in, plus a swipeable tour; welcome no longer gets cut off on short screens",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "New: simpler welcome screen with Explore and Log in, plus a swipeable tour; welcome no longer gets cut off on short screens",
    points: [

    ]
  },
  {
    id: "u97",
    date: "2026-10-28",
    title: "New: press and hold a task to select several and delete them, with Undo; finished tasks now fold into a Completed section",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "New: press and hold a task to select several and delete them, with Undo; finished tasks now fold into a Completed section",
    points: [

    ]
  },
  {
    id: "u96",
    date: "2026-10-28",
    title: "Fix: changes to your tasks and settings on one device now show up on your other devices",
    category: "Fix",
    tag: "Fix",
    tagColor: "var(--red)",
    summary: "Fix: changes to your tasks and settings on one device now show up on your other devices",
    points: [

    ]
  },
  {
    id: "u95",
    date: "2026-10-28",
    title: "New: open the app as ?timing to see what made it slow to load",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "Opening claritydesk.web.app/?timing shows a small panel with what the visit waited on: when the page arrived, when the screen was first drawn, when the app was ready, and which server and file took longest.",
    points: [
      "It uses the browser's own timing data; nothing is saved or sent. It is for tracking down slow first visits on phones.",
      "Test: verify_timing_view.mjs (only with ?timing, no storage or network calls, text escaped, init marks when the app is ready)."
    ]
  },
  {
    id: "u94",
    date: "2026-10-28",
    title: "The app's screen appears a little sooner on first open",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "style.css no longer imports the fonts itself.",
    points: [
      "The page's <head> already loads them (Spline Sans Mono added there), and the import made the browser download style.css before it could even ask for the fonts.",
      "chore side: the old GitHub \"Background Push Notifications\" job no longer runs every 15 minutes. Reminders come from push-worker (Cloudflare); this job's secret has been invalid since at least 2026-10-10, and it reads every user's whole document per run, which would pass Firestore's free daily reads at about 260 users. It can still be run by hand.",
      "Tests: verify_hosting_files.mjs (no @import in style.css, all five fonts in the <head> link); verify_push_notifications.mjs now checks the job is manual-only."
    ]
  },
  {
    id: "u93",
    date: "2026-10-27",
    title: "The app now loads much faster on networks that reach our host slowly",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Some Indian networks reach Firebase Hosting's CDN at a few KB per second or not at all, while Cloudflare is fast.",
    points: [
      "index.html / 404.html: style.css and app.js from jsDelivr, pinned to the exact deployed git commit, with onerror fallbacks to this site.",
      "sw.js: precaches the jsDelivr copies (offline unchanged).",
      "scripts/ship.mjs: points the pages at HEAD's commit when app files changed (own chore: commit), and after pushing checks jsDelivr serves exactly those files before deploying.",
      "tests/serve.mjs: local tests keep running the working tree.",
      "tests/verify_hosting_files.mjs: one commit everywhere, fallbacks, precache, jsDelivr copies also published here."
    ]
  },
  {
    id: "u92",
    date: "2026-10-27",
    title: "The app starts downloading its data at the same time as the app itself",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "index.html and 404.html now preload app.js and data.js from <head>.",
    points: [
      "Before, data.js was only found once app.js had fully arrived, which cost one extra wait on a slow connection.",
      "Test: verify_hosting_files.mjs checks the preload URLs match the real script URLs (a mismatch would download app.js twice)."
    ]
  },
  {
    id: "u91",
    date: "2026-10-27",
    title: "Make the app's first load lighter: it downloads each file only once",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Trade-off: WhatsApp/zip import needs one online use before it works offline.",
    points: [
      "sw.js: the install step now precaches the exact URLs the page requests (app.js?v=229, style.css?v=229, firebase-config.js?v=229, the five head icons with ?v=229), each once, so the second fetch is served from the browser's HTTP cache instead of the network.",
      "sw.js: deadline-import.js, deadline-import-worker.js and vendor/jszip.min.js are no longer precached; they are cached on first use.",
      "scripts/ship.mjs: the version bump and the ?v= consistency check now cover sw.js too, and the runtime file set strips ?v=N.",
      "tests: published-file check strips ?v=N; new checks for duplicate precache URLs and ?v= matching CACHE_NAME; the import test now expects first-use caching.",
      "PROJECT_MEMORY.md updated."
    ]
  },
  {
    id: "u90",
    date: "2026-10-27",
    title: "On a slow connection the app now starts in about 3 seconds instead of 9",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The 3-second wait from the last update happened three times in a row (page, then app.js, then data.js).",
    points: [
      "Now, once one file has had to come from the saved copy, the next ones use their saved copies straight away for 30 seconds. A fast answer from Clarity Desk itself ends that early; fast answers from Google's Firebase files or a 404 don't.",
      "Also keeps the service worker alive until a late download is saved, so the next open really gets the newer copy.",
      "Tests: verify_sw_network_timeout.mjs (+4 checks), pwa-smoke test 5 (stalled network: app starts in < 5 s; 9.2 s before, 3.2 s now)."
    ]
  },
  {
    id: "u89",
    date: "2026-10-27",
    title: "The installed app now opens in about 3 seconds on a slow connection",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "If the network is very slow, Clarity Desk opens from the copy already saved on your phone instead of waiting, and still picks up the newest version in the background for next time.",
    points: [

    ]
  },
  {
    id: "u88",
    date: "2026-10-27",
    title: "Keep bigger Study Vault files on your phone: up to 10 MB each, without filling the app's storage",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Uploaded notes now live in the browser's own file storage on this device instead of the small shared app storage.",
    points: [
      "Files you already saved move over by themselves, each one checked before the old copy is replaced. Backups still include your files (up to 30 MB, smallest first). Nothing new goes to the cloud."
    ]
  },
  {
    id: "u87",
    date: "2026-10-27",
    title: "Add many files and links to the Study Vault at once, with search and a storage meter",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "Pick or drop several files, or paste links from a WhatsApp message, check the list, and add them in one go.",
    points: [
      "Search your vault by subject, name or type. Each item shows a PDF, VIDEO or DRIVE tag, and a meter shows how full your phone's storage is. Unsafe links can no longer be opened from the vault."
    ]
  },
  {
    id: "u86",
    date: "2026-10-27",
    title: "Get a reminder offer right after you add your first class",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Get a reminder offer right after you add your first class",
    points: [

    ]
  },
  {
    id: "u85",
    date: "2026-10-27",
    title: "Save the study links from your WhatsApp class group straight into Subject Hubs",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When you import a class group chat, Clarity Desk now also lists the Drive, Docs, Classroom, YouTube and PDF links shared in it.",
    points: [
      "Pick the ones you want, check the subject, and they're added to Subject Hubs. Links you already saved aren't added again, and you can undo. You can also start from the new \"Import links from WhatsApp\" button in the Study Vault."
    ]
  },
  {
    id: "u84",
    date: "2026-10-27",
    title: "Clarity Desk now tells you when your desk couldn't sync to your account",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "If a change can't reach your account (not just being offline), the status shows \"Sync failed · Saved here\" and you get one message saying everything is still on your phone and it will try again.",
    points: [
      "When a later sync works, it goes back to \"Cloud synced\"."
    ]
  },
  {
    id: "u83",
    date: "2026-10-27",
    title: "Opened Clarity Desk from Instagram or Facebook? It now helps you open it in Chrome",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Browsers inside Instagram, Facebook and similar apps can forget your desk when they close, and Google sign-in doesn't work there.",
    points: [
      "Clarity Desk now shows a card with a one-tap \"Open in Chrome\" on Android, simple steps on iPhone, and a Copy link button."
    ]
  },
  {
    id: "u82",
    date: "2026-10-27",
    title: "Study Vault files no longer break your sync, and you're told when a file can't be saved",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Files up to 1 MB can be added to the Study Vault; bigger ones get a message suggesting a Google Drive link instead.",
    points: [
      "If your phone's storage for Clarity Desk is full, the vault now says the file wasn't saved instead of showing \"saved\". Uploaded files stay on the phone that added them, so a big file can no longer stop your tasks and attendance from syncing. Other devices show \"On another device\" for those files."
    ]
  },
  {
    id: "u81",
    date: "2026-10-27",
    title: "See how many classes you can miss before you set anything up",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Type the classes you attended and held from your college portal, on the welcome screen or on Today, and Clarity Desk tells you straight away how many you can miss and still stay at your target, or how many you need to attend in a row to get back to it.",
    points: [
      "Nothing is saved."
    ]
  },
  {
    id: "u80",
    date: "2026-10-27",
    title: "If you only looked around on an old Clarity Desk address, it now takes you straight to the new one",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Settings the app saves on its own during a visit (attendance mode, date-fix marker, which reminders were already shown) no longer count as a saved desk, so they no longer keep you on the old address.",
    points: [

    ]
  },
  {
    id: "u79",
    date: "2026-10-27",
    title: "Clarity Desk now lives at one address, claritydesk.web.app, and helps you move your desk there",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Opening an old address with nothing saved now goes straight to claritydesk.web.app.",
    points: [
      "If your desk is saved on the old address, you stay there and see a card that helps you move it: sign in, or download a backup and restore it at the new address."
    ]
  },
  {
    id: "u78",
    date: "2026-10-26",
    title: "You can now sign in with an email and password if you prefer",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "In Settings → Sign In with Email, tap \"Sign in with a password\" to sign in or create an account with a password.",
    points: [
      "\"Forgot password?\" emails you a reset link."
    ]
  },
  {
    id: "u77",
    date: "2026-10-26",
    title: "You can now sign in with any email address, not just Google",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Settings has a new \"Sign In with Email\" button.",
    points: [
      "Type your email, tap the link we send you, and your desk syncs across devices. No password needed.",
      "On iPhone, email links open in Safari rather than the home-screen app. So the app has a \"Paste sign-in link\" box, and a link opened in another browser is never used up until you choose where to sign in."
    ]
  },
  {
    id: "u76",
    date: "2026-10-26",
    title: "Clarity Desk now offers to install itself, and shows simple steps for your phone or computer so reminders really arrive",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When you open the site in a browser, a small card offers to install Clarity Desk: one tap on Android, Windows and Mac Chrome/Edge, short steps on iPhone (Add to Home Screen) and Mac Safari (Add to Dock).",
    points: [
      "\"Not now\" hides it for two weeks. After you turn reminders on, a short guide for your exact device shows the settings that most often hide reminders (battery saver and Autostart on Android, keeping the browser running on Windows, Persistent alerts on Mac, Focus on iPhone), with a \"Send a test\" button. Settings has a \"Make sure they arrive\" button to open it again."
    ]
  },
  {
    id: "u75",
    date: "2026-10-26",
    title: "Tap Study Resources at the top of a subject to jump straight to its links",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Tap Study Resources at the top of a subject to jump straight to its links",
    points: [

    ]
  },
  {
    id: "u74",
    date: "2026-10-26",
    title: "Picking several subject cards to remove no longer unticks them on its own",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Picking several subject cards to remove no longer unticks them on its own",
    points: [

    ]
  },
  {
    id: "u73",
    date: "2026-10-26",
    title: "Reminders on laptops and Android now offer to install Clarity Desk first, so they pop up as Clarity Desk with its logo",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Turning on reminders now shows an \"Install app\" step when the browser can install Clarity Desk.",
    points: [
      "\"Use browser\" still turns them on without installing. The turn-on sheet also says \"this device\" instead of \"this phone\"."
    ]
  },
  {
    id: "u72",
    date: "2026-10-25",
    title: "Adding a dated task from Today's quick-add box now offers closed-app reminders, and turning them on never gets stuck",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Found while testing on an iPhone simulator: the quick \"+ Add a task\" box on Today saved deadlines but never offered to turn reminders on, and if a phone's push service doesn't answer, \"Turn on\" now stops after 20 seconds with a clear message instead of waiting forever.",
    points: [
      "The push key is also fetched as soon as the sheet opens, so on iPhone the sign-up follows the \"Allow\" tap straight away."
    ]
  },
  {
    id: "u71",
    date: "2026-10-25",
    title: "The \"Day Before\" deadline reminder setting now says \"(Morning)\", matching when it actually arrives",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "It comes at your morning summary time (8 AM unless you changed it), the same as \"Same Day (Morning)\".",
    points: [
      "The old \"(09:00)\" label was never right."
    ]
  },
  {
    id: "u70",
    date: "2026-10-25",
    title: "WhatsApp import now shows how many chat messages it skipped, and Settings has a \"Tell me what breaks\" button",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The deadline review now says how many messages had no deadline in them (the \"ok\"s, \"thanks\" and photos), and Settings has a Report a problem button that opens a short form with only the app version and device type filled in.",
    points: [
      "Class reminders from the older Google sign-in push now show 12-hour times too."
    ]
  },
  {
    id: "u69",
    date: "2026-10-25",
    title: "Class and deadline reminders now arrive even when the app is closed",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Turn them on once (no sign-in needed) and class reminders, plus a morning reminder on the day a deadline is due, reach your phone with Clarity Desk closed.",
    points: [
      "Only each reminder's text and time leave your phone, never your chats."
    ]
  },
  {
    id: "u68",
    date: "2026-10-25",
    title: "Clarity Desk now also opens at claritydesk.web.app, an easier address to remember. The old address keeps working. Your data doesn't move on its own: back up in Settings on the old address, then restore it on the new one.",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Clarity Desk now also opens at claritydesk.web.app, an easier address to remember. The old address keeps working. Your data doesn't move on its own: back up in Settings on the old address, then restore it on the new one.",
    points: [

    ]
  },
  {
    id: "u67",
    date: "2026-10-25",
    title: "Clean up desk no longer merges numbered subjects like \"Open Elective 1\" and \"Open Elective 2\" into one card. They always stay separate, while real typos like \"Open Electiv 1\" are still merged.",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Clean up desk no longer merges numbered subjects like \"Open Elective 1\" and \"Open Elective 2\" into one card. They always stay separate, while real typos like \"Open Electiv 1\" are still merged.",
    points: [

    ]
  },
  {
    id: "u66",
    date: "2026-10-25",
    title: "\"Load Sample Template\" now works inside in-app browsers (like the ones that open links from WhatsApp or Instagram). It asks you to confirm in the app's own dialog instead of a browser pop-up that those browsers silently blocked.",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "\"Load Sample Template\" now works inside in-app browsers (like the ones that open links from WhatsApp or Instagram). It asks you to confirm in the app's own dialog instead of a browser pop-up that those browsers silently blocked.",
    points: [

    ]
  },
  {
    id: "u65",
    date: "2026-10-25",
    title: "The 75% target mark on each subject's attendance ring is now a softer, thinner line, so it reads as a guide instead of a glitch.",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The 75% target mark on each subject's attendance ring is now a softer, thinner line, so it reads as a guide instead of a glitch.",
    points: [

    ]
  },
  {
    id: "u64",
    date: "2026-10-25",
    title: "Subjects no longer show \"Duplicate subject cards found\" when there is nothing to clean up. The banner and the red dot on Manage now appear only when Clean up desk would actually remove or merge something, and real duplicates like \"Data Structure\" and \"Data Structures\" are now caught.",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Subjects no longer show \"Duplicate subject cards found\" when there is nothing to clean up. The banner and the red dot on Manage now appear only when Clean up desk would actually remove or merge something, and real duplicates like \"Data Structure\" and \"Data Structures\" are now caught.",
    points: [

    ]
  },
  {
    id: "u63",
    date: "2026-10-23",
    title: "New holiday mode: turn it on in Settings during a break and your classes are hidden from Today, the Calendar and reminders, with an optional end date. Nothing is deleted and your attendance % stays as it is. Tap \"Resume classes\" any time to bring everything back.",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "New holiday mode: turn it on in Settings during a break and your classes are hidden from Today, the Calendar and reminders, with an optional end date. Nothing is deleted and your attendance % stays as it is. Tap \"Resume classes\" any time to bring everything back.",
    points: [

    ]
  },
  {
    id: "u62",
    date: "2026-10-21",
    title: "Calendar is easier to use: tap a day and add a deadline for that date, see what's due in the next 7 days under the month, and swipe left or right to change month. Today has a ring, the day you pick is filled in, past days are greyed, and each day shows up to 3 dots then \"+N\". A calendar left open overnight now comes back on today, and the + button no longer covers \"Set Up Timetable\".",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Calendar is easier to use: tap a day and add a deadline for that date, see what's due in the next 7 days under the month, and swipe left or right to change month. Today has a ring, the day you pick is filled in, past days are greyed, and each day shows up to 3 dots then \"+N\". A calendar left open overnight now comes back on today, and the + button no longer covers \"Set Up Timetable\".",
    points: [

    ]
  },
  {
    id: "u61",
    date: "2026-10-20",
    title: "Today is easier to scan when you have lots of classes and tasks: it shows up to 4 classes (the ones that need you first) and 4 tasks, each with a \"+N more\" link to the full page. The attendance card now has one short line, the \"mark this class\" row is smaller on computers, and the clock is gone from the top bar. Add Task now asks only for subject, title and due date, with type, marks, priority and notes under \"More details\".",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today is easier to scan when you have lots of classes and tasks: it shows up to 4 classes (the ones that need you first) and 4 tasks, each with a \"+N more\" link to the full page. The attendance card now has one short line, the \"mark this class\" row is smaller on computers, and the clock is gone from the top bar. Add Task now asks only for subject, title and due date, with type, marks, priority and notes under \"More details\".",
    points: [

    ]
  },
  {
    id: "u60",
    date: "2026-10-20",
    title: "Today is calmer: before you add a timetable it shows just your greeting, the Get started card and your tasks. The class schedule and attendance cards appear once a timetable exists, and attendance stays hidden if you study on your own. The extra floating Add Task button is gone from Today (use the quick-add box), and the theme name and save status moved from the top bar into Desk Settings.",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today is calmer: before you add a timetable it shows just your greeting, the Get started card and your tasks. The class schedule and attendance cards appear once a timetable exists, and attendance stays hidden if you study on your own. The extra floating Add Task button is gone from Today (use the quick-add box), and the theme name and save status moved from the top bar into Desk Settings.",
    points: [

    ]
  },
  {
    id: "u59",
    date: "2026-10-20",
    title: "New Calendar view: see your classes, deadlines and tasks by date in a month grid. Open it from the sidebar, or from More on your phone. Tap a date to see that day's list, and tap anything to open it. It only shows what you already have, so nothing new to set up, and it works offline.",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "New Calendar view: see your classes, deadlines and tasks by date in a month grid. Open it from the sidebar, or from More on your phone. Tap a date to see that day's list, and tap anything to open it. It only shows what you already have, so nothing new to set up, and it works offline.",
    points: [

    ]
  },
  {
    id: "u58",
    date: "2026-10-20",
    title: "Add your syllabus faster: in any subject, tap Add topics, then \"Scan a photo or PDF\". Clarity Desk reads the topics (and any marks or important stars) from your syllabus and shows you the list to check and fix before anything is saved. Pasting still works offline.",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "Add your syllabus faster: in any subject, tap Add topics, then \"Scan a photo or PDF\". Clarity Desk reads the topics (and any marks or important stars) from your syllabus and shows you the list to check and fix before anything is saved. Pasting still works offline.",
    points: [

    ]
  },
  {
    id: "u57",
    date: "2026-10-20",
    title: "Ask Desk now knows your syllabus. Ask \"how much syllabus is left\", \"what should I revise\", \"important topics left\", \"am I on track\" or \"have I done normalization\". \"What should I study today\" now picks three topics for you, by weightage and how close each exam is.",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Ask Desk now knows your syllabus. Ask \"how much syllabus is left\", \"what should I revise\", \"important topics left\", \"am I on track\" or \"have I done normalization\". \"What should I study today\" now picks three topics for you, by weightage and how close each exam is.",
    points: [

    ]
  },
  {
    id: "u56",
    date: "2026-10-20",
    title: "Track your syllabus: open any subject, paste its topics, and tick each one as done and then revised. Mark topics High, Medium or Low, or add marks, so the progress bar shows how much of the exam you have covered. Set an exam date per subject, see your syllabus progress on Today, and get a small \"well done\" when you finish or fully revise a subject. Studying on your own? Add a subject by name from Subject Hubs.",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Track your syllabus: open any subject, paste its topics, and tick each one as done and then revised. Mark topics High, Medium or Low, or add marks, so the progress bar shows how much of the exam you have covered. Set an exam date per subject, see your syllabus progress on Today, and get a small \"well done\" when you finish or fully revise a subject. Studying on your own? Add a subject by name from Subject Hubs.",
    points: [

    ]
  },
  {
    id: "u55",
    date: "2026-10-20",
    title: "feat: calm celebration card for all tasks done, attendance back on target, and countdown milestones",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "feat: calm celebration card for all tasks done, attendance back on target, and countdown milestones",
    points: [

    ]
  },
  {
    id: "u54",
    date: "2026-10-20",
    title: "Studying on your own? Pick \"I study on my own\" when you start (or in Settings) and Today skips the timetable and attendance setup and focuses on your tasks. The countdown now works for any exam: type GATE, Boards or anything else in Settings, and Today cheers you on as the date gets closer, with a reminder at 30, 14, 7, 3 and 1 days left. The low attendance alert is friendlier, and the tab icon refreshes properly after updates. (v194)",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Studying on your own? Pick \"I study on my own\" when you start (or in Settings) and Today skips the timetable and attendance setup and focuses on your tasks. The countdown now works for any exam: type GATE, Boards or anything else in Settings, and Today cheers you on as the date gets closer, with a reminder at 30, 14, 7, 3 and 1 days left. The low attendance alert is friendlier, and the tab icon refreshes properly after updates. (v194)",
    points: [

    ]
  },
  {
    id: "u53",
    date: "2026-10-20",
    title: "Today is less crowded: the class in the big card no longer repeats in the schedule on phones, you can mark a finished class straight from the reminder at the top, attendance shows one clear sentence, and the extra Add button is gone so the + button no longer covers the last item. Adding a task is clearer: Subject lists your subjects plus General, Task Type lists the kind of work (General is now Other) and shows as buttons on phones, and the Due Date box lines up with Task Type. The WhatsApp import now explains how to share a chat straight to Clarity Desk on Android. (v193)",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today is less crowded: the class in the big card no longer repeats in the schedule on phones, you can mark a finished class straight from the reminder at the top, attendance shows one clear sentence, and the extra Add button is gone so the + button no longer covers the last item. Adding a task is clearer: Subject lists your subjects plus General, Task Type lists the kind of work (General is now Other) and shows as buttons on phones, and the Due Date box lines up with Task Type. The WhatsApp import now explains how to share a chat straight to Clarity Desk on Android. (v193)",
    points: [

    ]
  },
  {
    id: "u52",
    date: "2026-10-20",
    title: "Import deadlines from your WhatsApp class group: pick an exported chat or paste messages on the Tasks page, check what was found, and add the ones you want. The chat is read on your phone only and is never saved or uploaded. You can fix a title, date or time first, undo the import, or save the deadlines to your calendar. On Android you can share an exported chat straight to Clarity Desk. (v192)",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Import deadlines from your WhatsApp class group: pick an exported chat or paste messages on the Tasks page, check what was found, and add the ones you want. The chat is read on your phone only and is never saved or uploaded. You can fix a title, date or time first, undo the import, or save the deadlines to your calendar. On Android you can share an exported chat straight to Clarity Desk. (v192)",
    points: [

    ]
  },
  {
    id: "u51",
    date: "2026-10-20",
    title: "Scanning a timetable now sets up your subjects for you: only the subjects you scanned show in Subject Hubs, and each one gets its own Study Vault folder. Rows that are really a room, a teacher, a batch or a free period like Library or T&P are marked \"Not a subject\" before you save. After a rescan, old subjects that aren't in the new timetable can be hidden in one tap, and your attendance and vault files stay safe. (v191)",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Scanning a timetable now sets up your subjects for you: only the subjects you scanned show in Subject Hubs, and each one gets its own Study Vault folder. Rows that are really a room, a teacher, a batch or a free period like Library or T&P are marked \"Not a subject\" before you save. After a rescan, old subjects that aren't in the new timetable can be hidden in one tap, and your attendance and vault files stay safe. (v191)",
    points: [

    ]
  },
  {
    id: "u50",
    date: "2026-10-19",
    title: "Photo scans are faster and more reliable: the app now starts with the AI model that answers quickest and doesn't wait on an overloaded one, so most scans finish in 10 to 20 seconds. When your phone reads a timetable without the AI, rows it clearly misread are now marked for you to check. (v190)",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Photo scans are faster and more reliable: the app now starts with the AI model that answers quickest and doesn't wait on an overloaded one, so most scans finish in 10 to 20 seconds. When your phone reads a timetable without the AI, rows it clearly misread are now marked for you to check. (v190)",
    points: [

    ]
  },
  {
    id: "u49",
    date: "2026-10-19",
    title: "Timetable scans now read times like \"12:10am\" and \"9.00 to 10.55\" correctly, so classes no longer show up at midnight. Attendance scans highlight any subject whose numbers don't match the printed percentage or that appears twice, and lab subjects no longer get mixed up with the theory subject of the same name. (v189)",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Timetable scans now read times like \"12:10am\" and \"9.00 to 10.55\" correctly, so classes no longer show up at midnight. Attendance scans highlight any subject whose numbers don't match the printed percentage or that appears twice, and lab subjects no longer get mixed up with the theory subject of the same name. (v189)",
    points: [

    ]
  },
  {
    id: "u48",
    date: "2026-10-18",
    title: "Ask Desk now gives a correct answer when you have no safe skips and says \"next Sunday\" when that's what it means. Today reads better with one class and shows how many classes are left. The + button on the Timetable page now adds a class, the profile button shows a person icon instead of \"?\", the welcome card shows the new logo, and the top bar no longer overflows on mid-size screens. (v188)",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Ask Desk now gives a correct answer when you have no safe skips and says \"next Sunday\" when that's what it means. Today reads better with one class and shows how many classes are left. The + button on the Timetable page now adds a class, the profile button shows a person icon instead of \"?\", the welcome card shows the new logo, and the top bar no longer overflows on mid-size screens. (v188)",
    points: [

    ]
  },
  {
    id: "u47",
    date: "2026-10-15",
    title: "Attendance rings on Subjects now animate only when you open the page, not every few seconds",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Attendance rings on Subjects now animate only when you open the page, not every few seconds",
    points: [

    ]
  },
  {
    id: "u46",
    date: "2026-10-15",
    title: "Declutter now removes subjects that aren't in your timetable, and merges short-name duplicates like \"Prob & Stats\"",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Declutter now removes subjects that aren't in your timetable, and merges short-name duplicates like \"Prob & Stats\"",
    points: [

    ]
  },
  {
    id: "u45",
    date: "2026-10-15",
    title: "Calmer Today: each thing shows once, so the page is shorter and easier to read",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Calmer Today: each thing shows once, so the page is shorter and easier to read",
    points: [
      "Removed the row of number tiles at the top. Classes, tasks and attendance each already have their own section below, so the tiles only repeated them.",
      "Present / Absent now appear once: on the big card for the class that's on now, and in the schedule only for classes that have ended. The class on now says \"Now\" in the schedule. Upcoming classes have no buttons yet.",
      "Removed the \"0 of 0 completed\" bar from Tasks and the second Ask Desk box (the Ask Desk button at the top still opens it).",
      "Weekly Review shows on Saturday and Sunday. It's always under Attendance > Guidance.",
      "Your exam countdown stays as a small line under the greeting.",
      "Phones: study shortcuts moved off Today (they're in Study Vault under More).",
      "\"Clarity Desk\" in the header is one colour now."
    ]
  },
  {
    id: "u44",
    date: "2026-10-15",
    title: "New Clarity Desk logo, and notification icons that show properly on Android",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "New Clarity Desk logo, and notification icons that show properly on Android",
    points: [
      "New mark: an open C around one dot, the one thing to do right now. Used for the tab icon, home-screen icon, iPhone icon, the app header and the link preview image.",
      "The small notification icon in the Android status bar is now one clean white shape with room around it. The old \"CD\" letters were too detailed at that size and showed up as a smudge."
    ]
  },
  {
    id: "u43",
    date: "2026-10-15",
    title: "The timetable review screen explains plainly when the AI couldn't check your photo, and no longer says \"All fields structured\" above that warning",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The timetable review screen explains plainly when the AI couldn't check your photo, and no longer says \"All fields structured\" above that warning",
    points: [

    ]
  },
  {
    id: "u42",
    date: "2026-10-15",
    title: "Ask Desk understands everyday questions: \"can I bunk OS tomorrow?\", subject attendance, other days, exams, follow-ups; its buttons now open forms in front of the chat; scans try AI models that just failed last",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Ask Desk understands everyday questions: \"can I bunk OS tomorrow?\", subject attendance, other days, exams, follow-ups; its buttons now open forms in front of the chat; scans try AI models that just failed last",
    points: [

    ]
  },
  {
    id: "u41",
    date: "2026-10-15",
    title: "Calmer navigation: phone tabs cut to five with a More sheet, desktop sidebar folds to icons",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Calmer navigation: phone tabs cut to five with a More sheet, desktop sidebar folds to icons",
    points: [
      "Phone: bottom bar is now Today, Timetable, Subjects, Tasks, More. Notices, Study Vault, Daily Briefing and Settings sit in a More sheet; More lights up when you are on one of them.",
      "Desktop: sidebar folds into an icon rail (button at the bottom, or press [ ). Labels show on hover. Your choice is remembered on this device.",
      "Ask Desk opens with three starter prompts; the rest are behind \"More ideas\".",
      "Phone header drops the \"Saved locally\" badge (status is still in Settings).",
      "Motion is transform/opacity only and switches off with reduced motion."
    ]
  },
  {
    id: "u40",
    date: "2026-10-15",
    title: "Picking your exam date or briefing time in Settings no longer closes by itself when your desk syncs",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Picking your exam date or briefing time in Settings no longer closes by itself when your desk syncs",
    points: [

    ]
  },
  {
    id: "u39",
    date: "2026-10-15",
    title: "Picking your exam date or briefing time in Settings no longer closes by itself when your desk syncs",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A cloud sync arriving while a date, time or dropdown picker was open rebuilt the page under it, closing the picker and putting the old value back.",
    points: [
      "Page refreshes now wait until you leave the field, and unsaved Settings changes are kept through a refresh."
    ]
  },
  {
    id: "u38",
    date: "2026-10-15",
    title: "Clearing an attendance mark now stays cleared on all your signed-in devices",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A mark you cleared used to come back after the next sync.",
    points: [
      "A mark you cleared used to come back after the next sync.",
      "Deleted +1 taps and baselines came back the same way.",
      "Now each delete is sent to your cloud copy too."
    ]
  },
  {
    id: "u37",
    date: "2026-10-14",
    title: "Mark a class as OD or \"didn't happen\", add extra classes, and sort out old marks with no subject",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "More ways to record what really happened in class.",
    points: [
      "Tap ⋯ on a class in Attendance to mark it OD (waiting for the teacher) or Didn't happen.",
      "When the teacher decides, tap Accepted or Rejected on the OD. Until then it counts as absent, like on the ERP.",
      "A class that didn't happen isn't counted at all, the same as on the ERP.",
      "Add an extra or make-up class from the subject page with + Add extra class.",
      "Old marks the app couldn't match to a subject are listed in Settings, under Attendance, where you can pick the right subject."
    ]
  },
  {
    id: "u36",
    date: "2026-10-14",
    title: "See how many classes you can still miss this semester, and whether you're safe for the monthly defaulter list",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Plan ahead for the end of the semester and the monthly check.",
    points: [
      "Each subject shows how many more classes you can miss this semester and still finish at your target.",
      "When you scan your ERP, fill in Total sessions so this can be worked out.",
      "A lab that's falling behind now turns its subject card red too.",
      "The dashboard shows whether you're on track for this month's defaulter list.",
      "Low-attendance notifications now use the same percentage you see in the app."
    ]
  },
  {
    id: "u35",
    date: "2026-10-14",
    title: "Attendance now matches your college ERP exactly",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Your percentages are now worked out the same way as on the college ERP.",
    points: [
      "Percentages show two decimals, like the ERP, and 74.50% now counts as below 75%.",
      "Labs have their own percentage, shown on the matching subject.",
      "Classes you marked before an ERP scan are no longer counted twice.",
      "Your overall percentage includes every subject, labs too.",
      "The first time you open the app you'll see what changed, and you can keep the old numbers if you prefer. You can switch any time in Settings.",
      "Re-saving your timetable no longer clears classes you already marked today.",
      "The weekly review uses your own attendance target."
    ]
  },
  {
    id: "u34",
    date: "2026-10-14",
    title: "New here? Clarity Desk now starts by scanning your timetable, shows one setup card instead of three prompts, and hides old sample notices",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "\"Just look around\" are the other choices. Profile is asked later.",
    points: [
      "Welcome: \"Scan your timetable\" opens the camera; \"Add classes myself\" and",
      "Today with no timetable: one setup card, no Rest Day card, no row of",
      "Scan review names the lab groups it found and asks you to pick yours.",
      "Built-in sample notices hide after their date; empty board says so.",
      "Returning students with any saved data never see the welcome again.",
      "Header: clearer screen-reader labels for the save pill, logo and avatar.",
      "New test: tests/verify_onboarding_returning.mjs (in npm test)."
    ]
  },
  {
    id: "u33",
    date: "2026-10-14",
    title: "Fixed an error the app logged in the browser console on every load",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "never deploy again.",
    points: [
      "firebase.json: firebase-config.local.js added to hosting.ignore so it can",
      "index.html, 404.html: the optional local key file is requested only on",
      "tests/verify_hosting_files.mjs: the file is no longer a runtime file; it",
      "firebase-config.local.example.js: header comment no longer says the file"
    ]
  },
  {
    id: "u32",
    date: "2026-10-14",
    title: "Offline mode now works even when your network blocks Google servers, and the app opens offline after just one visit",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "an unreachable gstatic no longer fails the whole service worker.",
    points: [
      "sw.js: Firebase Messaging importScripts moved inside the existing try, so",
      "sw.js: offline fallbacks are awaited in turn (caches.match returns a",
      "Cache version v178 -> v179 (sw.js, index.html, 404.html)."
    ]
  },
  {
    id: "u31",
    date: "2026-10-13",
    title: "Date pickers no longer reset while open; Review fits on phones; attendance labels match everywhere (v177)",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Date pickers no longer reset while open; Review fits on phones; attendance labels match everywhere (v177)",
    points: [
      "Date pickers no longer reset while open; Review fits on phones; attendance labels match everywhere (v177)"
    ]
  },
  {
    id: "u30",
    date: "2026-10-13",
    title: "The date picker on Add task and Reschedule no longer flips or resets while open (v176)",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The date picker on Add task and Reschedule no longer flips or resets while open (v176)",
    points: [
      "The date picker on Add task and Reschedule no longer flips or resets while open (v176)"
    ]
  },
  {
    id: "u29",
    date: "2026-10-13",
    title: "Reschedule on Review no longer loses its date box, and Cancel now works (v175)",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Reschedule on Review no longer loses its date box, and Cancel now works (v175)",
    points: [
      "Reschedule on Review no longer loses its date box, and Cancel now works (v175)"
    ]
  },
  {
    id: "u28",
    date: "2026-10-13",
    title: "The due-date prompt when adding a task no longer vanishes after a few seconds \\ (v174)",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The due-date prompt when adding a task no longer vanishes after a few seconds \\ (v174)",
    points: [
      "The due-date prompt when adding a task no longer vanishes after a few seconds \\ (v174)"
    ]
  },
  {
    id: "u27",
    date: "2026-10-13",
    title: "Typing a task no longer disappears when the app updates in the background (v173)",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Typing a task no longer disappears when the app updates in the background (v173)",
    points: [
      "Typing a task no longer disappears when the app updates in the background (v173)"
    ]
  },
  {
    id: "u26",
    date: "2026-10-13",
    title: "Fixed the Add task bar on Today: tasks now save, show right away, ask for a date if none is typed, and Enter works on phone keyboards (v172)",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Fixed the Add task bar on Today: tasks now save, show right away, ask for a date if none is typed, and Enter works on phone keyboards (v172)",
    points: [
      "Fixed the Add task bar on Today: tasks now save, show right away, ask for a date if none is typed, and Enter works on phone keyboards (v172)"
    ]
  },
  {
    id: "u25",
    date: "2026-10-13",
    title: "Fixed the Add task bar on Today: tasks now save, show right away, ask for a date if none is typed, and Enter works on phone keyboards (v172)",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Fixed the Add task bar on Today: tasks now save, show right away, ask for a date if none is typed, and Enter works on phone keyboards (v172)",
    points: [
      "Fixed the Add task bar on Today: tasks now save, show right away, ask for a date if none is typed, and Enter works on phone keyboards (v172)"
    ]
  },
  {
    id: "u24",
    date: "2026-10-11",
    title: "Today now suggests your next step (mark a finished class, a due task, or the subject to catch up on), with a Not now button, plus small check and ring animations (v171)",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today now suggests your next step (mark a finished class, a due task, or the subject to catch up on), with a Not now button, plus small check and ring animations (v171)",
    points: [
      "Today now suggests your next step (mark a finished class, a due task, or the subject to catch up on), with a Not now button, plus small check and ring animations (v171)"
    ]
  },
  {
    id: "u23",
    date: "2026-10-08",
    title: "Redesigned Tasks, Subjects, Timetable and Today: clearer deadlines, risk-first attendance, one Manage menu, bigger Present/Absent buttons (v170)",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Redesigned Tasks, Subjects, Timetable and Today: clearer deadlines, risk-first attendance, one Manage menu, bigger Present/Absent buttons (v170)",
    points: [
      "Redesigned Tasks, Subjects, Timetable and Today: clearer deadlines, risk-first attendance, one Manage menu, bigger Present/Absent buttons (v170)"
    ]
  },
  {
    id: "u22",
    date: "2026-09-30",
    title: "Today shows a live countdown to your next class, puts it first on phones, and the Add Task button gets out of the way (v169)",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today shows a live countdown to your next class, puts it first on phones, and the Add Task button gets out of the way (v169)",
    points: [
      "Today shows a live countdown to your next class, puts it first on phones, and the Add Task button gets out of the way (v169)"
    ]
  },
  {
    id: "u21",
    date: "2026-09-29",
    title: "Today fits phones and opens at the top, attendance syncs between devices, new status-bar icon (v168)",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today fits phones and opens at the top, attendance syncs between devices, new status-bar icon (v168)",
    points: [
      "Today fits phones and opens at the top, attendance syncs between devices, new status-bar icon (v168)"
    ]
  },
  {
    id: "u20",
    date: "2026-09-27",
    title: "Attendance Now Matches the ERP",
    category: "Fix",
    tag: "Fix",
    tagColor: "var(--red)",
    summary: "Each subject's percentage now works the way the college ERP does, and marks always land on the right day.",
    points: [
      "Sessions marked \"Not Entered\" on the ERP no longer pull a subject's percentage down: 6 present, 1 absent and 1 not entered now shows 85.71%, the same as the ERP.",
      "Tuesday's timetable no longer shows the Present/Absent you marked on Monday. Marks saved under the wrong day are moved back automatically.",
      "Today and the timetable switch to the new day at midnight, even if the app stays open.",
      "New tasks added just after midnight default to the right \"tomorrow\"."
    ]
  },
  {
    id: "u19",
    date: "2026-09-27",
    title: "Fits Small Phones Properly",
    category: "Improvement",
    tag: "Improvement",
    tagColor: "var(--green)",
    summary: "Every page now fits the screen on phones as narrow as 320px, and nothing important hides off the edge.",
    points: [
      "Attendance pop-ups keep their Save button on screen.",
      "Present and Absent buttons on the timetable are full-size and labelled.",
      "The top-bar clock, greeting and bottom navigation no longer overflow or overlap on small screens.",
      "The phone's status bar matches the app's theme when installed."
    ]
  },
  {
    id: "u18",
    date: "2026-09-25",
    title: "Easier-to-Read Look",
    category: "Design",
    tag: "Design",
    tagColor: "var(--yellow)",
    summary: "A readable light theme, plainer wording and one consistent set of icons across the app.",
    points: [
      "Light theme text now has proper contrast.",
      "Pick light or dark mode separately from your accent colour: Terracotta, Rose, Lavender or Apricot.",
      "Buttons use one consistent icon set instead of emoji.",
      "The dashboard greeting varies instead of repeating the same line.",
      "Links to Clarity Desk show a proper preview card when shared."
    ]
  },
  {
    id: "u17",
    date: "2026-09-24",
    title: "Smarter, Steadier Scans",
    category: "Improvement",
    tag: "Improvement",
    tagColor: "var(--green)",
    summary: "Timetable and attendance screenshots are now read by AI vision first, with free backups when one service is busy.",
    points: [
      "Scans go through Clarity Desk's own secure server, so no API keys ship inside the app.",
      "Four free AI services back each other up: if one is busy or out of free quota, the next takes over.",
      "Classes no longer get duplicated across days or merged cells, and subject names that only nearly match are flagged for you to check.",
      "Attendance scans cross-check each row against the ERP's Total Count column."
    ]
  },
  {
    id: "u16",
    date: "2026-09-22",
    title: "Backups Now Include Timetable and Attendance",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "Export and Import under Data & Backup now carry your timetable and attendance history too.",
    points: [
      "Every backup file includes your timetable and attendance.",
      "Importing a backup on a new phone restores them along with the rest of your desk."
    ]
  },
  {
    id: "u15",
    date: "2026-09-19",
    title: "One-Tap Updates and a Tidier Desk",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "A banner now tells you when a new version is ready, and cleaning up bad subjects takes fewer steps.",
    points: [
      "Tap the update banner to get the newest version; no reinstalling needed.",
      "Declutter Desk also removes garbled quick links and leftover attendance for deleted subjects.",
      "Remove bad subject cards from Subject Hubs one at a time or several at once.",
      "Subject Hub cards show an attendance ring, and new accounts start with a clean desk."
    ]
  },
  {
    id: "u14",
    date: "2026-09-14",
    title: "Live Clock, ERP Link and Better Accessibility",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "A live clock on every page, quick access to the college ERP portal, and a notice board that shows only what matters.",
    points: [
      "A live day and time clock shows on every page.",
      "Quick access to the college ERP portal.",
      "Setup notices hide themselves once setup is done, and the notice board keeps just two cards.",
      "Keyboard navigation, pop-up focus and screen-reader announcements work properly, and low-contrast text was fixed."
    ]
  },
  {
    id: 'u13',
    date: '2026-09-13',
    title: 'Notices No Longer Always Show "Today"',
    category: 'Fix',
    tag: 'Fix',
    tagColor: 'var(--red)',
    summary: 'Notice dates were computed the moment the page loaded, so every notice looked freshly posted on every visit. They now carry the date they were actually authored.',
    points: [
      'Replaced the live-computed date with the real authored date for each notice.',
      'Notices now age normally instead of resetting to "today" after every deploy or refresh.'
    ]
  },
  {
    id: 'u12',
    date: '2026-09-13',
    title: 'Dashboard Cards No Longer Pop In and Out',
    category: 'Fix',
    tag: 'Fix',
    tagColor: 'var(--red)',
    summary: 'Dashboard cards were flashing and re-rendering during normal use -- on page load, refresh, and theme switches -- traced to three separate bugs and fixed.',
    points: [
      'A duplicated click handler was firing every nav tap twice, rebuilding the page twice each time.',
      'Added a permanent render de-duplication guard so a page can never be rebuilt twice in the same instant, whatever triggers it.',
      'Found and removed a cross-device sync loop where two signed-in devices kept "correcting" each other\'s theme, forcing repeated silent re-renders.'
    ]
  },
  {
    id: 'u11',
    date: '2026-09-13',
    title: 'Polished the Theme-Switch Circular Wipe',
    category: 'Improvement',
    tag: 'Improvement',
    tagColor: 'var(--green)',
    summary: 'The dark/light mode transition had a brief flash of the old theme; it now plays as one clean, uninterrupted circular reveal from the toggle you tapped.',
    points: [
      'Removed a compositor race that flashed the old theme before the wipe animation began.',
      'Kept the original clip-path circular reveal after a scale-based experiment made the whole page feel like it was zooming in instead of being revealed.'
    ]
  },
  {
    id: 'u10',
    date: '2026-09-13',
    title: 'Redesigned the "No Classes Today" Card',
    category: 'Design',
    tag: 'Design',
    tagColor: 'var(--yellow)',
    summary: 'The rest-day card used a layered "stacked paper" effect that read as duplicated, overlapping cards rather than intentional depth -- simplified to one clean card.',
    points: [
      'Removed the layered pseudo-element stack and tilt-on-hover effect.',
      'Kept a subtle lift and shadow on hover so the card still feels alive without looking glitchy.'
    ]
  },
  {
    id: 'u9',
    date: '2026-09-13',
    title: 'Sharper App Icons and Logo',
    category: 'Fix',
    tag: 'Fix',
    tagColor: 'var(--red)',
    summary: 'App icons looked blurry because the icon generator was upscaling a small 32px source image; the lamp doodle logo was also redrawn bolder so it holds up at real icon sizes.',
    points: [
      'Regenerated all PWA icon sizes from a proper high-resolution source.',
      'Redrawn the lamp doodle logo with bolder strokes that stay legible when shrunk down.'
    ]
  },
  {
    id: 'u8',
    date: '2026-09-11',
    title: 'Fixed Illegible Text on Dark Themes',
    category: 'Fix',
    tag: 'Fix',
    tagColor: 'var(--red)',
    summary: 'Editorial headings and Ask Desk chat bubbles were hard to read against dark theme backgrounds -- both fixed with proper contrast.',
    points: [
      'Corrected heavy, blurred editorial headings on dark themes.',
      'Fixed low-contrast Ask Desk chat bubble text on dark themes.'
    ]
  },
  {
    id: 'u7',
    date: '2026-09-10',
    title: 'Consolidated the Type Scale',
    category: 'Improvement',
    tag: 'Improvement',
    tagColor: 'var(--green)',
    summary: 'Simplified the app\'s text sizes down to 9 canonical steps for more consistent, predictable typography throughout.',
    points: [
      'Replaced a sprawl of one-off font sizes with a single 9-step scale.',
      'Fixed a real font-loading bug uncovered while consolidating the scale.'
    ]
  },

  {
    id: 'u1',
    date: '2026-08-08',
    title: 'Study Vault & File Attachment Engine',
    category: 'Study Vault',
    tag: 'Feature',
    tagColor: 'var(--accent)',
    summary: 'Direct note, syllabus PDF, and lab manual uploads with offline storage and 1-click downloads.',
    points: [
      'Upload PDFs, lecture slides, lab manuals, and code files directly from your device.',
      'Auto-extracted file sizes and instant downloads saved offline to your browser storage.',
      'Renamed Study Links to Study Vault for a calmer, student-first course workspace.'
    ]
  },
  {
    id: 'u2',
    date: '2026-08-08',
    title: 'Smart Attendance Streaks & Safe Bunk Calculator',
    category: 'Attendance',
    tag: 'Improvement',
    tagColor: 'var(--green)',
    summary: 'Natural college terminology with active streak counter and safe bunk guidance.',
    points: [
      'Replaced rigid buttons with authentic student actions (Attended ✓ / Bunked ✕).',
      'Active streak counter (🔥) with milestone celebration feedback.',
      'Real-time safe bunk status calculating how many classes you can afford to miss.'
    ]
  },
  {
    id: 'u3',
    date: '2026-08-08',
    title: 'Custom Notice Channels & WhatsApp Integration',
    category: 'Notices',
    tag: 'Integration',
    tagColor: '#25D366',
    summary: 'Quick-access linked cards for official updates, class WhatsApp groups, and circulars.',
    points: [
      'Soft linked cards for your Official Class Group and WhatsApp channels.',
      '1-tap WhatsApp forward button formats notices for immediate class group sharing.',
      'Copy Notice action for easy pasting into student chats and channels.'
    ]
  },
  {
    id: 'u4',
    date: '2026-08-07',
    title: 'Expanded Desktop Layout & Breathability',
    category: 'Dashboard',
    tag: 'Design',
    tagColor: 'var(--yellow)',
    summary: 'Wider desktop container and balanced 2-column grid for comfortable scanning.',
    points: [
      'Expanded desktop width to 1160px and 1240px for laptops and large displays.',
      'Disciplined 2-column grid balancing today\'s classes with tasks and vitals.',
      'Maintains compact, touch-friendly navigation on mobile devices.'
    ]
  },
  {
    id: 'u5',
    date: '2026-08-07',
    title: 'Zero-Flash Palette Persistence',
    category: 'Theme',
    tag: 'Reliability',
    summary: 'Synchronous pre-render script ensures instant theme restoration without dark/light flash.',
    points: [
      'Synchronous head script applies data-theme before the DOM paints.',
      'Local user selection heals cloud document states across multi-device sync.',
      'Seamless support across Paper, Cloud, Stone, Quiet Dark, and Café Night palettes.'
    ]
  },
  {
    id: 'u6',
    date: '2026-08-06',
    title: 'Natural IST Greetings & Course Shortcuts',
    category: 'Navigation',
    tag: 'Polish',
    summary: 'Human greeting transitions and direct deep-linking into subject course materials.',
    points: [
      'Night greeting now extends smoothly until 5:00 AM to match student study schedules.',
      'Subject shortcut chips route directly into the specific subject course screen.'
    ]
  }
];
