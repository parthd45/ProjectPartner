function resolveApiUrl(endpoint) {
  const { protocol, hostname, port } = window.location;
  const staticPorts = new Set(["5500", "5501", "5502", "5173", "8080"]);
  if (protocol === "file:") return `http://localhost:3000${endpoint}`;
  if ((hostname === "localhost" || hostname === "127.0.0.1") && staticPorts.has(port)) {
    return `http://${hostname}:3000${endpoint}`;
  }
  return endpoint;
}

let supabaseClientPromise;

async function initializeSupabase() {
  const response = await fetch(resolveApiUrl("/api/supabase-config"));
  if (!response.ok) throw new Error("Supabase configuration is unavailable.");
  const { supabaseUrl, publishableKey } = await response.json();
  const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2.49.4");
  return createClient(supabaseUrl, publishableKey);
}

function getSupabaseClient() {
  supabaseClientPromise ??= initializeSupabase().catch((error) => {
    supabaseClientPromise = undefined;
    throw error;
  });
  return supabaseClientPromise;
}
