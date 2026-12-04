export function DesktopBackdrop() {
  return (
    <div className="desktop-backdrop" aria-hidden="true">
      {/* Subtle organic dot texture & soft sage aurora glows */}
      <div className="desktop-dots" />
      <div className="desktop-glow desktop-glow-left" />
      <div className="desktop-glow desktop-glow-right" />

      {/* Top-left subtle brand mark */}
      <header className="desktop-brand">
        <span className="desktop-brand-icon">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#184e43"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <path d="M3 18h18M6 18a6 6 0 0 1 12 0M12 5v3M4.9 8.9l1.8 1.8M19.1 8.9l-1.8 1.8" />
          </svg>
        </span>
        <span className="desktop-brand-name">ClearPath</span>
      </header>

      {/* Layered calm horizon hills along the bottom */}
      <svg
        className="desktop-waves"
        viewBox="0 0 1440 320"
        preserveAspectRatio="none"
      >
        <path
          fill="#e7efe9"
          d="M0,192 C240,120 480,240 720,180 C960,120 1200,210 1440,150 L1440,320 L0,320 Z"
        />
        <path
          fill="#dde8e0"
          opacity="0.75"
          d="M0,240 C320,175 620,285 960,215 C1180,170 1330,220 1440,200 L1440,320 L0,320 Z"
        />
      </svg>

      {/* Quiet reassurance footer */}
      <footer className="desktop-footer">
        Private &bull; Local-first &bull; No account required
      </footer>
    </div>
  );
}
