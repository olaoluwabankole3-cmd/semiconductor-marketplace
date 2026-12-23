import engine from "../../../lib/pulse-supabase.cjs";

const project = "https://zbzhaotfcqylybblzsib.supabase.co";
const url = Deno.env.get("SUPABASE_URL");
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

async function database(path: string, data?: Record<string, unknown>) {
  if (!key || !url) throw new Error("Supabase connection unavailable");
  const headers = { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" };
  const response = await fetch(url + "/rest/v1/" + path, {
    headers,
    method: data ? "POST" : "GET",
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new Error("Pulse database operation failed");
  return response.json();
}

Deno.serve(async (request) => {
  if (url !== project) return new Response(null, { status: 503 });
  if (request.method !== "POST") return new Response(null, { status: 405 });
  const token = request.headers.get("x-pulse-job-token");
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return new Response(null, { status: 401 });
  try {
    if (!await database("rpc/pulse_job_authorized", { supplied: token })) {
      return new Response(null, { status: 401 });
    }
    const [previous] = await database("pulse_snapshot?id=eq.1&select=edition,batches");
    const { edition, batches } = await engine.collect(previous);
    const published = await database("rpc/pulse_publish_snapshot", { next_edition: edition, next_batches: batches });
    return Response.json({ published, checked: edition.checked, count: edition.items.length + edition.more.length,
      fosdem: [...edition.items, ...edition.more].filter((row: { topic: string }) => row.topic === "FOSDEM").length,
      unavailable: edition.unavailable });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Pulse collection failed");
    return Response.json({ error: "Pulse collection failed" }, { status: 503 });
  }
});
