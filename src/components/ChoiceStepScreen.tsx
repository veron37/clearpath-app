import { useEffect } from 'react';
import { StepLayout } from './StepLayout';

export interface ChoiceOption {
  label: string;
  meta?: string;
}

interface ChoiceStepScreenProps {
  step: number;
  title: string;
  subtitle: string;
  note: string;
  ctaLabel?: string;
  options: ChoiceOption[];
  mode: 'single' | 'multi';
  selectedValues: string[];
  onChange: (values: string[]) => void;
  onBack: () => void;
  onContinue: () => void;
}

export function ChoiceStepScreen({
  step,
  title,
  subtitle,
  note,
  ctaLabel,
  options,
  mode,
  selectedValues,
  onChange,
  onBack,
  onContinue,
}: ChoiceStepScreenProps) {
  const canContinue = selectedValues.length > 0;

  const toggleValue = (label: string) => {
    if (mode === 'single') {
      onChange([label]);
      return;
    }
    if (selectedValues.includes(label)) {
      onChange(selectedValues.filter((item) => item !== label));
    } else {
      onChange([...selectedValues, label]);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < options.length) {
        const label = options[idx].label;
        if (mode === 'single') {
          onChange([label]);
        } else if (selectedValues.includes(label)) {
          onChange(selectedValues.filter((item) => item !== label));
        } else {
          onChange([...selectedValues, label]);
        }
      } else if (e.key === 'Enter' && canContinue) {
        onContinue();
      } else if (e.key === 'Escape') {
        onBack();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [options, mode, selectedValues, canContinue, onChange, onContinue, onBack]);

  return (
    <StepLayout
      step={step}
      title={title}
      subtitle={subtitle}
      note={note}
      ctaLabel={ctaLabel}
      canContinue={canContinue}
      onBack={onBack}
      onContinue={onContinue}
    >
      <div
        className="opts"
        role={mode === 'single' ? 'radiogroup' : 'group'}
        aria-label={title}
      >
        {options.map((opt) => {
          const isSelected = selectedValues.includes(opt.label);
          return (
            <button
              key={opt.label}
              type="button"
              className="opt"
              role={mode === 'single' ? 'radio' : 'checkbox'}
              aria-checked={isSelected}
              onClick={() => toggleValue(opt.label)}
            >
              <span
                className={mode === 'single' ? 'dot' : 'box'}
                aria-hidden="true"
              >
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
              {opt.meta && <span className="opt-meta">{opt.meta}</span>}
            </button>
          );
        })}
      </div>
    </StepLayout>
  );
}
