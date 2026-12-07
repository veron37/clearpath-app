import { useEffect } from 'react';
import type { OnboardingData } from '../types/onboarding';
import { getPrimaryGuardrail, toArray } from '../utils/mission';

interface SlipSupportModalProps {
  data: OnboardingData;
  cleanCount: number;
  bestStreak: number;
  remaining: number;
  weeklyGiftsEarned: number;
  weeklyBonusCleared: number;
  onClose: () => void;
}

export function SlipSupportModal({
  data,
  cleanCount,
  bestStreak,
  remaining,
  weeklyGiftsEarned,
  weeklyBonusCleared,
  onClose,
}: SlipSupportModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const motivations = toArray(data.motivation);
  const guardrail = getPrimaryGuardrail(data);

  const headline =
    cleanCount > 0
      ? "One slip doesn't erase your progress"
      : 'Every fresh start begins right here';

  const message =
    cleanCount > 0
      ? `You still kept ${cleanCount} clean ${cleanCount === 1 ? 'day' : 'days'} of real self-control. Today's slip adds +1 back to your mission and restarts your streak from Day 1.`
      : "Today's slip adds +1 to your mission and restarts your streak from Day 1. Don't spiral—reset and come back stronger tomorrow.";

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Progress preserved and fresh start"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="celebration-card">
        <div className="slip-modal-badge" aria-hidden="true">
          <svg
            width="30"
            height="30"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M3 18h18M6 18a6 6 0 0 1 12 0M12 5v3M4.9 8.9l1.8 1.8M19.1 8.9l-1.8 1.8" />
          </svg>
        </div>

        <h3 className="celebration-title" style={{ fontSize: '24px' }}>
          {headline}
        </h3>
        <p className="celebration-sub">{message}</p>

        {/* Progress Kept Box */}
        <div className="slip-stats-box">
          <span className="slip-stats-title">Progress Still Yours</span>
          <div className="slip-stats-grid">
            <div className="slip-stat-cell">
              <div className="slip-stat-val">{cleanCount}</div>
              <div className="slip-stat-lbl">Clean days</div>
            </div>
            <div className="slip-stat-cell">
              <div className="slip-stat-val">{bestStreak}d</div>
              <div className="slip-stat-lbl">Best streak</div>
            </div>
            <div className="slip-stat-cell">
              <div className="slip-stat-val">{remaining.toLocaleString()}</div>
              <div className="slip-stat-lbl">Left (+1 slip)</div>
            </div>
          </div>

          {weeklyGiftsEarned > 0 && (
            <div className="slip-gift-kept">
              {weeklyGiftsEarned} weekly{' '}
              {weeklyGiftsEarned === 1 ? 'gift' : 'gifts'} (&minus;
              {weeklyBonusCleared.toLocaleString()}) kept permanently!
            </div>
          )}
        </div>

        {/* Motivation & Next Guardrail */}
        <div className="slip-motivation-box">
          <span className="blueprint-item-label">
            {motivations.length > 0
              ? `Remember Why: ${motivations[0]}`
              : 'Next Step'}
          </span>
          <span className="slip-motivation-text">
            Fall 7 times, stand up 8. {guardrail.tip}
          </span>
        </div>

        <button type="button" className="cta" onClick={onClose}>
          Stand Up &amp; Start Fresh &rarr;
        </button>
      </div>
    </div>
  );
}
