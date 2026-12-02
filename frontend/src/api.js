export const API = "http://localhost:8000";

async function handle(r, fallback) {
  if (!r.ok) {
    const e = await r.json().catch(() => ({}));
    throw new Error(e.detail || fallback);
  }
  return r.json();
}

export async function createProject(name) {
  const r = await fetch(`${API}/projects?name=${encodeURIComponent(name)}`, { method: "POST" });
  return handle(r, "Could not create project");
}

export async function uploadBrd(projectId, file) {
  const form = new FormData();
  form.append("file", file);
  const r = await fetch(`${API}/projects/${projectId}/brd`, { method: "POST", body: form });
  return handle(r, "Upload failed");
}

export async function analyzeBrd(projectId) {
  const r = await fetch(`${API}/projects/${projectId}/analyze`, { method: "POST" });
  return handle(r, "Analysis failed");
}

export async function getAnalysis(projectId) {
  const r = await fetch(`${API}/projects/${projectId}/analysis`);
  if (r.status === 404) return null;
  return handle(r, "Could not load analysis");
}

export async function startClarify(projectId) {
  const r = await fetch(`${API}/projects/${projectId}/clarify/start`, { method: "POST" });
  return handle(r, "Could not start the chat");
}

export async function getClarify(projectId) {
  const r = await fetch(`${API}/projects/${projectId}/clarify`);
  return handle(r, "Could not load the chat");
}

export async function answerClarify(projectId, body) {
  const r = await fetch(`${API}/projects/${projectId}/clarify/answer`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return handle(r, "Could not save the answer");
}

// ---------- Step 6: SRS draft, review, finalize ----------
const post = (url, body) =>
  fetch(`${API}${url}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });

export async function getDraft(projectId) {
  return handle(await fetch(`${API}/projects/${projectId}/srs/draft`), "Could not load the SRS draft");
}

export async function reviewReq(projectId, key, action, text) {
  return handle(await post(`/projects/${projectId}/srs/review`, { key, action, text }), "Review failed");
}

export async function approveAll(projectId) {
  return handle(await post(`/projects/${projectId}/srs/approve-all`), "Approve all failed");
}

export async function addGap(projectId, topic) {
  return handle(await post(`/projects/${projectId}/srs/add-gap`, { topic }), "Could not add the topic");
}

export async function finalizeSrs(projectId) {
  return handle(await post(`/projects/${projectId}/srs/finalize`), "Could not finalize");
}

export const exportUrl = (projectId) => `${API}/projects/${projectId}/srs/export`;
// ---------- Step 7: meeting / email changes ----------
export async function getChanges(projectId) {
  return handle(await fetch(`${API}/projects/${projectId}/changes`), "Could not load changes");
}

export async function analyzeChanges(projectId, body) {
  return handle(await post(`/projects/${projectId}/changes/analyze`, body), "Could not analyse the text");
}

export async function reviewChange(projectId, id, body) {
  return handle(await post(`/projects/${projectId}/changes/${id}/review`, body), "Review failed");
}

export async function applyChanges(projectId) {
  return handle(await post(`/projects/${projectId}/changes/apply`), "Could not apply the changes");
}

export async function verifySrs(projectId, name) {
  return handle(await post(`/projects/${projectId}/srs/verify`, { name }), "Could not verify");
}
// ---------- Dashboard ----------
export async function getDashboard(projectId) {
  return handle(await fetch(`${API}/projects/${projectId}/dashboard`), "Could not load the dashboard");
}