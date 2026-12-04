import { useEffect, useState } from 'react';

interface DurationOption {
  label: string;
  years: number;
}

const DURATION_OPTIONS: DurationOption[] = [
  { label: 'Less than 1 year', years: 0.5 },
  { label: '1–2 years', years: 1.5 },
  { label: '3–5 years', years: 4 },
  { label: '5–10 years', years: 7.5 },
  { label: '10+ years', years: 12 },
];

const MIN_AGE = 13;
const MAX_AGE = 85;

interface Step2AgeDurationScreenProps {
  age: number;
  habitDurationLabel?: string;
  onChangeAge: (age: number) => void;
  onSelectDuration: (label: string, years: number) => void;
  onBack: () => void;
  onContinue: () => void;
}

export function Step2AgeDurationScreen({
  age,
  habitDurationLabel,
  onChangeAge,
  onSelectDuration,
  onBack,
  onContinue,
}: Step2AgeDurationScreenProps) {
  const [ageDraft, setAgeDraft] = useState(String(age));

  useEffect(() => {
    setAgeDraft(String(age));
  }, [age]);

  const clampAge = (value: number) => Math.min(MAX_AGE, Math.max(MIN_AGE, value));

  const handleAgeInput = (raw: string) => {
    setAgeDraft(raw);
    const parsed = parseInt(raw, 10);
    if (!Number.isNaN(parsed) && parsed >= MIN_AGE && parsed <= MAX_AGE) {
      onChangeAge(parsed);
    }
  };

  const handleAgeBlur = () => {
    const parsed = parseInt(ageDraft, 10);
    const nextAge = Number.isNaN(parsed) ? age : clampAge(parsed);
    setAgeDraft(String(nextAge));
    onChangeAge(nextAge);
  };

  const handleStepAge = (delta: number) => {
    const nextAge = clampAge(age + delta);
    setAgeDraft(String(nextAge));
    onChangeAge(nextAge);
  };

  const handleSelectDuration = (opt: DurationOption) => {
    onSelectDuration(opt.label, opt.years);
  };

  const canContinue = age >= MIN_AGE && age <= MAX_AGE && Boolean(habitDurationLabel);

  const handleContinue = () => {
    if (!canContinue) return;
    onContinue();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && canContinue) {
        onContinue();
      } else if (e.key === 'Escape') {
        onBack();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canContinue, onContinue, onBack]);

  return (
    <section className="screen" aria-label="Step 2">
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
        <span className="step-label">Step 2 of 7</span>
      </div>

      <div
        className="step-progress"
        role="progressbar"
        aria-valuenow={2}
        aria-valuemin={1}
        aria-valuemax={7}
      >
        <div className="step-progress-fill" style={{ width: '28.6%' }} />
      </div>

      <h2 className="q-title">Your age &amp; habit timeline</h2>
      <p className="q-sub">
        This helps calculate a realistic baseline—not counted from birth.
      </p>

      <div className="field-stack">
        {/* Age Input */}
        <div className="input-card">
          <div className="input-card-header">
            <label className="input-label" htmlFor="age-number-input">
              How old are you?
            </label>
            <span className="input-hint">13–85 yrs</span>
          </div>

          <div className="stepper">
            <button
              type="button"
              className="stepper-btn"
              onClick={() => handleStepAge(-1)}
              disabled={age <= MIN_AGE}
              aria-label="Decrease age"
            >
              &minus;
            </button>

            <div className="age-input-wrap">
              <input
                id="age-number-input"
                className="age-input"
                type="number"
                inputMode="numeric"
                min={MIN_AGE}
                max={MAX_AGE}
                value={ageDraft}
                onChange={(e) => handleAgeInput(e.target.value)}
                onBlur={handleAgeBlur}
              />
              <span className="age-unit">years</span>
            </div>

            <button
              type="button"
              className="stepper-btn"
              onClick={() => handleStepAge(1)}
              disabled={age >= MAX_AGE}
              aria-label="Increase age"
            >
              +
            </button>
          </div>

          <input
            type="range"
            className="range-slider"
            min={MIN_AGE}
            max={65}
            value={Math.min(65, age)}
            onChange={(e) => {
              onChangeAge(Number(e.target.value));
            }}
            aria-label="Age slider"
          />
        </div>

        {/* Habit Duration Pills */}
        <div className="input-card">
          <div className="input-card-header">
            <span className="input-label">How long has this been a habit?</span>
          </div>

          <div className="pill-grid" role="radiogroup" aria-label="Habit duration">
            {DURATION_OPTIONS.map((opt, idx) => {
              const isSelected = habitDurationLabel === opt.label;
              const isLastOdd =
                DURATION_OPTIONS.length % 2 === 1 && idx === DURATION_OPTIONS.length - 1;
              return (
                <button
                  key={opt.label}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  className={`pill-opt${isLastOdd ? ' span-full' : ''}`}
                  onClick={() => handleSelectDuration(opt)}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="footer-area">
        <p className="note">Estimated privately on your device.</p>
        <button
          type="button"
          className="cta"
          disabled={!canContinue}
          onClick={handleContinue}
        >
          Continue
        </button>
      </div>
    </section>
  );
}
