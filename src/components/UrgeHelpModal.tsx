import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { OnboardingData } from '../types/onboarding';
import { getPrimaryGuardrail, toArray } from '../utils/mission';

interface UrgeHelpModalProps {
  data: OnboardingData;
  onClose: () => void;
}

const QUICK_RESET_CHIPS = ['Cold water', 'Step outside', '15 pushups'];

function formatHoldClock(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function UrgeHelpModal({ data, onClose }: UrgeHelpModalProps) {
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [checkedChips, setCheckedChips] = useState<number[]>([]);
  const [holdSecondsLeft, setHoldSecondsLeft] = useState<number | null>(null);
  const [shieldSetupOpen, setShieldSetupOpen] = useState(false);
  const [copiedRedirectUrl, setCopiedRedirectUrl] = useState(false);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [secondsLeft]);

  useEffect(() => {
    if (holdSecondsLeft === null || holdSecondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setHoldSecondsLeft((s) => (s !== null ? Math.max(0, s - 1) : null));
    }, 1000);
    return () => window.clearInterval(id);
  }, [holdSecondsLeft]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const elapsed = 60 - secondsLeft;
  const cycleSec = elapsed % 9;
  const breathLabel =
    secondsLeft === 0
      ? 'Complete'
      : cycleSec < 2
        ? 'Inhale deep'
        : cycleSec < 4
          ? 'Top-up sip in'
          : 'Long slow exhale';

  const motivations = toArray(data.motivation);
  const guardrail = getPrimaryGuardrail(data);

  const redirectUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?urge=1`
      : 'https://clearpath-app-mauve.vercel.app/?urge=1';

  const handleCopyRedirectUrl = async () => {
    try {
      await navigator.clipboard.writeText(redirectUrl);
      setCopiedRedirectUrl(true);
    } catch {
      setCopiedRedirectUrl(false);
    }
  };

  const toggleResetChip = (idx: number) => {
    setCheckedChips((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const modalMarkup = (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Urge rescue"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card urge-modal-card">
        <div className="urge-modal-top">
          <div style={{ textAlign: 'left' }}>
            <h3
              className="q-title"
              style={{ fontSize: '22px', marginBottom: '2px' }}
            >
              Pause &amp; Break the Loop
            </h3>
            <p className="q-sub" style={{ marginBottom: 0 }}>
              Urges rise like a wave and fade when you do not feed them.
            </p>
          </div>
          <button
            type="button"
            className="fitness-remove-btn"
            aria-label="Close urge rescue"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="urge-shield-card">
          <div className="urge-shield-head">
            <strong>Urge Shield (App Lock)</strong>
            <button
              type="button"
              className="urge-setup-toggle"
              onClick={() => setShieldSetupOpen((v) => !v)}
            >
              {shieldSetupOpen ? 'Hide Setup' : 'Setup'}
            </button>
          </div>
          <span className="urge-shield-desc">
            Turns on <em>Urge Shield</em> Focus to block distracting apps and
            locks your iPhone screen right now.
          </span>
          <a
            href="shortcuts://run-shortcut?name=ClearPath%20Urge%20Shield"
            className="urge-shield-btn"
          >
            🔒 Lock Phone &amp; Block Apps
          </a>

          {shieldSetupOpen && (
            <div className="urge-setup-guide">
              <div className="fitness-health-step">
                <strong>1. Create the Shield Shortcut (1 min)</strong>
                <span>
                  Open iPhone <b>Shortcuts</b> &rarr; tap <b>+</b> &rarr; rename
                  it to exactly <b>ClearPath Urge Shield</b>.
                </span>
              </div>
              <div className="fitness-health-step">
                <strong>2. Turn On Focus + Lock Screen</strong>
                <span>
                  Add <b>Turn Focus On</b> (choose a Focus named{' '}
                  <b>Urge Shield</b> for 20 mins or until turned off), then add{' '}
                  <b>Lock Screen</b>.
                </span>
              </div>
              <div className="fitness-health-step">
                <strong>3. Block Instagram / Trigger Apps</strong>
                <span>
                  Go to <b>Shortcuts &rarr; Automation &rarr; + &rarr; App</b>{' '}
                  (Instagram, YouTube, X, Safari &rarr; <b>Is Opened</b> &rarr;{' '}
                  <b>Run Immediately</b>). Add <b>Get Current Focus</b> &rarr;{' '}
                  <b>If</b> Focus is <b>Urge Shield</b> &rarr; <b>Lock Screen</b>{' '}
                  or <b>Open URL</b>:
                </span>
                <div className="fitness-url-box">
                  <code>{redirectUrl}</code>
                  <button
                    type="button"
                    className="fitness-add-btn"
                    onClick={handleCopyRedirectUrl}
                  >
                    {copiedRedirectUrl ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="breath-circle-wrap urge-breath-wrap">
          <div className="breath-circle sigh urge-breath-circle">
            <span className="breath-phase">{breathLabel}</span>
            <span className="breath-timer">{secondsLeft}s</span>
          </div>
          <div className="urge-breath-sub">
            <span>Physiological sigh: 2 quick inhales, 1 long exhale</span>
            {holdSecondsLeft === null ? (
              <button
                type="button"
                className="urge-hold-chip"
                onClick={() => setHoldSecondsLeft(600)}
              >
                ⏱ 10m Wait Rule
              </button>
            ) : (
              <span className="urge-hold-chip active">
                ⏱ {holdSecondsLeft > 0 ? `${formatHoldClock(holdSecondsLeft)} hold` : '10m cleared!'}
              </span>
            )}
          </div>
        </div>

        <div className="urge-anchor-card">
          <div className="urge-chip-row">
            {QUICK_RESET_CHIPS.map((label, idx) => {
              const done = checkedChips.includes(idx);
              return (
                <button
                  key={label}
                  type="button"
                  className={`urge-reset-chip${done ? ' done' : ''}`}
                  onClick={() => toggleResetChip(idx)}
                >
                  <span>{done ? '✓' : '+'}</span>
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <div className="urge-why-inline">
            <div className="urge-why-label">
              {motivations.length > 0
                ? 'Remember Why You Started'
                : 'Action Right Now'}
            </div>
            <div className="urge-why-value">
              {motivations.length > 0
                ? motivations.join(' • ')
                : guardrail.tip}
            </div>
          </div>
        </div>

        <div className="urge-sticky-footer">
          <button type="button" className="cta" onClick={onClose}>
            {secondsLeft === 0
              ? 'Wave Passed — Back to Mission'
              : 'I feel calmer — Back to Mission'}
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalMarkup, document.body)
    : modalMarkup;
}
