import { useEffect } from 'react';
import type { GoalOption } from '../types/onboarding';
import { StepLayout } from './StepLayout';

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
    <StepLayout
      step={1}
      title="What brings you here today?"
      subtitle="Pick the one that fits best. You can change it later."
      note="Your answer stays private on your device."
      canContinue={Boolean(selectedGoal)}
      onBack={onBack}
      onContinue={onContinue}
    >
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
    </StepLayout>
  );
}
