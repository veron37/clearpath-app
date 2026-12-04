import { useCallback, useEffect, useState } from 'react';

interface PrivacyLockScreenProps {
  expectedPin: string;
  onUnlock: () => void;
  onForgotReset?: () => void;
}

export function PrivacyLockScreen({
  expectedPin,
  onUnlock,
  onForgotReset,
}: PrivacyLockScreenProps) {
  const [entered, setEntered] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleDigit = useCallback(
    (digit: string) => {
      setErrorMsg(null);
      setEntered((prev) => {
        if (prev.length >= 4) return prev;
        const next = prev + digit;
        if (next.length === 4) {
          if (next === expectedPin) {
            window.setTimeout(onUnlock, 80);
          } else {
            window.setTimeout(() => {
              setErrorMsg('Incorrect PIN. Try again.');
              setEntered('');
            }, 120);
          }
        }
        return next;
      });
    },
    [expectedPin, onUnlock]
  );

  const handleBackspace = useCallback(() => {
    setErrorMsg(null);
    setEntered((prev) => prev.slice(0, -1));
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) {
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        handleBackspace();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDigit, handleBackspace]);

  return (
    <section className="screen lock-screen" aria-label="App Privacy Lock">
      <div className="lock-card">
        <div className="lock-shield-badge" aria-hidden="true">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
        </div>

        <h2 className="q-title" style={{ marginBottom: '4px', fontSize: '24px' }}>
          ClearPath Locked
        </h2>
        <p className="q-sub" style={{ marginBottom: '18px' }}>
          Enter your 4-digit privacy PIN to continue.
        </p>

        <div className="pin-dots" aria-label={`${entered.length} of 4 digits entered`}>
          {Array.from({ length: 4 }, (_, idx) => (
            <span
              key={idx}
              className={`pin-dot${idx < entered.length ? ' filled' : ''}`}
            />
          ))}
        </div>

        {errorMsg && (
          <div className="auth-error" role="alert" style={{ width: '100%' }}>
            {errorMsg}
          </div>
        )}

        <div className="pin-keypad">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              className="pin-key"
              onClick={() => handleDigit(d)}
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            className="pin-key fn"
            onClick={() => {
              setEntered('');
              setErrorMsg(null);
            }}
          >
            Clear
          </button>
          <button
            type="button"
            className="pin-key"
            onClick={() => handleDigit('0')}
          >
            0
          </button>
          <button
            type="button"
            className="pin-key fn"
            onClick={handleBackspace}
            aria-label="Backspace"
          >
            &larr;
          </button>
        </div>

        {onForgotReset &&
          (!confirmReset ? (
            <button
              type="button"
              className="secondary-link"
              style={{ marginTop: '8px' }}
              onClick={() => setConfirmReset(true)}
            >
              Forgot PIN? Sign out to reset
            </button>
          ) : (
            <div className="lock-forgot-box">
              <p className="card-head-meta" style={{ margin: 0 }}>
                Signing out clears the device PIN so you can sign back in with email.
              </p>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="icon-pill-btn"
                  onClick={() => setConfirmReset(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="admin-danger-btn"
                  onClick={onForgotReset}
                >
                  Sign Out &amp; Clear PIN
                </button>
              </div>
            </div>
          ))}
      </div>
    </section>
  );
}
