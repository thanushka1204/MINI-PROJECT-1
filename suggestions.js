// =============================================================================
// Smart Study Suggestions Engine — Data-Driven Time Management Coach
// =============================================================================
import {
  toDateStr,
  daysFromToday,
  timeToMinutes,
  minutesToTime,
  formatTime12,
  formatHours,
  getWeekStart,
  addDays
} from "./utils.js";

/**
 * Computes ranked, actionable study suggestions directly from student data.
 * Each suggestion includes an optional one-click action descriptor.
 */
export function generateSmartSuggestions(state) {
  const { subjects = [], timetable = [], tasks = [], studyLogs = [], profile = {} } = state;
  const suggestions = [];
  const today = toDateStr();
  const todayDow = new Date().getDay();
  const weekStart = getWeekStart();
  const dailyGoalMins = (Number(profile.dailyGoalHours) || 4) * 60;

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  // Calculate study minutes per subject this week
  const weekMinsBySubject = new Map();
  let todayMins = 0;
  studyLogs.forEach((log) => {
    const mins = Number(log.minutes) || 0;
    if (log.date === today) todayMins += mins;
    if (log.date >= weekStart && log.date <= today) {
      weekMinsBySubject.set(log.subjectId, (weekMinsBySubject.get(log.subjectId) || 0) + mins);
    }
  });

  // 1. Exam Cram Prevention (exam within 7 days & behind weekly target)
  subjects.forEach((sub) => {
    if (!sub.examDate) return;
    const dLeft = daysFromToday(sub.examDate);
    if (dLeft !== null && dLeft >= 0 && dLeft <= 10) {
      const studiedMins = weekMinsBySubject.get(sub.id) || 0;
      const targetMins = (Number(sub.targetHoursPerWeek) || 4) * 60;
      const pct = targetMins > 0 ? Math.round((studiedMins / targetMins) * 100) : 0;
      const urgency = dLeft <= 3 ? "high" : dLeft <= 6 ? "high" : "medium";
      if (pct < 85 || dLeft <= 5) {
        const remaining = Math.max(45, targetMins - studiedMins);
        const dailyChunk = Math.max(30, Math.round(remaining / Math.max(1, dLeft) / 15) * 15);
        suggestions.push({
          id: `exam_${sub.id}`,
          category: "urgent",
          severity: urgency,
          icon: "graduation-cap",
          title: `${sub.code || sub.name} exam in ${dLeft === 0 ? "today" : dLeft === 1 ? "1 day" : `${dLeft} days`}`,
          message: `You've logged ${formatHours(studiedMins)} of your ${sub.targetHoursPerWeek}h weekly goal (${pct}%). Break the remaining ${formatHours(remaining)} into ~${formatHours(dailyChunk)}/day of active recall instead of late-night cramming.`,
          tag: dLeft <= 3 ? "Critical Exam" : "Exam Prep",
          action: {
            label: "Start 25m Focus",
            type: "start-focus",
            subjectId: sub.id,
            title: `${sub.code || sub.name} Exam Revision`
          }
        });
      }
    }
  });

  // 2. Overdue Tasks Triage
  const openTasks = tasks.filter((t) => t.status !== "completed");
  const overdue = openTasks.filter((t) => t.dueDate && daysFromToday(t.dueDate) < 0);
  if (overdue.length > 0) {
    const estTotal = overdue.reduce((acc, t) => acc + (Number(t.estimatedMinutes) || 45), 0);
    suggestions.push({
      id: "overdue_triage",
      category: "urgent",
      severity: "high",
      icon: "alert-triangle",
      title: `Clear ${overdue.length} overdue ${overdue.length === 1 ? "task" : "tasks"} first`,
      message: `Start with "${overdue[0].title}" (~${overdue[0].estimatedMinutes || 45}m). Completing all overdue work will take about ${formatHours(estTotal)}—schedule them before new assignments.`,
      tag: "Time Recovery",
      action: {
        label: "View Overdue",
        type: "navigate",
        view: "tasks",
        filter: "overdue"
      }
    });
  }

  // 3. Smart Free Time-Slot Finder (Today or Tomorrow)
  const freeSlot = findNextFreeStudyWindow(timetable, todayDow);
  const topPriorityTask = [...openTasks]
    .sort((a, b) => {
      const pWeight = { high: 0, medium: 1, low: 2 };
      const pDiff = (pWeight[a.priority] ?? 1) - (pWeight[b.priority] ?? 1);
      if (pDiff !== 0) return pDiff;
      return (a.dueDate || "9999").localeCompare(b.dueDate || "9999");
    })[0];

  if (freeSlot && topPriorityTask) {
    const sub = subjectMap.get(topPriorityTask.subjectId);
    const dayWord = freeSlot.dayOfWeek === todayDow ? "today" : "tomorrow";
    suggestions.push({
      id: "free_slot_match",
      category: "scheduling",
      severity: "medium",
      icon: "calendar-plus",
      title: `Open ${freeSlot.duration}m study gap ${dayWord} at ${formatTime12(freeSlot.startTime)}`,
      message: `Pair that open block (${formatTime12(freeSlot.startTime)}–${formatTime12(freeSlot.endTime)}) with "${topPriorityTask.title}"${sub ? ` (${sub.code || sub.name})` : ""} to stay ahead of deadlines.`,
      tag: "Auto-Schedule",
      action: {
        label: "Schedule Block",
        type: "schedule-slot",
        slot: {
          title: topPriorityTask.title.slice(0, 60),
          subjectId: topPriorityTask.subjectId || "",
          dayOfWeek: freeSlot.dayOfWeek,
          startTime: freeSlot.startTime,
          endTime: freeSlot.endTime,
          type: topPriorityTask.type === "exam-prep" ? "revision" : "self-study",
          location: "Study Desk"
        }
      }
    });
  }

  // 4. Workload Spike Detection (3+ tasks due on same day within next 7 days)
  const dueCounts = new Map();
  openTasks.forEach((t) => {
    if (!t.dueDate) return;
    const d = daysFromToday(t.dueDate);
    if (d !== null && d >= 0 && d <= 7) {
      dueCounts.set(t.dueDate, (dueCounts.get(t.dueDate) || 0) + 1);
    }
  });
  for (const [dateStr, count] of dueCounts.entries()) {
    if (count >= 3) {
      suggestions.push({
        id: `spike_${dateStr}`,
        category: "scheduling",
        severity: "medium",
        icon: "layers",
        title: `Heavy workload cluster (${count} due on ${dateStr === today ? "today" : dateStr})`,
        message: `Consider pulling one medium-priority task forward by 24–48 hours to avoid fatigue and preserve review buffer time.`,
        tag: "Load Balancing",
        action: {
          label: "Open Tasks",
          type: "navigate",
          view: "tasks"
        }
      });
      break;
    }
  }

  // 5. Subject Balance Check (least-studied subject with target > 0)
  const activeSubjects = subjects.filter((s) => (Number(s.targetHoursPerWeek) || 0) > 0);
  if (activeSubjects.length >= 2) {
    const ratios = activeSubjects.map((s) => {
      const done = weekMinsBySubject.get(s.id) || 0;
      const target = (Number(s.targetHoursPerWeek) || 4) * 60;
      return { s, done, target, ratio: done / target };
    }).sort((a, b) => a.ratio - b.ratio);

    const lowest = ratios[0];
    const highest = ratios[ratios.length - 1];
    if (lowest.ratio < 0.55 && highest.ratio - lowest.ratio >= 0.3) {
      suggestions.push({
        id: `balance_${lowest.s.id}`,
        category: "balance",
        severity: "medium",
        icon: "scale",
        title: `Rebalance time toward ${lowest.s.code || lowest.s.name}`,
        message: `${lowest.s.name} is at ${Math.round(lowest.ratio * 100)}% of its weekly goal (${formatHours(lowest.done)}/${lowest.s.targetHoursPerWeek}h), while ${highest.s.code || highest.s.name} is at ${Math.round(highest.ratio * 100)}%. Dedicate your next session to catching up.`,
        tag: "Subject Balance",
        action: {
          label: "Log Study Time",
          type: "open-log",
          subjectId: lowest.s.id
        }
      });
    }
  }

  // 6. Daily Study Goal Pacing
  const hourNow = new Date().getHours();
  if (todayMins >= dailyGoalMins) {
    suggestions.push({
      id: "goal_hit",
      category: "habits",
      severity: "positive",
      icon: "trophy",
      title: "Daily study target reached!",
      message: `You've logged ${formatHours(todayMins)} today against your ${profile.dailyGoalHours || 4}h goal. Wrap up with a 5-minute summary of key takeaways and get solid rest for memory consolidation.`,
      tag: "Momentum",
      action: {
        label: "View Progress",
        type: "navigate",
        view: "progress"
      }
    });
  } else if (hourNow >= 14 && todayMins < dailyGoalMins * 0.4) {
    const leftMins = dailyGoalMins - todayMins;
    suggestions.push({
      id: "afternoon_pace",
      category: "habits",
      severity: "medium",
      icon: "timer",
      title: `${formatHours(leftMins)} left to hit today's goal`,
      message: `Try two focused ${profile.pomodoroMinutes || 25}-minute Pomodoro blocks with ${profile.breakMinutes || 5}-minute breaks right now—micro-wins build momentum fast.`,
      tag: "Focus Boost",
      action: {
        label: "Start Pomodoro",
        type: "start-focus",
        title: "Afternoon Deep Work"
      }
    });
  }

  // 7. Task-type Study Technique Recommendations
  const examPrepCount = openTasks.filter((t) => t.type === "exam-prep" || t.type === "quiz").length;
  if (examPrepCount > 0) {
    suggestions.push({
      id: "tip_active_recall",
      category: "habits",
      severity: "info",
      icon: "brain",
      title: "Use Active Recall & Spaced Repetition",
      message: `You have ${examPrepCount} exam/quiz prep ${examPrepCount === 1 ? "task" : "tasks"}. Close your notes after each section and quiz yourself aloud—research shows this outperforms passive re-reading by 2x.`,
      tag: "Study Science",
      action: null
    });
  } else {
    suggestions.push({
      id: "tip_time_blocking",
      category: "habits",
      severity: "info",
      icon: "sparkles",
      title: "Batch similar tasks to cut context-switching",
      message: `Group all reading assignments or problem sets into dedicated 50-minute timetable blocks. Switching subjects mid-task can cost up to 20 minutes of refocus time.`,
      tag: "Productivity Tip",
      action: {
        label: "Open Timetable",
        type: "navigate",
        view: "timetable"
      }
    });
  }

  // 8. Streak encouragement
  const streak = computeStudyStreak(studyLogs);
  if (streak >= 3) {
    suggestions.push({
      id: "streak_keep",
      category: "habits",
      severity: "positive",
      icon: "flame",
      title: `Protect your ${streak}-day study streak`,
      message: `Consistency beats marathon sessions. Even a quick 20-minute review keeps neural pathways strong and preserves your winning streak.`,
      tag: `${streak}-Day Streak`,
      action: null
    });
  }

  // Rank: high -> medium -> positive -> info
  const order = { high: 0, medium: 1, positive: 2, info: 3 };
  return suggestions.sort((a, b) => (order[a.severity] ?? 4) - (order[b.severity] ?? 4));
}

/** Finds an open 60-minute study block between 08:00 and 21:00 today or tomorrow */
function findNextFreeStudyWindow(timetable, todayDow) {
  const nowMins = new Date().getHours() * 60 + new Date().getMinutes();
  const candidates = [
    { dow: todayDow, minStart: Math.max(8 * 60, Math.ceil((nowMins + 30) / 30) * 30) },
    { dow: (todayDow + 1) % 7, minStart: 9 * 60 }
  ];

  for (const { dow, minStart } of candidates) {
    if (minStart > 20 * 60) continue;
    const daySlots = timetable
      .filter((s) => Number(s.dayOfWeek) === dow)
      .map((s) => ({ start: timeToMinutes(s.startTime), end: timeToMinutes(s.endTime) }))
      .sort((a, b) => a.start - b.start);

    let cursor = minStart;
    while (cursor + 60 <= 21 * 60) {
      const blockEnd = cursor + 60;
      const clash = daySlots.find((s) => cursor < s.end && blockEnd > s.start);
      if (!clash) {
        return {
          dayOfWeek: dow,
          startTime: minutesToTime(cursor),
          endTime: minutesToTime(blockEnd),
          duration: 60
        };
      }
      cursor = Math.max(cursor + 30, Math.ceil(clash.end / 15) * 15);
    }
  }
  return null;
}

/** Counts consecutive days with logged study time ending today or yesterday */
export function computeStudyStreak(studyLogs = []) {
  const activeDates = new Set(
    studyLogs.filter((l) => (Number(l.minutes) || 0) > 0).map((l) => l.date)
  );
  if (activeDates.size === 0) return 0;

  let cursor = toDateStr();
  if (!activeDates.has(cursor)) {
    cursor = addDays(cursor, -1);
    if (!activeDates.has(cursor)) return 0;
  }

  let streak = 0;
  while (activeDates.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}
