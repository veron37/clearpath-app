import { useEffect } from 'react';
import type { GoalOption } from '../types/onboarding';

const GOAL_OPTIONS: GoalOption[] = [
  'Quit porn completely',
  'Stop masturbation / lust habits',
  'Cut back & build self-control',
  'Just exploring',
];

interface Step1GoalScreenProps {
  selectedGoal?: GoalOption;
  onSelectGoal: (goal: GoalOption) => void;
  onBack: () => void;
  onContinue: () => void;
}

export function Step1GoalScreen({
  selectedGoal,
  onSelectGoal,
  onBack,
  onContinue,
}: Step1GoalScreenProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < GOAL_OPTIONS.length) {
        onSelectGoal(GOAL_OPTIONS[idx]);
      } else if (e.key === 'Enter' && selectedGoal) {
        onContinue();
      } else if (e.key === 'Escape') {
        onBack();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedGoal, onSelectGoal, onContinue, onBack]);

  return (
    <section className="screen" aria-label="Step 1">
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
        <span className="step-label">Step 1 of 7</span>
      </div>

      <div
        className="step-progress"
        role="progressbar"
        aria-valuenow={1}
        aria-valuemin={1}
        aria-valuemax={7}
      >
        <div className="step-progress-fill" style={{ width: '14.3%' }} />
      </div>

      <h2 className="q-title">What brings you here today?</h2>
      <p className="q-sub">Pick the one that fits best. You can change it later.</p>

      <div className="opts" role="radiogroup" aria-label="Your goal">
        {GOAL_OPTIONS.map((option) => {
          const isSelected = selectedGoal === option;
          return (
            <button
              key={option}
              type="button"
              className="opt"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onSelectGoal(option)}
            >
              <span className="dot" aria-hidden="true">
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M5 12l5 5 9-10" />
                </svg>
              </span>
              {option}
            </button>
          );
        })}
      </div>

      <div className="footer-area">
        <p className="note">Your answer stays private on your device.</p>
        <button
          type="button"
          className="cta"
          disabled={!selectedGoal}
          onClick={onContinue}
        >
          Continue
        </button>
      </div>
    </section>
  );
}
