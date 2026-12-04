import { useEffect, useState } from 'react';
import type { OnboardingData } from '../types/onboarding';
import { calculateEstimatedCount } from '../utils/mission';

interface CalculatingScreenProps {
  data: OnboardingData;
  onBack: () => void;
  onComplete: () => void;
}

export function CalculatingScreen({
  data,
  onBack,
  onComplete,
}: CalculatingScreenProps) {
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const [progress, setProgress] = useState(prefersReducedMotion ? 100 : 0);
  const [showReveal, setShowReveal] = useState(prefersReducedMotion);

  useEffect(() => {
    if (prefersReducedMotion) return;

    const durationMs = 4500;
    const start = performance.now();
    let frameId = 0;
    let revealTimer = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const ratio = Math.min(1, elapsed / durationMs);
      // Slight ease-out so the final stretch feels organic
      const eased = 1 - Math.pow(1 - ratio, 1.35);
      const pct = Math.min(100, Math.round(eased * 100));
      setProgress(pct);

      if (ratio < 1) {
        frameId = window.requestAnimationFrame(tick);
      } else {
        revealTimer = window.setTimeout(() => {
          setShowReveal(true);
        }, 450);
      }
    };

    frameId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(revealTimer);
    };
  }, [prefersReducedMotion]);

  const estimatedCount = calculateEstimatedCount(data);

  const triggersText =
    data.triggers && data.triggers.length > 0
      ? data.triggers.slice(0, 2).join(', ')
      : 'your daily patterns';

  const stages = [
    {
      label: `Analyzing timeline (Age ${data.age ?? 22}, ${data.habitDurationLabel ?? 'your habit'})`,
      threshold: 35,
    },
    {
      label: `Mapping triggers & peak hours (${triggersText})`,
      threshold: 72,
    },
    {
      label: 'Building your 1-by-1 daily reclaim mission',
      threshold: 100,
    },
  ];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && showReveal) {
        onComplete();
      } else if (e.key === 'Escape') {
        onBack();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showReveal, onComplete, onBack]);

  return (
    <section className="screen" aria-label="Calculating your mission">
      <div className="step-top step-top-spaced">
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
          {showReveal ? 'Your Baseline' : 'Analyzing Answers'}
        </span>
      </div>

      {!showReveal ? (
        <div className="calc-phase" key="calculating">
          <h2 className="q-title">Calculating your baseline...</h2>
          <p className="q-sub">
            Turning your answers into a realistic, day-by-day mission.
          </p>

          <div className="calc-progress-wrap">
            <div className="calc-progress-head">
              <span>{progress >= 100 ? 'Complete' : 'Processing'}</span>
              <span className="calc-pct">{progress}%</span>
            </div>
            <div
              className="calc-bar"
              role="progressbar"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className="calc-bar-fill" style={{ width: `${progress}%` }} />
            </div>
          </div>

          <div className="calc-steps">
            {stages.map((stage, idx) => {
              const prevThreshold = idx === 0 ? 0 : stages[idx - 1].threshold;
              const stageDone = progress >= stage.threshold;
              const stageActive = !stageDone && progress >= prevThreshold;

              return (
                <div
                  key={stage.label}
                  className={`calc-step-row${stageDone ? ' done' : stageActive ? ' active' : ''}`}
                >
                  <span className="calc-step-icon" aria-hidden="true">
                    {stageDone && (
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
                    )}
                  </span>
                  <span>{stage.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="calc-phase" key="reveal">
          <h2 className="q-title">Your personal mission is ready</h2>
          <p className="q-sub">
            Based on your timeline, here is where your fresh start begins.
          </p>

          <div className="calc-hero-card" role="status">
            <div className="calc-result-label">Calculated Lifetime Estimate</div>

            <div className="calc-hero-ring">
              <div className="calc-result-value">
                ~{estimatedCount.toLocaleString()}
              </div>
              <div className="calc-result-unit">times till now</div>
            </div>

            <div className="calc-result-mission">
              Starting from <strong>{data.lastTime ?? 'Today'}</strong>. Your mission: remove{' '}
              <strong>1</strong> each clean day.
            </div>

            <div className="calc-mini-tiles" aria-hidden="true">
              <span className="calc-mini-tile cleared">&#10003;</span>
              <span className="calc-mini-tile" />
              <span className="calc-mini-tile" />
              <span className="calc-mini-tile" />
              <span className="calc-mini-tile" />
              <span className="calc-mini-caption">1 tile / clean day</span>
            </div>
          </div>
        </div>
      )}

      <div className="footer-area">
        <button
          type="button"
          className="cta"
          disabled={!showReveal}
          onClick={onComplete}
        >
          {showReveal ? 'Sign Your Commitment →' : 'Calculating...'}
        </button>
      </div>
    </section>
  );
}
