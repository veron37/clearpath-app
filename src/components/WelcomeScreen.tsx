import { useEffect } from 'react';

interface WelcomeScreenProps {
  onStart: () => void;
  onLogin: () => void;
}

export function WelcomeScreen({ onStart, onLogin }: WelcomeScreenProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter') onStart();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onStart]);

  return (
    <section className="screen" aria-label="Welcome">
      <div className="welcome-bg" aria-hidden="true">
        <div className="glow" />
        <div className="hill" />
      </div>

      <div className="welcome-content">
        <div className="mark" aria-hidden="true">
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#184e43"
            strokeWidth="1.9"
            strokeLinecap="round"
          >
            <path d="M3 18h18M6 18a6 6 0 0 1 12 0M12 5v3M4.9 8.9l1.8 1.8M19.1 8.9l-1.8 1.8" />
          </svg>
        </div>

        <h1 className="hero-title">Take back control, one day at a time.</h1>
        <p className="welcome-sub">
          A calm, private space to break unwanted habits and rebuild focus.
        </p>

        <div className="spacer" />

        <div className="trust">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#184e43"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="5" y="11" width="14" height="9" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </svg>
          <span>100% private. Your progress stays securely yours.</span>
        </div>

        <button type="button" className="cta" onClick={onStart}>
          Get Started
        </button>

        <button
          type="button"
          className="secondary-link"
          onClick={onLogin}
          style={{ width: '100%', textAlign: 'center', marginTop: '10px' }}
        >
          Already have an account? Log in
        </button>
      </div>
    </section>
  );
}
