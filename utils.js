// =============================================================================
// Utility Helpers — Smart Study Planner
// =============================================================================

export const DAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const DAYS_FULL = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday"
];
// Display order starting Monday
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

export const SUBJECT_COLORS = [
  "#2563EB", // Royal Blue
  "#0EA5E9", // Sky Blue
  "#4F46E5", // Indigo
  "#0891B2", // Cyan
  "#10B981", // Emerald
  "#8B5CF6", // Violet
  "#F59E0B", // Amber
  "#EC4899", // Rose Pink
  "#EF4444", // Coral Red
  "#14B8A6"  // Teal
];

export const SLOT_TYPES = {
  lecture: { label: "Lecture", badge: "bg-blue-soft text-blue" },
  "self-study": { label: "Self-Study", badge: "bg-sky-soft text-sky" },
  lab: { label: "Lab Session", badge: "bg-indigo-soft text-indigo" },
  revision: { label: "Revision", badge: "bg-emerald-soft text-emerald" },
  group: { label: "Group Study", badge: "bg-amber-soft text-amber" }
};

export const TASK_TYPES = {
  assignment: "Assignment",
  "exam-prep": "Exam Prep",
  reading: "Reading",
  lab: "Lab Report",
  project: "Project",
  quiz: "Quiz Prep"
};

export const REMINDER_TYPES = {
  exam: { label: "Exam", color: "#EF4444", icon: "graduation-cap" },
  study: { label: "Study Session", color: "#2563EB", icon: "book-open" },
  assignment: { label: "Assignment Due", color: "#F59E0B", icon: "file-text" },
  break: { label: "Break / Rest", color: "#10B981", icon: "coffee" },
  custom: { label: "Reminder", color: "#6366F1", icon: "bell" }
};

export function uid(prefix = "id") {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** XSS-safe HTML escape */
export function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Local YYYY-MM-DD string */
export function toDateStr(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Local YYYY-MM-DDTHH:MM string */
export function toDateTimeLocal(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${toDateStr(d)}T${hh}:${mm}`;
}

export function addDays(dateStrOrDate, days) {
  const d =
    typeof dateStrOrDate === "string"
      ? new Date(`${dateStrOrDate.slice(0, 10)}T12:00:00`)
      : new Date(dateStrOrDate);
  d.setDate(d.getDate() + days);
  return toDateStr(d);
}

/** Integer day delta from today (positive = future, 0 = today, negative = past) */
export function daysFromToday(dateStr) {
  if (!dateStr) return null;
  const today = new Date(`${toDateStr()}T00:00:00`);
  const target = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

export function formatDateShort(dateStr) {
  if (!dateStr) return "No date";
  const d = new Date(`${dateStr.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function formatDateFull(date = new Date()) {
  return date.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric"
  });
}

export function formatDateTime(isoLocal) {
  if (!isoLocal) return "";
  const d = new Date(isoLocal);
  if (Number.isNaN(d.getTime())) return isoLocal;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}

export function relativeDayLabel(dateStr) {
  const diff = daysFromToday(dateStr);
  if (diff === null) return "No date";
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  if (diff < -1) return `${Math.abs(diff)}d overdue`;
  if (diff <= 7) return `In ${diff} days`;
  return formatDateShort(dateStr);
}

export function timeToMinutes(hhmm) {
  if (!hhmm || !hhmm.includes(":")) return 0;
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToTime(totalMins) {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMins)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function formatTime12(hhmm) {
  if (!hhmm || !hhmm.includes(":")) return "";
  const [hRaw, m] = hhmm.split(":").map(Number);
  const suffix = hRaw >= 12 ? "PM" : "AM";
  const h = hRaw % 12 === 0 ? 12 : hRaw % 12;
  return `${h}:${String(m || 0).padStart(2, "0")} ${suffix}`;
}

export function slotDurationMinutes(slot) {
  return Math.max(0, timeToMinutes(slot.endTime) - timeToMinutes(slot.startTime));
}

export function formatHours(minutes) {
  const hrs = (Number(minutes) || 0) / 60;
  if (hrs === 0) return "0h";
  if (hrs < 1) return `${Math.round(minutes)}m`;
  const rounded = Math.round(hrs * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}h` : `${rounded.toFixed(1)}h`;
}

export function formatHoursLong(minutes) {
  const m = Math.round(Number(minutes) || 0);
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (h === 0) return `${rem}m`;
  if (rem === 0) return `${h}h`;
  return `${h}h ${rem}m`;
}

export function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

/** Returns YYYY-MM-DD of Monday for the week containing `date` */
export function getWeekStart(date = new Date()) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return toDateStr(d);
}

/** Returns array of 7 date strings ending today */
export function getLastNDates(n = 7) {
  const list = [];
  for (let i = n - 1; i >= 0; i--) {
    list.push(addDays(new Date(), -i));
  }
  return list;
}

/** Detects overlapping slots on the same day */
export function findTimeConflicts(slots, candidate, ignoreId = null) {
  const cStart = timeToMinutes(candidate.startTime);
  const cEnd = timeToMinutes(candidate.endTime);
  return slots.filter((s) => {
    if (ignoreId && s.id === ignoreId) return false;
    if (Number(s.dayOfWeek) !== Number(candidate.dayOfWeek)) return false;
    const sStart = timeToMinutes(s.startTime);
    const sEnd = timeToMinutes(s.endTime);
    return cStart < sEnd && cEnd > sStart;
  });
}

/** Toast notification helper */
export function showToast(message, type = "info", duration = 3500) {
  const container = document.getElementById("toast-container");
  if (!container) return;
  const icons = {
    success: "check-circle-2",
    error: "alert-circle",
    warning: "alert-triangle",
    info: "info"
  };
  const el = document.createElement("div");
  el.className = `toast toast-${type}`;
  el.setAttribute("role", "status");
  el.innerHTML = `
    <i data-lucide="${icons[type] || "info"}" class="toast-icon"></i>
    <span class="toast-msg">${esc(message)}</span>
    <button class="toast-close" type="button" aria-label="Dismiss">&times;</button>
  `;
  container.appendChild(el);
  if (window.lucide) window.lucide.createIcons({ nodes: [el] });

  const remove = () => {
    el.classList.add("toast-out");
    setTimeout(() => el.remove(), 220);
  };
  el.querySelector(".toast-close").addEventListener("click", remove);
  setTimeout(remove, duration);
}

/** Browser Notification API helper */
export function sendBrowserNotification(title, body) {
  if (!("Notification" in window)) return;
  if (Notification.permission === "granted") {
    try {
      new Notification(title, {
        body,
        tag: `ssp-${title}-${Date.now()}`,
        icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' rx='16' fill='%232563EB'/><path d='M18 24l14-7 14 7-14 7-14-7zm4 8v10c0 2.5 4.5 5 10 5s10-2.5 10-5V32l-10 5-10-5z' fill='white'/></svg>"
      });
    } catch {
      // Ignore environments blocking Notification constructor
    }
  }
}

/** Triggers file download in browser */
export function downloadFile(filename, content, mimeType = "application/json") {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

/** Safe SVG circular progress ring markup */
export function progressRingSVG(percent, size = 64, stroke = 6, color = "#2563EB", track = "rgba(37,99,235,0.14)", textColor = "#0F172A") {
  const p = Math.max(0, Math.min(100, Math.round(percent || 0)));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (p / 100) * c;
  return `
    <div class="ring-wrap" style="width:${size}px;height:${size}px;">
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" class="progress-ring">
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${track}" stroke-width="${stroke}" />
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}"
          stroke-linecap="round" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}"
          transform="rotate(-90 ${size / 2} ${size / 2})" class="progress-ring-bar" />
      </svg>
      <span class="ring-label" style="color:${textColor};font-size:${size >= 84 ? 18 : size >= 60 ? 13 : 11}px;">${p}%</span>
    </div>
  `;
}

/** Debounce helper */
export function debounce(fn, wait = 180) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), wait);
  };
}
