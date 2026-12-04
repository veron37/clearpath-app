import { useEffect } from 'react';
import { StepLayout } from './StepLayout';

interface FrequencyOption {
  label: string;
  meta: string;
  weeklyAvg: number;
}

const FREQUENCY_OPTIONS: FrequencyOption[] = [
  { label: 'Less than once a week', meta: '~0.5× / wk', weeklyAvg: 0.5 },
  { label: '1–2 times a week', meta: '~1.5× / wk', weeklyAvg: 1.5 },
  { label: '3–5 times a week', meta: '~4× / wk', weeklyAvg: 4 },
  { label: 'Once a day', meta: '~7× / wk', weeklyAvg: 7 },
  { label: 'Multiple times a day', meta: '~12× / wk', weeklyAvg: 12 },
];

interface Step3FrequencyScreenProps {
  selectedLabel?: string;
  onSelectFrequency: (label: string, weeklyAvg: number) => void;
  onBack: () => void;
  onContinue: () => void;
}

export function Step3FrequencyScreen({
  selectedLabel,
  onSelectFrequency,
  onBack,
  onContinue,
}: Step3FrequencyScreenProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < FREQUENCY_OPTIONS.length) {
        const opt = FREQUENCY_OPTIONS[idx];
        onSelectFrequency(opt.label, opt.weeklyAvg);
      } else if (e.key === 'Enter' && selectedLabel) {
        onContinue();
      } else if (e.key === 'Escape') {
        onBack();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedLabel, onSelectFrequency, onContinue, onBack]);

  return (
    <StepLayout
      step={3}
      title="In a typical week, how often does it happen?"
      subtitle="A rough average is totally fine—nobody else sees this."
      note="Used to estimate your personal baseline."
      canContinue={Boolean(selectedLabel)}
      onBack={onBack}
      onContinue={onContinue}
    >
      <div className="opts" role="radiogroup" aria-label="Weekly frequency">
        {FREQUENCY_OPTIONS.map((opt) => {
          const isSelected = selectedLabel === opt.label;
          return (
            <button
              key={opt.label}
              type="button"
              className="opt"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onSelectFrequency(opt.label, opt.weeklyAvg)}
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
              <span>{opt.label}</span>
              <span className="opt-meta">{opt.meta}</span>
            </button>
          );
        })}
      </div>
    </StepLayout>
  );
}
