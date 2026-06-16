const API_BASE = "https://api.github.com/users";
const CACHE_PREFIX = "gh-profile-explorer:";
const CACHE_MAX_AGE = 1000 * 60 * 20;
const MAX_REPOS_PER_REQUEST = 100;

const els = {
  form: document.querySelector("#searchForm"),
  input: document.querySelector("#usernameInput"),
  button: document.querySelector("#searchButton"),
  quotaNotice: document.querySelector("#quotaNotice"),
  statePanel: document.querySelector("#statePanel"),
  profileSection: document.querySelector("#profileSection"),
  insightsSection: document.querySelector("#insightsSection"),
  reposSection: document.querySelector("#reposSection"),
  avatar: document.querySelector("#avatar"),
  profileHandle: document.querySelector("#profileHandle"),
  profileName: document.querySelector("#profileName"),
  profileBio: document.querySelector("#profileBio"),
  profileMeta: document.querySelector("#profileMeta"),
  githubLink: document.querySelector("#githubLink"),
  followersCount: document.querySelector("#followersCount"),
  followingCount: document.querySelector("#followingCount"),
  publicReposCount: document.querySelector("#publicReposCount"),
  loadedReposCount: document.querySelector("#loadedReposCount"),
  repoScopeNote: document.querySelector("#repoScopeNote"),
  languagePanel: document.querySelector("#languagePanel"),
  sortSelect: document.querySelector("#sortSelect"),
  repoGrid: document.querySelector("#repoGrid"),
  repoTemplate: document.querySelector("#repoTemplate"),
  sampleButtons: document.querySelectorAll(".sample-chip"),
};

const state = {
  user: null,
  repos: [],
  sortBy: "updated",
};

const languageColors = {
  JavaScript: "#f1c40f",
  TypeScript: "#3178c6",
  HTML: "#e34c26",
  CSS: "#563d7c",
  Python: "#3572a5",
  Java: "#b07219",
  Ruby: "#701516",
  PHP: "#4f5d95",
  "C++": "#f34b7d",
  C: "#555555",
  "C#": "#178600",
  Go: "#00add8",
  Rust: "#dea584",
  Swift: "#f05138",
  Kotlin: "#a97bff",
  Dart: "#00b4ab",
  Shell: "#89e051",
  Vue: "#41b883",
  Svelte: "#ff3e00",
  Unknown: "#7e8da3",
};

const sorters = {
  stars: (a, b) => b.stargazers_count - a.stargazers_count || byName(a, b),
  updated: (a, b) => new Date(b.updated_at) - new Date(a.updated_at) || byName(a, b),
  name: byName,
};

els.form.addEventListener("submit", (event) => {
  event.preventDefault();
  loadProfile(els.input.value);
});

els.sortSelect.addEventListener("change", () => {
  state.sortBy = els.sortSelect.value;
  renderRepos();
});

els.sampleButtons.forEach((button) => {
  button.addEventListener("click", () => {
    els.input.value = button.dataset.username;
    loadProfile(button.dataset.username);
  });
});

async function loadProfile(rawInput) {
  const username = normalizeUsername(rawInput);

  if (!username) {
    showState("error", "Use a valid GitHub username", "Usernames can include letters, numbers, and single hyphens.");
    return;
  }

  const cached = readCache(username);
  if (cached) {
    renderDashboard(cached.user, cached.repos, true);
    return;
  }

  setLoading(true, username);

  try {
    const userRes = await fetch(`${API_BASE}/${encodeURIComponent(username)}`);

    if (userRes.status === 403) {
      showRateLimit(userRes);
      return;
    }

    if (userRes.status === 404) {
      showState("error", "User not found", `"${username}" is not a public GitHub account.`);
      updateQuotaNotice(userRes);
      return;
    }

    if (!userRes.ok) {
      throw new Error(`GitHub returned ${userRes.status} for the profile request.`);
    }

    const reposRes = await fetch(
      `${API_BASE}/${encodeURIComponent(username)}/repos?sort=updated&per_page=${MAX_REPOS_PER_REQUEST}`,
    );

    if (reposRes.status === 403) {
      showRateLimit(reposRes);
      return;
    }

    if (!reposRes.ok) {
      throw new Error(`GitHub returned ${reposRes.status} for the repository request.`);
    }

    const user = await userRes.json();
    const repos = await reposRes.json();

    writeCache(username, user, repos);
    updateQuotaNotice(reposRes);
    renderDashboard(user, repos, false);
  } catch (error) {
    showState("error", "Could not load this profile", error.message || "Please check your connection and try again.");
  } finally {
    setLoading(false);
  }
}

function normalizeUsername(value) {
  const trimmed = String(value || "").trim();
  if (!trimmed) return "";

  let username = trimmed.replace(/^@/, "");

  try {
    const possibleUrl = new URL(username);
    if (possibleUrl.hostname.includes("github.com")) {
      username = possibleUrl.pathname.split("/").filter(Boolean)[0] || "";
    }
  } catch {
    username = username.replace(/^github\.com\//i, "").split("/")[0];
  }

  username = username.trim();
  const valid = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(username);
  return valid && !username.includes("--") ? username : "";
}

function renderDashboard(user, repos, fromCache) {
  state.user = user;
  state.repos = Array.isArray(repos) ? repos : [];

  els.input.value = user.login;
  hideState();
  renderProfile(user);
  renderLanguages(state.repos);
  renderRepos();
  updateRepoScope(user, state.repos, fromCache);

  els.profileSection.classList.remove("is-hidden");
  els.insightsSection.classList.remove("is-hidden");
  els.reposSection.classList.remove("is-hidden");
}

function renderProfile(user) {
  els.avatar.src = user.avatar_url;
  els.avatar.alt = `${user.login}'s avatar`;
  els.profileHandle.textContent = `@${user.login}`;
  els.profileName.textContent = user.name || user.login;
  els.profileBio.textContent = user.bio || "No public bio available.";
  els.githubLink.href = user.html_url;
  els.followersCount.textContent = formatNumber(user.followers);
  els.followingCount.textContent = formatNumber(user.following);
  els.publicReposCount.textContent = formatNumber(user.public_repos);
  els.loadedReposCount.textContent = formatNumber(state.repos.length);

  const meta = [
    user.location,
    user.company,
    user.blog ? cleanUrlLabel(user.blog) : "",
    user.twitter_username ? `@${user.twitter_username}` : "",
  ].filter(Boolean);

  els.profileMeta.innerHTML = "";

  if (!meta.length) {
    appendMeta("No public profile metadata");
    return;
  }

  meta.forEach(appendMeta);
}

function appendMeta(text) {
  const pill = document.createElement("span");
  pill.className = "meta-pill";
  pill.textContent = text;
  els.profileMeta.appendChild(pill);
}

function renderLanguages(repos) {
  const breakdown = getLanguageBreakdown(repos);
  els.languagePanel.innerHTML = "";

  if (!breakdown.length) {
    const empty = document.createElement("p");
    empty.className = "subtle";
    empty.textContent = "No primary languages found in these repositories.";
    els.languagePanel.appendChild(empty);
    return;
  }

  breakdown.forEach((item) => {
    const row = document.createElement("div");
    row.className = "language-row";

    const name = document.createElement("span");
    name.className = "language-name";
    name.textContent = item.language;

    const track = document.createElement("span");
    track.className = "language-track";

    const fill = document.createElement("span");
    fill.className = "language-fill";
    fill.style.setProperty("--language-percent", `${item.percent}%`);
    fill.style.setProperty("--language-color", colorForLanguage(item.language));
    track.appendChild(fill);

    const percent = document.createElement("span");
    percent.className = "language-percent";
    percent.textContent = `${item.percent}%`;

    row.append(name, track, percent);
    els.languagePanel.appendChild(row);

    requestAnimationFrame(() => {
      fill.classList.add("is-visible");
    });
  });
}

function getLanguageBreakdown(repos) {
  const reposWithLanguage = repos.filter((repo) => Boolean(repo.language));

  const counts = reposWithLanguage.reduce((acc, repo) => {
    const language = repo.language;
    acc[language] = (acc[language] || 0) + 1;
    return acc;
  }, {});

  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  if (!total) return [];

  return Object.entries(counts)
    .map(([language, count]) => ({
      language,
      count,
      percent: Math.round((count / total) * 100),
    }))
    .sort((a, b) => b.count - a.count || a.language.localeCompare(b.language))
    .slice(0, 8);
}

function renderRepos() {
  const sortedRepos = [...state.repos].sort(sorters[state.sortBy] || sorters.updated);
  els.repoGrid.innerHTML = "";

  if (!sortedRepos.length) {
    const empty = document.createElement("article");
    empty.className = "repo-card";
    empty.innerHTML = "<h2>No public repositories</h2><p class=\"repo-description\">This profile has no public repositories to display.</p>";
    els.repoGrid.appendChild(empty);
    return;
  }

  sortedRepos.forEach((repo) => {
    const card = els.repoTemplate.content.cloneNode(true);
    const language = repo.language || "Unknown";

    const name = card.querySelector(".repo-name");
    name.textContent = repo.name;
    name.href = repo.html_url;

    const badge = card.querySelector(".language-badge");
    badge.textContent = language;
    badge.style.setProperty("--language-bg", withAlpha(colorForLanguage(language), 0.16));
    badge.style.setProperty("--language-fg", readableTextColor(colorForLanguage(language)));

    card.querySelector(".repo-description").textContent = repo.description || "No description provided.";
    card.querySelector(".repo-stars").textContent = formatNumber(repo.stargazers_count);
    card.querySelector(".repo-forks").textContent = formatNumber(repo.forks_count);
    card.querySelector(".repo-updated").textContent = formatDate(repo.updated_at);

    els.repoGrid.appendChild(card);
  });
}

function updateRepoScope(user, repos, fromCache) {
  const loaded = repos.length;
  const total = Number(user.public_repos || 0);
  const cacheText = fromCache ? "Loaded from session cache. " : "";
  const scopeText =
    total > loaded
      ? `Showing ${loaded} of ${formatNumber(total)} public repositories to preserve API quota.`
      : `Showing ${formatNumber(loaded)} public repositories.`;

  els.repoScopeNote.textContent = `${cacheText}${scopeText}`;
}

function setLoading(isLoading, username = "") {
  els.button.disabled = isLoading;
  els.button.textContent = isLoading ? "Loading" : "Search";

  if (isLoading) {
    showState("loading", "Loading profile", `Fetching @${username} from the GitHub API.`);
  }
}

function showState(type, title, message) {
  els.statePanel.classList.remove("is-hidden", "is-loading", "is-error");
  els.statePanel.classList.toggle("is-loading", type === "loading");
  els.statePanel.classList.toggle("is-error", type === "error");
  els.statePanel.innerHTML = `
    <div class="state-panel__icon" aria-hidden="true">${type === "loading" ? "..." : "/"}</div>
    <h2>${escapeHtml(title)}</h2>
    <p>${escapeHtml(message)}</p>
  `;

  els.profileSection.classList.add("is-hidden");
  els.insightsSection.classList.add("is-hidden");
  els.reposSection.classList.add("is-hidden");
}

function hideState() {
  els.statePanel.classList.add("is-hidden");
}

function showRateLimit(response) {
  const resetTime = getResetTime(response);
  showState(
    "error",
    "GitHub API rate limit reached",
    `Unauthenticated requests are limited to 60 per hour. Try again after ${resetTime}.`,
  );
  updateQuotaNotice(response);
}

function updateQuotaNotice(response) {
  const remaining = response.headers.get("X-RateLimit-Remaining");
  const resetUnix = response.headers.get("X-RateLimit-Reset");

  if (remaining === null || resetUnix === null) {
    return;
  }

  const resetTime = new Date(Number(resetUnix) * 1000).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  els.quotaNotice.textContent = `GitHub API quota: ${remaining} requests left. Resets at ${resetTime}.`;
}

function getResetTime(response) {
  const resetUnix = response.headers.get("X-RateLimit-Reset");

  if (!resetUnix) {
    return "the next hour";
  }

  return new Date(Number(resetUnix) * 1000).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function readCache(username) {
  try {
    const raw = sessionStorage.getItem(CACHE_PREFIX + username.toLowerCase());
    if (!raw) return null;

    const cached = JSON.parse(raw);
    const fresh = Date.now() - cached.savedAt < CACHE_MAX_AGE;
    return fresh ? cached : null;
  } catch {
    return null;
  }
}

function writeCache(username, user, repos) {
  try {
    sessionStorage.setItem(
      CACHE_PREFIX + username.toLowerCase(),
      JSON.stringify({
        savedAt: Date.now(),
        user,
        repos,
      }),
    );
  } catch {
    // Browsers can reject sessionStorage in private contexts; the app still works without cache.
  }
}

function colorForLanguage(language) {
  if (languageColors[language]) return languageColors[language];

  let hash = 0;
  for (const char of language) {
    hash = char.charCodeAt(0) + ((hash << 5) - hash);
  }

  const hue = Math.abs(hash) % 360;
  return `hsl(${hue}, 54%, 48%)`;
}

function withAlpha(color, alpha) {
  if (color.startsWith("#")) {
    const hex = color.slice(1);
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  return "rgba(126, 141, 163, 0.18)";
}

function readableTextColor(color) {
  if (!color.startsWith("#")) return "#253349";

  const hex = color.slice(1);
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.57 ? "#253349" : "#ffffff";
}

function byName(a, b) {
  return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
}

function formatNumber(value) {
  return new Intl.NumberFormat("en", {
    notation: Number(value) >= 10000 ? "compact" : "standard",
    maximumFractionDigits: 1,
  }).format(Number(value || 0));
}

function formatDate(value) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}

function cleanUrlLabel(value) {
  return String(value).replace(/^https?:\/\//, "").replace(/\/$/, "");
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
