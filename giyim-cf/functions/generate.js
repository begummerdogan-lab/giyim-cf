// functions/generate.js — Cloudflare Pages Function
// fal-ai/nano-banana-2/edit

export async function onRequestPost(context) {
  const KEY = context.env.FAL_API_KEY;
  if (!KEY) return json({ error: "FAL_API_KEY eksik" }, 500);

  let body;
  try { body = await context.request.json(); }
  catch (e) { return json({ error: "JSON parse: " + e.message }, 400); }

  const { avatar_img, garment_imgs, scene_prompt, aspect_ratio, seed } = body;
  if (!avatar_img || !garment_imgs?.length) {
    return json({ error: "Eksik parametre" }, 400);
  }

  try {
    const avatarUrl = await uploadCDN(avatar_img, KEY, "avatar.jpg");
    const garmentUrls = await Promise.all(
      garment_imgs.map((b64, i) => uploadCDN(b64, KEY, `garment_${i}.jpg`))
    );

    const garmentDirective = garmentUrls.length === 1
      ? `Dress the person from the first image in the exact garment shown in the second image. Preserve all garment details: fabric, color, pattern, texture, cut and silhouette.`
      : `Dress the person from the first image in the garments shown in the other images. Preserve all garment details exactly.`;

    const prompt = [
      garmentDirective,
      `Keep the person's face, hair, skin and body identical. Only change the clothing.`,
      scene_prompt || "",
      `Photorealistic, 2K, full body, realistic skin texture, no airbrushing.`
    ].filter(Boolean).join(" ");

    const reqBody = {
      prompt,
      image_urls: [avatarUrl, ...garmentUrls],
      resolution: "2K",
      aspect_ratio: aspect_ratio || "3:4"
    };
    if (seed) reqBody.seed = seed;

    const res = await fetch("https://queue.fal.run/fal-ai/nano-banana-2/edit", {
      method: "POST",
      headers: {
        "Authorization": `Key ${KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(reqBody)
    });

    if (!res.ok) {
      const txt = await res.text();
      return json({ error: "Submit: " + txt.slice(0, 400) }, 502);
    }

    const data = await res.json();
    if (!data.request_id) return json({ error: "request_id yok: " + JSON.stringify(data).slice(0, 200) }, 502);

    return json({ job_id: data.request_id });

  } catch (err) {
    return json({ error: err.message }, 500);
  }
}

export async function onRequestOptions() {
  return new Response(null, { status: 200, headers: corsHeaders() });
}

async function uploadCDN(dataURIorURL, apiKey, filename) {
  if (typeof dataURIorURL === "string" && dataURIorURL.startsWith("http")) {
    return dataURIorURL;
  }
  const base64 = dataURIorURL.includes(",") ? dataURIorURL.split(",")[1] : dataURIorURL;
  const mime = (dataURIorURL.match(/data:([^;]+);/) || [])[1] || "image/jpeg";
  const buf = Uint8Array.from(atob(base64), c => c.charCodeAt(0));

  const initRes = await fetch("https://api.fal.ai/storage/upload/initiate", {
    method: "POST",
    headers: { "Authorization": `Key ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ file_name: filename, content_type: mime })
  });
  if (!initRes.ok) return dataURIorURL;

  const { upload_url, file_url } = await initRes.json();
  if (!upload_url) return dataURIorURL;

  const putRes = await fetch(upload_url, {
    method: "PUT",
    headers: { "Content-Type": mime },
    body: buf
  });
  return putRes.ok ? file_url : dataURIorURL;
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
    "Access-Control-Allow-Methods": "POST, OPTIONS"
  };
}

