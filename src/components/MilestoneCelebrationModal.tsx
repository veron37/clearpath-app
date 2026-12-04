import { useEffect } from 'react';

interface MilestoneCelebrationModalProps {
  kind: 'weekly' | 'mastery';
  streakDays: number;
  giftAmount: number;
  remainingAfter: number;
  onClose: () => void;
}

const SPARKLES = [
  { left: '12%', top: '12%', delay: '0s', color: '#f2b66d' },
  { left: '24%', top: '6%', delay: '0.15s', color: '#6f9a7c' },
  { left: '38%', top: '10%', delay: '0.08s', color: '#184e43' },
  { left: '62%', top: '8%', delay: '0.2s', color: '#f2b66d' },
  { left: '76%', top: '14%', delay: '0.05s', color: '#6f9a7c' },
  { left: '88%', top: '9%', delay: '0.18s', color: '#f7d3a1' },
];

export function MilestoneCelebrationModal({
  kind,
  streakDays,
  giftAmount,
  remainingAfter,
  onClose,
}: MilestoneCelebrationModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const weekNum = Math.max(1, Math.round(streakDays / 7));
  const title =
    kind === 'mastery'
      ? '90-Day Mastery Achieved!'
      : weekNum === 1
        ? 'One Full Week Clean!'
        : `Week ${weekNum} Complete!`;

  const subtitle =
    kind === 'mastery'
      ? 'Ninety clean days is a genuine life reset. You proved your self-control.'
      : `You showed up for ${streakDays} days in a row. This reward is permanently yours—even if tomorrow gets tough.`;

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="celebration-card">
        <div className="celebration-sparkles" aria-hidden="true">
          {SPARKLES.map((s, idx) => (
            <span
              key={idx}
              className="sparkle"
              style={{
                left: s.left,
                top: s.top,
                animationDelay: s.delay,
                background: s.color,
              }}
            />
          ))}
        </div>

        <div className="celebration-badge" aria-hidden="true">
          <svg
            width="34"
            height="34"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#f7d3a1"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
            <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
            <path d="M4 22h16" />
            <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
            <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
            <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
          </svg>
        </div>

        <h3 className="celebration-title">{title}</h3>
        <p className="celebration-sub">{subtitle}</p>

        <div className="celebration-reward-box">
          <span className="celebration-reward-eyebrow">
            {kind === 'mastery' ? 'Mastery Bonus Unlocked' : 'Weekly Gift Unlocked'}
          </span>
          <div className="celebration-reward-drop">
            {kind === 'mastery'
              ? '0 Remaining'
              : `−${(giftAmount + 1).toLocaleString()} Today`}
          </div>
          <div className="celebration-reward-after">
            {kind === 'mastery'
              ? 'Full mission balance cleared!'
              : `−1 daily + −${giftAmount.toLocaleString()} gift • ${remainingAfter.toLocaleString()} left`}
          </div>
        </div>

        <button type="button" className="cta" onClick={onClose}>
          Claim Gift &amp; Keep Going &rarr;
        </button>
      </div>
    </div>
  );
}
