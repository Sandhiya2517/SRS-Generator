import { useEffect, useState } from "react";
import { analyzeChanges, applyChanges, exportUrl, getChanges, reviewChange, verifySrs } from "./api";

const LABEL = { modify: "Change", add: "New requirement", remove: "Remove" };
const STATE = { final: "verified", pending_review: "pending PM verification", superseded: "superseded" };

export default function Changes({ projectId, onBack }) {
  const [view, setView] = useState(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [kind, setKind] = useState("meeting");
  const [text, setText] = useState("");
  const [pm, setPm] = useState("");
  const [edits, setEdits] = useState({}); // id -> { new_text, level }

  useEffect(() => {
    getChanges(projectId).then(setView).catch((e) => setError(e.message));
  }, [projectId]);

  async function run(fn) {
    setBusy(true);
    setError("");
    setNote("");
    try {
      const v = await fn();
      setView(v);
      return v;
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function onFile(e) {
    const f = e.target.files[0];
    if (!f) return;
    setText(await f.text());
    if (!name) setName(f.name);
    e.target.value = "";
  }

  async function analyse() {
    const v = await run(() => analyzeChanges(projectId, { name: name || "Untitled", kind, text }));
    if (v) {
      setNote(`${v.found} possible change(s) found. Review them below.`);
      setText("");
      setName("");
    }
  }

  async function apply() {
    const v = await run(() => applyChanges(projectId));
    if (v) setNote(`v${v.version} created. Download it and send it to the project manager for verification.`);
  }

  async function verify() {
    // verify returns the SRS draft, so reload the changes view afterwards
    const v = await run(async () => {
      await verifySrs(projectId, pm);
      return getChanges(projectId);
    });
    if (v) {
      setPm("");
      setNote(`v${v.version} is now verified.`);
    }
  }

  const val = (c) => edits[c.id] ?? { new_text: c.new_text, level: c.level };
  const setEdit = (c, patch) => setEdits({ ...edits, [c.id]: { ...val(c), ...patch } });

  if (!view) return <p>{error || "Loading..."}</p>;

  const verified = view.status === "final";

  return (
    <div>
      <button className="link" onClick={onBack}>&larr; Back to SRS</button>
      <h2>Step 4: Meeting / email changes</h2>
      {error && <p className="error">{error}</p>}
      {note && <p className="hint">{note}</p>}

      <div className="card">
        <div className="card-head">
          <span className="rid">v{view.version}</span>
          <span className={`pill ${verified ? "pill-final" : "pill-pending"}`}>
            {verified ? "VERIFIED" : "PENDING PM VERIFICATION"}
          </span>
        </div>
        {verified ? (
          <p>
            Verified by <b>{view.verified_by}</b> on {view.verified_at}. <a href={exportUrl(projectId)}>Download DOCX</a>
          </p>
        ) : (
          <>
            <ol>
              <li>
                <a href={exportUrl(projectId)}>Download DOCX</a> and send it to the project manager.
              </li>
              <li>When the project manager approves it, enter their name and confirm.</li>
            </ol>
            <div className="reply">
              <input placeholder="Project manager name" value={pm} onChange={(e) => setPm(e.target.value)} />
              <button className="primary" disabled={busy || !pm.trim()} onClick={verify}>
                Mark as verified
              </button>
            </div>
          </>
        )}
      </div>

      <h3>New meeting / email</h3>
      <div className="card">
        <div className="reply">
          <input placeholder="Name, e.g. Day 2 meeting" value={name} onChange={(e) => setName(e.target.value)} />
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="meeting">Meeting transcript</option>
            <option value="email">Email</option>
          </select>
          <input type="file" accept=".txt,.vtt,.eml,.md" onChange={onFile} />
        </div>
        <textarea
          placeholder="Paste the transcript or email text here, or choose a file above"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        {!verified && (
          <p className="hint">
            v{view.version} is not verified yet. If you apply new changes now, a newer version replaces it.
          </p>
        )}
        <div className="reply">
          <button className="primary" disabled={busy || text.trim().length < 20} onClick={analyse}>
            Analyse changes
          </button>
        </div>
      </div>

      {view.items.length > 0 && (
        <section>
          <h3>Proposed changes</h3>
          <div className="stats">
            <div><b>{view.counts.approved}</b> approved</div>
            <div><b>{view.counts.pending}</b> pending</div>
            <div><b>{view.counts.rejected}</b> rejected</div>
          </div>
          <div className="reply">
            <button
              className="primary"
              disabled={busy || view.counts.pending > 0 || view.counts.approved === 0}
              onClick={apply}
            >
              Apply changes{view.next_version ? ` as v${view.next_version}` : ""}
            </button>
          </div>

          {view.items.map((c) => {
            const v = val(c);
            const open = c.status === "pending";
            return (
              <div key={c.id} className={`card st-${c.status}`}>
                <div className="card-head">
                  <span className="rid">{LABEL[c.action]}</span>
                  <span className="src">{c.source}</span>
                  <span className={`pill pill-${c.status}`}>{c.status}</span>
                  <span className={`pill pill-${v.level}`}>{v.level}</span>
                </div>
                <p className="hint">&ldquo;{c.sentence}&rdquo;</p>
                {c.old_text && <p className={c.action === "remove" ? "struck" : ""}>Current: {c.old_text}</p>}
                {c.action !== "remove" && (
                  <input
                    value={v.new_text}
                    disabled={!open}
                    onChange={(e) => setEdit(c, { new_text: e.target.value })}
                    aria-label="New requirement text"
                  />
                )}
                <div className="reply">
                  <select value={v.level} disabled={!open} onChange={(e) => setEdit(c, { level: e.target.value })}>
                    <option value="major">major</option>
                    <option value="minor">minor</option>
                    <option value="patch">patch</option>
                  </select>
                  {open ? (
                    <>
                      <button
                        disabled={busy}
                        onClick={() =>
                          run(() =>
                            reviewChange(projectId, c.id, {
                              action: "approve",
                              new_text: c.action === "remove" ? undefined : v.new_text,
                              level: v.level,
                            })
                          )
                        }
                      >
                        Approve
                      </button>
                      <button disabled={busy} onClick={() => run(() => reviewChange(projectId, c.id, { action: "reject" }))}>
                        Reject
                      </button>
                    </>
                  ) : (
                    <button disabled={busy} onClick={() => run(() => reviewChange(projectId, c.id, { action: "reset" }))}>
                      Undo
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}

      <section>
        <h3>Version history</h3>
        {view.history.map((h) => (
          <div key={h.version} className="card">
            <b>v{h.version}</b> &middot; {h.date} &middot; {h.bump} &middot; {h.count} requirements &middot;{" "}
            {STATE[h.status] || h.status}
            {h.changes.length > 0 && (
              <ul>
                {h.changes.map((c, i) => (
                  <li key={i}>{c.action}: {c.text} ({c.source})</li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}