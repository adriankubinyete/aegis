// JSON POST with the CSRF header; throws the API error message.
export async function post(url, csrf, body) {
  const r = await fetch(url, {
    method: "POST",
    credentials: "same-origin",
    headers: { "x-csrf-token": csrf, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new Error(data?.error?.message ?? `Request failed (${r.status})`);
  return data;
}
