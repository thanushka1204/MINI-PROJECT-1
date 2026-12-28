// =============================================================================
// Progress Charts Module (Chart.js) — Smart Study Planner
// =============================================================================
import {
  DAYS_SHORT,
  getLastNDates,
  getWeekStart,
  addDays,
  formatDateShort,
  toDateStr
} from "./utils.js";

const chartInstances = new Map();

function destroyChart(id) {
  const existing = chartInstances.get(id);
  if (existing) {
    existing.destroy();
    chartInstances.delete(id);
  }
}

export function destroyAllCharts() {
  chartInstances.forEach((c) => c.destroy());
  chartInstances.clear();
}

function getFontConfig() {
  return { family: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif" };
}

/**
 * Daily Study Hours Bar Chart with Target Line (7 or 14 days)
 */
export function renderDailyStudyChart(canvasId, studyLogs = [], dailyGoalHours = 4, numDays = 7) {
  const canvas = document.getElementById(canvasId);
  if (!canvas || !window.Chart) return;
  destroyChart(canvasId);

  const dates = getLastNDates(numDays);
  const minsByDate = new Map();
  studyLogs.forEach((log) => {
    minsByDate.set(log.date, (minsByDate.get(log.date) || 0) + (Number(log.minutes) || 0));
  });

  const labels = dates.map((d) => {
    if (numDays <= 7) {
      const dt = new Date(`${d}T12:00:00`);
      return DAYS_SHORT[dt.getDay()];
    }
    return formatDateShort(d);
  });
  const hoursData = dates.map((d) => Math.round(((minsByDate.get(d) || 0) / 60) * 100) / 100);
  const goalLine = dates.map(() => Number(dailyGoalHours) || 4);

  const ctx = canvas.getContext("2d");
  const grad = ctx.createLinearGradient(0, 0, 0, 220);
  grad.addColorStop(0, "rgba(37, 99, 235, 0.95)");
  grad.addColorStop(1, "rgba(56, 189, 248, 0.65)");

  const chart = new window.Chart(ctx, {
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          label: "Hours Studied",
          data: hoursData,
          backgroundColor: hoursData.map((h) => (h >= dailyGoalHours ? "#2563EB" : grad)),
          borderRadius: 8,
          borderSkipped: false,
          maxBarThickness: numDays <= 7 ? 38 : 22,
          order: 2
        },
        {
          label: "Daily Goal",
          data: goalLine,
          type: "line",
          borderColor: "#0EA5E9",
          borderWidth: 2,
          borderDash: [5, 5],
          pointRadius: 0,
          fill: false,
          tension: 0,
          order: 1
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: {
          position: "top",
          align: "end",
          labels: { usePointStyle: true, boxWidth: 8, color: "#475569", font: { ...getFontConfig(), size: 12 } }
        },
        tooltip: {
          backgroundColor: "#0F172A",
          padding: 10,
          cornerRadius: 8,
          callbacks: {
            label: (ctxItem) => `${ctxItem.dataset.label}: ${ctxItem.parsed.y.toFixed(1)}h`
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: "#64748B", font: { ...getFontConfig(), size: 11 } }
        },
        y: {
          beginAtZero: true,
          suggestedMax: Math.max(dailyGoalHours + 1, Math.ceil(Math.max(...hoursData, 1) + 0.5)),
          grid: { color: "rgba(148, 163, 184, 0.16)" },
          ticks: {
            color: "#64748B",
            font: { ...getFontConfig(), size: 11 },
            callback: (v) => `${v}h`
          }
        }
      }
    }
  });
  chartInstances.set(canvasId, chart);
}

/**
 * Weekly Progress Chart (Last 4 Weeks): Study Hours (bar) + Completed Tasks (line)
 */
export function renderWeeklyProgressChart(canvasId, studyLogs = [], tasks = []) {
  const canvas = document.getElementById(canvasId);
  if (!canvas || !window.Chart) return;
  destroyChart(canvasId);

  const currentWeekStart = getWeekStart();
  const weeks = [3, 2, 1, 0].map((offset) => {
    const start = addDays(currentWeekStart, -7 * offset);
    const end = addDays(start, 6);
    const label = offset === 0 ? "This Week" : offset === 1 ? "Last Week" : `${formatDateShort(start)}`;
    const mins = studyLogs
      .filter((l) => l.date >= start && l.date <= end)
      .reduce((acc, l) => acc + (Number(l.minutes) || 0), 0);
    const doneTasks = tasks.filter((t) => {
      if (t.status !== "completed") return false;
      const d = (t.completedAt || t.dueDate || "").slice(0, 10);
      return d >= start && d <= end;
    }).length;
    return { label, hours: Math.round((mins / 60) * 10) / 10, doneTasks };
  });

  const ctx = canvas.getContext("2d");
  const chart = new window.Chart(ctx, {
    type: "bar",
    data: {
      labels: weeks.map((w) => w.label),
      datasets: [
        {
          label: "Study Hours",
          data: weeks.map((w) => w.hours),
          backgroundColor: "rgba(37, 99, 235, 0.85)",
          borderRadius: 10,
          maxBarThickness: 48,
          yAxisID: "y"
        },
        {
          label: "Tasks Completed",
          data: weeks.map((w) => w.doneTasks),
          type: "line",
          borderColor: "#10B981",
          backgroundColor: "#10B981",
          borderWidth: 3,
          pointRadius: 5,
          pointBackgroundColor: "#FFFFFF",
          pointBorderColor: "#10B981",
          pointBorderWidth: 2.5,
          tension: 0.35,
          yAxisID: "y1"
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: {
          position: "top",
          align: "end",
          labels: { usePointStyle: true, boxWidth: 8, color: "#475569", font: { ...getFontConfig(), size: 12 } }
        },
        tooltip: {
          backgroundColor: "#0F172A",
          padding: 10,
          cornerRadius: 8
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: "#64748B", font: { ...getFontConfig(), size: 12 } }
        },
        y: {
          beginAtZero: true,
          position: "left",
          grid: { color: "rgba(148, 163, 184, 0.16)" },
          ticks: { color: "#64748B", callback: (v) => `${v}h` }
        },
        y1: {
          beginAtZero: true,
          position: "right",
          grid: { display: false },
          ticks: { stepSize: 1, color: "#10B981", precision: 0 }
        }
      }
    }
  });
  chartInstances.set(canvasId, chart);
}

/**
 * Task Status Breakdown Doughnut Chart
 */
export function renderTaskBreakdownChart(canvasId, tasks = []) {
  const canvas = document.getElementById(canvasId);
  if (!canvas || !window.Chart) return;
  destroyChart(canvasId);

  const today = toDateStr();
  const completed = tasks.filter((t) => t.status === "completed").length;
  const overdue = tasks.filter((t) => t.status !== "completed" && t.dueDate && t.dueDate < today).length;
  const inProgress = tasks.filter((t) => t.status === "in-progress" && (!t.dueDate || t.dueDate >= today)).length;
  const todo = tasks.filter((t) => t.status === "todo" && (!t.dueDate || t.dueDate >= today)).length;

  const total = completed + overdue + inProgress + todo;
  const ctx = canvas.getContext("2d");
  const chart = new window.Chart(ctx, {
    type: "doughnut",
    data: {
      labels: ["Completed", "In Progress", "To Do", "Overdue"],
      datasets: [{
        data: total > 0 ? [completed, inProgress, todo, overdue] : [1],
        backgroundColor: total > 0
          ? ["#10B981", "#2563EB", "#93C5FD", "#EF4444"]
          : ["#E2E8F0"],
        borderWidth: 2,
        borderColor: "#FFFFFF",
        hoverOffset: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "70%",
      plugins: {
        legend: {
          position: "bottom",
          labels: { usePointStyle: true, padding: 14, color: "#475569", font: { ...getFontConfig(), size: 12 } }
        },
        tooltip: {
          enabled: total > 0,
          backgroundColor: "#0F172A",
          padding: 10,
          cornerRadius: 8
        }
      }
    }
  });
  chartInstances.set(canvasId, chart);
}

/**
 * Subject Time Distribution (Hours Studied This Week vs Target) Horizontal Bar Chart
 */
export function renderSubjectDistributionChart(canvasId, subjects = [], studyLogs = []) {
  const canvas = document.getElementById(canvasId);
  if (!canvas || !window.Chart) return;
  destroyChart(canvasId);

  const weekStart = getWeekStart();
  const labels = subjects.map((s) => s.code || s.name.slice(0, 12));
  const studied = subjects.map((s) => {
    const mins = studyLogs
      .filter((l) => l.subjectId === s.id && l.date >= weekStart)
      .reduce((acc, l) => acc + (Number(l.minutes) || 0), 0);
    return Math.round((mins / 60) * 10) / 10;
  });
  const targets = subjects.map((s) => Number(s.targetHoursPerWeek) || 4);

  const ctx = canvas.getContext("2d");
  const chart = new window.Chart(ctx, {
    type: "bar",
    data: {
      labels: labels.length ? labels : ["No Subjects"],
      datasets: [
        {
          label: "Studied (This Week)",
          data: studied.length ? studied : [0],
          backgroundColor: subjects.length ? subjects.map((s) => s.color || "#2563EB") : ["#CBD5E1"],
          borderRadius: 6,
          barPercentage: 0.72
        },
        {
          label: "Weekly Target",
          data: targets.length ? targets : [0],
          backgroundColor: "rgba(148, 163, 184, 0.25)",
          borderRadius: 6,
          barPercentage: 0.72
        }
      ]
    },
    options: {
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: "top",
          align: "end",
          labels: { usePointStyle: true, boxWidth: 8, color: "#475569", font: { ...getFontConfig(), size: 12 } }
        },
        tooltip: {
          backgroundColor: "#0F172A",
          padding: 10,
          cornerRadius: 8,
          callbacks: {
            label: (c) => `${c.dataset.label}: ${c.parsed.x}h`
          }
        }
      },
      scales: {
        x: {
          beginAtZero: true,
          grid: { color: "rgba(148, 163, 184, 0.16)" },
          ticks: { color: "#64748B", callback: (v) => `${v}h` }
        },
        y: {
          grid: { display: false },
          ticks: { color: "#334155", font: { ...getFontConfig(), size: 12, weight: 600 } }
        }
      }
    }
  });
  chartInstances.set(canvasId, chart);
}
