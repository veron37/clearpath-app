import type { ReactNode } from 'react';

interface StepLayoutProps {
  step: number;
  totalSteps?: number;
  title: string;
  subtitle: string;
  note: string;
  ctaLabel?: string;
  canContinue: boolean;
  onBack: () => void;
  onContinue: () => void;
  children: ReactNode;
}

export function StepLayout({
  step,
  totalSteps = 7,
  title,
  subtitle,
  note,
  ctaLabel = 'Continue',
  canContinue,
  onBack,
  onContinue,
  children,
}: StepLayoutProps) {
  const progressPct = `${Math.round((step / totalSteps) * 1000) / 10}%`;

  return (
    <section className="screen step-screen" aria-label={`Step ${step}`}>
      <div className="step-top">
        <button type="button" className="back" onClick={onBack} aria-label="Go back">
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
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>
        <span className="step-label">
          Step {step} of {totalSteps}
        </span>
      </div>

      <div
        className="step-progress"
        role="progressbar"
        aria-valuenow={step}
        aria-valuemin={1}
        aria-valuemax={totalSteps}
      >
        <div className="step-progress-fill" style={{ width: progressPct }} />
      </div>

      <div className="step-body">
        <h2 className="q-title">{title}</h2>
        <p className="q-sub">{subtitle}</p>

        {children}
      </div>

      <div className="footer-area">
        <p className="note">{note}</p>
        <button
          type="button"
          className="cta"
          disabled={!canContinue}
          onClick={onContinue}
        >
          {ctaLabel}
        </button>
      </div>
    </section>
  );
}
