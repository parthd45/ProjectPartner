const PP_API_CACHE_KEY = "pp_api_get_v1";
const PP_API_CACHE_TTL_MS = 30000;
const PP_CACHEABLE = new Set(["projects", "projects?directory=1"]);

function readApiCache(action) {
  try {
    const map = JSON.parse(window.sessionStorage.getItem(PP_API_CACHE_KEY) || "{}");
    const hit = map[action];
    return hit && Date.now() - hit.ts < PP_API_CACHE_TTL_MS ? hit.data : null;
  } catch { return null; }
}

function writeApiCache(action, data) {
  try {
    const map = JSON.parse(window.sessionStorage.getItem(PP_API_CACHE_KEY) || "{}");
    map[action] = { ts: Date.now(), data };
    window.sessionStorage.setItem(PP_API_CACHE_KEY, JSON.stringify(map));
  } catch { /* Ignore storage quota errors. */ }
}

function clearApiCache() {
  try { window.sessionStorage.removeItem(PP_API_CACHE_KEY); } catch { /* Ignore. */ }
}

async function fetchAccountApi(action, body) {
  const options = body ? {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-ProjectPartner": "1" },
    body: JSON.stringify(body)
  } : {};
  const response = await fetch("/api/" + action, { ...options, cache: "no-store" });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok) {
    const error = new Error(data?.error || "Account service unavailable. Please try again.");
    error.status = response.status;
    throw error;
  }
  return data;
}

async function accountApi(action, body) {
  if (body) {
    clearApiCache();
    return fetchAccountApi(action, body);
  }
  if (PP_CACHEABLE.has(action)) {
    const cached = readApiCache(action);
    if (cached) {
      fetchAccountApi(action).then(fresh => writeApiCache(action, fresh)).catch(() => {});
      return cached;
    }
    const fresh = await fetchAccountApi(action);
    writeApiCache(action, fresh);
    return fresh;
  }
  return fetchAccountApi(action);
}
