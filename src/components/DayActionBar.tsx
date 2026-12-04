import type { DayStatus } from '../types/onboarding';
import { parseDateKey } from '../utils/mission';

interface DayActionBarProps {
  dateKey: string;
  todayKey: string;
  status?: DayStatus;
  isSkipped?: boolean;
  onLogDate: (dateKey: string, status: DayStatus) => void;
  onSkipDate: (dateKey: string) => void;
  onClose?: () => void;
  labelPrefix?: string;
}

export function DayActionBar({
  dateKey,
  todayKey,
  status,
  isSkipped,
  onLogDate,
  onSkipDate,
  onClose,
  labelPrefix,
}: DayActionBarProps) {
  const dateObj = parseDateKey(dateKey);
  const formattedDate = dateObj.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const isToday = dateKey === todayKey;

  const statusText =
    status === 'clean'
      ? 'Clean (−1 pt)'
      : status === 'slip'
        ? 'Slipped'
        : isSkipped
          ? 'Skipped (0 pts · streak kept)'
          : isToday
            ? 'Not logged yet'
            : 'Forgot (0 pts until logged)';

  return (
    <div className="day-editor-bar" role="region" aria-label={`Edit ${formattedDate}`}>
      <div className="day-editor-head">
        <div>
          <div className="day-editor-title">
            {labelPrefix ? `${labelPrefix} ` : ''}
            {formattedDate}
            {isToday ? ' · Today' : ''}
          </div>
          <div className="day-editor-status">{statusText}</div>
        </div>
        {onClose && (
          <button
            type="button"
            className="day-editor-close"
            onClick={onClose}
            aria-label="Close day editor"
          >
            ✕
          </button>
        )}
      </div>

      <div className="day-editor-actions">
        <button
          type="button"
          className={`day-action-pill clean${status === 'clean' ? ' active' : ''}`}
          onClick={() => onLogDate(dateKey, 'clean')}
        >
          ✓ Clean (&minus;1)
        </button>
        <button
          type="button"
          className={`day-action-pill slip${status === 'slip' ? ' active' : ''}`}
          onClick={() => onLogDate(dateKey, 'slip')}
        >
          &bull; Slip
        </button>
        <button
          type="button"
          className={`day-action-pill skip${!status && isSkipped ? ' active' : ''}`}
          onClick={() => onSkipDate(dateKey)}
        >
          Skip (0 pts)
        </button>
      </div>
    </div>
  );
}
