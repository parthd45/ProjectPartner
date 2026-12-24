async function accountApi(action, body) {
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
