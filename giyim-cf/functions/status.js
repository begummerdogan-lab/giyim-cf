// functions/status.js — Cloudflare Pages Function

export async function onRequestGet(context) {
  const KEY = context.env.FAL_API_KEY;
  if (!KEY) return json({ error: "FAL_API_KEY eksik" }, 500);

  const job_id = new URL(context.request.url).searchParams.get("job_id");
  if (!job_id) return json({ error: "job_id eksik" }, 400);

  const endpoints = [
    `https://queue.fal.run/fal-ai/nano-banana-2/edit/requests/${job_id}`,
    `https://queue.fal.run/fal-ai/nano-banana-2/requests/${job_id}`
  ];

  for (const url of endpoints) {
    const res = await fetch(url, {
      headers: { "Authorization": `Key ${KEY}` }
    });

    if (res.status === 404) continue;

    let data;
    try { data = await res.json(); } catch { continue; }

    if (data.detail && typeof data.detail === "string" && data.detail.toLowerCase().includes("in progress")) {
      return json({ status: "pending" });
    }

    const imgUrl =
      data?.images?.[0]?.url ||
      data?.output?.images?.[0]?.url ||
      data?.image?.url ||
      null;

    if (imgUrl) return json({ status: "completed", result_url: imgUrl });
    if (data.status === "FAILED" || data.error) return json({ status: "failed", error: data.error || "başarısız" });
    if (res.ok) return json({ status: "pending" });
  }

  return json({ status: "pending" });
}

export async function onRequestOptions() {
  return new Response(null, { status: 200, headers: corsHeaders() });
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders() }
  });
}

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "GET, OPTIONS"
  };
}

