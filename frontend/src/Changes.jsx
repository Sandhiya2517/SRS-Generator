import { useEffect, useState } from "react";
import { analyzeChanges, applyChanges, exportUrl, getChanges, reviewChange, verifySrs } from "./api";
import { Icon, Loading, Notice, PageHeader } from "./Layout";

const LABEL = { modify: "Change", add: "New requirement", remove: "Remove" };
const STATE = { final: "verified", pending_review: "pending PM verification", superseded: "superseded" };

export default function Changes({ projectId, onBack, onDashboard }) {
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

  if (!view) {
    return error ? <Notice tone="error" icon="alert">{error}</Notice> : <Loading text="Loading..." />;
  }

  const verified = view.status === "final";

  return (
    <div>
      <PageHeader
        step={4}
        title="Meeting and e-mail changes"
        subtitle="Upload a Teams transcript or e-mail. Proposed changes appear below; only the ones you approve create a new SRS version."
        onBack={onBack}
        backLabel="Back to SRS"
      >
        <button className="btn" onClick={onDashboard}>
          <Icon name="grid" size={17} /> Open dashboard
        </button>
      </PageHeader>

      {error && <Notice tone="error" icon="alert">{error}</Notice>}
      {note && <Notice tone="hint" icon="info">{note}</Notice>}

      <div className="card verify">
        <div className="card-head">
          <span className="rid">v{view.version}</span>
          <span className={`pill ${verified ? "pill-final" : "pill-pending"}`}>
            {verified ? "Verified" : "Pending PM verification"}
          </span>
        </div>
        {verified ? (
          <div className="verified-line">
            <span className="tick"><Icon name="check" size={18} /></span>
            <p>
              Verified by <b>{view.verified_by}</b> on {view.verified_at}.
            </p>
            <a className="btn btn-sm" href={exportUrl(projectId)} style={{ marginLeft: "auto" }}>
              <Icon name="download" size={15} /> Download DOCX
            </a>
          </div>
        ) : (
          <>
            <ol className="verify-steps">
              <li>
                <span><a href={exportUrl(projectId)}>Download DOCX</a> and send it to the project manager.</span>
              </li>
              <li>
                <span>When the project manager approves it, enter their name and confirm.</span>
              </li>
            </ol>
            <div className="reply">
              <input placeholder="Project manager name" value={pm} onChange={(e) => setPm(e.target.value)} />
              <button className="btn btn-primary" disabled={busy || !pm.trim()} onClick={verify}>
                Mark as verified
              </button>
            </div>
          </>
        )}
      </div>

      <section className="section">
        <div className="section-head"><h2 className="section-title">New meeting or e-mail</h2></div>
        <div className="card">
          <div className="reply" style={{ marginTop: 0 }}>
            <input placeholder="Name, e.g. Day 2 meeting" value={name} onChange={(e) => setName(e.target.value)} />
            <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Source type">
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
            <p className="hint" style={{ marginTop: 10 }}>
              v{view.version} is not verified yet. If you apply new changes now, a newer version replaces it.
            </p>
          )}
          <div className="reply">
            <button className="btn btn-primary" disabled={busy || text.trim().length < 20} onClick={analyse}>
              Analyse changes
            </button>
          </div>
        </div>
      </section>

      {view.items.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2 className="section-title">
              Proposed changes <span className="count">{view.items.length}</span>
            </h2>
            <button
              className="btn btn-primary"
              disabled={busy || view.counts.pending > 0 || view.counts.approved === 0}
              onClick={apply}
            >
              Apply changes{view.next_version ? ` as v${view.next_version}` : ""}
            </button>
          </div>
          <div className="stats" style={{ marginBottom: 14 }}>
            <div className="stat tone-good"><b>{view.counts.approved}</b><span>approved</span></div>
            <div className="stat tone-idle"><b>{view.counts.pending}</b><span>pending</span></div>
            <div className="stat tone-incomplete"><b>{view.counts.rejected}</b><span>rejected</span></div>
          </div>

          {view.items.map((c) => {
            const v = val(c);
            const open = c.status === "pending";
            return (
              <div key={c.id} className={`card req sev-${c.status} st-${c.status}`}>
                <div className="card-head">
                  <span className="rid">{LABEL[c.action]}</span>
                  <span className="src">{c.source}</span>
                  <span className={`pill pill-${c.status}`}>{c.status}</span>
                  <span className={`pill pill-${v.level}`}>{v.level}</span>
                </div>
                <p className="quote">&ldquo;{c.sentence}&rdquo;</p>
                <div className="diff">
                  {c.old_text && (
                    <div className="diff-row">
                      <span className="diff-label">Current</span>
                      <div className={`diff-old ${c.action === "remove" ? "struck" : ""}`}>{c.old_text}</div>
                    </div>
                  )}
                  {c.action !== "remove" && (
                    <div className="diff-row">
                      <span className="diff-label">New</span>
                      <input
                        value={v.new_text}
                        disabled={!open}
                        onChange={(e) => setEdit(c, { new_text: e.target.value })}
                        aria-label="New requirement text"
                      />
                    </div>
                  )}
                </div>
                <div className="card-foot">
                  <select value={v.level} disabled={!open} onChange={(e) => setEdit(c, { level: e.target.value })} aria-label="Change level">
                    <option value="major">major</option>
                    <option value="minor">minor</option>
                    <option value="patch">patch</option>
                  </select>
                  {open ? (
                    <>
                      <button
                        className="btn btn-sm btn-primary"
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
                      <button
                        className="btn btn-sm btn-danger"
                        disabled={busy}
                        onClick={() => run(() => reviewChange(projectId, c.id, { action: "reject" }))}
                      >
                        Reject
                      </button>
                    </>
                  ) : (
                    <button
                      className="btn btn-sm btn-ghost"
                      disabled={busy}
                      onClick={() => run(() => reviewChange(projectId, c.id, { action: "reset" }))}
                    >
                      Undo
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}

      <section className="section">
        <div className="section-head"><h2 className="section-title">Version history</h2></div>
        <div className="card">
          <ul className="vtl">
            {view.history.map((h) => (
              <li key={h.version}>
                <b>v{h.version}</b> <span className={`pill pill-${h.bump === "initial" ? "clean" : h.bump}`}>{h.bump}</span>
                <div className="meta">
                  {h.date} &middot; {h.count} requirements &middot; {STATE[h.status] || h.status}
                </div>
                {h.changes.length > 0 && (
                  <ul>
                    {h.changes.map((c, i) => (
                      <li key={i}>
                        {c.action}: {c.text} ({c.source})
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}