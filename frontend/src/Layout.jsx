  const PATHS = {
  upload: "M12 16V4m0 0L7 9m5-5 5 5M4 20h16",
  file: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h6",
  chat: "M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z",
  check: "M5 12.5l4.5 4.5L19 7.5",
  layers: "M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5",
  grid: "M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z",
  plus: "M12 5v14M5 12h14",
  back: "M19 12H5m0 0 6-6m-6 6 6 6",
  download: "M12 4v12m0 0-5-5m5 5 5-5M4 20h16",
  alert: "M12 9v4M12 17h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
  info: "M12 8h.01M11 12h1v5h1M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z",
  doc: "M7 3h7l5 5v13H7zM14 3v5h5",
};

export function Icon({ name, size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

const STEPS = [
  { n: 1, icon: "file", title: "BRD analysis", hint: "Upload and analyse" },
  { n: 2, icon: "chat", title: "Clarify", hint: "Resolve open issues" },
  { n: 3, icon: "check", title: "SRS", hint: "Review and verify" },
  { n: 4, icon: "layers", title: "Changes", hint: "Meetings and e-mails" },
  { n: 5, icon: "grid", title: "Dashboard", hint: "Versions and health" },
];

export function Shell({ stage, go, unlocked, projectName, onNew, busy, children }) {
  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 3h9l4 4v14H6z" /><path d="M9 12.5l2 2 4-4.5" /><path d="M9 18h6" />
            </svg>
          </div>
          <div>
            <div className="brand-name">SRS Generator</div>
            <div className="brand-sub">Consistency analysis</div>
          </div>
        </div>

        <div className="project-chip">
          <small>Project</small>
          <strong>{projectName}</strong>
          <button className="btn btn-sm btn-dark" onClick={onNew} disabled={busy}>
            <Icon name="plus" size={15} /> New project
          </button>
        </div>

        <nav className="nav" aria-label="Workflow steps">
          <div className="nav-label">Workflow</div>
          {STEPS.map((s) => {
            const locked = s.n > 1 && !unlocked;
            const cls = ["nav-item", stage === s.n ? "is-active" : "", s.n < stage ? "is-done" : ""].join(" ");
            return (
              <button key={s.n} className={cls} disabled={locked} onClick={() => go(s.n)}
                aria-current={stage === s.n ? "step" : undefined}>
                <span className="nav-num">{s.n < stage ? <Icon name="check" size={14} /> : s.n}</span>
                <span className="nav-text">
                  <span className="nav-title">{s.title}</span>
                  <span className="nav-hint">{s.hint}</span>
                </span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-foot">Rule-based analysis. Every change needs a human decision.</div>
      </aside>

      <main className="main">
        <div className="content">{children}</div>
      </main>
    </div>
  );
}

export function PageHeader({ step, title, subtitle, badge, onBack, backLabel = "Back", children }) {
  return (
    <header className="page-head">
      <div>
        {onBack && (
          <button className="btn btn-ghost btn-sm" onClick={onBack} style={{ marginLeft: -8, marginBottom: 6 }}>
            <Icon name="back" size={15} /> {backLabel}
          </button>
        )}
        <div className="eyebrow">Step {step}</div>
        <h1 className="page-title">
          {title} {badge}
        </h1>
        {subtitle && <p className="page-sub">{subtitle}</p>}
      </div>
      {children && <div className="page-actions">{children}</div>}
    </header>
  );
}

export function Notice({ tone = "hint", icon = "info", children }) {
  return (
    <div className={`notice ${tone}`} role={tone === "error" ? "alert" : undefined}>
      <Icon name={icon} size={17} />
      <div>{children}</div>
    </div>
  );
}

export function Loading({ text }) {
  return (
    <div className="busy-line">
      <span className="spinner" /> {text}
    </div>
  );
}