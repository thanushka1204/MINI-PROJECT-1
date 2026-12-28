// =============================================================================
// Data Store — Firebase Auth + Cloud Firestore + Seamless Local Demo Mode
// =============================================================================
import {
  getActiveFirebaseConfig,
  saveRuntimeFirebaseConfig,
  clearRuntimeFirebaseConfig
} from "./firebase-config.js";
import { uid, toDateStr, toDateTimeLocal, addDays } from "./utils.js";

const FIREBASE_VERSION = "11.1.0";
const DEMO_STORAGE_KEY = "ssp_demo_workspace_v1";
const DEMO_SESSION_KEY = "ssp_demo_session_active";

const DEFAULT_PROFILE = {
  displayName: "College Student",
  email: "",
  major: "Computer Science",
  year: "Junior (Sem 5)",
  dailyGoalHours: 4,
  pomodoroMinutes: 25,
  breakMinutes: 5,
  notificationsEnabled: false,
  theme: "blue-light"
};

/** Generates realistic sample college student data anchored to today */
export function buildSampleData(displayName = "Alex Rivera", email = "alex.rivera@university.edu") {
  const now = new Date();
  const today = toDateStr(now);
  const nowIso = now.toISOString();
  const todayDow = now.getDay();

  const subjects = [
    {
      id: "sub_dsa",
      name: "Data Structures & Algorithms",
      code: "CS301",
      instructor: "Dr. Hannah Park",
      credits: 4,
      targetHoursPerWeek: 7,
      color: "#2563EB",
      examDate: addDays(today, 5),
      notes: "Focus on graphs, Dijkstra, dynamic programming, and AVL trees.",
      createdAt: nowIso,
      updatedAt: nowIso
    },
    {
      id: "sub_dbms",
      name: "Database Systems",
      code: "CS304",
      instructor: "Prof. David Chen",
      credits: 4,
      targetHoursPerWeek: 5,
      color: "#0EA5E9",
      examDate: addDays(today, 11),
      notes: "Normalization (BCNF), indexing, SQL query optimization, transactions.",
      createdAt: nowIso,
      updatedAt: nowIso
    },
    {
      id: "sub_calc",
      name: "Linear Algebra & Probability",
      code: "MATH212",
      instructor: "Dr. Priya Nair",
      credits: 3,
      targetHoursPerWeek: 5,
      color: "#4F46E5",
      examDate: addDays(today, 16),
      notes: "Eigenvalues, SVD, Bayes theorem, random variables & distributions.",
      createdAt: nowIso,
      updatedAt: nowIso
    },
    {
      id: "sub_os",
      name: "Operating Systems",
      code: "CS308",
      instructor: "Prof. Michael Grant",
      credits: 4,
      targetHoursPerWeek: 6,
      color: "#0891B2",
      examDate: addDays(today, 8),
      notes: "CPU scheduling, deadlocks, virtual memory paging, concurrency.",
      createdAt: nowIso,
      updatedAt: nowIso
    },
    {
      id: "sub_ux",
      name: "Human-Computer Interaction",
      code: "DES205",
      instructor: "Dr. Sofia Morales",
      credits: 3,
      targetHoursPerWeek: 3,
      color: "#10B981",
      examDate: addDays(today, 22),
      notes: "Usability heuristics, wireframing, accessibility (WCAG AA).",
      createdAt: nowIso,
      updatedAt: nowIso
    }
  ];

  const makeSlot = (id, title, subjectId, dayOfWeek, startTime, endTime, type, location, lastCompletedDate = "") => ({
    id, title, subjectId, dayOfWeek, startTime, endTime, type, location, lastCompletedDate,
    createdAt: nowIso, updatedAt: nowIso
  });

  const timetable = [
    makeSlot("slot_1", "DSA Lecture — Graph Algorithms", "sub_dsa", 1, "09:00", "10:30", "lecture", "Hall A-204"),
    makeSlot("slot_2", "Database Systems Lab", "sub_dbms", 1, "13:00", "14:30", "lab", "CS Lab 3"),
    makeSlot("slot_3", "Dynamic Programming Practice", "sub_dsa", 1, "16:30", "18:00", "self-study", "Library 2F"),
    makeSlot("slot_4", "Linear Algebra Seminar", "sub_calc", 2, "10:00", "11:30", "lecture", "Math Bldg 108"),
    makeSlot("slot_5", "OS Paging & Threads Revision", "sub_os", 2, "14:00", "15:30", "revision", "Study Room B"),
    makeSlot("slot_6", "Operating Systems Lecture", "sub_os", 3, "09:30", "11:00", "lecture", "Eng Hall 302"),
    makeSlot("slot_7", "HCI Prototyping Studio", "sub_ux", 3, "13:30", "15:00", "group", "Design Studio 1"),
    makeSlot("slot_8", "SQL Query Tuning Drill", "sub_dbms", 3, "17:00", "18:15", "self-study", "Library Quiet Zone"),
    makeSlot("slot_9", "DSA Problem Solving Group", "sub_dsa", 4, "11:00", "12:30", "group", "Commons Room 4"),
    makeSlot("slot_10", "Probability Problem Set", "sub_calc", 4, "15:00", "16:30", "self-study", "Desk / Home"),
    makeSlot("slot_11", "Database Systems Lecture", "sub_dbms", 5, "09:00", "10:30", "lecture", "Hall B-112"),
    makeSlot("slot_12", "OS Midterm Mock Test", "sub_os", 5, "14:00", "15:30", "revision", "Library 3F"),
    makeSlot("slot_13", "Weekly DSA Flashcard Review", "sub_dsa", 6, "10:30", "12:00", "revision", "Home Desk"),
    makeSlot("slot_14", "Plan Next Week & Light Reading", "sub_ux", 0, "17:00", "18:00", "self-study", "Home Desk")
  ];

  // Ensure today always has a crisp completed slot & an upcoming slot if demo opened on any day
  const todaySlots = timetable.filter((s) => s.dayOfWeek === todayDow);
  if (todaySlots.length > 0) {
    todaySlots[0].lastCompletedDate = today;
  }

  const tasks = [
    {
      id: "tsk_1",
      title: "Solve 5 Dynamic Programming Problems",
      subjectId: "sub_dsa",
      type: "exam-prep",
      priority: "high",
      status: "in-progress",
      dueDate: today,
      dueTime: "21:00",
      estimatedMinutes: 90,
      notes: "Focus on knapsack, LCS, and coin change patterns before midterm.",
      subtasks: [
        { id: "st1", text: "0/1 Knapsack bottom-up", done: true },
        { id: "st2", text: "Longest Common Subsequence", done: true },
        { id: "st3", text: "Coin Change II", done: false },
        { id: "st4", text: "Edit Distance", done: false },
        { id: "st5", text: "House Robber III", done: false }
      ],
      completedAt: "",
      createdAt: nowIso,
      updatedAt: nowIso
    },
    {
      id: "tsk_2",
      title: "Submit ER Diagram & BCNF Lab Report",
      subjectId: "sub_dbms",
      type: "assignment",
      priority: "high",
      status: "todo",
      dueDate: addDays(today, 1),
      dueTime: "23:59",
      estimatedMinutes: 75,
      notes: "Export normalized schema as PDF and include SQL CREATE statements.",
      subtasks: [
        { id: "st6", text: "Finalize 3NF & BCNF decomposition", done: true },
        { id: "st7", text: "Write SQL DDL scripts", done: false },
        { id: "st8", text: "Verify foreign keys in pgAdmin", done: false }
      ],
      completedAt: "",
      createdAt: nowIso,
      updatedAt: nowIso
    },
    {
      id: "tsk_3",
      title: "OS Virtual Memory Reading (Ch. 9)",
      subjectId: "sub_os",
      type: "reading",
      priority: "medium",
      status: "todo",
      dueDate: addDays(today, 2),
      dueTime: "18:00",
      estimatedMinutes: 50,
      notes: "Summarize TLB, page faults, and LRU replacement policy.",
      subtasks: [],
      completedAt: "",
      createdAt: nowIso,
      updatedAt: nowIso
    },
    {
      id: "tsk_4",
      title: "Eigenvalues & Diagonalization Quiz Prep",
      subjectId: "sub_calc",
      type: "quiz",
      priority: "medium",
      status: "todo",
      dueDate: addDays(today, -1),
      dueTime: "17:00",
      estimatedMinutes: 45,
      notes: "Review characteristic polynomial shortcuts and orthogonality.",
      subtasks: [],
      completedAt: "",
      createdAt: nowIso,
      updatedAt: nowIso
    },
    {
      id: "tsk_5",
      title: "Draft Usability Evaluation Slides",
      subjectId: "sub_ux",
      type: "project",
      priority: "low",
      status: "in-progress",
      dueDate: addDays(today, 4),
      dueTime: "15:00",
      estimatedMinutes: 60,
      notes: "Include Nielsen's 10 heuristics findings from campus app audit.",
      subtasks: [
        { id: "st9", text: "Heuristic checklist table", done: true },
        { id: "st10", text: "Annotated screenshots", done: false }
      ],
      completedAt: "",
      createdAt: nowIso,
      updatedAt: nowIso
    },
    {
      id: "tsk_6",
      title: "DSA Graph Traversal Worksheet",
      subjectId: "sub_dsa",
      type: "assignment",
      priority: "high",
      status: "completed",
      dueDate: addDays(today, -2),
      dueTime: "23:59",
      estimatedMinutes: 60,
      notes: "Completed BFS, DFS, and topological sort proofs.",
      subtasks: [],
      completedAt: addDays(today, -2) + "T19:30:00.000Z",
      createdAt: nowIso,
      updatedAt: nowIso
    },
    {
      id: "tsk_7",
      title: "SQL Joins & Subqueries Practice Set",
      subjectId: "sub_dbms",
      type: "lab",
      priority: "medium",
      status: "completed",
      dueDate: addDays(today, -1),
      dueTime: "20:00",
      estimatedMinutes: 55,
      notes: "Passed all 18 automated test queries.",
      subtasks: [],
      completedAt: addDays(today, -1) + "T16:20:00.000Z",
      createdAt: nowIso,
      updatedAt: nowIso
    },
    {
      id: "tsk_8",
      title: "CPU Scheduling Simulation Lab",
      subjectId: "sub_os",
      type: "lab",
      priority: "high",
      status: "completed",
      dueDate: today,
      dueTime: "14:00",
      estimatedMinutes: 80,
      notes: "Compared FCFS, SJF, and Round Robin turnaround times.",
      subtasks: [],
      completedAt: today + "T11:10:00.000Z",
      createdAt: nowIso,
      updatedAt: nowIso
    },
    {
      id: "tsk_9",
      title: "HCI Wireframe Critique Notes",
      subjectId: "sub_ux",
      type: "reading",
      priority: "low",
      status: "completed",
      dueDate: addDays(today, -3),
      dueTime: "18:00",
      estimatedMinutes: 35,
      notes: "",
      subtasks: [],
      completedAt: addDays(today, -3) + "T15:00:00.000Z",
      createdAt: nowIso,
      updatedAt: nowIso
    }
  ];

  const remDt = (daysOffset, hh, mm) => {
    const d = new Date();
    d.setDate(d.getDate() + daysOffset);
    d.setHours(hh, mm, 0, 0);
    return toDateTimeLocal(d);
  };

  const reminders = [
    {
      id: "rem_1",
      title: "DSA Midterm Exam — Hall A-204",
      subjectId: "sub_dsa",
      type: "exam",
      dateTime: remDt(5, 9, 0),
      repeat: "once",
      note: "Bring student ID, two pens, and review complexity cheat-sheet.",
      active: true,
      read: false,
      lastNotifiedAt: "",
      createdAt: nowIso,
      updatedAt: nowIso
    },
    {
      id: "rem_2",
      title: "Evening Focus Session: Dynamic Programming",
      subjectId: "sub_dsa",
      type: "study",
      dateTime: remDt(0, 19, 30),
      repeat: "daily",
      note: "Put phone on Do Not Disturb and run two 25m Pomodoros.",
      active: true,
      read: false,
      lastNotifiedAt: "",
      createdAt: nowIso,
      updatedAt: nowIso
    },
    {
      id: "rem_3",
      title: "OS Midterm Exam — Eng Hall 302",
      subjectId: "sub_os",
      type: "exam",
      dateTime: remDt(8, 10, 0),
      repeat: "once",
      note: "Chapters 1–9 covered; heavy focus on scheduling and paging.",
      active: true,
      read: false,
      lastNotifiedAt: "",
      createdAt: nowIso,
      updatedAt: nowIso
    },
    {
      id: "rem_4",
      title: "BCNF Lab Report Submission Deadline",
      subjectId: "sub_dbms",
      type: "assignment",
      dateTime: remDt(1, 21, 0),
      repeat: "once",
      note: "Upload PDF to LMS before midnight.",
      active: true,
      read: false,
      lastNotifiedAt: "",
      createdAt: nowIso,
      updatedAt: nowIso
    },
    {
      id: "rem_5",
      title: "Hydration & Eye-Strain Break",
      subjectId: "",
      type: "break",
      dateTime: remDt(0, 16, 0),
      repeat: "weekdays",
      note: "20-20-20 rule and short stretch away from screen.",
      active: true,
      read: true,
      lastNotifiedAt: "",
      createdAt: nowIso,
      updatedAt: nowIso
    }
  ];

  // Rich study logs spanning last 24 days so daily & weekly charts look insightful immediately
  const logEntries = [
    // This week
    { d: 0, s: "sub_dsa", t: "Graph & DP Practice", m: 85, src: "pomodoro" },
    { d: 0, s: "sub_os", t: "CPU Scheduling Lab", m: 70, src: "timetable" },
    { d: -1, s: "sub_dbms", t: "SQL Joins & Indexing", m: 120, src: "pomodoro" },
    { d: -1, s: "sub_dsa", t: "Tree Rotations Review", m: 90, src: "manual" },
    { d: -2, s: "sub_os", t: "Deadlocks Lecture Notes", m: 95, src: "timetable" },
    { d: -2, s: "sub_calc", t: "Eigenvalues Exercises", m: 75, src: "manual" },
    { d: -3, s: "sub_ux", t: "Usability Audit", m: 80, src: "pomodoro" },
    { d: -3, s: "sub_dbms", t: "BCNF Theory", m: 110, src: "manual" },
    { d: -4, s: "sub_dsa", t: "BFS/DFS Drills", m: 140, src: "pomodoro" },
    { d: -5, s: "sub_calc", t: "Probability Notes", m: 95, src: "manual" },
    { d: -5, s: "sub_os", t: "Process Synchronization", m: 105, src: "timetable" },
    { d: -6, s: "sub_dbms", t: "ER Modeling", m: 65, src: "manual" },
    // Prior weeks (for weekly trend chart)
    { d: -8, s: "sub_dsa", t: "Heaps & Hashing", m: 150, src: "manual" },
    { d: -9, s: "sub_os", t: "Threads & Mutex", m: 120, src: "pomodoro" },
    { d: -10, s: "sub_dbms", t: "Relational Algebra", m: 100, src: "manual" },
    { d: -12, s: "sub_calc", t: "Matrix Factorizations", m: 130, src: "manual" },
    { d: -13, s: "sub_ux", t: "Wireframing Sprint", m: 90, src: "manual" },
    { d: -15, s: "sub_dsa", t: "Recursion Bootcamp", m: 165, src: "pomodoro" },
    { d: -17, s: "sub_os", t: "System Calls Lab", m: 110, src: "timetable" },
    { d: -19, s: "sub_dbms", t: "Schema Design", m: 95, src: "manual" },
    { d: -22, s: "sub_calc", t: "Vector Spaces", m: 140, src: "manual" },
    { d: -24, s: "sub_dsa", t: "Big-O Asymptotics", m: 125, src: "manual" },
    { d: -25, s: "sub_ux", t: "Accessibility Standards", m: 75, src: "manual" }
  ];

  const studyLogs = logEntries.map((item, idx) => ({
    id: `log_${idx + 1}`,
    subjectId: item.s,
    title: item.t,
    date: addDays(today, item.d),
    minutes: item.m,
    source: item.src,
    createdAt: addDays(today, item.d) + "T12:00:00.000Z"
  }));

  return {
    profile: {
      ...DEFAULT_PROFILE,
      displayName,
      email,
      createdAt: nowIso,
      updatedAt: nowIso
    },
    subjects,
    timetable,
    tasks,
    reminders,
    studyLogs
  };
}

class StudyStore {
  constructor() {
    this.mode = "initializing"; // 'firebase' | 'demo' | 'auth-required'
    this.firebaseConfigured = false;
    this.firebaseSource = "none";
    this.firebaseProjectId = "";

    this.fbApp = null;
    this.auth = null;
    this.db = null;
    this.fbModules = null;
    this.unsubs = [];

    this.user = null;
    this.state = {
      profile: { ...DEFAULT_PROFILE },
      subjects: [],
      timetable: [],
      tasks: [],
      reminders: [],
      studyLogs: []
    };

    this.listeners = new Set();
    this.authListeners = new Set();
    this.readyPromise = null;
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  onAuthChange(fn) {
    this.authListeners.add(fn);
    return () => this.authListeners.delete(fn);
  }

  emit() {
    this.listeners.forEach((fn) => {
      try { fn(this.state, this); } catch (e) { console.error(e); }
    });
  }

  emitAuth() {
    this.authListeners.forEach((fn) => {
      try { fn(this.user, this); } catch (e) { console.error(e); }
    });
  }

  async init() {
    if (this.readyPromise) return this.readyPromise;
    this.readyPromise = this._doInit();
    return this.readyPromise;
  }

  async _doInit() {
    const { config, source } = getActiveFirebaseConfig();
    if (config) {
      this.firebaseConfigured = true;
      this.firebaseSource = source;
      this.firebaseProjectId = config.projectId;
      try {
        const [appMod, authMod, fsMod] = await Promise.all([
          import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-app.js`),
          import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-auth.js`),
          import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-firestore.js`)
        ]);
        this.fbModules = { ...appMod, ...authMod, ...fsMod };
        this.fbApp = appMod.initializeApp(config);
        this.auth = authMod.getAuth(this.fbApp);
        this.db = fsMod.getFirestore(this.fbApp);

        // Wait for initial auth state
        await new Promise((resolve) => {
          let first = true;
          authMod.onAuthStateChanged(this.auth, async (fbUser) => {
            if (fbUser) {
              this._teardownListeners();
              this.user = {
                uid: fbUser.uid,
                email: fbUser.email || "",
                displayName: fbUser.displayName || (fbUser.email || "Student").split("@")[0],
                photoURL: fbUser.photoURL || "",
                isDemo: false
              };
              this.mode = "firebase";
              await this._ensureUserProfile(fbUser);
              this._attachFirestoreListeners(fbUser.uid);
              this.emitAuth();
              this.emit();
            } else {
              this._teardownListeners();
              const demoSession = localStorage.getItem(DEMO_SESSION_KEY) === "1";
              if (demoSession) {
                this._activateDemoState();
              } else {
                this.user = null;
                this.mode = "auth-required";
                this.emitAuth();
              }
            }
            if (first) {
              first = false;
              resolve();
            }
          });
        });
        return;
      } catch (err) {
        console.warn("Firebase failed to initialize, falling back to local mode:", err);
        this.firebaseConfigured = false;
      }
    }

    // No Firebase config yet -> check if user entered Demo Mode or show attractive Auth screen
    const demoSession = localStorage.getItem(DEMO_SESSION_KEY) === "1";
    if (demoSession) {
      this._activateDemoState();
    } else {
      this.mode = "auth-required";
      this.user = null;
      this.emitAuth();
    }
  }

  _activateDemoState() {
    this._teardownListeners();
    const data = this._loadDemoData();
    this.state = data;
    this.user = {
      uid: "demo-student",
      email: data.profile.email || "alex.rivera@university.edu",
      displayName: data.profile.displayName || "Alex Rivera",
      photoURL: "",
      isDemo: true
    };
    this.mode = "demo";
    localStorage.setItem(DEMO_SESSION_KEY, "1");
    this.emitAuth();
    this.emit();
  }

  _loadDemoData() {
    try {
      const raw = localStorage.getItem(DEMO_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.subjects) && Array.isArray(parsed.tasks)) {
          return {
            profile: { ...DEFAULT_PROFILE, ...(parsed.profile || {}) },
            subjects: parsed.subjects || [],
            timetable: parsed.timetable || [],
            tasks: parsed.tasks || [],
            reminders: parsed.reminders || [],
            studyLogs: parsed.studyLogs || []
          };
        }
      }
    } catch {
      // Fallback to fresh sample
    }
    const fresh = buildSampleData();
    this._saveDemoData(fresh);
    return fresh;
  }

  _saveDemoData(data = this.state) {
    try {
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
      console.error("Failed saving local data:", e);
    }
  }

  _teardownListeners() {
    this.unsubs.forEach((u) => {
      try { u(); } catch { /* ignore */ }
    });
    this.unsubs = [];
  }

  async _ensureUserProfile(fbUser) {
    const { doc, getDoc, setDoc } = this.fbModules;
    const ref = doc(this.db, "users", fbUser.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const nowIso = new Date().toISOString();
      const profile = {
        ...DEFAULT_PROFILE,
        displayName: fbUser.displayName || (fbUser.email || "Student").split("@")[0],
        email: fbUser.email || "",
        createdAt: nowIso,
        updatedAt: nowIso
      };
      await setDoc(ref, profile);
      this.state.profile = profile;
    } else {
      this.state.profile = { ...DEFAULT_PROFILE, ...snap.data() };
    }
  }

  _attachFirestoreListeners(userId) {
    const { doc, collection, onSnapshot } = this.fbModules;

    this.unsubs.push(
      onSnapshot(doc(this.db, "users", userId), (snap) => {
        if (snap.exists()) {
          this.state.profile = { ...DEFAULT_PROFILE, ...snap.data() };
          if (this.user && snap.data().displayName) {
            this.user.displayName = snap.data().displayName;
          }
          this.emit();
        }
      }, (err) => console.error("Profile sync error:", err))
    );

    const cols = ["subjects", "timetable", "tasks", "reminders", "studyLogs"];
    cols.forEach((colName) => {
      const colRef = collection(this.db, "users", userId, colName);
      this.unsubs.push(
        onSnapshot(colRef, (snapshot) => {
          this.state[colName] = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
          this.emit();
        }, (err) => console.error(`${colName} sync error:`, err))
      );
    });
  }

  // ---- Authentication Actions -----------------------------------------------

  enterDemoMode(customName = "") {
    if (customName && customName.trim()) {
      const current = this._loadDemoData();
      current.profile.displayName = customName.trim();
      this._saveDemoData(current);
    }
    this._activateDemoState();
  }

  async signUpEmail({ name, email, password, major = "Computer Science", year = "Freshman" }) {
    if (!this.firebaseConfigured || !this.auth) {
      // Friendly local sign-up when Firebase isn't configured yet
      const cleanName = name.trim() || email.split("@")[0];
      const existing = this._loadDemoData();
      existing.profile.displayName = cleanName;
      existing.profile.email = email.trim();
      existing.profile.major = major.trim() || "General Studies";
      existing.profile.year = year.trim() || "College Student";
      this._saveDemoData(existing);
      this._activateDemoState();
      return { mode: "demo" };
    }
    const { createUserWithEmailAndPassword, updateProfile, doc, setDoc } = this.fbModules;
    const cred = await createUserWithEmailAndPassword(this.auth, email.trim(), password);
    const cleanName = name.trim() || email.split("@")[0];
    await updateProfile(cred.user, { displayName: cleanName });
    const nowIso = new Date().toISOString();
    await setDoc(doc(this.db, "users", cred.user.uid), {
      ...DEFAULT_PROFILE,
      displayName: cleanName,
      email: email.trim(),
      major: major.trim() || "General Studies",
      year: year.trim() || "College Student",
      createdAt: nowIso,
      updatedAt: nowIso
    });
    localStorage.removeItem(DEMO_SESSION_KEY);
    return { mode: "firebase", user: cred.user };
  }

  async signInEmail(email, password) {
    if (!this.firebaseConfigured || !this.auth) {
      throw new Error("FIREBASE_NOT_CONFIGURED");
    }
    const { signInWithEmailAndPassword } = this.fbModules;
    const cred = await signInWithEmailAndPassword(this.auth, email.trim(), password);
    localStorage.removeItem(DEMO_SESSION_KEY);
    return cred.user;
  }

  async signInGoogle() {
    if (!this.firebaseConfigured || !this.auth) {
      throw new Error("FIREBASE_NOT_CONFIGURED");
    }
    const { GoogleAuthProvider, signInWithPopup } = this.fbModules;
    const provider = new GoogleAuthProvider();
    const result = await signInWithPopup(this.auth, provider);
    localStorage.removeItem(DEMO_SESSION_KEY);
    return result.user;
  }

  async sendPasswordReset(email) {
    if (!this.firebaseConfigured || !this.auth) {
      throw new Error("FIREBASE_NOT_CONFIGURED");
    }
    const { sendPasswordResetEmail } = this.fbModules;
    await sendPasswordResetEmail(this.auth, email.trim());
  }

  async signOut() {
    this._teardownListeners();
    localStorage.removeItem(DEMO_SESSION_KEY);
    if (this.mode === "firebase" && this.auth) {
      const { signOut } = this.fbModules;
      await signOut(this.auth);
    }
    this.user = null;
    this.mode = "auth-required";
    this.emitAuth();
  }

  /** Save runtime Firebase config from Settings modal and reload */
  connectFirebaseConfig(cfg) {
    saveRuntimeFirebaseConfig(cfg);
    window.location.reload();
  }

  disconnectRuntimeFirebaseConfig() {
    clearRuntimeFirebaseConfig();
    window.location.reload();
  }

  // ---- Generic CRUD Operations (Firestore or Local) -------------------------

  async updateProfile(patch) {
    const allowed = [
      "displayName", "email", "major", "year",
      "dailyGoalHours", "pomodoroMinutes", "breakMinutes",
      "notificationsEnabled", "theme"
    ];
    const clean = { updatedAt: new Date().toISOString() };
    allowed.forEach((k) => {
      if (patch[k] !== undefined) clean[k] = patch[k];
    });
    if (clean.dailyGoalHours !== undefined) {
      clean.dailyGoalHours = Math.max(0.5, Math.min(16, Number(clean.dailyGoalHours) || 4));
    }
    if (clean.pomodoroMinutes !== undefined) {
      clean.pomodoroMinutes = Math.max(5, Math.min(120, Math.round(Number(clean.pomodoroMinutes) || 25)));
    }
    if (clean.breakMinutes !== undefined) {
      clean.breakMinutes = Math.max(1, Math.min(60, Math.round(Number(clean.breakMinutes) || 5)));
    }

    if (this.mode === "firebase" && this.user) {
      const { doc, setDoc } = this.fbModules;
      await setDoc(doc(this.db, "users", this.user.uid), clean, { merge: true });
      if (clean.displayName) this.user.displayName = clean.displayName;
    } else {
      this.state.profile = { ...this.state.profile, ...clean };
      if (this.user && clean.displayName) this.user.displayName = clean.displayName;
      this._saveDemoData();
      this.emit();
    }
  }

  async addItem(colName, payload) {
    const nowIso = new Date().toISOString();
    const record = this._sanitizeRecord(colName, {
      ...payload,
      createdAt: nowIso,
      updatedAt: nowIso
    });
    if (this.mode === "firebase" && this.user) {
      const { collection, addDoc } = this.fbModules;
      const ref = await addDoc(collection(this.db, "users", this.user.uid, colName), record);
      return { id: ref.id, ...record };
    }
    const item = { id: uid(colName.slice(0, 3)), ...record };
    this.state[colName] = [...this.state[colName], item];
    this._saveDemoData();
    this.emit();
    return item;
  }

  async updateItem(colName, id, patch) {
    const nowIso = new Date().toISOString();
    const cleanPatch = this._sanitizePatch(colName, { ...patch, updatedAt: nowIso });
    if (this.mode === "firebase" && this.user) {
      const { doc, updateDoc } = this.fbModules;
      await updateDoc(doc(this.db, "users", this.user.uid, colName, id), cleanPatch);
    } else {
      this.state[colName] = this.state[colName].map((item) =>
        item.id === id ? { ...item, ...cleanPatch } : item
      );
      this._saveDemoData();
      this.emit();
    }
  }

  async deleteItem(colName, id) {
    if (this.mode === "firebase" && this.user) {
      const { doc, deleteDoc } = this.fbModules;
      await deleteDoc(doc(this.db, "users", this.user.uid, colName, id));
    } else {
      this.state[colName] = this.state[colName].filter((item) => item.id !== id);
      this._saveDemoData();
      this.emit();
    }
  }

  // Ensures strict compatibility with Firestore Security Rules schema
  _sanitizeRecord(colName, rec) {
    const nowIso = new Date().toISOString();
    if (colName === "subjects") {
      return {
        name: String(rec.name || "Untitled Subject").trim().slice(0, 100),
        code: String(rec.code || "").trim().slice(0, 20),
        instructor: String(rec.instructor || "").trim().slice(0, 100),
        credits: Math.max(0, Math.min(20, Number(rec.credits) || 3)),
        targetHoursPerWeek: Math.max(0.5, Math.min(60, Number(rec.targetHoursPerWeek) || 4)),
        color: /^#[0-9A-Fa-f]{6}$/.test(rec.color || "") ? rec.color : "#2563EB",
        examDate: String(rec.examDate || "").slice(0, 20),
        notes: String(rec.notes || "").trim().slice(0, 2000),
        createdAt: rec.createdAt || nowIso,
        updatedAt: rec.updatedAt || nowIso
      };
    }
    if (colName === "timetable") {
      const validTypes = ["lecture", "self-study", "lab", "revision", "group"];
      return {
        title: String(rec.title || "Study Session").trim().slice(0, 120),
        subjectId: String(rec.subjectId || "").slice(0, 64),
        dayOfWeek: Math.max(0, Math.min(6, Math.round(Number(rec.dayOfWeek) || 0))),
        startTime: /^[0-2][0-9]:[0-5][0-9]$/.test(rec.startTime || "") ? rec.startTime : "09:00",
        endTime: /^[0-2][0-9]:[0-5][0-9]$/.test(rec.endTime || "") ? rec.endTime : "10:00",
        type: validTypes.includes(rec.type) ? rec.type : "self-study",
        location: String(rec.location || "").trim().slice(0, 120),
        lastCompletedDate: String(rec.lastCompletedDate || "").slice(0, 20),
        createdAt: rec.createdAt || nowIso,
        updatedAt: rec.updatedAt || nowIso
      };
    }
    if (colName === "tasks") {
      const validTypes = ["assignment", "exam-prep", "reading", "lab", "project", "quiz"];
      const validPrio = ["high", "medium", "low"];
      const validStatus = ["todo", "in-progress", "completed"];
      return {
        title: String(rec.title || "Untitled Task").trim().slice(0, 150),
        subjectId: String(rec.subjectId || "").slice(0, 64),
        type: validTypes.includes(rec.type) ? rec.type : "assignment",
        priority: validPrio.includes(rec.priority) ? rec.priority : "medium",
        status: validStatus.includes(rec.status) ? rec.status : "todo",
        dueDate: String(rec.dueDate || "").slice(0, 20),
        dueTime: String(rec.dueTime || "").slice(0, 10),
        estimatedMinutes: Math.max(5, Math.min(1440, Math.round(Number(rec.estimatedMinutes) || 45))),
        notes: String(rec.notes || "").trim().slice(0, 2000),
        subtasks: Array.isArray(rec.subtasks) ? rec.subtasks.slice(0, 30) : [],
        completedAt: String(rec.completedAt || "").slice(0, 40),
        createdAt: rec.createdAt || nowIso,
        updatedAt: rec.updatedAt || nowIso
      };
    }
    if (colName === "reminders") {
      const validTypes = ["exam", "study", "assignment", "break", "custom"];
      const validRepeat = ["once", "daily", "weekdays", "weekly"];
      return {
        title: String(rec.title || "Study Reminder").trim().slice(0, 150),
        subjectId: String(rec.subjectId || "").slice(0, 64),
        type: validTypes.includes(rec.type) ? rec.type : "study",
        dateTime: String(rec.dateTime || toDateTimeLocal()).slice(0, 40),
        repeat: validRepeat.includes(rec.repeat) ? rec.repeat : "once",
        note: String(rec.note || "").trim().slice(0, 500),
        active: rec.active !== false,
        read: Boolean(rec.read),
        lastNotifiedAt: String(rec.lastNotifiedAt || "").slice(0, 40),
        createdAt: rec.createdAt || nowIso,
        updatedAt: rec.updatedAt || nowIso
      };
    }
    if (colName === "studyLogs") {
      const validSrc = ["manual", "pomodoro", "timetable"];
      return {
        subjectId: String(rec.subjectId || "").slice(0, 64),
        title: String(rec.title || "Study Session").trim().slice(0, 150),
        date: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(rec.date || "") ? rec.date : toDateStr(),
        minutes: Math.max(1, Math.min(720, Math.round(Number(rec.minutes) || 25))),
        source: validSrc.includes(rec.source) ? rec.source : "manual",
        createdAt: rec.createdAt || nowIso
      };
    }
    return rec;
  }

  _sanitizePatch(colName, patch) {
    const out = {};
    Object.entries(patch).forEach(([k, v]) => {
      if (v === undefined) return;
      if (colName === "studyLogs" && k === "updatedAt") return;
      if (k === "createdAt") return;
      out[k] = v;
    });
    if (colName === "tasks" && out.estimatedMinutes !== undefined) {
      out.estimatedMinutes = Math.max(5, Math.min(1440, Math.round(Number(out.estimatedMinutes) || 45)));
    }
    if (colName === "subjects" && out.credits !== undefined) {
      out.credits = Math.max(0, Math.min(20, Number(out.credits) || 3));
    }
    if (colName === "subjects" && out.targetHoursPerWeek !== undefined) {
      out.targetHoursPerWeek = Math.max(0.5, Math.min(60, Number(out.targetHoursPerWeek) || 4));
    }
    if (colName === "timetable" && out.dayOfWeek !== undefined) {
      out.dayOfWeek = Math.max(0, Math.min(6, Math.round(Number(out.dayOfWeek) || 0)));
    }
    return out;
  }

  // ---- Convenience Data Management ------------------------------------------

  async seedSampleDataIntoAccount() {
    const sample = buildSampleData(
      this.state.profile.displayName || this.user?.displayName || "Student",
      this.state.profile.email || this.user?.email || ""
    );
    if (this.mode === "demo") {
      this.state = sample;
      this._saveDemoData();
      this.emit();
      return;
    }
    if (this.mode === "firebase" && this.user) {
      const { doc, setDoc } = this.fbModules;
      const uidStr = this.user.uid;
      for (const col of ["subjects", "timetable", "tasks", "reminders", "studyLogs"]) {
        for (const item of sample[col]) {
          const { id, ...rest } = item;
          await setDoc(doc(this.db, "users", uidStr, col, id), this._sanitizeRecord(col, rest));
        }
      }
    }
  }

  async importJsonBackup(parsed) {
    if (!parsed || typeof parsed !== "object") throw new Error("Invalid backup JSON.");
    const cols = ["subjects", "timetable", "tasks", "reminders", "studyLogs"];
    if (this.mode === "demo") {
      this.state = {
        profile: { ...DEFAULT_PROFILE, ...(parsed.profile || {}) },
        subjects: Array.isArray(parsed.subjects) ? parsed.subjects : [],
        timetable: Array.isArray(parsed.timetable) ? parsed.timetable : [],
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
        studyLogs: Array.isArray(parsed.studyLogs) ? parsed.studyLogs : []
      };
      this._saveDemoData();
      this.emit();
      return;
    }
    if (this.mode === "firebase" && this.user) {
      const { doc, setDoc } = this.fbModules;
      if (parsed.profile) {
        await this.updateProfile(parsed.profile);
      }
      for (const col of cols) {
        const items = Array.isArray(parsed[col]) ? parsed[col] : [];
        for (const item of items) {
          const { id, ...rest } = item;
          const docId = id ? String(id).replace(/[/#?]/g, "_") : uid(col.slice(0, 3));
          await setDoc(doc(this.db, "users", this.user.uid, col, docId), this._sanitizeRecord(col, rest));
        }
      }
    }
  }

  async clearAllUserData() {
    if (this.mode === "demo") {
      this.state = {
        profile: { ...this.state.profile },
        subjects: [],
        timetable: [],
        tasks: [],
        reminders: [],
        studyLogs: []
      };
      this._saveDemoData();
      this.emit();
      return;
    }
    if (this.mode === "firebase" && this.user) {
      const cols = ["subjects", "timetable", "tasks", "reminders", "studyLogs"];
      for (const col of cols) {
        const copy = [...this.state[col]];
        for (const item of copy) {
          await this.deleteItem(col, item.id);
        }
      }
    }
  }

  exportDataObject() {
    return {
      exportedAt: new Date().toISOString(),
      app: "Smart Study Planner",
      version: "1.0",
      ...this.state
    };
  }

  // ---- Derived Helper Lookups -----------------------------------------------

  getSubjectById(id) {
    return this.state.subjects.find((s) => s.id === id) || null;
  }

  getFirebaseErrorMessage(err) {
    const code = err?.code || "";
    const map = {
      "auth/email-already-in-use": "An account with this email already exists. Try signing in.",
      "auth/invalid-email": "Please enter a valid email address.",
      "auth/weak-password": "Password must be at least 6 characters long.",
      "auth/invalid-credential": "Incorrect email or password. Please try again.",
      "auth/user-not-found": "No account found for this email.",
      "auth/wrong-password": "Incorrect password. Please try again.",
      "auth/too-many-requests": "Too many attempts. Please wait a moment and try again.",
      "auth/popup-closed-by-user": "Sign-in popup was closed before completing.",
      "auth/unauthorized-domain": "This domain is not authorized in Firebase Console -> Authentication -> Settings -> Authorized domains."
    };
    return map[code] || err?.message || "Something went wrong. Please try again.";
  }
}

export const store = new StudyStore();
