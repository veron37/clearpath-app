import { useEffect, useState } from 'react';
import type { OnboardingData } from '../types/onboarding';
import { getPrimaryGuardrail, toArray } from '../utils/mission';

interface UrgeHelpModalProps {
  data: OnboardingData;
  onClose: () => void;
}

export function UrgeHelpModal({ data, onClose }: UrgeHelpModalProps) {
  const [secondsLeft, setSecondsLeft] = useState(60);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [secondsLeft]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const elapsed = 60 - secondsLeft;
  const cycleSec = elapsed % 12;
  const breathLabel =
    secondsLeft === 0
      ? 'Complete'
      : cycleSec < 4
        ? 'Inhale slowly'
        : cycleSec < 8
          ? 'Hold gently'
          : 'Exhale slowly';

  const motivations = toArray(data.motivation);
  const guardrail = getPrimaryGuardrail(data);

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="60-second urge rescue"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div>
          <h3 className="q-title" style={{ fontSize: '24px', marginBottom: '4px' }}>
            Pause for 60 seconds
          </h3>
          <p className="q-sub" style={{ marginBottom: 0 }}>
            Urges rise like a wave and pass when you don&apos;t feed them.
          </p>
        </div>

        <div className="breath-circle-wrap">
          <div className="breath-circle">
            <span className="breath-phase">{breathLabel}</span>
            <span className="breath-timer">{secondsLeft}s</span>
          </div>
        </div>

        {motivations.length > 0 && (
          <div className="urge-why-card" style={{ textAlign: 'left' }}>
            <div className="urge-why-label">Remember Why You Started</div>
            <div className="urge-why-value">{motivations.join(' • ')}</div>
          </div>
        )}

        <div className="guardrail-card" style={{ textAlign: 'left' }}>
          <span className="guardrail-icon" aria-hidden="true">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
          </span>
          <div>
            <div className="guardrail-title">Action Right Now</div>
            <div className="guardrail-text">{guardrail.tip}</div>
          </div>
        </div>

        <button type="button" className="cta" onClick={onClose}>
          {secondsLeft === 0
            ? 'Wave Passed — Back to Mission'
            : 'I feel calmer — Back to Mission'}
        </button>
      </div>
    </div>
  );
}
