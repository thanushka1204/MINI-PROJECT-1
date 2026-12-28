// =============================================================================
// Smart Study Planner — Main Application Controller (ES Module SPA)
// =============================================================================
import { store } from "./data-store.js";
import { generateSmartSuggestions, computeStudyStreak } from "./suggestions.js";
import {
  renderDailyStudyChart,
  renderWeeklyProgressChart,
  renderTaskBreakdownChart,
  renderSubjectDistributionChart,
  destroyAllCharts
} from "./charts.js";
import {
  DAYS_SHORT,
  DAYS_FULL,
  WEEK_ORDER,
  SUBJECT_COLORS,
  SLOT_TYPES,
  TASK_TYPES,
  REMINDER_TYPES,
  uid,
  esc,
  toDateStr,
  toDateTimeLocal,
  addDays,
  daysFromToday,
  formatDateShort,
  formatDateFull,
  formatDateTime,
  relativeDayLabel,
  timeToMinutes,
  formatTime12,
  slotDurationMinutes,
  formatHours,
  formatHoursLong,
  getGreeting,
  getWeekStart,
  findTimeConflicts,
  showToast,
  sendBrowserNotification,
  downloadFile,
  progressRingSVG,
  debounce
} from "./utils.js";

// ---- Global UI State --------------------------------------------------------
const ui = {
  view: "dashboard",
  authTab: "login",
  dismissedSuggestions: new Set(),
  demoBannerDismissed: false,

  // View-specific filters
  subjectSearch: "",
  subjectSort: "name",
  timetableMode: "week", // 'day' | 'week'
  timetableDay: new Date().getDay(),
  taskViewMode: "list", // 'list' | 'kanban'
  taskSearch: "",
  taskFilterSubject: "all",
  taskFilterPriority: "all",
  taskFilterWindow: "all", // 'all' | 'today' | 'week' | 'overdue' | 'completed'
  progressDailyDays: 7,
  suggestionCategory: "all"
};

// ---- Pomodoro Focus Timer State ---------------------------------------------
const timer = {
  mode: "focus", // 'focus' | 'break'
  running: false,
  remainingSec: 25 * 60,
  totalSec: 25 * 60,
  title: "Deep Focus Session",
  subjectId: "",
  intervalId: null,
  startedMinutesLogged: 0
};

const VIEW_META = {
  dashboard: { title: "Dashboard", sub: "Your college study command center" },
  subjects: { title: "Subjects", sub: "Organize courses, credits, weekly targets & exams" },
  timetable: { title: "Study Timetable", sub: "Daily & weekly time-blocked schedule with conflict checks" },
  tasks: { title: "Tasks & Assignments", sub: "Track homework, labs, readings, and exam prep" },
  reminders: { title: "Reminders & Exams", sub: "Exam countdowns, study alerts & browser notifications" },
  progress: { title: "Progress & Charts", sub: "Daily & weekly analytics, streaks, and session logs" },
  suggestions: { title: "Smart Suggestions", sub: "Personalized time-management coaching from your data" },
  settings: { title: "Settings & Cloud", sub: "Profile, study goals, Firebase sync & backups" }
};

// ---- Boot & Wiring ----------------------------------------------------------
function initIcons(root = document) {
  if (window.lucide && typeof window.lucide.createIcons === "function") {
    window.lucide.createIcons({ nodes: root === document ? undefined : [root] });
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  wireStaticListeners();

  store.onAuthChange((user) => {
    handleAuthStateUI(user);
  });

  store.subscribe(() => {
    applyTheme();
    updateSidebarAndBadges();
    updateNotificationBell();
    if (store.user) {
      renderCurrentView();
    }
  });

  // Restore hash route if valid
  const hash = (window.location.hash || "").replace("#", "");
  if (VIEW_META[hash]) ui.view = hash;

  await store.init();
  hideBootLoader();

  // Start background reminder watcher (checks every 30s)
  setInterval(checkDueReminders, 30000);
  window.addEventListener("hashchange", () => {
    const h = (window.location.hash || "").replace("#", "");
    if (VIEW_META[h] && h !== ui.view && store.user) {
      navigate(h, false);
    }
  });
});

function hideBootLoader() {
  const el = document.getElementById("boot-loader");
  if (el) el.classList.add("hidden");
}

function applyTheme() {
  const theme = store.state.profile?.theme || "blue-light";
  document.body.classList.toggle("theme-blue-deep", theme === "blue-deep");
}

function handleAuthStateUI(user) {
  const authScreen = document.getElementById("auth-screen");
  const appShell = document.getElementById("app-shell");
  const fbBanner = document.getElementById("auth-firebase-banner");
  const demoBanner = document.getElementById("demo-banner");

  if (!user) {
    authScreen.classList.remove("hidden");
    appShell.classList.add("hidden");
    destroyAllCharts();
    if (!store.firebaseConfigured) {
      fbBanner.classList.remove("hidden");
      fbBanner.innerHTML = `<strong>Instant Preview Ready:</strong> Firebase keys haven't been added yet. Click <em>Try Demo Mode</em> below to explore every feature, or add your project config in <code>js/firebase-config.js</code> for live cloud auth &amp; sync.`;
    } else {
      fbBanner.classList.add("hidden");
    }
    initIcons(authScreen);
    return;
  }

  authScreen.classList.add("hidden");
  appShell.classList.remove("hidden");
  if (store.mode === "demo" && !ui.demoBannerDismissed) {
    demoBanner.classList.remove("hidden");
  } else {
    demoBanner.classList.add("hidden");
  }

  // Sync timer default durations on first load if not running
  if (!timer.running && store.state.profile?.pomodoroMinutes) {
    const mins = Number(store.state.profile.pomodoroMinutes) || 25;
    if (timer.mode === "focus" && timer.remainingSec === timer.totalSec) {
      timer.totalSec = mins * 60;
      timer.remainingSec = mins * 60;
      updateTimerDisplays();
    }
  }

  updateSidebarAndBadges();
  updateNotificationBell();
  renderCurrentView();
}

function wireStaticListeners() {
  // Auth tab switching
  document.querySelectorAll("[data-auth-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.authTab = btn.dataset.authTab;
      document.querySelectorAll("[data-auth-tab]").forEach((b) => {
        const active = b.dataset.authTab === ui.authTab;
        b.classList.toggle("active", active);
        b.setAttribute("aria-selected", String(active));
      });
      document.getElementById("login-form").classList.toggle("hidden", ui.authTab !== "login");
      document.getElementById("signup-form").classList.toggle("hidden", ui.authTab !== "signup");
      setAuthError("");
    });
  });

  // Show/hide password toggles
  document.querySelectorAll("[data-toggle-pw]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const inp = document.getElementById(btn.dataset.togglePw);
      if (!inp) return;
      const showing = inp.type === "text";
      inp.type = showing ? "password" : "text";
      btn.innerHTML = `<i data-lucide="${showing ? "eye" : "eye-off"}"></i>`;
      initIcons(btn);
    });
  });

  // Login submit
  document.getElementById("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("login-email").value.trim();
    const pw = document.getElementById("login-password").value;
    if (!email || !pw) return setAuthError("Please enter both email and password.");
    if (!store.firebaseConfigured) {
      setAuthError("Firebase isn't connected yet. Click 'Try Demo Mode' below, or add your Firebase config in js/firebase-config.js.");
      return;
    }
    const btn = document.getElementById("login-submit-btn");
    btn.disabled = true;
    setAuthError("");
    try {
      await store.signInEmail(email, pw);
      showToast("Welcome back! Cloud sync is active.", "success");
    } catch (err) {
      setAuthError(store.getFirebaseErrorMessage(err));
    } finally {
      btn.disabled = false;
    }
  });

  // Signup submit
  document.getElementById("signup-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("signup-name").value.trim();
    const email = document.getElementById("signup-email").value.trim();
    const major = document.getElementById("signup-major").value.trim();
    const year = document.getElementById("signup-year").value.trim();
    const pw = document.getElementById("signup-password").value;
    if (!name || !email || pw.length < 6) {
      return setAuthError("Enter your name, email, and a password of at least 6 characters.");
    }
    const btn = document.getElementById("signup-submit-btn");
    btn.disabled = true;
    setAuthError("");
    try {
      const res = await store.signUpEmail({ name, email, password: pw, major, year });
      showToast(
        res.mode === "firebase"
          ? "Account created & synced to Firebase!"
          : "Local profile created in Demo Mode.",
        "success"
      );
    } catch (err) {
      setAuthError(store.getFirebaseErrorMessage(err));
    } finally {
      btn.disabled = false;
    }
  });

  // Forgot password
  document.getElementById("forgot-pw-btn").addEventListener("click", async () => {
    const email = document.getElementById("login-email").value.trim();
    if (!store.firebaseConfigured) {
      return showToast("Connect Firebase first to enable email password resets.", "info");
    }
    if (!email) return setAuthError("Enter your email address above, then click Forgot password.");
    try {
      await store.sendPasswordReset(email);
      showToast("Password reset link sent to your email!", "success");
    } catch (err) {
      setAuthError(store.getFirebaseErrorMessage(err));
    }
  });

  // Google Sign-In
  document.getElementById("google-signin-btn").addEventListener("click", async () => {
    if (!store.firebaseConfigured) {
      setAuthError("Add your Firebase config in js/firebase-config.js to enable Google Sign-In, or click Try Demo Mode.");
      return;
    }
    setAuthError("");
    try {
      await store.signInGoogle();
      showToast("Signed in with Google!", "success");
    } catch (err) {
      setAuthError(store.getFirebaseErrorMessage(err));
    }
  });

  // Demo Mode button
  document.getElementById("demo-mode-btn").addEventListener("click", () => {
    store.enterDemoMode();
    showToast("Welcome to Demo Mode! Explore sample courses, charts & tasks.", "info");
  });

  // Sign out
  document.getElementById("signout-btn").addEventListener("click", async () => {
    await store.signOut();
    showToast("Signed out safely.", "info");
  });

  // Global navigation links (sidebar, bottom nav, brand)
  document.addEventListener("click", (e) => {
    const navBtn = e.target.closest("[data-nav]");
    if (navBtn) {
      e.preventDefault();
      navigate(navBtn.dataset.nav);
      closeSidebar();
      closeNotifPopover();
    }
  });

  // Mobile sidebar toggles
  document.getElementById("mobile-menu-btn").addEventListener("click", openSidebar);
  document.getElementById("bottom-more-btn").addEventListener("click", openSidebar);
  document.getElementById("sidebar-close-btn").addEventListener("click", closeSidebar);
  document.getElementById("sidebar-backdrop").addEventListener("click", closeSidebar);

  // Quick Add
  document.getElementById("quick-add-btn").addEventListener("click", openQuickAddModal);

  // Demo banner buttons
  document.getElementById("demo-connect-btn").addEventListener("click", () => navigate("settings"));
  document.getElementById("demo-banner-close").addEventListener("click", () => {
    ui.demoBannerDismissed = true;
    document.getElementById("demo-banner").classList.add("hidden");
  });

  // Notifications popover
  document.getElementById("notif-btn").addEventListener("click", (e) => {
    e.stopPropagation();
    const pop = document.getElementById("notif-popover");
    const open = pop.classList.toggle("hidden") === false;
    e.currentTarget.setAttribute("aria-expanded", String(open));
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".notif-wrap")) closeNotifPopover();
  });
  document.getElementById("notif-mark-all").addEventListener("click", async () => {
    const unread = store.state.reminders.filter((r) => !r.read);
    for (const r of unread) {
      await store.updateItem("reminders", r.id, { read: true });
    }
    showToast("All alerts marked as read.", "success");
  });

  // Modal close
  document.getElementById("modal-close-btn").addEventListener("click", closeModal);
  document.getElementById("modal-overlay").addEventListener("click", (e) => {
    if (e.target.id === "modal-overlay") closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeModal();
      closeNotifPopover();
      closeSidebar();
    }
  });

  // Focus timer triggers
  document.getElementById("focus-pill-btn").addEventListener("click", () => openFocusTimerModal());
  document.getElementById("focus-dock-open").addEventListener("click", () => openFocusTimerModal());
  document.getElementById("focus-dock-toggle").addEventListener("click", toggleTimer);
}

function setAuthError(msg) {
  const box = document.getElementById("auth-error");
  if (!msg) {
    box.classList.add("hidden");
    box.textContent = "";
  } else {
    box.classList.remove("hidden");
    box.textContent = msg;
  }
}

function openSidebar() {
  document.getElementById("sidebar").classList.add("open");
  document.getElementById("sidebar-backdrop").classList.add("show");
}
function closeSidebar() {
  document.getElementById("sidebar").classList.remove("open");
  document.getElementById("sidebar-backdrop").classList.remove("show");
}
function closeNotifPopover() {
  const pop = document.getElementById("notif-popover");
  if (pop) pop.classList.add("hidden");
  const btn = document.getElementById("notif-btn");
  if (btn) btn.setAttribute("aria-expanded", "false");
}

function navigate(view, updateHash = true) {
  if (!VIEW_META[view]) view = "dashboard";
  ui.view = view;
  if (updateHash && window.location.hash !== `#${view}`) {
    window.location.hash = view;
  }
  document.querySelectorAll(".nav-item, .bottom-nav-item").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.nav === view);
  });
  document.getElementById("page-title").textContent = VIEW_META[view].title;
  document.getElementById("page-subtitle").textContent = VIEW_META[view].sub;
  renderCurrentView();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// ---- Metrics Helpers --------------------------------------------------------
function computeMetrics() {
  const { subjects, tasks, studyLogs, reminders, profile } = store.state;
  const today = toDateStr();
  const weekStart = getWeekStart();
  const dailyGoalHours = Number(profile.dailyGoalHours) || 4;
  const dailyGoalMins = dailyGoalHours * 60;

  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === "completed").length;
  const openTasks = totalTasks - completedTasks;
  const overdueTasks = tasks.filter(
    (t) => t.status !== "completed" && t.dueDate && daysFromToday(t.dueDate) < 0
  ).length;
  const completionPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const todayMins = studyLogs
    .filter((l) => l.date === today)
    .reduce((acc, l) => acc + (Number(l.minutes) || 0), 0);
  const weekMins = studyLogs
    .filter((l) => l.date >= weekStart && l.date <= today)
    .reduce((acc, l) => acc + (Number(l.minutes) || 0), 0);
  const totalMins = studyLogs.reduce((acc, l) => acc + (Number(l.minutes) || 0), 0);
  const dailyPct = dailyGoalMins > 0 ? Math.min(100, Math.round((todayMins / dailyGoalMins) * 100)) : 0;

  // Next upcoming exam across subjects
  const upcomingExams = subjects
    .filter((s) => s.examDate && daysFromToday(s.examDate) >= 0)
    .map((s) => ({ ...s, daysLeft: daysFromToday(s.examDate) }))
    .sort((a, b) => a.daysLeft - b.daysLeft);

  const unreadReminders = reminders.filter((r) => r.active !== false && !r.read).length;
  const streak = computeStudyStreak(studyLogs);
  const suggestions = generateSmartSuggestions(store.state).filter(
    (s) => !ui.dismissedSuggestions.has(s.id)
  );

  return {
    today,
    weekStart,
    dailyGoalHours,
    dailyGoalMins,
    totalTasks,
    completedTasks,
    openTasks,
    overdueTasks,
    completionPct,
    todayMins,
    weekMins,
    totalMins,
    dailyPct,
    upcomingExams,
    unreadReminders,
    streak,
    suggestions
  };
}

function updateSidebarAndBadges() {
  const m = computeMetrics();
  const profile = store.state.profile || {};
  const userName = profile.displayName || store.user?.displayName || "Student";

  document.getElementById("sidebar-user-name").textContent = userName;
  document.getElementById("sidebar-avatar").textContent = userName.trim().charAt(0).toUpperCase() || "S";
  document.getElementById("sidebar-sync-status").innerHTML =
    store.mode === "firebase"
      ? `<span class="status-dot cloud"></span> Cloud Synced`
      : `<span class="status-dot demo"></span> Demo Mode`;

  document.getElementById("sidebar-goal-pct").textContent = `${m.dailyPct}%`;
  document.getElementById("sidebar-goal-bar").style.width = `${m.dailyPct}%`;
  document.getElementById("sidebar-goal-sub").textContent = `${formatHours(m.todayMins)} of ${m.dailyGoalHours}h studied today`;

  document.getElementById("nav-badge-subjects").textContent = store.state.subjects.length;
  document.getElementById("nav-badge-tasks").textContent = m.openTasks;

  const remBadge = document.getElementById("nav-badge-reminders");
  const alertCount = m.unreadReminders + m.upcomingExams.filter((e) => e.daysLeft <= 3).length;
  remBadge.textContent = alertCount;
  remBadge.classList.toggle("hidden", alertCount === 0);

  document.getElementById("nav-badge-suggestions").textContent = m.suggestions.length;
}

function updateNotificationBell() {
  const listEl = document.getElementById("notif-list");
  const countEl = document.getElementById("notif-count");
  const m = computeMetrics();

  const items = [];
  m.upcomingExams.slice(0, 3).forEach((exam) => {
    items.push({
      id: `ex_${exam.id}`,
      unread: exam.daysLeft <= 5,
      color: exam.daysLeft <= 3 ? "#EF4444" : "#2563EB",
      icon: "graduation-cap",
      title: `${exam.code || exam.name} Exam`,
      meta: exam.daysLeft === 0 ? "Today!" : `In ${exam.daysLeft} day${exam.daysLeft === 1 ? "" : "s"} · ${formatDateShort(exam.examDate)}`
    });
  });

  store.state.reminders
    .filter((r) => r.active !== false)
    .sort((a, b) => (a.dateTime || "").localeCompare(b.dateTime || ""))
    .slice(0, 5)
    .forEach((r) => {
      const rt = REMINDER_TYPES[r.type] || REMINDER_TYPES.custom;
      items.push({
        id: r.id,
        unread: !r.read,
        color: rt.color,
        icon: rt.icon,
        title: r.title,
        meta: formatDateTime(r.dateTime)
      });
    });

  const unreadTotal = m.unreadReminders + m.upcomingExams.filter((e) => e.daysLeft <= 3).length;
  countEl.textContent = unreadTotal > 9 ? "9+" : unreadTotal;
  countEl.classList.toggle("hidden", unreadTotal === 0);

  if (items.length === 0) {
    listEl.innerHTML = `<div class="empty-state" style="padding:22px;"><p>You're all caught up! No active alerts.</p></div>`;
    return;
  }

  listEl.innerHTML = items.map((it) => `
    <div class="notif-item ${it.unread ? "unread" : ""}">
      <div class="notif-item-icon" style="background:${it.color}">
        <i data-lucide="${it.icon}"></i>
      </div>
      <div class="notif-item-body">
        <strong>${esc(it.title)}</strong>
        <span>${esc(it.meta)}</span>
      </div>
    </div>
  `).join("");
  initIcons(listEl);
}

// Live reminder alert checker
function checkDueReminders() {
  if (!store.user) return;
  const now = new Date();
  const nowStamp = toDateTimeLocal(now); // YYYY-MM-DDTHH:MM
  const todayStr = toDateStr(now);

  store.state.reminders.forEach(async (r) => {
    if (r.active === false || !r.dateTime) return;
    if (r.lastNotifiedAt && r.lastNotifiedAt.slice(0, 16) === nowStamp) return;

    const rDate = r.dateTime.slice(0, 10);
    const rTime = r.dateTime.slice(11, 16);
    const nowTime = nowStamp.slice(11, 16);
    const dow = now.getDay();

    const shouldFire =
      (r.repeat === "once" && rDate === todayStr && rTime === nowTime) ||
      (r.repeat === "daily" && rTime === nowTime) ||
      (r.repeat === "weekdays" && dow >= 1 && dow <= 5 && rTime === nowTime) ||
      (r.repeat === "weekly" && new Date(`${rDate}T12:00:00`).getDay() === dow && rTime === nowTime);

    if (shouldFire) {
      showToast(`Reminder: ${r.title}`, "warning", 7000);
      if (store.state.profile?.notificationsEnabled) {
        sendBrowserNotification("Smart Study Planner Reminder", r.title + (r.note ? ` — ${r.note}` : ""));
      }
      await store.updateItem("reminders", r.id, { lastNotifiedAt: nowStamp, read: false });
    }
  });
}

// ---- Main View Dispatcher ---------------------------------------------------
function renderCurrentView() {
  const container = document.getElementById("view-container");
  if (!container) return;
  destroyAllCharts();

  switch (ui.view) {
    case "dashboard": renderDashboard(container); break;
    case "subjects": renderSubjects(container); break;
    case "timetable": renderTimetable(container); break;
    case "tasks": renderTasks(container); break;
    case "reminders": renderReminders(container); break;
    case "progress": renderProgress(container); break;
    case "suggestions": renderSuggestions(container); break;
    case "settings": renderSettings(container); break;
    default: renderDashboard(container);
  }
  initIcons(container);
}

// =============================================================================
// VIEW 1: STUDENT DASHBOARD
// =============================================================================
function renderDashboard(el) {
  const m = computeMetrics();
  const profile = store.state.profile || {};
  const firstName = (profile.displayName || store.user?.displayName || "Student").split(" ")[0];
  const todayDow = new Date().getDay();
  const nowMins = new Date().getHours() * 60 + new Date().getMinutes();

  const todaySlots = store.state.timetable
    .filter((s) => Number(s.dayOfWeek) === todayDow)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const urgentTasks = store.state.tasks
    .filter((t) => t.status !== "completed")
    .sort((a, b) => {
      const aOver = a.dueDate && daysFromToday(a.dueDate) < 0 ? -1 : 0;
      const bOver = b.dueDate && daysFromToday(b.dueDate) < 0 ? -1 : 0;
      if (aOver !== bOver) return aOver - bOver;
      const pw = { high: 0, medium: 1, low: 2 };
      if (pw[a.priority] !== pw[b.priority]) return pw[a.priority] - pw[b.priority];
      return (a.dueDate || "9999").localeCompare(b.dueDate || "9999");
    })
    .slice(0, 5);

  const nextExam = m.upcomingExams[0] || null;
  const topSuggestions = m.suggestions.slice(0, 3);

  el.innerHTML = `
    <!-- Hero Banner -->
    <section class="hero-banner">
      <div class="hero-copy">
        <div class="hero-date">${esc(formatDateFull())} · ${esc(profile.major || "College Student")}</div>
        <h2>${getGreeting()}, ${esc(firstName)}!</h2>
        <p>
          ${m.openTasks === 0
            ? "Amazing work — all tasks are completed! Plan ahead or review for upcoming exams."
            : `You have <strong>${m.openTasks} open ${m.openTasks === 1 ? "task" : "tasks"}</strong>${m.overdueTasks ? ` (${m.overdueTasks} overdue)` : ""} and <strong>${todaySlots.length} scheduled ${todaySlots.length === 1 ? "session" : "sessions"}</strong> today.`}
        </p>
        <div class="hero-actions">
          <button type="button" class="btn btn-sm" style="background:#fff;color:#1E40AF;" id="dash-start-focus">
            <i data-lucide="play"></i> Start Focus Session
          </button>
          <button type="button" class="btn btn-sm btn-outline-light" id="dash-add-task">
            <i data-lucide="plus"></i> Add Assignment
          </button>
          <button type="button" class="btn btn-sm btn-outline-light" id="dash-log-study">
            <i data-lucide="clock"></i> Log Study Time
          </button>
        </div>
      </div>
      <div class="hero-ring-box">
        ${progressRingSVG(m.dailyPct, 84, 8, "#FFFFFF", "rgba(255,255,255,0.24)", "#FFFFFF")}
        <div class="hero-ring-meta">
          <strong>Daily Goal</strong>
          <span>${formatHours(m.todayMins)} / ${m.dailyGoalHours}h studied</span>
          <span style="display:block;margin-top:4px;color:#BAE6FD;font-weight:600;">
            ${m.streak > 0 ? `${m.streak}-day streak` : "Log today to start streak"}
          </span>
        </div>
      </div>
    </section>

    <!-- KPI Cards -->
    <section class="grid-4">
      <div class="kpi-card">
        <div class="kpi-top">
          <div class="kpi-icon bg-emerald-soft text-emerald"><i data-lucide="check-circle-2"></i></div>
          <span class="pill-badge done">${m.completionPct}%</span>
        </div>
        <div class="kpi-value">${m.completedTasks}<span style="font-size:1rem;color:#64748B;font-weight:600;"> / ${m.totalTasks}</span></div>
        <div class="kpi-label">Tasks Completed</div>
        <div class="progress-track"><div class="progress-fill" style="width:${m.completionPct}%;background:#10B981;"></div></div>
      </div>

      <div class="kpi-card">
        <div class="kpi-top">
          <div class="kpi-icon bg-blue-soft text-blue"><i data-lucide="clock"></i></div>
          <span class="pill-badge">${m.dailyPct}% goal</span>
        </div>
        <div class="kpi-value">${formatHours(m.todayMins)}</div>
        <div class="kpi-label">Studied Today</div>
        <div class="kpi-foot"><span>This week: <strong>${formatHours(m.weekMins)}</strong></span><span>Target: ${m.dailyGoalHours}h/d</span></div>
      </div>

      <div class="kpi-card">
        <div class="kpi-top">
          <div class="kpi-icon bg-indigo-soft text-indigo"><i data-lucide="book-open"></i></div>
          <span class="pill-badge indigo">${store.state.subjects.reduce((a, s) => a + (Number(s.credits) || 0), 0)} credits</span>
        </div>
        <div class="kpi-value">${store.state.subjects.length}</div>
        <div class="kpi-label">Active Subjects</div>
        <div class="kpi-foot"><button type="button" class="link-btn" data-nav="subjects">Manage courses &rarr;</button></div>
      </div>

      <div class="kpi-card">
        <div class="kpi-top">
          <div class="kpi-icon ${nextExam && nextExam.daysLeft <= 5 ? "bg-amber-soft text-amber" : "bg-sky-soft text-sky"}"><i data-lucide="graduation-cap"></i></div>
          ${nextExam ? `<span class="pill-badge ${nextExam.daysLeft <= 3 ? "high" : nextExam.daysLeft <= 7 ? "medium" : "info"}">${formatDateShort(nextExam.examDate)}</span>` : ""}
        </div>
        <div class="kpi-value">${nextExam ? (nextExam.daysLeft === 0 ? "Today" : `${nextExam.daysLeft}d`) : "—"}</div>
        <div class="kpi-label">${nextExam ? `Next Exam: ${esc(nextExam.code || nextExam.name)}` : "No Upcoming Exams"}</div>
        <div class="kpi-foot"><button type="button" class="link-btn" data-nav="reminders">Exam alerts &rarr;</button></div>
      </div>
    </section>

    <!-- Main Dashboard Grid -->
    <section class="grid-dashboard-main">
      <!-- Left Column -->
      <div style="display:flex;flex-direction:column;gap:18px;">
        <!-- Weekly Study Progress Mini Chart -->
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title"><i data-lucide="bar-chart-3"></i> Last 7 Days Study Trend</h3>
              <p class="card-sub">Hours logged vs your ${m.dailyGoalHours}h daily target</p>
            </div>
            <button type="button" class="btn btn-soft btn-sm" data-nav="progress">Full Analytics</button>
          </div>
          <div class="chart-wrap compact">
            <canvas id="dash-daily-chart"></canvas>
          </div>
        </div>

        <!-- Today's Schedule -->
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title"><i data-lucide="calendar-days"></i> Today's Timetable (${DAYS_FULL[todayDow]})</h3>
              <p class="card-sub">${todaySlots.length} study ${todaySlots.length === 1 ? "block" : "blocks"} scheduled</p>
            </div>
            <button type="button" class="btn btn-soft btn-sm" data-nav="timetable">Open Timetable</button>
          </div>
          ${todaySlots.length === 0
            ? `<div class="empty-state">
                <div class="empty-icon"><i data-lucide="calendar-plus"></i></div>
                <h3>Open day ahead!</h3>
                <p>No study blocks scheduled for ${DAYS_FULL[todayDow]} yet.</p>
                <button type="button" class="btn btn-primary btn-sm" id="dash-add-slot"><i data-lucide="plus"></i> Add Study Block</button>
              </div>`
            : `<div class="timeline-list">
                ${todaySlots.map((slot) => renderTimelineRow(slot, m.today, nowMins)).join("")}
              </div>`}
        </div>
      </div>

      <!-- Right Column -->
      <div style="display:flex;flex-direction:column;gap:18px;">
        <!-- Priority Tasks -->
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title"><i data-lucide="list-checks"></i> Priority Assignments</h3>
              <p class="card-sub">${m.overdueTasks ? `${m.overdueTasks} overdue need attention` : "Focus on high-priority items first"}</p>
            </div>
            <button type="button" class="btn btn-soft btn-sm" data-nav="tasks">All Tasks</button>
          </div>
          ${urgentTasks.length === 0
            ? `<div class="empty-state" style="padding:20px;"><p>All caught up! Add a new task to stay organized.</p></div>`
            : `<div class="task-list">
                ${urgentTasks.map((t) => renderCompactTaskRow(t)).join("")}
              </div>`}
        </div>

        <!-- Smart Study Suggestions Preview -->
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title"><i data-lucide="sparkles"></i> Smart Suggestions</h3>
              <p class="card-sub">Auto-generated from your schedule &amp; exams</p>
            </div>
            <button type="button" class="link-btn" data-nav="suggestions">See all (${m.suggestions.length})</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:11px;">
            ${topSuggestions.map((s) => renderSuggestionCard(s, true)).join("") || `<p class="card-sub">You're doing great! Check back after adding more tasks.</p>`}
          </div>
        </div>
      </div>
    </section>
  `;

  renderDailyStudyChart("dash-daily-chart", store.state.studyLogs, m.dailyGoalHours, 7);

  // Wire dashboard actions
  document.getElementById("dash-start-focus")?.addEventListener("click", () => openFocusTimerModal());
  document.getElementById("dash-add-task")?.addEventListener("click", () => openTaskModal());
  document.getElementById("dash-log-study")?.addEventListener("click", () => openStudyLogModal());
  document.getElementById("dash-add-slot")?.addEventListener("click", () => openTimetableModal({ dayOfWeek: todayDow }));

  wireTaskRowEvents(el);
  wireTimelineRowEvents(el);
  wireSuggestionEvents(el);
}

function renderTimelineRow(slot, todayStr, nowMins) {
  const sub = store.getSubjectById(slot.subjectId);
  const doneToday = slot.lastCompletedDate === todayStr;
  const sStart = timeToMinutes(slot.startTime);
  const sEnd = timeToMinutes(slot.endTime);
  const isNow = Number(slot.dayOfWeek) === new Date().getDay() && nowMins >= sStart && nowMins <= sEnd && !doneToday;
  const st = SLOT_TYPES[slot.type] || SLOT_TYPES["self-study"];
  const mins = slotDurationMinutes(slot);

  return `
    <div class="timeline-item ${doneToday ? "completed" : ""} ${isNow ? "active-now" : ""}" style="--slot-color:${sub?.color || "#2563EB"}">
      <div class="timeline-time">
        <strong>${formatTime12(slot.startTime)}</strong>
        <span>${formatTime12(slot.endTime)} · ${mins}m</span>
      </div>
      <div class="timeline-body">
        <strong>${esc(slot.title)} ${isNow ? `<span class="pill-badge" style="margin-left:6px;">Live Now</span>` : ""}</strong>
        <div class="timeline-body-meta">
          ${sub ? `<span><span class="subject-dot" style="background:${sub.color}"></span> ${esc(sub.code || sub.name)}</span>` : ""}
          <span class="pill-badge ${st.badge}">${st.label}</span>
          ${slot.location ? `<span><i data-lucide="map-pin" style="width:12px;height:12px;vertical-align:-2px;"></i> ${esc(slot.location)}</span>` : ""}
        </div>
      </div>
      <div class="timeline-actions">
        <button type="button" class="btn btn-sm ${doneToday ? "btn-success" : "btn-soft"}" data-slot-toggle="${esc(slot.id)}" title="${doneToday ? "Completed today" : "Mark studied & log time"}">
          <i data-lucide="${doneToday ? "check" : "check-circle"}"></i>
          <span class="hide-xs">${doneToday ? "Done" : "Log"}</span>
        </button>
        <button type="button" class="icon-btn xs" data-slot-edit="${esc(slot.id)}" aria-label="Edit block"><i data-lucide="pencil"></i></button>
      </div>
    </div>
  `;
}

function renderCompactTaskRow(t) {
  const sub = store.getSubjectById(t.subjectId);
  const diff = t.dueDate ? daysFromToday(t.dueDate) : null;
  const isOver = t.status !== "completed" && diff !== null && diff < 0;
  return `
    <div class="task-row ${t.status === "completed" ? "completed" : ""} ${isOver ? "overdue" : ""}" style="padding:11px 13px;">
      <button type="button" class="check-circle ${t.status === "completed" ? "checked" : ""}" data-task-toggle="${esc(t.id)}" aria-label="Toggle task complete">
        ${t.status === "completed" ? `<i data-lucide="check"></i>` : ""}
      </button>
      <div class="task-content">
        <div class="task-title" style="font-size:0.89rem;">${esc(t.title)}</div>
        <div class="task-meta">
          ${sub ? `<span><span class="subject-dot" style="background:${sub.color}"></span> ${esc(sub.code || sub.name)}</span>` : ""}
          <span class="pill-badge ${isOver ? "overdue" : t.priority}">${isOver ? "Overdue" : t.priority}</span>
          ${t.dueDate ? `<span>${esc(relativeDayLabel(t.dueDate))}</span>` : ""}
        </div>
      </div>
    </div>
  `;
}

// =============================================================================
// VIEW 2: SUBJECT MANAGEMENT
// =============================================================================
function renderSubjects(el) {
  const weekStart = getWeekStart();
  const q = ui.subjectSearch.toLowerCase();

  let list = store.state.subjects.map((sub) => {
    const subTasks = store.state.tasks.filter((t) => t.subjectId === sub.id);
    const doneTasks = subTasks.filter((t) => t.status === "completed").length;
    const pct = subTasks.length ? Math.round((doneTasks / subTasks.length) * 100) : 0;
    const weekMins = store.state.studyLogs
      .filter((l) => l.subjectId === sub.id && l.date >= weekStart)
      .reduce((acc, l) => acc + (Number(l.minutes) || 0), 0);
    const examDays = sub.examDate ? daysFromToday(sub.examDate) : null;
    return { ...sub, subTasksCount: subTasks.length, doneTasks, pct, weekMins, examDays };
  });

  if (q) {
    list = list.filter((s) =>
      `${s.name} ${s.code} ${s.instructor}`.toLowerCase().includes(q)
    );
  }

  list.sort((a, b) => {
    if (ui.subjectSort === "exam") return (a.examDays ?? 9999) - (b.examDays ?? 9999);
    if (ui.subjectSort === "progress") return b.pct - a.pct;
    if (ui.subjectSort === "credits") return (b.credits || 0) - (a.credits || 0);
    return a.name.localeCompare(b.name);
  });

  const totalCredits = store.state.subjects.reduce((a, s) => a + (Number(s.credits) || 0), 0);
  const totalTargetHrs = store.state.subjects.reduce((a, s) => a + (Number(s.targetHoursPerWeek) || 0), 0);

  el.innerHTML = `
    <div class="toolbar">
      <div class="toolbar-group">
        <div class="search-box">
          <i data-lucide="search"></i>
          <input type="search" id="subject-search" placeholder="Search subjects or codes…" value="${esc(ui.subjectSearch)}" />
        </div>
        <select id="subject-sort" class="filter-select" aria-label="Sort subjects">
          <option value="name" ${ui.subjectSort === "name" ? "selected" : ""}>Sort: Name</option>
          <option value="exam" ${ui.subjectSort === "exam" ? "selected" : ""}>Sort: Upcoming Exam</option>
          <option value="progress" ${ui.subjectSort === "progress" ? "selected" : ""}>Sort: Progress %</option>
          <option value="credits" ${ui.subjectSort === "credits" ? "selected" : ""}>Sort: Credits</option>
        </select>
        <span class="pill-badge">${store.state.subjects.length} courses · ${totalCredits} credits · ${totalTargetHrs}h/wk goal</span>
      </div>
      <button type="button" class="btn btn-primary" id="add-subject-btn">
        <i data-lucide="plus"></i> Add Subject
      </button>
    </div>

    ${list.length === 0
      ? `<div class="card empty-state">
          <div class="empty-icon"><i data-lucide="book-open"></i></div>
          <h3>${q ? "No matching subjects" : "Add your semester courses"}</h3>
          <p>Organize each subject with course codes, credits, weekly study goals, and upcoming exam dates.</p>
          <button type="button" class="btn btn-primary btn-sm" id="empty-add-subject"><i data-lucide="plus"></i> Create First Subject</button>
        </div>`
      : `<div class="grid-3">
          ${list.map((s) => {
            const targetMins = (Number(s.targetHoursPerWeek) || 4) * 60;
            const hrPct = Math.min(100, Math.round((s.weekMins / targetMins) * 100));
            return `
              <article class="subject-card" style="--sub-color:${s.color || "#2563EB"}">
                <div class="subject-head">
                  <div>
                    <span class="subject-code">${esc(s.code || "COURSE")} · ${s.credits || 0} CR</span>
                    <h3 class="subject-name">${esc(s.name)}</h3>
                    <p class="subject-meta">${esc(s.instructor || "Instructor not set")}</p>
                  </div>
                  <div style="display:flex;gap:2px;">
                    <button type="button" class="icon-btn xs" data-sub-edit="${esc(s.id)}" aria-label="Edit subject"><i data-lucide="pencil"></i></button>
                    <button type="button" class="icon-btn xs danger" data-sub-del="${esc(s.id)}" aria-label="Delete subject"><i data-lucide="trash-2"></i></button>
                  </div>
                </div>

                <div class="subject-stats">
                  ${progressRingSVG(s.pct, 58, 6, s.color || "#2563EB")}
                  <div class="subject-stat-col" style="flex:1;">
                    <strong>${s.doneTasks}/${s.subTasksCount} tasks done</strong>
                    <span>${formatHours(s.weekMins)} of ${s.targetHoursPerWeek}h this week (${hrPct}%)</span>
                    <div class="progress-track" style="margin-top:6px;height:6px;">
                      <div class="progress-fill" style="width:${hrPct}%;background:${s.color || "#2563EB"}"></div>
                    </div>
                  </div>
                </div>

                <div style="display:flex;align-items:center;justify-content:space-between;font-size:0.8rem;color:#64748B;">
                  <span><i data-lucide="calendar" style="width:13px;height:13px;vertical-align:-2px;"></i>
                    ${s.examDate ? `Exam: <strong>${formatDateShort(s.examDate)}</strong>` : "No exam date"}
                  </span>
                  ${s.examDays !== null && s.examDays >= 0
                    ? `<span class="pill-badge ${s.examDays <= 5 ? "high" : s.examDays <= 10 ? "medium" : "info"}">${s.examDays === 0 ? "Today" : `${s.examDays}d left`}</span>`
                    : ""}
                </div>

                ${s.notes ? `<p style="font-size:0.8rem;color:#475569;line-height:1.4;">${esc(s.notes)}</p>` : ""}

                <div class="subject-actions">
                  <button type="button" class="btn btn-soft btn-sm" data-sub-task="${esc(s.id)}"><i data-lucide="plus"></i> Task</button>
                  <button type="button" class="btn btn-outline btn-sm" data-sub-log="${esc(s.id)}"><i data-lucide="clock"></i> Log</button>
                  <button type="button" class="btn btn-outline btn-sm" data-sub-view="${esc(s.id)}">View</button>
                </div>
              </article>
            `;
          }).join("")}
        </div>`
    }
  `;

  document.getElementById("subject-search")?.addEventListener("input", debounce((e) => {
    ui.subjectSearch = e.target.value;
    renderSubjects(el);
    initIcons(el);
    const s = document.getElementById("subject-search");
    if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); }
  }, 160));
  document.getElementById("subject-sort")?.addEventListener("change", (e) => {
    ui.subjectSort = e.target.value;
    renderSubjects(el);
    initIcons(el);
  });
  document.getElementById("add-subject-btn")?.addEventListener("click", () => openSubjectModal());
  document.getElementById("empty-add-subject")?.addEventListener("click", () => openSubjectModal());

  el.querySelectorAll("[data-sub-edit]").forEach((b) => b.addEventListener("click", () => {
    const sub = store.getSubjectById(b.dataset.subEdit);
    if (sub) openSubjectModal(sub);
  }));
  el.querySelectorAll("[data-sub-del]").forEach((b) => b.addEventListener("click", async () => {
    const sub = store.getSubjectById(b.dataset.subDel);
    if (!sub) return;
    if (confirm(`Delete "${sub.name}"? Linked tasks will remain unassigned.`)) {
      await store.deleteItem("subjects", sub.id);
      showToast("Subject removed.", "info");
    }
  }));
  el.querySelectorAll("[data-sub-task]").forEach((b) => b.addEventListener("click", () => {
    openTaskModal({ subjectId: b.dataset.subTask });
  }));
  el.querySelectorAll("[data-sub-log]").forEach((b) => b.addEventListener("click", () => {
    openStudyLogModal({ subjectId: b.dataset.subLog });
  }));
  el.querySelectorAll("[data-sub-view]").forEach((b) => b.addEventListener("click", () => {
    ui.taskFilterSubject = b.dataset.subView;
    ui.taskFilterWindow = "all";
    navigate("tasks");
  }));
}

// =============================================================================
// VIEW 3: DAILY & WEEKLY STUDY TIMETABLE
// =============================================================================
function renderTimetable(el) {
  const todayStr = toDateStr();
  const todayDow = new Date().getDay();
  const nowMins = new Date().getHours() * 60 + new Date().getMinutes();

  const totalWeeklyMins = store.state.timetable.reduce((a, s) => a + slotDurationMinutes(s), 0);
  const conflictCount = countAllConflicts(store.state.timetable);

  el.innerHTML = `
    <div class="toolbar">
      <div class="toolbar-group">
        <div class="segmented" role="tablist">
          <button type="button" class="${ui.timetableMode === "day" ? "active" : ""}" data-tt-mode="day">Day View</button>
          <button type="button" class="${ui.timetableMode === "week" ? "active" : ""}" data-tt-mode="week">Weekly Grid</button>
        </div>
        <span class="pill-badge">${store.state.timetable.length} blocks · ${formatHours(totalWeeklyMins)}/week</span>
        ${conflictCount > 0 ? `<span class="pill-badge high"><i data-lucide="alert-triangle" style="width:12px;height:12px;"></i> ${conflictCount} overlap${conflictCount > 1 ? "s" : ""}</span>` : ""}
      </div>
      <div class="toolbar-group">
        <button type="button" class="btn btn-outline btn-sm" id="tt-print-btn"><i data-lucide="printer"></i> Print</button>
        <button type="button" class="btn btn-primary btn-sm" id="tt-add-btn"><i data-lucide="plus"></i> Add Study Block</button>
      </div>
    </div>

    ${ui.timetableMode === "day"
      ? `
        <div class="chip-filters">
          ${WEEK_ORDER.map((dow) => `
            <button type="button" class="chip-btn ${ui.timetableDay === dow ? "active" : ""}" data-tt-day="${dow}">
              ${DAYS_SHORT[dow]}${dow === todayDow ? " · Today" : ""}
            </button>
          `).join("")}
        </div>
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title"><i data-lucide="clock"></i> ${DAYS_FULL[ui.timetableDay]} Schedule</h3>
              <p class="card-sub">Click "Log" when you finish a session to update your progress charts automatically.</p>
            </div>
            <button type="button" class="btn btn-soft btn-sm" id="tt-add-this-day"><i data-lucide="plus"></i> Add to ${DAYS_SHORT[ui.timetableDay]}</button>
          </div>
          ${(() => {
            const slots = store.state.timetable
              .filter((s) => Number(s.dayOfWeek) === ui.timetableDay)
              .sort((a, b) => a.startTime.localeCompare(b.startTime));
            if (!slots.length) {
              return `<div class="empty-state">
                <div class="empty-icon"><i data-lucide="calendar-days"></i></div>
                <h3>No sessions on ${DAYS_FULL[ui.timetableDay]}</h3>
                <p>Add a lecture, lab, self-study, or revision block.</p>
              </div>`;
            }
            return `<div class="timeline-list">${slots.map((s) => renderTimelineRow(s, todayStr, nowMins)).join("")}</div>`;
          })()}
        </div>
      `
      : `
        <div class="week-grid-scroll">
          <div class="week-grid">
            ${WEEK_ORDER.map((dow) => {
              const slots = store.state.timetable
                .filter((s) => Number(s.dayOfWeek) === dow)
                .sort((a, b) => a.startTime.localeCompare(b.startTime));
              const isToday = dow === todayDow;
              return `
                <div class="week-col ${isToday ? "today" : ""}">
                  <div class="week-col-head">
                    <strong>${DAYS_SHORT[dow]}${isToday ? " ★" : ""}</strong>
                    <button type="button" class="icon-btn xs" data-tt-add-day="${dow}" aria-label="Add to ${DAYS_FULL[dow]}">
                      <i data-lucide="plus"></i>
                    </button>
                  </div>
                  ${slots.length === 0
                    ? `<p style="font-size:0.76rem;color:#94A3B8;text-align:center;margin:auto 0;">Free day</p>`
                    : slots.map((s) => {
                        const sub = store.getSubjectById(s.subjectId);
                        const done = s.lastCompletedDate === todayStr && isToday;
                        return `
                          <div class="week-slot-card ${done ? "done" : ""}" style="--slot-color:${sub?.color || "#2563EB"}" data-slot-edit="${esc(s.id)}">
                            <div class="week-slot-time">${formatTime12(s.startTime)} – ${formatTime12(s.endTime)}</div>
                            <div class="week-slot-title">${esc(s.title)}</div>
                            <div class="week-slot-sub">${sub ? esc(sub.code || sub.name) : SLOT_TYPES[s.type]?.label || "Study"}${s.location ? ` · ${esc(s.location)}` : ""}</div>
                          </div>
                        `;
                      }).join("")}
                </div>
              `;
            }).join("")}
          </div>
        </div>
      `
    }
  `;

  el.querySelectorAll("[data-tt-mode]").forEach((b) => b.addEventListener("click", () => {
    ui.timetableMode = b.dataset.ttMode;
    renderTimetable(el);
    initIcons(el);
  }));
  el.querySelectorAll("[data-tt-day]").forEach((b) => b.addEventListener("click", () => {
    ui.timetableDay = Number(b.dataset.ttDay);
    renderTimetable(el);
    initIcons(el);
  }));
  el.querySelectorAll("[data-tt-add-day]").forEach((b) => b.addEventListener("click", () => {
    openTimetableModal({ dayOfWeek: Number(b.dataset.ttAddDay) });
  }));
  document.getElementById("tt-add-btn")?.addEventListener("click", () => openTimetableModal({ dayOfWeek: ui.timetableDay }));
  document.getElementById("tt-add-this-day")?.addEventListener("click", () => openTimetableModal({ dayOfWeek: ui.timetableDay }));
  document.getElementById("tt-print-btn")?.addEventListener("click", () => window.print());

  wireTimelineRowEvents(el);
}

function countAllConflicts(slots) {
  let count = 0;
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i], b = slots[j];
      if (Number(a.dayOfWeek) !== Number(b.dayOfWeek)) continue;
      if (timeToMinutes(a.startTime) < timeToMinutes(b.endTime) && timeToMinutes(a.endTime) > timeToMinutes(b.startTime)) {
        count++;
      }
    }
  }
  return count;
}

function wireTimelineRowEvents(root) {
  root.querySelectorAll("[data-slot-edit]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const slot = store.state.timetable.find((s) => s.id === btn.dataset.slotEdit);
      if (slot) openTimetableModal(slot);
    });
  });
  root.querySelectorAll("[data-slot-toggle]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const slot = store.state.timetable.find((s) => s.id === btn.dataset.slotToggle);
      if (!slot) return;
      const today = toDateStr();
      const wasDone = slot.lastCompletedDate === today;
      await store.updateItem("timetable", slot.id, { lastCompletedDate: wasDone ? "" : today });
      if (!wasDone) {
        const mins = Math.max(15, slotDurationMinutes(slot));
        await store.addItem("studyLogs", {
          subjectId: slot.subjectId || "",
          title: slot.title,
          date: today,
          minutes: mins,
          source: "timetable"
        });
        showToast(`Logged ${mins}m for "${slot.title}"!`, "success");
      }
    });
  });
}

// =============================================================================
// VIEW 4: TASKS & ASSIGNMENTS
// =============================================================================
function renderTasks(el) {
  const m = computeMetrics();
  const today = toDateStr();
  const q = ui.taskSearch.toLowerCase();

  let list = store.state.tasks.filter((t) => {
    if (q && !`${t.title} ${t.notes}`.toLowerCase().includes(q)) return false;
    if (ui.taskFilterSubject !== "all" && t.subjectId !== ui.taskFilterSubject) return false;
    if (ui.taskFilterPriority !== "all" && t.priority !== ui.taskFilterPriority) return false;
    const diff = t.dueDate ? daysFromToday(t.dueDate) : null;
    if (ui.taskFilterWindow === "today" && diff !== 0) return false;
    if (ui.taskFilterWindow === "week" && (diff === null || diff < 0 || diff > 7)) return false;
    if (ui.taskFilterWindow === "overdue" && !(t.status !== "completed" && diff !== null && diff < 0)) return false;
    if (ui.taskFilterWindow === "completed" && t.status !== "completed") return false;
    return true;
  });

  list.sort((a, b) => {
    if (a.status === "completed" && b.status !== "completed") return 1;
    if (b.status === "completed" && a.status !== "completed") return -1;
    const pw = { high: 0, medium: 1, low: 2 };
    if (pw[a.priority] !== pw[b.priority]) return pw[a.priority] - pw[b.priority];
    return (a.dueDate || "9999").localeCompare(b.dueDate || "9999");
  });

  el.innerHTML = `
    <!-- Progress Strip -->
    <div class="card" style="padding:16px 20px;">
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px;">
        <div>
          <strong style="font-size:0.96rem;">Overall Task Completion: ${m.completedTasks} of ${m.totalTasks} completed</strong>
          <span style="display:block;font-size:0.8rem;color:#64748B;">${m.openTasks} remaining · ${m.overdueTasks} overdue</span>
        </div>
        <span class="pill-badge done" style="font-size:0.88rem;padding:6px 14px;">${m.completionPct}% Complete</span>
      </div>
      <div class="progress-track lg"><div class="progress-fill" style="width:${m.completionPct}%"></div></div>
    </div>

    <!-- Filters & Actions -->
    <div class="toolbar">
      <div class="toolbar-group">
        <div class="search-box">
          <i data-lucide="search"></i>
          <input type="search" id="task-search" placeholder="Search tasks…" value="${esc(ui.taskSearch)}" />
        </div>
        <select id="task-filter-subject" class="filter-select" aria-label="Filter by subject">
          <option value="all">All Subjects</option>
          ${store.state.subjects.map((s) => `<option value="${esc(s.id)}" ${ui.taskFilterSubject === s.id ? "selected" : ""}>${esc(s.code || s.name)}</option>`).join("")}
        </select>
        <select id="task-filter-priority" class="filter-select" aria-label="Filter by priority">
          <option value="all" ${ui.taskFilterPriority === "all" ? "selected" : ""}>All Priorities</option>
          <option value="high" ${ui.taskFilterPriority === "high" ? "selected" : ""}>High</option>
          <option value="medium" ${ui.taskFilterPriority === "medium" ? "selected" : ""}>Medium</option>
          <option value="low" ${ui.taskFilterPriority === "low" ? "selected" : ""}>Low</option>
        </select>
      </div>
      <div class="toolbar-group">
        <div class="segmented">
          <button type="button" class="${ui.taskViewMode === "list" ? "active" : ""}" data-task-mode="list">List</button>
          <button type="button" class="${ui.taskViewMode === "kanban" ? "active" : ""}" data-task-mode="kanban">Board</button>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="add-task-btn"><i data-lucide="plus"></i> New Task</button>
      </div>
    </div>

    <div class="chip-filters">
      ${[
        ["all", "All"],
        ["today", "Due Today"],
        ["week", "Next 7 Days"],
        ["overdue", `Overdue (${m.overdueTasks})`],
        ["completed", `Completed (${m.completedTasks})`]
      ].map(([key, label]) => `
        <button type="button" class="chip-btn ${ui.taskFilterWindow === key ? "active" : ""}" data-task-window="${key}">${label}</button>
      `).join("")}
    </div>

    ${ui.taskViewMode === "kanban"
      ? renderKanbanBoard(list, today)
      : (list.length === 0
          ? `<div class="card empty-state">
              <div class="empty-icon"><i data-lucide="check-square"></i></div>
              <h3>No tasks match these filters</h3>
              <p>Create an assignment, lab report, or exam prep checklist to stay ahead.</p>
              <button type="button" class="btn btn-primary btn-sm" id="empty-add-task"><i data-lucide="plus"></i> Add Task</button>
            </div>`
          : `<div class="task-list">${list.map((t) => renderFullTaskRow(t)).join("")}</div>`)
    }
  `;

  document.getElementById("task-search")?.addEventListener("input", debounce((e) => {
    ui.taskSearch = e.target.value;
    renderTasks(el);
    initIcons(el);
    const inp = document.getElementById("task-search");
    if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  }, 160));
  document.getElementById("task-filter-subject")?.addEventListener("change", (e) => {
    ui.taskFilterSubject = e.target.value;
    renderTasks(el); initIcons(el);
  });
  document.getElementById("task-filter-priority")?.addEventListener("change", (e) => {
    ui.taskFilterPriority = e.target.value;
    renderTasks(el); initIcons(el);
  });
  el.querySelectorAll("[data-task-mode]").forEach((b) => b.addEventListener("click", () => {
    ui.taskViewMode = b.dataset.taskMode;
    renderTasks(el); initIcons(el);
  }));
  el.querySelectorAll("[data-task-window]").forEach((b) => b.addEventListener("click", () => {
    ui.taskFilterWindow = b.dataset.taskWindow;
    renderTasks(el); initIcons(el);
  }));
  document.getElementById("add-task-btn")?.addEventListener("click", () => openTaskModal());
  document.getElementById("empty-add-task")?.addEventListener("click", () => openTaskModal());

  wireTaskRowEvents(el);
}

function renderFullTaskRow(t) {
  const sub = store.getSubjectById(t.subjectId);
  const diff = t.dueDate ? daysFromToday(t.dueDate) : null;
  const isOver = t.status !== "completed" && diff !== null && diff < 0;
  const subtasks = Array.isArray(t.subtasks) ? t.subtasks : [];
  const subDone = subtasks.filter((s) => s.done).length;
  const subPct = subtasks.length ? Math.round((subDone / subtasks.length) * 100) : 0;

  return `
    <div class="task-row ${t.status === "completed" ? "completed" : ""} ${isOver ? "overdue" : ""}">
      <button type="button" class="check-circle ${t.status === "completed" ? "checked" : ""}" data-task-toggle="${esc(t.id)}" aria-label="Mark completed">
        ${t.status === "completed" ? `<i data-lucide="check"></i>` : ""}
      </button>
      <div class="task-content">
        <div class="task-title">${esc(t.title)}</div>
        <div class="task-meta">
          ${sub ? `<span><span class="subject-dot" style="background:${sub.color}"></span> ${esc(sub.code || sub.name)}</span>` : ""}
          <span class="pill-badge ${isOver ? "overdue" : t.priority}">${isOver ? "Overdue" : `${t.priority} priority`}</span>
          <span class="pill-badge info">${TASK_TYPES[t.type] || "Assignment"}</span>
          ${t.status === "in-progress" ? `<span class="pill-badge indigo">In Progress</span>` : ""}
          ${t.dueDate ? `<span><i data-lucide="calendar" style="width:12px;height:12px;vertical-align:-2px;"></i> ${esc(relativeDayLabel(t.dueDate))}${t.dueTime ? ` · ${formatTime12(t.dueTime)}` : ""}</span>` : ""}
          <span><i data-lucide="clock" style="width:12px;height:12px;vertical-align:-2px;"></i> ${t.estimatedMinutes || 45}m</span>
        </div>
        ${subtasks.length > 0 ? `
          <div class="subtask-mini-progress">
            <div class="subtask-mini-bar"><div style="width:${subPct}%"></div></div>
            <span>${subDone}/${subtasks.length} subtasks</span>
          </div>
        ` : ""}
      </div>
      <div class="task-actions">
        ${t.status !== "completed" ? `<button type="button" class="icon-btn xs" data-task-focus="${esc(t.id)}" title="Start Focus Timer"><i data-lucide="play"></i></button>` : ""}
        <button type="button" class="icon-btn xs" data-task-edit="${esc(t.id)}" aria-label="Edit task"><i data-lucide="pencil"></i></button>
        <button type="button" class="icon-btn xs danger" data-task-del="${esc(t.id)}" aria-label="Delete task"><i data-lucide="trash-2"></i></button>
      </div>
    </div>
  `;
}

function renderKanbanBoard(list) {
  const cols = [
    { key: "todo", label: "To Do", badge: "neutral" },
    { key: "in-progress", label: "In Progress", badge: "" },
    { key: "completed", label: "Completed", badge: "done" }
  ];
  return `
    <div class="kanban-board">
      ${cols.map((col) => {
        const items = list.filter((t) => t.status === col.key);
        return `
          <div class="kanban-col">
            <div class="kanban-head">
              <strong>${col.label}</strong>
              <span class="pill-badge ${col.badge}">${items.length}</span>
            </div>
            ${items.length === 0
              ? `<p style="font-size:0.8rem;color:#94A3B8;text-align:center;padding:18px 0;">Empty column</p>`
              : items.map((t) => {
                  const sub = store.getSubjectById(t.subjectId);
                  return `
                    <div class="kanban-card">
                      <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;">
                        <strong style="font-size:0.89rem;line-height:1.3;">${esc(t.title)}</strong>
                        <button type="button" class="icon-btn xs" data-task-edit="${esc(t.id)}" aria-label="Edit"><i data-lucide="pencil"></i></button>
                      </div>
                      <div class="task-meta" style="margin-top:0;">
                        ${sub ? `<span><span class="subject-dot" style="background:${sub.color}"></span> ${esc(sub.code || sub.name)}</span>` : ""}
                        <span class="pill-badge ${t.priority}">${t.priority}</span>
                        ${t.dueDate ? `<span>${esc(relativeDayLabel(t.dueDate))}</span>` : ""}
                      </div>
                      <div class="kanban-card-actions">
                        ${col.key !== "todo" ? `<button type="button" class="btn btn-outline btn-sm" style="padding:4px 8px;font-size:0.74rem;" data-task-status="${esc(t.id)}|todo">To Do</button>` : ""}
                        ${col.key !== "in-progress" ? `<button type="button" class="btn btn-soft btn-sm" style="padding:4px 8px;font-size:0.74rem;" data-task-status="${esc(t.id)}|in-progress">In Progress</button>` : ""}
                        ${col.key !== "completed" ? `<button type="button" class="btn btn-success btn-sm" style="padding:4px 8px;font-size:0.74rem;" data-task-status="${esc(t.id)}|completed">Done</button>` : ""}
                      </div>
                    </div>
                  `;
                }).join("")}
          </div>
        `;
      }).join("")}
    </div>
  `;
}

function wireTaskRowEvents(root) {
  root.querySelectorAll("[data-task-toggle]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const t = store.state.tasks.find((x) => x.id === btn.dataset.taskToggle);
      if (!t) return;
      const done = t.status === "completed";
      await store.updateItem("tasks", t.id, {
        status: done ? "todo" : "completed",
        completedAt: done ? "" : new Date().toISOString()
      });
      showToast(done ? "Task reopened." : `Completed "${t.title}"!`, done ? "info" : "success");
    });
  });

  root.querySelectorAll("[data-task-status]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const [id, status] = btn.dataset.taskStatus.split("|");
      await store.updateItem("tasks", id, {
        status,
        completedAt: status === "completed" ? new Date().toISOString() : ""
      });
      showToast(`Moved task to ${status.replace("-", " ")}.`, "success");
    });
  });

  root.querySelectorAll("[data-task-edit]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const t = store.state.tasks.find((x) => x.id === btn.dataset.taskEdit);
      if (t) openTaskModal(t);
    });
  });

  root.querySelectorAll("[data-task-del]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const t = store.state.tasks.find((x) => x.id === btn.dataset.taskDel);
      if (t && confirm(`Delete "${t.title}"?`)) {
        await store.deleteItem("tasks", t.id);
        showToast("Task deleted.", "info");
      }
    });
  });

  root.querySelectorAll("[data-task-focus]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const t = store.state.tasks.find((x) => x.id === btn.dataset.taskFocus);
      if (t) openFocusTimerModal({ title: t.title, subjectId: t.subjectId });
    });
  });
}

// =============================================================================
// VIEW 5: STUDY REMINDERS & EXAM NOTIFICATIONS
// =============================================================================
function renderReminders(el) {
  const m = computeMetrics();
  const notifSupported = "Notification" in window;
  const notifPerm = notifSupported ? Notification.permission : "unsupported";

  const sortedReminders = [...store.state.reminders].sort((a, b) =>
    (a.dateTime || "9999").localeCompare(b.dateTime || "9999")
  );

  el.innerHTML = `
    <div class="toolbar">
      <div class="toolbar-group">
        <span class="pill-badge">${m.upcomingExams.length} upcoming exams</span>
        <span class="pill-badge indigo">${store.state.reminders.filter((r) => r.active !== false).length} active reminders</span>
      </div>
      <div class="toolbar-group">
        ${notifSupported ? `
          <button type="button" class="btn btn-outline btn-sm" id="req-browser-notif">
            <i data-lucide="${notifPerm === "granted" ? "bell-ring" : "bell"}"></i>
            ${notifPerm === "granted" ? "Browser Alerts On" : "Enable Browser Alerts"}
          </button>
        ` : ""}
        <button type="button" class="btn btn-primary btn-sm" id="add-reminder-btn">
          <i data-lucide="plus"></i> Add Reminder
        </button>
      </div>
    </div>

    <!-- Exam Countdowns -->
    <div class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title"><i data-lucide="graduation-cap"></i> Exam Countdowns</h3>
          <p class="card-sub">Automatically pulled from your subject exam dates</p>
        </div>
        <button type="button" class="link-btn" data-nav="subjects">Edit exam dates &rarr;</button>
      </div>
      ${m.upcomingExams.length === 0
        ? `<div class="empty-state" style="padding:20px;"><p>No upcoming exam dates set. Add exam dates in your Subjects view.</p></div>`
        : `<div class="grid-2">
            ${m.upcomingExams.map((ex) => {
              const tier = ex.daysLeft <= 3 ? "critical" : ex.daysLeft <= 7 ? "soon" : "";
              return `
                <div class="exam-card ${tier}" style="--exam-color:${ex.color || "#2563EB"}">
                  <div style="min-width:0;">
                    <span class="subject-code" style="--sub-color:${ex.color || "#2563EB"}">${esc(ex.code || "EXAM")}</span>
                    <h4 style="font-size:1rem;margin-top:2px;">${esc(ex.name)}</h4>
                    <p style="font-size:0.8rem;color:#64748B;margin-top:3px;">
                      ${formatDateShort(ex.examDate)} · Target ${ex.targetHoursPerWeek || 4}h/wk
                    </p>
                    <button type="button" class="btn btn-soft btn-sm" style="margin-top:10px;" data-exam-focus="${esc(ex.id)}">
                      <i data-lucide="timer"></i> Start Revision
                    </button>
                  </div>
                  <div class="exam-days-box">
                    <strong>${ex.daysLeft === 0 ? "0" : ex.daysLeft}</strong>
                    <span>${ex.daysLeft === 0 ? "Today!" : ex.daysLeft === 1 ? "Day Left" : "Days Left"}</span>
                  </div>
                </div>
              `;
            }).join("")}
          </div>`
      }
    </div>

    <!-- Reminders List -->
    <div class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title"><i data-lucide="bell-ring"></i> Study Reminders &amp; Alerts</h3>
          <p class="card-sub">Toggle, snooze, or customize notifications for study sessions &amp; deadlines</p>
        </div>
      </div>
      ${sortedReminders.length === 0
        ? `<div class="empty-state">
            <div class="empty-icon"><i data-lucide="bell-plus"></i></div>
            <h3>No reminders set</h3>
            <p>Schedule exam alerts, daily study prompts, and break reminders.</p>
          </div>`
        : `<div style="display:flex;flex-direction:column;gap:10px;">
            ${sortedReminders.map((r) => {
              const rt = REMINDER_TYPES[r.type] || REMINDER_TYPES.custom;
              const sub = store.getSubjectById(r.subjectId);
              return `
                <div class="reminder-item ${r.active === false ? "inactive" : ""}">
                  <div class="reminder-icon" style="background:${rt.color}">
                    <i data-lucide="${rt.icon}"></i>
                  </div>
                  <div class="reminder-body">
                    <strong>${esc(r.title)} ${!r.read && r.active !== false ? `<span class="pill-badge" style="margin-left:5px;">New</span>` : ""}</strong>
                    <p>
                      ${formatDateTime(r.dateTime)} · <strong>${esc(r.repeat || "once")}</strong>
                      ${sub ? ` · ${esc(sub.code || sub.name)}` : ""}
                    </p>
                    ${r.note ? `<p style="color:#475569;margin-top:3px;">${esc(r.note)}</p>` : ""}
                  </div>
                  <div class="reminder-actions">
                    <button type="button" class="btn btn-outline btn-sm hide-xs" data-rem-snooze="${esc(r.id)}" title="Snooze 1 hour">+1h</button>
                    <label class="switch" title="Toggle reminder">
                      <input type="checkbox" ${r.active !== false ? "checked" : ""} data-rem-toggle="${esc(r.id)}" />
                      <span class="slider"></span>
                    </label>
                    <button type="button" class="icon-btn xs" data-rem-edit="${esc(r.id)}" aria-label="Edit"><i data-lucide="pencil"></i></button>
                    <button type="button" class="icon-btn xs danger" data-rem-del="${esc(r.id)}" aria-label="Delete"><i data-lucide="trash-2"></i></button>
                  </div>
                </div>
              `;
            }).join("")}
          </div>`
      }
    </div>
  `;

  document.getElementById("add-reminder-btn")?.addEventListener("click", () => openReminderModal());
  document.getElementById("req-browser-notif")?.addEventListener("click", async () => {
    if (!("Notification" in window)) return;
    const perm = await Notification.requestPermission();
    if (perm === "granted") {
      await store.updateProfile({ notificationsEnabled: true });
      sendBrowserNotification("Smart Study Planner", "Browser study reminders are now enabled!");
      showToast("Browser notifications enabled!", "success");
    } else {
      showToast("Notifications blocked by browser settings.", "warning");
    }
    renderReminders(el); initIcons(el);
  });

  el.querySelectorAll("[data-exam-focus]").forEach((b) => b.addEventListener("click", () => {
    const s = store.getSubjectById(b.dataset.examFocus);
    if (s) openFocusTimerModal({ title: `${s.code || s.name} Exam Revision`, subjectId: s.id });
  }));
  el.querySelectorAll("[data-rem-toggle]").forEach((chk) => chk.addEventListener("change", async () => {
    await store.updateItem("reminders", chk.dataset.remToggle, { active: chk.checked, read: true });
  }));
  el.querySelectorAll("[data-rem-snooze]").forEach((b) => b.addEventListener("click", async () => {
    const r = store.state.reminders.find((x) => x.id === b.dataset.remSnooze);
    if (!r) return;
    const dt = new Date(r.dateTime || Date.now());
    if (dt < new Date()) dt.setTime(Date.now());
    dt.setHours(dt.getHours() + 1);
    await store.updateItem("reminders", r.id, { dateTime: toDateTimeLocal(dt), read: true });
    showToast("Reminder snoozed by 1 hour.", "info");
  }));
  el.querySelectorAll("[data-rem-edit]").forEach((b) => b.addEventListener("click", () => {
    const r = store.state.reminders.find((x) => x.id === b.dataset.remEdit);
    if (r) openReminderModal(r);
  }));
  el.querySelectorAll("[data-rem-del]").forEach((b) => b.addEventListener("click", async () => {
    if (confirm("Delete this reminder?")) {
      await store.deleteItem("reminders", b.dataset.remDel);
      showToast("Reminder deleted.", "info");
    }
  }));
}

// =============================================================================
// VIEW 6: STUDY PROGRESS & ANALYTICS
// =============================================================================
function renderProgress(el) {
  const m = computeMetrics();
  const avgDailyMins = Math.round(m.weekMins / 7);
  const recentLogs = [...store.state.studyLogs]
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
    .slice(0, 12);

  el.innerHTML = `
    <div class="toolbar">
      <div class="toolbar-group">
        <span class="pill-badge done">${m.completionPct}% tasks done</span>
        <span class="pill-badge">${m.streak} day streak</span>
      </div>
      <div class="toolbar-group">
        <button type="button" class="btn btn-soft btn-sm" id="prog-start-focus"><i data-lucide="timer"></i> Focus Timer</button>
        <button type="button" class="btn btn-primary btn-sm" id="prog-log-btn"><i data-lucide="plus"></i> Log Study Session</button>
      </div>
    </div>

    <!-- KPI Strip -->
    <section class="grid-4">
      <div class="kpi-card">
        <div class="kpi-icon bg-blue-soft text-blue"><i data-lucide="clock"></i></div>
        <div class="kpi-value">${formatHours(m.totalMins)}</div>
        <div class="kpi-label">Total Hours Logged</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-icon bg-emerald-soft text-emerald"><i data-lucide="check-circle-2"></i></div>
        <div class="kpi-value">${m.completionPct}%</div>
        <div class="kpi-label">Completed Tasks (${m.completedTasks}/${m.totalTasks})</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-icon bg-amber-soft text-amber"><i data-lucide="flame"></i></div>
        <div class="kpi-value">${m.streak}d</div>
        <div class="kpi-label">Current Study Streak</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-icon bg-sky-soft text-sky"><i data-lucide="trending-up"></i></div>
        <div class="kpi-value">${formatHours(avgDailyMins)}</div>
        <div class="kpi-label">Daily Avg (This Week)</div>
      </div>
    </section>

    <!-- Charts Row 1 -->
    <section class="grid-2">
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title"><i data-lucide="bar-chart-2"></i> Daily Study Progress</h3>
            <p class="card-sub">Hours studied vs your ${m.dailyGoalHours}h daily goal</p>
          </div>
          <div class="segmented">
            <button type="button" class="${ui.progressDailyDays === 7 ? "active" : ""}" data-pd-days="7">7D</button>
            <button type="button" class="${ui.progressDailyDays === 14 ? "active" : ""}" data-pd-days="14">14D</button>
          </div>
        </div>
        <div class="chart-wrap"><canvas id="chart-daily"></canvas></div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title"><i data-lucide="trending-up"></i> Weekly Progress Trend</h3>
            <p class="card-sub">Study hours &amp; completed tasks over the last 4 weeks</p>
          </div>
        </div>
        <div class="chart-wrap"><canvas id="chart-weekly"></canvas></div>
      </div>
    </section>

    <!-- Charts Row 2 -->
    <section class="grid-2">
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title"><i data-lucide="pie-chart"></i> Task Completion Breakdown</h3>
            <p class="card-sub">Status distribution across all assignments</p>
          </div>
        </div>
        <div class="chart-wrap doughnut">
          <canvas id="chart-tasks"></canvas>
          <div class="doughnut-center">
            <strong>${m.completionPct}%</strong>
            <span>Done</span>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title"><i data-lucide="layers"></i> Subject Time vs Weekly Target</h3>
            <p class="card-sub">Compare actual hours studied this week against goals</p>
          </div>
        </div>
        <div class="chart-wrap"><canvas id="chart-subjects"></canvas></div>
      </div>
    </section>

    <!-- Recent Logs Table -->
    <div class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title"><i data-lucide="history"></i> Recent Study Sessions</h3>
          <p class="card-sub">Logged manually, via Pomodoro timer, or from your timetable</p>
        </div>
      </div>
      ${recentLogs.length === 0
        ? `<div class="empty-state" style="padding:22px;"><p>No study sessions logged yet.</p></div>`
        : `<div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Session</th>
                  <th>Subject</th>
                  <th>Source</th>
                  <th>Duration</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                ${recentLogs.map((l) => {
                  const sub = store.getSubjectById(l.subjectId);
                  return `
                    <tr>
                      <td>${formatDateShort(l.date)}</td>
                      <td><strong>${esc(l.title)}</strong></td>
                      <td>${sub ? `<span style="display:inline-flex;align-items:center;gap:6px;"><span class="subject-dot" style="background:${sub.color}"></span>${esc(sub.code || sub.name)}</span>` : "General"}</td>
                      <td><span class="pill-badge info">${esc(l.source || "manual")}</span></td>
                      <td class="tabular"><strong>${formatHoursLong(l.minutes)}</strong></td>
                      <td style="text-align:right;">
                        <button type="button" class="icon-btn xs danger" data-log-del="${esc(l.id)}" aria-label="Delete log"><i data-lucide="trash-2"></i></button>
                      </td>
                    </tr>
                  `;
                }).join("")}
              </tbody>
            </table>
          </div>`
      }
    </div>
  `;

  renderDailyStudyChart("chart-daily", store.state.studyLogs, m.dailyGoalHours, ui.progressDailyDays);
  renderWeeklyProgressChart("chart-weekly", store.state.studyLogs, store.state.tasks);
  renderTaskBreakdownChart("chart-tasks", store.state.tasks);
  renderSubjectDistributionChart("chart-subjects", store.state.subjects, store.state.studyLogs);

  el.querySelectorAll("[data-pd-days]").forEach((b) => b.addEventListener("click", () => {
    ui.progressDailyDays = Number(b.dataset.pdDays);
    renderProgress(el); initIcons(el);
  }));
  document.getElementById("prog-log-btn")?.addEventListener("click", () => openStudyLogModal());
  document.getElementById("prog-start-focus")?.addEventListener("click", () => openFocusTimerModal());
  el.querySelectorAll("[data-log-del]").forEach((b) => b.addEventListener("click", async () => {
    await store.deleteItem("studyLogs", b.dataset.logDel);
    showToast("Study log removed.", "info");
  }));
}

// =============================================================================
// VIEW 7: SMART STUDY SUGGESTIONS
// =============================================================================
function renderSuggestions(el) {
  const all = generateSmartSuggestions(store.state).filter(
    (s) => !ui.dismissedSuggestions.has(s.id)
  );
  const filtered = ui.suggestionCategory === "all"
    ? all
    : all.filter((s) => s.category === ui.suggestionCategory);

  el.innerHTML = `
    <section class="hero-banner" style="padding:22px 26px;">
      <div class="hero-copy">
        <div class="hero-date">Adaptive Time-Management Coach</div>
        <h2>Smart Study Suggestions</h2>
        <p>Live recommendations calculated from your exam proximity, task deadlines, timetable gaps, subject balance, and study consistency.</p>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        <button type="button" class="btn btn-sm" style="background:#fff;color:#1E40AF;" id="sug-refresh-btn">
          <i data-lucide="refresh-cw"></i> Reset Dismissed
        </button>
      </div>
    </section>

    <div class="chip-filters">
      ${[
        ["all", `All (${all.length})`],
        ["urgent", "Urgent & Exams"],
        ["scheduling", "Smart Scheduling"],
        ["balance", "Subject Balance"],
        ["habits", "Focus & Habits"]
      ].map(([k, lbl]) => `
        <button type="button" class="chip-btn ${ui.suggestionCategory === k ? "active" : ""}" data-sug-cat="${k}">${lbl}</button>
      `).join("")}
    </div>

    ${filtered.length === 0
      ? `<div class="card empty-state">
          <div class="empty-icon"><i data-lucide="sparkles"></i></div>
          <h3>No suggestions in this category</h3>
          <p>Try resetting dismissed tips or choosing another filter.</p>
        </div>`
      : `<div class="grid-2">
          ${filtered.map((s) => renderSuggestionCard(s, false)).join("")}
        </div>`
    }
  `;

  el.querySelectorAll("[data-sug-cat]").forEach((b) => b.addEventListener("click", () => {
    ui.suggestionCategory = b.dataset.sugCat;
    renderSuggestions(el); initIcons(el);
  }));
  document.getElementById("sug-refresh-btn")?.addEventListener("click", () => {
    ui.dismissedSuggestions.clear();
    updateSidebarAndBadges();
    renderSuggestions(el); initIcons(el);
    showToast("All smart suggestions restored.", "info");
  });
  wireSuggestionEvents(el);
}

function renderSuggestionCard(s, compact = false) {
  const badgeClass = s.severity === "high" ? "high" : s.severity === "positive" ? "done" : s.severity === "info" ? "info" : "";
  return `
    <article class="suggestion-card ${s.severity}" style="${compact ? "padding:14px;" : ""}">
      <div class="sug-icon"><i data-lucide="${s.icon}"></i></div>
      <div class="sug-body">
        <div class="sug-head">
          <strong>${esc(s.title)}</strong>
          <span class="pill-badge ${badgeClass}">${esc(s.tag)}</span>
        </div>
        <p>${esc(s.message)}</p>
        <div class="sug-actions">
          ${s.action ? `<button type="button" class="btn btn-soft btn-sm" data-sug-action="${esc(s.id)}">${esc(s.action.label)}</button>` : ""}
          ${!compact ? `<button type="button" class="link-btn" style="color:#64748B;" data-sug-dismiss="${esc(s.id)}">Dismiss</button>` : ""}
        </div>
      </div>
    </article>
  `;
}

function wireSuggestionEvents(root) {
  const allMap = new Map(generateSmartSuggestions(store.state).map((s) => [s.id, s]));

  root.querySelectorAll("[data-sug-action]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const sug = allMap.get(btn.dataset.sugAction);
      if (!sug?.action) return;
      const act = sug.action;
      if (act.type === "start-focus") {
        openFocusTimerModal({ title: act.title || "Focus Session", subjectId: act.subjectId || "" });
      } else if (act.type === "navigate") {
        if (act.filter) ui.taskFilterWindow = act.filter;
        navigate(act.view);
      } else if (act.type === "open-log") {
        openStudyLogModal({ subjectId: act.subjectId || "" });
      } else if (act.type === "schedule-slot" && act.slot) {
        await store.addItem("timetable", act.slot);
        showToast(`Scheduled "${act.slot.title}" for ${DAYS_SHORT[act.slot.dayOfWeek]} at ${formatTime12(act.slot.startTime)}!`, "success");
        ui.dismissedSuggestions.add(sug.id);
        updateSidebarAndBadges();
        renderCurrentView();
      }
    });
  });

  root.querySelectorAll("[data-sug-dismiss]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.dismissedSuggestions.add(btn.dataset.sugDismiss);
      updateSidebarAndBadges();
      renderCurrentView();
    });
  });
}

// =============================================================================
// VIEW 8: SETTINGS & FIREBASE CLOUD SYNC
// =============================================================================
function renderSettings(el) {
  const p = store.state.profile || {};
  const isCloud = store.mode === "firebase";

  el.innerHTML = `
    <div class="grid-2" style="align-items:start;">
      <!-- Profile & Study Preferences -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title"><i data-lucide="user-cog"></i> Student Profile &amp; Goals</h3>
            <p class="card-sub">Personalize your dashboard targets &amp; Pomodoro timer</p>
          </div>
        </div>
        <form id="settings-profile-form" style="display:flex;flex-direction:column;gap:13px;">
          <div class="field">
            <label for="set-name">Full Name</label>
            <input id="set-name" type="text" value="${esc(p.displayName || "")}" required />
          </div>
          <div class="field-row">
            <div class="field">
              <label for="set-major">Major / Program</label>
              <input id="set-major" type="text" value="${esc(p.major || "")}" />
            </div>
            <div class="field">
              <label for="set-year">Year / Semester</label>
              <input id="set-year" type="text" value="${esc(p.year || "")}" />
            </div>
          </div>
          <div class="field-row-3">
            <div class="field">
              <label for="set-goal">Daily Goal (hrs)</label>
              <input id="set-goal" type="number" step="0.5" min="0.5" max="16" value="${p.dailyGoalHours || 4}" />
            </div>
            <div class="field">
              <label for="set-pomo">Focus (min)</label>
              <input id="set-pomo" type="number" min="5" max="120" value="${p.pomodoroMinutes || 25}" />
            </div>
            <div class="field">
              <label for="set-break">Break (min)</label>
              <input id="set-break" type="number" min="1" max="60" value="${p.breakMinutes || 5}" />
            </div>
          </div>
          <div class="field">
            <label for="set-theme">Blue Accent Theme</label>
            <select id="set-theme">
              <option value="blue-light" ${p.theme !== "blue-deep" ? "selected" : ""}>Bright Sky Blue &amp; White (Default)</option>
              <option value="blue-deep" ${p.theme === "blue-deep" ? "selected" : ""}>Deep Royal Blue &amp; White</option>
            </select>
          </div>
          <button type="submit" class="btn btn-primary">Save Preferences</button>
        </form>
      </div>

      <!-- Firebase Cloud Sync & Backups -->
      <div style="display:flex;flex-direction:column;gap:18px;">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title"><i data-lucide="cloud"></i> Firebase Cloud Integration</h3>
              <p class="card-sub">Authentication &amp; real-time Cloud Firestore storage</p>
            </div>
            <span class="pill-badge ${isCloud ? "done" : "medium"}">${isCloud ? "Connected" : "Demo Mode"}</span>
          </div>

          <div class="info-callout" style="margin-bottom:14px;">
            ${isCloud
              ? `Connected to Firebase project <code>${esc(store.firebaseProjectId)}</code>. All subjects, timetables, tasks, reminders, and study logs sync in real time.`
              : `Currently running locally in <strong>Demo Mode</strong>. Paste your Firebase Web App credentials below (or edit <code>js/firebase-config.js</code>) to enable live Email/Google sign-in and Firestore sync.`}
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:10px;">
            <button type="button" class="btn btn-primary btn-sm" id="open-fb-config-btn">
              <i data-lucide="settings-2"></i> ${store.firebaseConfigured ? "Update Firebase Config" : "Connect Firebase Project"}
            </button>
            ${store.firebaseSource === "settings" ? `<button type="button" class="btn btn-outline btn-sm" id="disconnect-fb-btn">Clear Saved Config</button>` : ""}
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title"><i data-lucide="database"></i> Data &amp; Backups</h3>
              <p class="card-sub">Export, import, or reset your planner workspace</p>
            </div>
          </div>
          <div class="setting-row">
            <div><strong>Export Full Backup (JSON)</strong><span>Download all subjects, schedule, tasks &amp; logs</span></div>
            <button type="button" class="btn btn-soft btn-sm" id="export-json-btn"><i data-lucide="download"></i> JSON</button>
          </div>
          <div class="setting-row">
            <div><strong>Export Tasks (CSV)</strong><span>Spreadsheet-friendly assignments report</span></div>
            <button type="button" class="btn btn-soft btn-sm" id="export-csv-btn"><i data-lucide="file-spreadsheet"></i> CSV</button>
          </div>
          <div class="setting-row">
            <div><strong>Import JSON Backup</strong><span>Restore data from a previously exported file</span></div>
            <label class="btn btn-outline btn-sm" style="cursor:pointer;">
              <i data-lucide="upload"></i> Import
              <input type="file" id="import-json-input" accept="application/json,.json" hidden />
            </label>
          </div>
          <div class="setting-row">
            <div><strong>Load Sample College Data</strong><span>Populate example courses, exams &amp; charts</span></div>
            <button type="button" class="btn btn-outline btn-sm" id="seed-sample-btn">Load Sample</button>
          </div>
          <div class="setting-row">
            <div><strong>Clear All Data</strong><span>Remove all subjects, tasks, schedule &amp; logs</span></div>
            <button type="button" class="btn btn-danger btn-sm" id="clear-data-btn">Reset All</button>
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById("settings-profile-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    await store.updateProfile({
      displayName: document.getElementById("set-name").value.trim() || "Student",
      major: document.getElementById("set-major").value.trim(),
      year: document.getElementById("set-year").value.trim(),
      dailyGoalHours: Number(document.getElementById("set-goal").value) || 4,
      pomodoroMinutes: Number(document.getElementById("set-pomo").value) || 25,
      breakMinutes: Number(document.getElementById("set-break").value) || 5,
      theme: document.getElementById("set-theme").value
    });
    showToast("Profile & study preferences saved!", "success");
  });

  document.getElementById("open-fb-config-btn")?.addEventListener("click", openFirebaseConfigModal);
  document.getElementById("disconnect-fb-btn")?.addEventListener("click", () => {
    if (confirm("Remove saved Firebase config and switch back to Demo Mode?")) {
      store.disconnectRuntimeFirebaseConfig();
    }
  });

  document.getElementById("export-json-btn")?.addEventListener("click", () => {
    downloadFile(`smart-study-planner-backup-${toDateStr()}.json`, JSON.stringify(store.exportDataObject(), null, 2));
    showToast("Backup exported!", "success");
  });
  document.getElementById("export-csv-btn")?.addEventListener("click", () => {
    const header = ["Title", "Subject", "Type", "Priority", "Status", "DueDate", "DueTime", "EstMinutes"];
    const rows = store.state.tasks.map((t) => {
      const sub = store.getSubjectById(t.subjectId);
      return [t.title, sub ? sub.name : "", t.type, t.priority, t.status, t.dueDate, t.dueTime, t.estimatedMinutes]
        .map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",");
    });
    downloadFile(`smart-study-tasks-${toDateStr()}.csv`, [header.join(","), ...rows].join("\n"), "text/csv");
    showToast("Tasks exported as CSV!", "success");
  });
  document.getElementById("import-json-input")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await store.importJsonBackup(JSON.parse(text));
      showToast("Backup imported successfully!", "success");
    } catch (err) {
      showToast("Failed to import JSON: " + err.message, "error");
    }
  });
  document.getElementById("seed-sample-btn")?.addEventListener("click", async () => {
    if (confirm("Load realistic sample college subjects, timetable, tasks, and study logs?")) {
      await store.seedSampleDataIntoAccount();
      showToast("Sample study data loaded!", "success");
    }
  });
  document.getElementById("clear-data-btn")?.addEventListener("click", async () => {
    if (confirm("This will permanently delete all your planner items. Continue?")) {
      await store.clearAllUserData();
      showToast("All planner data cleared.", "info");
    }
  });
}

// =============================================================================
// MODALS (Quick Add, Subject, Timetable, Task, Reminder, Log, Focus, Firebase)
// =============================================================================
function openModal(title, html, wide = false) {
  document.getElementById("modal-title").textContent = title;
  const dlg = document.getElementById("modal-dialog");
  dlg.classList.toggle("wide", wide);
  const body = document.getElementById("modal-body");
  body.innerHTML = html;
  document.getElementById("modal-overlay").classList.remove("hidden");
  initIcons(dlg);
  return body;
}

function closeModal() {
  document.getElementById("modal-overlay").classList.add("hidden");
}

function openQuickAddModal() {
  const body = openModal("Quick Add", `
    <div class="quick-add-grid">
      <button type="button" class="quick-add-tile" data-qa="task">
        <i data-lucide="check-square"></i>
        <strong>Task / Assignment</strong>
        <span>Track deadline, priority &amp; subtasks</span>
      </button>
      <button type="button" class="quick-add-tile" data-qa="slot">
        <i data-lucide="calendar-plus"></i>
        <strong>Timetable Block</strong>
        <span>Schedule lecture, lab, or study slot</span>
      </button>
      <button type="button" class="quick-add-tile" data-qa="subject">
        <i data-lucide="book-open"></i>
        <strong>New Subject</strong>
        <span>Add course, credits &amp; exam date</span>
      </button>
      <button type="button" class="quick-add-tile" data-qa="reminder">
        <i data-lucide="bell-plus"></i>
        <strong>Reminder / Exam</strong>
        <span>Create alert with browser notification</span>
      </button>
      <button type="button" class="quick-add-tile" data-qa="log">
        <i data-lucide="clock"></i>
        <strong>Log Study Session</strong>
        <span>Record minutes toward charts &amp; goal</span>
      </button>
      <button type="button" class="quick-add-tile" data-qa="focus">
        <i data-lucide="timer"></i>
        <strong>Start Focus Timer</strong>
        <span>Run a Pomodoro deep-work block</span>
      </button>
    </div>
  `);
  body.querySelectorAll("[data-qa]").forEach((b) => b.addEventListener("click", () => {
    const t = b.dataset.qa;
    if (t === "task") openTaskModal();
    else if (t === "slot") openTimetableModal();
    else if (t === "subject") openSubjectModal();
    else if (t === "reminder") openReminderModal();
    else if (t === "log") openStudyLogModal();
    else if (t === "focus") openFocusTimerModal();
  }));
}

function openSubjectModal(existing = null) {
  const isEdit = Boolean(existing?.id);
  let chosenColor = existing?.color || SUBJECT_COLORS[store.state.subjects.length % SUBJECT_COLORS.length];

  const body = openModal(isEdit ? "Edit Subject" : "Add New Subject", `
    <form id="subject-form" style="display:flex;flex-direction:column;gap:13px;">
      <div class="field">
        <label for="sf-name">Subject Name *</label>
        <input id="sf-name" type="text" placeholder="e.g., Data Structures & Algorithms" value="${esc(existing?.name || "")}" required />
      </div>
      <div class="field-row-3">
        <div class="field">
          <label for="sf-code">Course Code</label>
          <input id="sf-code" type="text" placeholder="CS301" value="${esc(existing?.code || "")}" />
        </div>
        <div class="field">
          <label for="sf-credits">Credits</label>
          <input id="sf-credits" type="number" step="0.5" min="0" max="20" value="${existing?.credits ?? 3}" />
        </div>
        <div class="field">
          <label for="sf-target">Goal (hrs/wk)</label>
          <input id="sf-target" type="number" step="0.5" min="0.5" max="60" value="${existing?.targetHoursPerWeek ?? 5}" />
        </div>
      </div>
      <div class="field-row">
        <div class="field">
          <label for="sf-instructor">Instructor</label>
          <input id="sf-instructor" type="text" placeholder="Dr. Hannah Park" value="${esc(existing?.instructor || "")}" />
        </div>
        <div class="field">
          <label for="sf-exam">Next Exam Date</label>
          <input id="sf-exam" type="date" value="${esc(existing?.examDate || "")}" />
        </div>
      </div>
      <div class="field">
        <label>Accent Color</label>
        <div class="swatch-row">
          ${SUBJECT_COLORS.map((c) => `
            <button type="button" class="swatch-btn ${c.toLowerCase() === chosenColor.toLowerCase() ? "active" : ""}" style="background:${c}" data-color="${c}" aria-label="Color ${c}"></button>
          `).join("")}
        </div>
      </div>
      <div class="field">
        <label for="sf-notes">Syllabus / Focus Notes</label>
        <textarea id="sf-notes" placeholder="Key topics, grading breakdown, or office hours…">${esc(existing?.notes || "")}</textarea>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-outline" id="sf-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">${isEdit ? "Save Changes" : "Create Subject"}</button>
      </div>
    </form>
  `);

  body.querySelectorAll("[data-color]").forEach((btn) => btn.addEventListener("click", () => {
    chosenColor = btn.dataset.color;
    body.querySelectorAll("[data-color]").forEach((x) => x.classList.toggle("active", x === btn));
  }));
  body.querySelector("#sf-cancel").addEventListener("click", closeModal);
  body.querySelector("#subject-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      name: body.querySelector("#sf-name").value.trim(),
      code: body.querySelector("#sf-code").value.trim(),
      credits: Number(body.querySelector("#sf-credits").value) || 3,
      targetHoursPerWeek: Number(body.querySelector("#sf-target").value) || 4,
      instructor: body.querySelector("#sf-instructor").value.trim(),
      examDate: body.querySelector("#sf-exam").value,
      color: chosenColor,
      notes: body.querySelector("#sf-notes").value.trim()
    };
    if (!payload.name) return;
    if (isEdit) {
      await store.updateItem("subjects", existing.id, payload);
      showToast("Subject updated!", "success");
    } else {
      await store.addItem("subjects", payload);
      showToast(`Added "${payload.name}"!`, "success");
    }
    closeModal();
  });
}

function openTimetableModal(existing = null) {
  const isEdit = Boolean(existing?.id);
  const body = openModal(isEdit ? "Edit Study Block" : "Add Study Block", `
    <form id="tt-form" style="display:flex;flex-direction:column;gap:13px;">
      <div class="field">
        <label for="tf-title">Session Title *</label>
        <input id="tf-title" type="text" placeholder="e.g., DSA Lecture — Trees & Graphs" value="${esc(existing?.title || "")}" required />
      </div>
      <div class="field-row">
        <div class="field">
          <label for="tf-subject">Subject</label>
          <select id="tf-subject">
            <option value="">General / Unassigned</option>
            ${store.state.subjects.map((s) => `<option value="${esc(s.id)}" ${existing?.subjectId === s.id ? "selected" : ""}>${esc(s.code ? `${s.code} — ${s.name}` : s.name)}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label for="tf-type">Session Type</label>
          <select id="tf-type">
            ${Object.entries(SLOT_TYPES).map(([k, v]) => `<option value="${k}" ${(existing?.type || "self-study") === k ? "selected" : ""}>${v.label}</option>`).join("")}
          </select>
        </div>
      </div>
      <div class="field-row-3">
        <div class="field">
          <label for="tf-day">Day</label>
          <select id="tf-day">
            ${WEEK_ORDER.map((d) => `<option value="${d}" ${Number(existing?.dayOfWeek ?? new Date().getDay()) === d ? "selected" : ""}>${DAYS_FULL[d]}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label for="tf-start">Start Time</label>
          <input id="tf-start" type="time" value="${esc(existing?.startTime || "10:00")}" required />
        </div>
        <div class="field">
          <label for="tf-end">End Time</label>
          <input id="tf-end" type="time" value="${esc(existing?.endTime || "11:30")}" required />
        </div>
      </div>
      <div id="tf-conflict-warn" class="warning-callout hidden">
        <i data-lucide="alert-triangle"></i>
        <span id="tf-conflict-text"></span>
      </div>
      <div class="field">
        <label for="tf-location">Location / Room / Link</label>
        <input id="tf-location" type="text" placeholder="e.g., Library 2F or Zoom" value="${esc(existing?.location || "")}" />
      </div>
      <div class="modal-footer" style="justify-content:space-between;">
        ${isEdit ? `<button type="button" class="btn btn-danger btn-sm" id="tf-delete">Delete</button>` : `<span></span>`}
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn btn-outline" id="tf-cancel">Cancel</button>
          <button type="submit" class="btn btn-primary">${isEdit ? "Save Block" : "Add to Timetable"}</button>
        </div>
      </div>
    </form>
  `);

  const checkConflict = () => {
    const candidate = {
      dayOfWeek: Number(body.querySelector("#tf-day").value),
      startTime: body.querySelector("#tf-start").value,
      endTime: body.querySelector("#tf-end").value
    };
    const box = body.querySelector("#tf-conflict-warn");
    const txt = body.querySelector("#tf-conflict-text");
    if (timeToMinutes(candidate.startTime) >= timeToMinutes(candidate.endTime)) {
      box.classList.remove("hidden");
      txt.textContent = "End time must be after start time.";
      return;
    }
    const clashes = findTimeConflicts(store.state.timetable, candidate, isEdit ? existing.id : null);
    if (clashes.length > 0) {
      box.classList.remove("hidden");
      txt.textContent = `Time conflict with "${clashes[0].title}" (${formatTime12(clashes[0].startTime)}–${formatTime12(clashes[0].endTime)}).`;
    } else {
      box.classList.add("hidden");
    }
  };
  ["#tf-day", "#tf-start", "#tf-end"].forEach((sel) => body.querySelector(sel).addEventListener("change", checkConflict));
  checkConflict();

  body.querySelector("#tf-cancel").addEventListener("click", closeModal);
  body.querySelector("#tf-delete")?.addEventListener("click", async () => {
    await store.deleteItem("timetable", existing.id);
    showToast("Timetable block removed.", "info");
    closeModal();
  });
  body.querySelector("#tt-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const startTime = body.querySelector("#tf-start").value;
    const endTime = body.querySelector("#tf-end").value;
    if (timeToMinutes(startTime) >= timeToMinutes(endTime)) {
      return showToast("End time must be later than start time.", "error");
    }
    const payload = {
      title: body.querySelector("#tf-title").value.trim(),
      subjectId: body.querySelector("#tf-subject").value,
      type: body.querySelector("#tf-type").value,
      dayOfWeek: Number(body.querySelector("#tf-day").value),
      startTime,
      endTime,
      location: body.querySelector("#tf-location").value.trim()
    };
    if (isEdit) {
      await store.updateItem("timetable", existing.id, payload);
      showToast("Timetable updated!", "success");
    } else {
      await store.addItem("timetable", { ...payload, lastCompletedDate: "" });
      showToast("Study block added to timetable!", "success");
    }
    closeModal();
  });
}

function openTaskModal(existing = null) {
  const isEdit = Boolean(existing?.id);
  let subtasks = Array.isArray(existing?.subtasks) ? existing.subtasks.map((s) => ({ ...s })) : [];

  const body = openModal(isEdit ? "Edit Task / Assignment" : "New Task / Assignment", `
    <form id="task-form" style="display:flex;flex-direction:column;gap:13px;">
      <div class="field">
        <label for="tk-title">Task Title *</label>
        <input id="tk-title" type="text" placeholder="e.g., Submit Database Normalization Report" value="${esc(existing?.title || "")}" required />
      </div>
      <div class="field-row">
        <div class="field">
          <label for="tk-subject">Subject</label>
          <select id="tk-subject">
            <option value="">General</option>
            ${store.state.subjects.map((s) => `<option value="${esc(s.id)}" ${existing?.subjectId === s.id ? "selected" : ""}>${esc(s.code ? `${s.code} — ${s.name}` : s.name)}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label for="tk-type">Category</label>
          <select id="tk-type">
            ${Object.entries(TASK_TYPES).map(([k, v]) => `<option value="${k}" ${(existing?.type || "assignment") === k ? "selected" : ""}>${v}</option>`).join("")}
          </select>
        </div>
      </div>
      <div class="field-row-3">
        <div class="field">
          <label for="tk-priority">Priority</label>
          <select id="tk-priority">
            <option value="high" ${existing?.priority === "high" ? "selected" : ""}>High</option>
            <option value="medium" ${(!existing?.priority || existing?.priority === "medium") ? "selected" : ""}>Medium</option>
            <option value="low" ${existing?.priority === "low" ? "selected" : ""}>Low</option>
          </select>
        </div>
        <div class="field">
          <label for="tk-status">Status</label>
          <select id="tk-status">
            <option value="todo" ${(!existing?.status || existing?.status === "todo") ? "selected" : ""}>To Do</option>
            <option value="in-progress" ${existing?.status === "in-progress" ? "selected" : ""}>In Progress</option>
            <option value="completed" ${existing?.status === "completed" ? "selected" : ""}>Completed</option>
          </select>
        </div>
        <div class="field">
          <label for="tk-est">Est. Minutes</label>
          <input id="tk-est" type="number" min="5" max="1440" value="${existing?.estimatedMinutes || 60}" />
        </div>
      </div>
      <div class="field-row">
        <div class="field">
          <label for="tk-due">Due Date</label>
          <input id="tk-due" type="date" value="${esc(existing?.dueDate || addDays(toDateStr(), 1))}" />
        </div>
        <div class="field">
          <label for="tk-time">Due Time</label>
          <input id="tk-time" type="time" value="${esc(existing?.dueTime || "23:59")}" />
        </div>
      </div>
      <div class="field">
        <label>Subtasks Checklist</label>
        <div class="subtask-editor">
          <div id="tk-subtasks-list" style="display:flex;flex-direction:column;gap:6px;"></div>
          <div class="subtask-add-row">
            <input id="tk-subtask-input" type="text" placeholder="Add a subtask step…" style="flex:1;" />
            <button type="button" class="btn btn-soft btn-sm" id="tk-subtask-add">Add</button>
          </div>
        </div>
      </div>
      <div class="field">
        <label for="tk-notes">Notes</label>
        <textarea id="tk-notes" placeholder="Instructions, rubric links, or reminders…">${esc(existing?.notes || "")}</textarea>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-outline" id="tk-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">${isEdit ? "Save Task" : "Create Task"}</button>
      </div>
    </form>
  `, true);

  const renderSubtasks = () => {
    const listEl = body.querySelector("#tk-subtasks-list");
    listEl.innerHTML = subtasks.map((st, idx) => `
      <div class="subtask-edit-item ${st.done ? "done" : ""}">
        <input type="checkbox" ${st.done ? "checked" : ""} data-st-idx="${idx}" />
        <span>${esc(st.text)}</span>
        <button type="button" class="icon-btn xs danger" data-st-del="${idx}" aria-label="Remove"><i data-lucide="x"></i></button>
      </div>
    `).join("");
    listEl.querySelectorAll("[data-st-idx]").forEach((chk) => chk.addEventListener("change", () => {
      subtasks[Number(chk.dataset.stIdx)].done = chk.checked;
      renderSubtasks();
    }));
    listEl.querySelectorAll("[data-st-del]").forEach((b) => b.addEventListener("click", () => {
      subtasks.splice(Number(b.dataset.stDel), 1);
      renderSubtasks();
    }));
    initIcons(listEl);
  };
  renderSubtasks();

  const addSubtask = () => {
    const inp = body.querySelector("#tk-subtask-input");
    const txt = inp.value.trim();
    if (!txt) return;
    subtasks.push({ id: uid("st"), text: txt, done: false });
    inp.value = "";
    renderSubtasks();
  };
  body.querySelector("#tk-subtask-add").addEventListener("click", addSubtask);
  body.querySelector("#tk-subtask-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); addSubtask(); }
  });

  body.querySelector("#tk-cancel").addEventListener("click", closeModal);
  body.querySelector("#task-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const status = body.querySelector("#tk-status").value;
    const payload = {
      title: body.querySelector("#tk-title").value.trim(),
      subjectId: body.querySelector("#tk-subject").value,
      type: body.querySelector("#tk-type").value,
      priority: body.querySelector("#tk-priority").value,
      status,
      estimatedMinutes: Number(body.querySelector("#tk-est").value) || 45,
      dueDate: body.querySelector("#tk-due").value,
      dueTime: body.querySelector("#tk-time").value,
      notes: body.querySelector("#tk-notes").value.trim(),
      subtasks,
      completedAt: status === "completed" ? (existing?.completedAt || new Date().toISOString()) : ""
    };
    if (!payload.title) return;
    if (isEdit) {
      await store.updateItem("tasks", existing.id, payload);
      showToast("Task updated!", "success");
    } else {
      await store.addItem("tasks", payload);
      showToast("Task added!", "success");
    }
    closeModal();
  });
}

function openReminderModal(existing = null) {
  const isEdit = Boolean(existing?.id);
  const defDt = new Date();
  defDt.setHours(defDt.getHours() + 2, 0, 0, 0);

  const body = openModal(isEdit ? "Edit Reminder" : "New Reminder / Exam Alert", `
    <form id="rem-form" style="display:flex;flex-direction:column;gap:13px;">
      <div class="field">
        <label for="rf-title">Reminder Title *</label>
        <input id="rf-title" type="text" placeholder="e.g., Operating Systems Midterm Review" value="${esc(existing?.title || "")}" required />
      </div>
      <div class="field-row">
        <div class="field">
          <label for="rf-type">Type</label>
          <select id="rf-type">
            ${Object.entries(REMINDER_TYPES).map(([k, v]) => `<option value="${k}" ${(existing?.type || "study") === k ? "selected" : ""}>${v.label}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label for="rf-subject">Subject</label>
          <select id="rf-subject">
            <option value="">General</option>
            ${store.state.subjects.map((s) => `<option value="${esc(s.id)}" ${existing?.subjectId === s.id ? "selected" : ""}>${esc(s.code || s.name)}</option>`).join("")}
          </select>
        </div>
      </div>
      <div class="field-row">
        <div class="field">
          <label for="rf-dt">Date &amp; Time *</label>
          <input id="rf-dt" type="datetime-local" value="${esc(existing?.dateTime || toDateTimeLocal(defDt))}" required />
        </div>
        <div class="field">
          <label for="rf-repeat">Repeat</label>
          <select id="rf-repeat">
            <option value="once" ${(!existing?.repeat || existing?.repeat === "once") ? "selected" : ""}>Once</option>
            <option value="daily" ${existing?.repeat === "daily" ? "selected" : ""}>Daily</option>
            <option value="weekdays" ${existing?.repeat === "weekdays" ? "selected" : ""}>Weekdays (Mon–Fri)</option>
            <option value="weekly" ${existing?.repeat === "weekly" ? "selected" : ""}>Weekly</option>
          </select>
        </div>
      </div>
      <div class="field">
        <label for="rf-note">Note / Room / Checklist</label>
        <textarea id="rf-note" placeholder="Optional details…">${esc(existing?.note || "")}</textarea>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-outline" id="rf-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">${isEdit ? "Save Reminder" : "Set Reminder"}</button>
      </div>
    </form>
  `);

  body.querySelector("#rf-cancel").addEventListener("click", closeModal);
  body.querySelector("#rem-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      title: body.querySelector("#rf-title").value.trim(),
      type: body.querySelector("#rf-type").value,
      subjectId: body.querySelector("#rf-subject").value,
      dateTime: body.querySelector("#rf-dt").value,
      repeat: body.querySelector("#rf-repeat").value,
      note: body.querySelector("#rf-note").value.trim(),
      active: existing?.active !== false,
      read: false
    };
    if (isEdit) {
      await store.updateItem("reminders", existing.id, payload);
      showToast("Reminder updated!", "success");
    } else {
      await store.addItem("reminders", { ...payload, lastNotifiedAt: "" });
      showToast("Reminder scheduled!", "success");
    }
    closeModal();
  });
}

function openStudyLogModal(prefill = {}) {
  const body = openModal("Log Study Session", `
    <form id="log-form" style="display:flex;flex-direction:column;gap:13px;">
      <div class="field">
        <label for="lf-title">What did you study? *</label>
        <input id="lf-title" type="text" placeholder="e.g., Chapter 4 Practice Problems" value="${esc(prefill.title || "")}" required />
      </div>
      <div class="field">
        <label for="lf-subject">Subject</label>
        <select id="lf-subject">
          <option value="">General Study</option>
          ${store.state.subjects.map((s) => `<option value="${esc(s.id)}" ${prefill.subjectId === s.id ? "selected" : ""}>${esc(s.code ? `${s.code} — ${s.name}` : s.name)}</option>`).join("")}
        </select>
      </div>
      <div class="field-row">
        <div class="field">
          <label for="lf-date">Date</label>
          <input id="lf-date" type="date" value="${toDateStr()}" required />
        </div>
        <div class="field">
          <label for="lf-mins">Duration (minutes)</label>
          <input id="lf-mins" type="number" min="1" max="720" value="${prefill.minutes || 45}" required />
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-outline" id="lf-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">Save Study Log</button>
      </div>
    </form>
  `);

  body.querySelector("#lf-cancel").addEventListener("click", closeModal);
  body.querySelector("#log-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const mins = Math.max(1, Math.min(720, Number(body.querySelector("#lf-mins").value) || 30));
    await store.addItem("studyLogs", {
      title: body.querySelector("#lf-title").value.trim(),
      subjectId: body.querySelector("#lf-subject").value,
      date: body.querySelector("#lf-date").value || toDateStr(),
      minutes: mins,
      source: "manual"
    });
    showToast(`Logged ${formatHoursLong(mins)} of study time!`, "success");
    closeModal();
  });
}

// ---- Pomodoro Focus Timer Modal & Dock --------------------------------------
function openFocusTimerModal(prefill = null) {
  if (prefill && !timer.running) {
    timer.title = prefill.title || "Focus Session";
    timer.subjectId = prefill.subjectId || "";
  }
  const pomoMins = Number(store.state.profile?.pomodoroMinutes) || 25;
  const breakMins = Number(store.state.profile?.breakMinutes) || 5;

  const body = openModal("Focus Pomodoro Timer", `
    <div class="timer-display-box">
      <div class="segmented">
        <button type="button" id="tm-mode-focus" class="${timer.mode === "focus" ? "active" : ""}">Focus (${pomoMins}m)</button>
        <button type="button" id="tm-mode-break" class="${timer.mode === "break" ? "active" : ""}">Break (${breakMins}m)</button>
      </div>
      <div class="timer-clock" id="tm-modal-clock">${formatClock(timer.remainingSec)}</div>
      <div class="progress-track lg" style="max-width:300px;">
        <div class="progress-fill" id="tm-modal-bar" style="width:${timerPct()}%"></div>
      </div>
      <div class="timer-controls">
        <button type="button" class="btn btn-primary" id="tm-toggle-btn">
          <i data-lucide="${timer.running ? "pause" : "play"}"></i>
          <span>${timer.running ? "Pause" : "Start Focus"}</span>
        </button>
        <button type="button" class="btn btn-outline" id="tm-reset-btn"><i data-lucide="rotate-ccw"></i> Reset</button>
        <button type="button" class="btn btn-soft" id="tm-finish-log-btn"><i data-lucide="check"></i> Finish &amp; Log</button>
      </div>
    </div>
    <div class="field-row">
      <div class="field">
        <label for="tm-title">Session Label</label>
        <input id="tm-title" type="text" value="${esc(timer.title)}" placeholder="e.g., Linear Algebra Review" />
      </div>
      <div class="field">
        <label for="tm-subject">Subject</label>
        <select id="tm-subject">
          <option value="">General Study</option>
          ${store.state.subjects.map((s) => `<option value="${esc(s.id)}" ${timer.subjectId === s.id ? "selected" : ""}>${esc(s.code || s.name)}</option>`).join("")}
        </select>
      </div>
    </div>
    <p class="field-hint">Completed focus sessions are automatically saved to your Study Logs and update daily/weekly progress charts.</p>
  `);

  body.querySelector("#tm-title").addEventListener("input", (e) => {
    timer.title = e.target.value;
    updateTimerDisplays();
  });
  body.querySelector("#tm-subject").addEventListener("change", (e) => {
    timer.subjectId = e.target.value;
  });
  body.querySelector("#tm-mode-focus").addEventListener("click", () => switchTimerMode("focus", pomoMins));
  body.querySelector("#tm-mode-break").addEventListener("click", () => switchTimerMode("break", breakMins));
  body.querySelector("#tm-toggle-btn").addEventListener("click", toggleTimer);
  body.querySelector("#tm-reset-btn").addEventListener("click", () => {
    stopTimer();
    const mins = timer.mode === "focus" ? pomoMins : breakMins;
    timer.totalSec = mins * 60;
    timer.remainingSec = mins * 60;
    updateTimerDisplays();
  });
  body.querySelector("#tm-finish-log-btn").addEventListener("click", async () => {
    const elapsedMins = Math.max(1, Math.round((timer.totalSec - timer.remainingSec) / 60));
    stopTimer();
    if (timer.mode === "focus") {
      await store.addItem("studyLogs", {
        title: timer.title.trim() || "Focus Session",
        subjectId: timer.subjectId || "",
        date: toDateStr(),
        minutes: elapsedMins,
        source: "pomodoro"
      });
      showToast(`Logged ${elapsedMins}m Pomodoro session!`, "success");
    }
    timer.remainingSec = timer.totalSec;
    updateTimerDisplays();
    closeModal();
  });
}

function switchTimerMode(mode, mins) {
  stopTimer();
  timer.mode = mode;
  timer.totalSec = mins * 60;
  timer.remainingSec = mins * 60;
  document.getElementById("tm-mode-focus")?.classList.toggle("active", mode === "focus");
  document.getElementById("tm-mode-break")?.classList.toggle("active", mode === "break");
  updateTimerDisplays();
}

function toggleTimer() {
  if (timer.running) {
    stopTimer();
  } else {
    timer.running = true;
    timer.intervalId = setInterval(async () => {
      if (timer.remainingSec > 0) {
        timer.remainingSec--;
        updateTimerDisplays();
      } else {
        stopTimer();
        if (timer.mode === "focus") {
          const mins = Math.max(1, Math.round(timer.totalSec / 60));
          await store.addItem("studyLogs", {
            title: timer.title.trim() || "Pomodoro Focus Session",
            subjectId: timer.subjectId || "",
            date: toDateStr(),
            minutes: mins,
            source: "pomodoro"
          });
          showToast(`Focus session complete! Logged ${mins}m.`, "success", 6000);
          sendBrowserNotification("Focus Session Complete!", `Great job! Logged ${mins} minutes of ${timer.title}.`);
          const brk = Number(store.state.profile?.breakMinutes) || 5;
          timer.mode = "break";
          timer.totalSec = brk * 60;
          timer.remainingSec = brk * 60;
        } else {
          showToast("Break finished! Ready for your next focus block.", "info", 6000);
          sendBrowserNotification("Break Over", "Time to jump back into your next study block.");
          const fcs = Number(store.state.profile?.pomodoroMinutes) || 25;
          timer.mode = "focus";
          timer.totalSec = fcs * 60;
          timer.remainingSec = fcs * 60;
        }
        updateTimerDisplays();
      }
    }, 1000);
  }
  updateTimerDisplays();
}

function stopTimer() {
  timer.running = false;
  if (timer.intervalId) {
    clearInterval(timer.intervalId);
    timer.intervalId = null;
  }
  updateTimerDisplays();
}

function timerPct() {
  return timer.totalSec > 0 ? Math.round(((timer.totalSec - timer.remainingSec) / timer.totalSec) * 100) : 0;
}

function formatClock(sec) {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function updateTimerDisplays() {
  const txt = formatClock(timer.remainingSec);
  const pillLbl = document.getElementById("focus-pill-label");
  const pillDot = document.getElementById("focus-dot");
  if (pillLbl) pillLbl.textContent = txt;
  if (pillDot) pillDot.classList.toggle("running", timer.running);

  const modalClock = document.getElementById("tm-modal-clock");
  const modalBar = document.getElementById("tm-modal-bar");
  const modalToggle = document.getElementById("tm-toggle-btn");
  if (modalClock) modalClock.textContent = txt;
  if (modalBar) modalBar.style.width = `${timerPct()}%`;
  if (modalToggle) {
    modalToggle.innerHTML = `<i data-lucide="${timer.running ? "pause" : "play"}"></i><span>${timer.running ? "Pause" : "Start Focus"}</span>`;
    initIcons(modalToggle);
  }

  const dock = document.getElementById("focus-dock");
  const dockTime = document.getElementById("focus-dock-time");
  const dockTitle = document.getElementById("focus-dock-title");
  const dockMode = document.getElementById("focus-dock-mode");
  const dockToggle = document.getElementById("focus-dock-toggle");
  const modalHidden = document.getElementById("modal-overlay").classList.contains("hidden");
  if (dock) {
    dock.classList.toggle("hidden", !(timer.running && modalHidden));
    if (dockTime) dockTime.textContent = txt;
    if (dockTitle) dockTitle.textContent = timer.title || "Focus Session";
    if (dockMode) dockMode.textContent = timer.mode === "focus" ? "Focus Session" : "Break Time";
    if (dockToggle) {
      dockToggle.innerHTML = `<i data-lucide="${timer.running ? "pause" : "play"}"></i>`;
      initIcons(dockToggle);
    }
  }
}

function openFirebaseConfigModal() {
  const body = openModal("Connect Firebase Project", `
    <div class="info-callout">
      Copy these values from <strong>Firebase Console &rarr; Project Settings &rarr; Your apps (Web)</strong>.
      Make sure <strong>Email/Password</strong> (and optionally Google) are enabled under Authentication, and <strong>Cloud Firestore</strong> is created with <code>firestore.rules</code> deployed.
    </div>
    <form id="fb-cfg-form" style="display:flex;flex-direction:column;gap:11px;">
      <div class="field">
        <label for="fb-apikey">apiKey *</label>
        <input id="fb-apikey" type="text" placeholder="AIzaSy..." required />
      </div>
      <div class="field-row">
        <div class="field">
          <label for="fb-authdomain">authDomain *</label>
          <input id="fb-authdomain" type="text" placeholder="my-app.firebaseapp.com" required />
        </div>
        <div class="field">
          <label for="fb-projectid">projectId *</label>
          <input id="fb-projectid" type="text" placeholder="my-app-12345" required />
        </div>
      </div>
      <div class="field-row">
        <div class="field">
          <label for="fb-bucket">storageBucket</label>
          <input id="fb-bucket" type="text" placeholder="my-app.firebasestorage.app" />
        </div>
        <div class="field">
          <label for="fb-sender">messagingSenderId</label>
          <input id="fb-sender" type="text" placeholder="1234567890" />
        </div>
      </div>
      <div class="field">
        <label for="fb-appid">appId *</label>
        <input id="fb-appid" type="text" placeholder="1:1234567890:web:abcdef..." required />
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-outline" id="fb-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">Save &amp; Reload with Firebase</button>
      </div>
    </form>
  `);
  body.querySelector("#fb-cancel").addEventListener("click", closeModal);
  body.querySelector("#fb-cfg-form").addEventListener("submit", (e) => {
    e.preventDefault();
    try {
      store.connectFirebaseConfig({
        apiKey: body.querySelector("#fb-apikey").value,
        authDomain: body.querySelector("#fb-authdomain").value,
        projectId: body.querySelector("#fb-projectid").value,
        storageBucket: body.querySelector("#fb-bucket").value,
        messagingSenderId: body.querySelector("#fb-sender").value,
        appId: body.querySelector("#fb-appid").value
      });
    } catch (err) {
      showToast(err.message, "error");
    }
  });
}
