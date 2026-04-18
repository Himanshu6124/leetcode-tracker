const STORAGE_KEYS = {
  state: "trackerState",
};

const SYNC_ALARM = "leetcode-sync";
const SYNC_INTERVAL_MINUTES = 15;
const SUBMISSIONS_ENDPOINT =
  "https://leetcode.com/api/submissions/?offset=0&limit=100";

chrome.runtime.onInstalled.addListener(async () => {
  await initializeState();
  await scheduleSync();
  await syncNow();
});

chrome.runtime.onStartup.addListener(async () => {
  await initializeState();
  await scheduleSync();
  await syncNow();
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === SYNC_ALARM) {
    await syncNow();
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "refresh") {
    syncNow()
      .then((state) => sendResponse({ ok: true, state }))
      .catch((error) =>
        sendResponse({ ok: false, error: error.message || "Sync failed" }),
      );
    return true;
  }

  if (message?.type === "get-state") {
    getState()
      .then((state) => sendResponse({ ok: true, state }))
      .catch((error) =>
        sendResponse({ ok: false, error: error.message || "Load failed" }),
      );
    return true;
  }

  return false;
});

async function scheduleSync() {
  const existing = await chrome.alarms.get(SYNC_ALARM);
  if (!existing) {
    await chrome.alarms.create(SYNC_ALARM, {
      periodInMinutes: SYNC_INTERVAL_MINUTES,
    });
  }
}

async function initializeState() {
  const state = await getState();
  if (state) {
    return state;
  }

  const initialState = {
    lastSyncAt: null,
    lastError: null,
    authState: "unknown",
    browserTimeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    profile: {
      username: null,
    },
    settings: {
      dailyGoalAccepted: 1,
    },
    today: createEmptyDaySummary(),
    history: [],
    derived: {
      streak: 0,
      bestStreak: 0,
      acceptedDaysLast30: 0,
    },
    knownSubmissionIds: [],
  };

  await setState(initialState);
  return initialState;
}

async function syncNow() {
  const currentState = (await getState()) || (await initializeState());

  try {
    const response = await fetch(SUBMISSIONS_ENDPOINT, {
      method: "GET",
      credentials: "include",
      headers: {
        "x-requested-with": "XMLHttpRequest",
      },
      cache: "no-store",
    });

    if (response.status === 401 || response.status === 403) {
      const nextState = {
        ...currentState,
        lastSyncAt: new Date().toISOString(),
        authState: "signed-out",
        lastError: "Sign in to LeetCode in this browser to start tracking.",
      };
      await setState(nextState);
      await updateBadge(nextState.today);
      return nextState;
    }

    if (!response.ok) {
      throw new Error(`LeetCode sync failed (${response.status})`);
    }

    const data = await response.json();
    const submissions = Array.isArray(data?.submissions_dump)
      ? data.submissions_dump
      : [];

    const computed = buildTrackerState(submissions, currentState);
    const nextState = {
      ...currentState,
      ...computed,
      lastSyncAt: new Date().toISOString(),
      lastError: null,
      authState: "signed-in",
      profile: {
        username: data?.username || currentState.profile?.username || null,
      },
    };

    await setState(nextState);
    await updateBadge(nextState.today);
    return nextState;
  } catch (error) {
    const nextState = {
      ...currentState,
      lastSyncAt: new Date().toISOString(),
      lastError: error.message || "Unexpected sync error",
    };
    await setState(nextState);
    await updateBadge(nextState.today);
    return nextState;
  }
}

function buildTrackerState(submissions, currentState) {
  const browserTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const days = new Map();
  const knownSubmissionIds = [];

  for (const submission of submissions) {
    const id = String(submission?.id ?? "");
    if (!id) {
      continue;
    }

    knownSubmissionIds.push(id);

    const epochSeconds = Number(submission?.timestamp);
    if (!Number.isFinite(epochSeconds)) {
      continue;
    }

    const submittedAt = new Date(epochSeconds * 1000);
    const dayKey = formatLocalDayKey(submittedAt);
    const bucket = days.get(dayKey) || createEmptyDaySummary(dayKey);
    const accepted = isAccepted(submission);

    bucket.totalSubmissions += 1;
    if (accepted) {
      bucket.acceptedSubmissions += 1;
      bucket.acceptedProblems.push(normalizeProblem(submission));
    }

    bucket.lastSubmissionAt =
      !bucket.lastSubmissionAt || submittedAt.toISOString() > bucket.lastSubmissionAt
        ? submittedAt.toISOString()
        : bucket.lastSubmissionAt;

    days.set(dayKey, bucket);
  }

  const sortedHistory = [...days.values()]
    .sort((left, right) => right.date.localeCompare(left.date))
    .slice(0, 30)
    .map((day) => ({
      ...day,
      acceptedProblems: dedupeProblems(day.acceptedProblems),
    }));

  const todayKey = formatLocalDayKey(new Date());
  const today = sortedHistory.find((day) => day.date === todayKey)
    || createEmptyDaySummary(todayKey);

  const derived = computeDerivedStats(sortedHistory, todayKey);

  return {
    today,
    history: sortedHistory,
    derived,
    knownSubmissionIds: dedupe([
      ...knownSubmissionIds,
      ...(currentState?.knownSubmissionIds || []),
    ]).slice(0, 400),
    browserTimeZone,
  };
}

function createEmptyDaySummary(date = formatLocalDayKey(new Date())) {
  return {
    date,
    totalSubmissions: 0,
    acceptedSubmissions: 0,
    acceptedProblems: [],
    lastSubmissionAt: null,
  };
}

function formatLocalDayKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isAccepted(submission) {
  const statusDisplay = String(submission?.status_display || "").toLowerCase();
  const statusCode = Number(submission?.status);
  return statusDisplay === "accepted" || statusCode === 10;
}

function dedupe(values) {
  return [...new Set(values)];
}

function dedupeProblems(problems) {
  const seen = new Set();
  const out = [];
  for (const p of problems || []) {
    const slug = p?.slug ? String(p.slug) : "";
    const title = String(p?.title || "Unknown problem");
    const key = slug || title;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ title, slug: slug || null });
  }
  return out;
}

function normalizeProblem(submission) {
  const title = String(submission?.title || "Unknown problem");
  const slugCandidate =
    submission?.title_slug ??
    submission?.titleSlug ??
    submission?.titleSlugCamel ??
    submission?.title_slug_camel ??
    null;
  const slug = slugCandidate ? String(slugCandidate) : null;
  return { title, slug };
}

function computeDerivedStats(sortedHistory, todayKey) {
  const byDate = new Map(sortedHistory.map((d) => [d.date, d]));

  // Current streak: consecutive days ending today with >= 1 accepted submission.
  let streak = 0;
  let cursor = parseDayKey(todayKey);
  while (cursor) {
    const key = formatLocalDayKey(cursor);
    const day = byDate.get(key);
    if (!day || (day.acceptedSubmissions || 0) <= 0) {
      break;
    }
    streak += 1;
    cursor = addDays(cursor, -1);
  }

  // Best streak within the available history window.
  let bestStreak = 0;
  let run = 0;
  for (let i = sortedHistory.length - 1; i >= 0; i -= 1) {
    const day = sortedHistory[i];
    if ((day.acceptedSubmissions || 0) > 0) {
      run += 1;
      bestStreak = Math.max(bestStreak, run);
    } else {
      run = 0;
    }
  }

  const acceptedDaysLast30 = sortedHistory.reduce(
    (acc, d) => acc + ((d.acceptedSubmissions || 0) > 0 ? 1 : 0),
    0,
  );

  return { streak, bestStreak, acceptedDaysLast30 };
}

function parseDayKey(dayKey) {
  const [year, month, day] = String(dayKey).split("-").map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
}

function addDays(date, delta) {
  const next = new Date(date);
  next.setDate(next.getDate() + delta);
  return next;
}

async function getState() {
  const stored = await chrome.storage.local.get(STORAGE_KEYS.state);
  const state = stored[STORAGE_KEYS.state] || null;
  return migrateState(state);
}

async function setState(state) {
  await chrome.storage.local.set({
    [STORAGE_KEYS.state]: state,
  });
}

function migrateState(state) {
  if (!state) return state;

  return {
    ...state,
    today: migrateDay(state.today),
    history: Array.isArray(state.history) ? state.history.map(migrateDay) : [],
  };
}

function migrateDay(day) {
  if (!day) return day;

  if (Array.isArray(day.acceptedProblems)) {
    return { ...day, acceptedProblems: dedupeProblems(day.acceptedProblems) };
  }

  // Backward compat: acceptedTitles: string[]
  if (Array.isArray(day.acceptedTitles)) {
    return {
      ...day,
      acceptedProblems: dedupeProblems(
        day.acceptedTitles.map((t) => ({ title: String(t || "Unknown problem"), slug: null })),
      ),
    };
  }

  return { ...day, acceptedProblems: [] };
}

async function updateBadge(today) {
  const acceptedCount = Number(today?.acceptedSubmissions || 0);
  await chrome.action.setBadgeBackgroundColor({ color: "#d96c16" });
  await chrome.action.setBadgeText({
    text: acceptedCount > 0 ? String(acceptedCount) : "",
  });
}
