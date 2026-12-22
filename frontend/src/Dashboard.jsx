import { useEffect, useState } from "react";
import { getDashboard } from "./api";
import { Loading, Notice, PageHeader } from "./Layout";

const HEALTH_COLORS = { vague: "#e0a030", incomplete: "#d9534f", conflict: "#8e5bd0", duplicate: "#3b82c4" };
const REVIEW_COLORS = { approved: "#2e9e5b", pending: "#aab4bb", rejected: "#d9534f" };
const BUMP_COLORS = { initial: "#2e9e5b", major: "#d9534f", minor: "#e0a030", patch: "#3b82c4" };
const STATE = { final: "Verified", pending_review: "Pending PM", superseded: "Superseded" };

function Kpi({ label, value, sub, hero }) {
  return (
    <div className={`kpi ${hero ? "is-hero" : ""}`}>
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
      {sub && <div className="hint">{sub}</div>}
    </div>
  );
}

function Donut({ data }) {
  const entries = Object.entries(data);
  const total = entries.reduce((sum, [, n]) => sum + n, 0);
  if (!total) return <p className="hint">No open issues.</p>;
  let acc = 0;
  const stops = entries.map(([k, n]) => {
    const from = (acc / total) * 100;
    acc += n;
    return `${HEALTH_COLORS[k] || "#888"} ${from}% ${(acc / total) * 100}%`;
  });
  return (
    <div className="donut-wrap">
      <div className="donut" style={{ background: `conic-gradient(${stops.join(",")})` }}>
        <div className="donut-hole">{total}</div>
      </div>
      <ul className="legend">
        {entries.map(([k, n]) => (
          <li key={k}>
            <span className="dot" style={{ background: HEALTH_COLORS[k] || "#888" }} /> {k}: <b>{n}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

function StackedBar({ data }) {
  const entries = Object.entries(data);
  const total = entries.reduce((sum, [, n]) => sum + n, 0);
  if (!total) return <p className="hint">No requirements yet.</p>;
  return (
    <div>
      <div className="bar">
        {entries.map(([k, n]) =>
          n > 0 ? (
            <div key={k} style={{ width: `${(n / total) * 100}%`, background: REVIEW_COLORS[k] }}>
              {n}
            </div>
          ) : null
        )}
      </div>
      <ul className="legend">
        {entries.map(([k, n]) => (
          <li key={k}>
            <span className="dot" style={{ background: REVIEW_COLORS[k] }} /> {k}: <b>{n}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Dashboard({ projectId, onBack }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getDashboard(projectId).then(setD).catch((e) => setError(e.message));
  }, [projectId]);

  if (!d) {
    return error ? <Notice tone="error" icon="alert">{error}</Notice> : <Loading text="Loading dashboard..." />;
  }

  const verified = d.status === "final";

  return (
    <div>
      <PageHeader
        step={5}
        title="Dashboard"
        subtitle="Where the SRS stands: quality of the requirements, review progress and every version so far."
        onBack={onBack}
        backLabel="Back to changes"
      />

      <div className="kpis">
        <Kpi
          hero
          label="Current version"
          value={d.version ? `v${d.version}` : "-"}
          sub={d.version ? (verified ? `Verified by ${d.verified_by}` : "Pending PM verification") : "No SRS yet"}
        />
        <Kpi label="Requirements" value={d.total} sub={`${d.fr} functional, ${d.nfr} non-functional`} />
        <Kpi label="Flagged" value={d.flagged} sub="open issues" />
        <Kpi label="Pending changes" value={d.pending_changes} sub="waiting for review" />
        <Kpi label="Quality" value={`${d.quality}%`} sub="requirements without issues" />
      </div>

      <div className="grid-2">
        <div className="card">
          <h3 className="card-title">Requirement health</h3>
          <Donut data={d.health} />
        </div>
        <div className="card">
          <h3 className="card-title">Review status</h3>
          <StackedBar data={d.review} />
        </div>
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <h3 className="card-title">Version timeline</h3>
        {d.timeline.length === 0 ? (
          <p className="hint">No version yet. Create v1.0 from the SRS draft.</p>
        ) : (
          <div className="timeline">
            {d.timeline.map((v) => (
              <div key={v.version} className="node">
                <div className="node-dot" style={{ background: BUMP_COLORS[v.bump] || "#888" }} />
                <b>v{v.version}</b>
                <div className="hint">{v.date}</div>
                <div className="hint">{v.bump} &middot; {v.count} reqs</div>
                {v.changes > 0 && <div className="hint">{v.changes} change(s)</div>}
                <span className={`pill ${v.status === "final" ? "pill-final" : "pill-pending"}`}>
                  {STATE[v.status] || v.status}
                </span>
              </div>
            ))}
          </div>
        )}
        <ul className="legend">
          {Object.entries(BUMP_COLORS).map(([k, c]) => (
            <li key={k}>
              <span className="dot" style={{ background: c }} /> {k}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}