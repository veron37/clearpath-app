import { useEffect, useState } from 'react';
import type { DayStatus } from '../types/onboarding';
import { addDaysToKey, parseDateKey } from '../utils/mission';
import { DayActionBar } from './DayActionBar';

interface Calendar90ModalProps {
  startKey: string;
  todayKey: string;
  entryMap: Record<string, DayStatus>;
  skippedDates?: string[];
  onLogDate: (dateKey: string, status: DayStatus) => void;
  onSkipDate: (dateKey: string) => void;
  onClose: () => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const BLOCKS = [
  { label: 'Days 1–30', offset: 0 },
  { label: 'Days 31–60', offset: 30 },
  { label: 'Days 61–90', offset: 60 },
];

export function Calendar90Modal({
  startKey,
  todayKey,
  entryMap,
  skippedDates = [],
  onLogDate,
  onSkipDate,
  onClose,
}: Calendar90ModalProps) {
  const [blockIndex, setBlockIndex] = useState(0);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const skippedSet = new Set(skippedDates);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const blockOffset = BLOCKS[blockIndex].offset;
  const firstKey = addDaysToKey(startKey, blockOffset);
  const lastKey = addDaysToKey(startKey, blockOffset + 29);
  const firstDate = parseDateKey(firstKey);
  const lastDate = parseDateKey(lastKey);
  const leadingBlanks = firstDate.getDay();

  const fmtMonthYear = (d: Date) =>
    d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  const rangeLabel =
    fmtMonthYear(firstDate) === fmtMonthYear(lastDate)
      ? fmtMonthYear(firstDate)
      : `${firstDate.toLocaleDateString('en-US', { month: 'short' })} – ${fmtMonthYear(lastDate)}`;

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="90-day recovery calendar"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="calendar-modal-card">
        <div className="card-head-row">
          <div>
            <h3 className="card-head-title" style={{ fontSize: '18px' }}>
              90-Day Calendar
            </h3>
            <span className="card-head-meta">{rangeLabel}</span>
          </div>
          <button type="button" className="icon-pill-btn" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="tile-block-tabs" role="tablist" aria-label="90-day blocks">
          {BLOCKS.map((b, idx) => (
            <button
              key={b.label}
              type="button"
              role="tab"
              aria-selected={blockIndex === idx}
              className={`block-tab${blockIndex === idx ? ' active' : ''}`}
              onClick={() => setBlockIndex(idx)}
            >
              {b.label}
            </button>
          ))}
        </div>

        <div className="calendar-weekdays" aria-hidden="true">
          {WEEKDAYS.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>

        <div className="calendar-grid-7">
          {Array.from({ length: leadingBlanks }, (_, i) => (
            <div key={`blank-${i}`} aria-hidden="true" />
          ))}

          {Array.from({ length: 30 }, (_, idx) => {
            const key = addDaysToKey(startKey, blockOffset + idx);
            const dateObj = parseDateKey(key);
            const status = entryMap[key];
            const isToday = key === todayKey;
            const isFuture = key > todayKey;
            const isPastSkipped =
              !status && key >= startKey && key < todayKey;
            const dayNum = dateObj.getDate();
            const isFirstOfMonth = dayNum === 1 || idx === 0;
            const monthShort = dateObj.toLocaleDateString('en-US', {
              month: 'short',
            });

            let cls = 'cal-day-cell';
            if (status === 'clean') cls += ' clean';
            else if (status === 'slip') cls += ' slip';
            else if (isToday) cls += ' today';
            else if (isPastSkipped) cls += ' skipped';
            else if (isFuture) cls += ' future';

            if (selectedKey === key) cls += ' selected';

            return (
              <button
                key={key}
                type="button"
                disabled={isFuture}
                onClick={() => setSelectedKey((prev) => (prev === key ? null : key))}
                className={cls}
                title={
                  isFuture
                    ? `${monthShort} ${dayNum}: Locked until 12:00 AM`
                    : `${monthShort} ${dayNum}: ${status ?? (isToday ? 'Today — tap to log' : 'Tap to log or skip')}`
                }
              >
                {status === 'clean' ? (
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-label={`${monthShort} ${dayNum} clean`}
                  >
                    <path d="M5 12l5 5 9-10" />
                  </svg>
                ) : (
                  <>
                    <span className="cal-day-num">{dayNum}</span>
                    <span className="cal-day-tag">
                      {status === 'slip'
                        ? 'slip'
                        : isPastSkipped
                          ? 'skip'
                          : isFuture
                            ? '🔒'
                            : isFirstOfMonth
                              ? monthShort
                              : `D${blockOffset + idx + 1}`}
                    </span>
                  </>
                )}
              </button>
            );
          })}
        </div>

        {selectedKey ? (
          <DayActionBar
            dateKey={selectedKey}
            todayKey={todayKey}
            status={entryMap[selectedKey]}
            isSkipped={skippedSet.has(selectedKey)}
            onLogDate={onLogDate}
            onSkipDate={onSkipDate}
            onClose={() => setSelectedKey(null)}
          />
        ) : (
          <p className="cal-hint-text">
            Tap today or any past day to add/edit an entry or skip (0 pts). Future days unlock daily at 12:00 AM.
          </p>
        )}

        <div className="tile-legend">
          <span className="legend-item">
            <span className="legend-dot clean" style={{ background: 'var(--green-deep)' }} />{' '}
            Clean (&minus;1)
          </span>
          <span className="legend-item">
            <span className="legend-dot slip" /> Slip (paused)
          </span>
          <span className="legend-item">
            <span className="legend-dot skipped" /> Skipped (0 pts)
          </span>
          <span className="legend-item">
            <span className="legend-dot next" /> Today
          </span>
        </div>
      </div>
    </div>
  );
}
