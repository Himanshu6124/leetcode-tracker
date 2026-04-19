const elements = {
  acceptedList: document.querySelector("#acceptedList"),
  acceptedSubmissions: document.querySelector("#acceptedSubmissions"),
  goalInput: document.querySelector("#goalInput"),
  goalStatus: document.querySelector("#goalStatus"),
  historyList: document.querySelector("#historyList"),
  heatmap: document.querySelector("#heatmap"),
  openLeetCode: document.querySelector("#openLeetCode"),
  refreshButton: document.querySelector("#refreshButton"),
  statusText: document.querySelector("#statusText"),
  streakValue: document.querySelector("#streakValue"),
  timezoneLabel: document.querySelector("#timezoneLabel"),
  totalSubmissions: document.querySelector("#totalSubmissions"),
  weeklyCard: document.querySelector("#weeklyCard"),
  privacyLink: document.querySelector("#privacyLink"),
};

elements.refreshButton.addEventListener("click", async () => {
  setRefreshing(true);
  const response = await sendMessage({ type: "refresh" });
  setRefreshing(false);

  if (!response?.ok) {
    renderError(response?.error || "Unable to refresh right now.");
    return;
  }

  renderState(response.state);
});

initialize();

async function initialize() {
  const response = await sendMessage({ type: "get-state" });
  if (!response?.ok) {
    renderError(response?.error || "Unable to load tracker state.");
    return;
  }

  renderState(response.state);

  elements.goalInput.addEventListener("change", async () => {
    const sanitized = sanitizeGoal(elements.goalInput.value);
    elements.goalInput.value = String(sanitized);
    const state = response.state;
    const next = {
      ...state,
      settings: { ...(state?.settings || {}), dailyGoalAccepted: sanitized },
    };
    await chrome.storage.local.set({ trackerState: next });
    response.state = next;
    renderState(next);
  });
}

function renderState(state) {
  const today = state?.today || {
    totalSubmissions: 0,
    acceptedSubmissions: 0,
    acceptedProblems: [],
  };
  const history = Array.isArray(state?.history) ? state.history : [];
  const derived = state?.derived || { streak: 0, bestStreak: 0, acceptedDaysLast30: 0 };
  const goal = sanitizeGoal(state?.settings?.dailyGoalAccepted ?? 1);

  elements.totalSubmissions.textContent = String(today.totalSubmissions || 0);
  elements.acceptedSubmissions.textContent = String(today.acceptedSubmissions || 0);
  elements.streakValue.textContent = String(derived.streak || 0);
  elements.timezoneLabel.textContent = state?.browserTimeZone || "";
  elements.goalInput.value = String(goal);
  elements.openLeetCode.href = "https://leetcode.com/";
  elements.privacyLink.href = chrome.runtime.getURL("privacy.html");

  if (state?.authState === "signed-out") {
    elements.statusText.textContent =
      "Sign in to LeetCode in this browser, then refresh to start tracking.";
    elements.statusText.className = "subtext warning";
  } else if (state?.lastError) {
    elements.statusText.textContent = state.lastError;
    elements.statusText.className = "subtext warning";
  } else {
    const syncText = state?.lastSyncAt
      ? `Last synced ${formatTimestamp(state.lastSyncAt)}`
      : "Ready to sync.";
    const usernameText = state?.profile?.username
      ? ` for ${state.profile.username}`
      : "";
    elements.statusText.textContent = `Tracking${usernameText}. ${syncText}`;
    elements.statusText.className = "subtext success";
  }

  renderGoalStatus(today.acceptedSubmissions || 0, goal, derived);
  renderAcceptedProblems(today.acceptedProblems || today.acceptedTitles || []);
  renderWeeklySummary(history, goal);
  renderHeatmap(history);
  renderHistory(history);
}

function renderAcceptedProblems(items) {
  const problems = normalizeAcceptedItems(items);
  if (!problems.length) {
    elements.acceptedList.innerHTML =
      '<li class="empty is-empty">No accepted submissions yet today.</li>';
    return;
  }

  elements.acceptedList.innerHTML = problems
    .map((p) => {
      const title = escapeHtml(p.title);
      const href = p.slug
        ? `https://leetcode.com/problems/${encodeURIComponent(p.slug)}/`
        : "https://leetcode.com/problemset/";
      return `<li><a class="problem-link" href="${href}" target="_blank" rel="noreferrer"><span class="problem-title">${title}</span></a></li>`;
    })
    .join("");
}

function normalizeAcceptedItems(items) {
  const out = [];
  for (const it of items || []) {
    if (typeof it === "string") {
      out.push({ title: it || "Unknown problem", slug: null });
      continue;
    }
    out.push({
      title: String(it?.title || "Unknown problem"),
      slug: it?.slug ? String(it.slug) : null,
    });
  }
  return out;
}

function renderGoalStatus(acceptedToday, goal, derived) {
  if (goal <= 0) {
    elements.goalStatus.textContent = "Goal disabled";
    elements.goalStatus.className = "muted";
    return;
  }

  const remaining = Math.max(0, goal - acceptedToday);
  if (remaining === 0) {
    elements.goalStatus.textContent = "Goal hit";
    elements.goalStatus.className = "muted success";
    return;
  }

  const streak = Number(derived?.streak || 0);
  elements.goalStatus.textContent = `${remaining} to go${streak ? ` • ${streak}d streak` : ""}`;
  elements.goalStatus.className = "muted";
}

function renderWeeklySummary(history, goal) {
  const last7 = history.slice(0, 7);
  const accepted = last7.reduce((acc, d) => acc + Number(d.acceptedSubmissions || 0), 0);
  const submitted = last7.reduce((acc, d) => acc + Number(d.totalSubmissions || 0), 0);
  const activeDays = last7.reduce((acc, d) => acc + (Number(d.acceptedSubmissions || 0) > 0 ? 1 : 0), 0);
  const goalDays =
    goal > 0
      ? last7.reduce((acc, d) => acc + (Number(d.acceptedSubmissions || 0) >= goal ? 1 : 0), 0)
      : 0;

  elements.weeklyCard.innerHTML = [
    card("Accepted (7d)", String(accepted)),
    card("Submitted (7d)", String(submitted)),
    card(goal > 0 ? "Goal days (7d)" : "Active days (7d)", String(goal > 0 ? goalDays : activeDays)),
  ].join("");
}

function card(label, value) {
  return `<div class="weekly-card"><span class="weekly-label">${escapeHtml(label)}</span><span class="weekly-value">${escapeHtml(value)}</span></div>`;
}

function renderHeatmap(history) {
  // Expect history sorted newest -> oldest; render oldest -> newest so it reads left-to-right.
  const days = [...history].reverse();
  if (!days.length) {
    elements.heatmap.innerHTML = "";
    return;
  }

  elements.heatmap.innerHTML = days
    .map((d) => {
      const count = Number(d.acceptedSubmissions || 0);
      const level = bucketLevel(count);
      const title = `${d.date}: ${count} accepted`;
      return `<div class="cell l${level}" title="${escapeHtml(title)}" aria-label="${escapeHtml(title)}"></div>`;
    })
    .join("");
}

function bucketLevel(acceptedCount) {
  if (acceptedCount <= 0) return 0;
  if (acceptedCount === 1) return 1;
  if (acceptedCount === 2) return 2;
  if (acceptedCount <= 4) return 3;
  return 4;
}

function renderHistory(history) {
  if (!history.length) {
    elements.historyList.innerHTML =
      '<li class="empty is-empty">Your recent submission history will appear here after the first sync.</li>';
    return;
  }

  elements.historyList.innerHTML = history
    .map(
      (day) => `
        <li>
          <div class="history-row">
            <span class="history-date">${escapeHtml(formatDay(day.date))}</span>
            <span class="history-metrics">${day.acceptedSubmissions} accepted / ${day.totalSubmissions} submitted</span>
          </div>
        </li>
      `,
    )
    .join("");
}

function renderError(message) {
  elements.statusText.textContent = message;
  elements.statusText.className = "subtext warning";
}

function setRefreshing(isRefreshing) {
  elements.refreshButton.disabled = isRefreshing;
  elements.refreshButton.textContent = isRefreshing ? "Refreshing..." : "Refresh";
}

function sendMessage(message) {
  return chrome.runtime.sendMessage(message);
}

function formatTimestamp(isoString) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(isoString));
}

function formatDay(dayKey) {
  const [year, month, day] = dayKey.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    weekday: "short",
  }).format(new Date(year, month - 1, day));
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function sanitizeGoal(value) {
  const n = Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(99, n);
}
