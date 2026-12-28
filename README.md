# Smart Study Planner

A modern, responsive **blue-and-white** web application built for college students to manage subjects, daily study timetables, assignments, exam reminders, progress charts, and personalized study suggestions — powered by **Firebase Authentication & Cloud Firestore** and ready for **GitHub + Vercel** deployment.

> **Instant Zero-Build Architecture:** Pure HTML5, CSS3, and ES6 Modules with Firebase Modular Web SDK v11, Chart.js, and Lucide Icons. Zero build pipeline failures and instant deployment on Vercel.

---

## Key Features

- **Student Dashboard**: Personalized greeting, daily study goal ring, live KPI cards (completed tasks %, hours studied, active subjects, next exam countdown), priority assignments, today's live timetable, 7-day chart, and top smart suggestions.
- **Subject Management**: Full CRUD with course code, instructor, credits, weekly target hours, color coding, exam dates, notes, completion rings, and weekly study progress bars.
- **Daily & Weekly Study Timetable**: Toggle between **Day View** (time-blocked timeline highlighting the live session) and **Weekly Grid** (Mon–Sun). Includes **automatic time-conflict warnings**, **one-click "Log"** to record study time directly into charts, and a **Print** layout.
- **Task & Assignment Management**: Full CRUD with subject tags, category, priority, due date/time, estimated minutes, notes, and **subtask checklists**. Switch between **List View** and **Kanban Board View** with instant filtering and `%` completion tracking.
- **Study Reminders & Exam Notifications**: Auto-generated exam countdown cards (Critical ≤ 3 days, Soon ≤ 7 days), recurring reminders (Once / Daily / Weekdays / Weekly), +1h snooze, live in-app toast alerts, notification bell dropdown, and optional **Browser Push Notifications**.
- **Study Progress Tracking & Charts**:
  - Daily Study Hours bar chart vs daily target line (7-day & 14-day toggle)
  - Weekly Progress grouped bar + line chart (hours & completed tasks over 4 weeks)
  - Task Completion Breakdown doughnut chart with center `%` indicator
  - Subject Time Distribution vs Weekly Target horizontal bar chart
  - Study Streak counter, manual session logger, and recent sessions history table
- **Built-in Pomodoro Focus Timer**: Floating dock & modal timer (configurable Focus/Break lengths) that **automatically logs** completed sessions into your study charts.
- **Smart Study Suggestions Engine**: Real, data-driven recommendations computed from exam proximity, overdue tasks, open timetable gaps (with one-click **Schedule Block**), workload spikes, subject balance, and study streaks.
- **Firebase Authentication & Cloud Firestore**: Supports Email/Password sign-up/in, Google Sign-In, Password Reset, and real-time `onSnapshot` syncing across all devices — plus **instant Demo Mode (`localStorage`)** out of the box so every feature works even before Firebase credentials are added!
- **Mobile-Friendly UX**: Collapsible sidebar drawer, sticky topbar, thumb-friendly bottom navigation bar, safe-area padding, and responsive grids.

---

## Project Structure

```text
smart-study-planner/
├── index.html              # Responsive app shell, auth screen, views, modals
├── css/
│   └── styles.css          # Blue-and-white design system & responsive layouts
├── js/
│   ├── firebase-config.js  # Firebase credentials template + runtime loader
│   ├── data-store.js       # Firebase Auth + Firestore real-time store + Demo Mode
│   ├── suggestions.js      # Smart time-management suggestions engine
│   ├── charts.js           # Chart.js analytics visualizations
│   ├── utils.js            # Date/time helpers, conflict detector, toasts, export
│   └── app.js              # SPA router, all 8 views, modals, Pomodoro timer
├── firestore.rules         # Strict per-user owner-only Firestore Security Rules
├── firestore.indexes.json  # Composite indexes for Firestore queries
├── firebase.json           # Firebase CLI config (Firestore + optional Hosting)
├── vercel.json             # Vercel SPA rewrites & security headers
├── .env.example            # Reference environment variables documentation
└── .gitignore              # Git ignore rules
```

---

## 1. Local Preview

Because the app uses ES Modules, open it through any local HTTP server (instead of `file://`):

- **VS Code Live Server**: Install the *Live Server* extension, right-click `index.html`, and select **Open with Live Server**.
- **Python**: `python -m http.server 8000` → open `http://localhost:8000`
- **Node (if installed)**: `npx serve .`

Click **Try Demo Mode (Sample Student Data)** on the sign-in screen to test every feature immediately!

---

## 2. Connect Firebase (Auth + Cloud Firestore)

1. Go to the [Firebase Console](https://console.firebase.google.com/) and create a new project.
2. **Enable Authentication**:
   - Open **Build → Authentication → Get started**.
   - Enable **Email/Password**.
   - (Optional) Enable **Google** sign-in.
   - Under **Settings → Authorized domains**, ensure `localhost` and your Vercel domain (e.g., `your-app.vercel.app`) are listed (hostname only, no `https://`).
3. **Create Cloud Firestore Database**:
   - Open **Build → Firestore Database → Create database**.
   - Select **Production mode** and choose a nearby region.
4. **Deploy Security Rules (`firestore.rules`)**:
   - Either paste the contents of `firestore.rules` into **Firestore Database → Rules → Publish**, OR run via Firebase CLI:
     ```bash
     npx firebase-tools login
     npx firebase-tools deploy --only firestore:rules,firestore:indexes --project YOUR_PROJECT_ID
     ```
5. **Add Your Web App Config**:
   - Open **Project Settings → General → Your apps → Web (`</>`)** and register your app.
   - Paste your `firebaseConfig` values into [`js/firebase-config.js`](js/firebase-config.js) (or use the in-app **Settings & Cloud → Connect Firebase Project** button for quick testing).

> **Security Note:** Firebase Web `apiKey` values are public client identifiers — real security is enforced by **Firebase Authentication** and **`firestore.rules`**, which restrict every user strictly to `/users/{uid}/**`.

---

## 3. Push to GitHub

```bash
git init
git add .
git commit -m "Initial commit: Smart Study Planner"
git branch -M main
git remote add origin https://github.com/<your-username>/smart-study-planner.git
git push -u origin main
```

---

## 4. Deploy to Vercel

1. Sign in to [Vercel](https://vercel.com/) with your GitHub account.
2. Click **Add New… → Project** and import your `smart-study-planner` repository.
3. Leave the defaults:
   - **Framework Preset**: `Other` (static site)
   - **Build Command**: *(empty)*
   - **Output Directory**: `.`
4. Click **Deploy**. `vercel.json` automatically configures clean URLs, SPA routing, and security headers.
5. Copy your deployed `*.vercel.app` hostname (without `https://`) and add it to **Firebase Console → Authentication → Settings → Authorized domains** so Google Sign-In works in production.

---

## License

MIT — feel free to customize for your college or student community.
