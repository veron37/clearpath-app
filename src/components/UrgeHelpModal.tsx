import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { OnboardingData } from '../types/onboarding';
import { getPrimaryGuardrail, toArray } from '../utils/mission';

interface UrgeHelpModalProps {
  data: OnboardingData;
  onClose: () => void;
}

const QUICK_RESET_CHIPS = ['Cold water', 'Step outside', '15 pushups'];
const URGE_YT_STORAGE_KEY = 'clearpath_urge_worship_yt_v1';
const DEFAULT_WORSHIP_PLAYLIST_URL =
  'https://www.youtube.com/watch_videos?video_ids=VnaYtFjsWkE,dy9nwe9_xzw,gYR0xP1j4PY,YNygovV_PAg,sIaT8Jl2zpI';

function getSafeYoutubeUrl(raw: string | null): string {
  if (!raw) return DEFAULT_WORSHIP_PLAYLIST_URL;
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return DEFAULT_WORSHIP_PLAYLIST_URL;
}

function loadSavedWorshipUrl(): string {
  if (typeof window === 'undefined') return DEFAULT_WORSHIP_PLAYLIST_URL;
  try {
    return getSafeYoutubeUrl(window.localStorage.getItem(URGE_YT_STORAGE_KEY));
  } catch {
    return DEFAULT_WORSHIP_PLAYLIST_URL;
  }
}

const SAFE_YT_ID = /^[a-zA-Z0-9_-]{4,64}$/;

function buildYoutubeEmbedUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const listParam = parsed.searchParams.get('list');
    const safeList =
      listParam && SAFE_YT_ID.test(listParam) ? listParam : null;

    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      if (id && SAFE_YT_ID.test(id)) {
        return `https://www.youtube.com/embed/${id}?${safeList ? `list=${safeList}&` : ''}autoplay=1&playsinline=1&rel=0`;
      }
      return null;
    }

    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const videoIdsRaw = parsed.searchParams.get('video_ids');
      if (videoIdsRaw) {
        const ids = videoIdsRaw
          .split(',')
          .map((s) => s.trim())
          .filter((id) => SAFE_YT_ID.test(id));
        if (ids.length > 0) {
          const rest = ids.slice(1).join(',');
          return `https://www.youtube.com/embed/${ids[0]}?${rest ? `playlist=${rest}&` : ''}autoplay=1&playsinline=1&rel=0`;
        }
      }

      const vParam = parsed.searchParams.get('v');
      if (vParam && SAFE_YT_ID.test(vParam)) {
        return `https://www.youtube.com/embed/${vParam}?${safeList ? `list=${safeList}&` : ''}autoplay=1&playsinline=1&rel=0`;
      }

      const parts = parsed.pathname.split('/').filter(Boolean);
      if (
        parts.length >= 2 &&
        (parts[0] === 'embed' ||
          parts[0] === 'shorts' ||
          parts[0] === 'live') &&
        SAFE_YT_ID.test(parts[1])
      ) {
        return `https://www.youtube.com/embed/${parts[1]}?${safeList ? `list=${safeList}&` : ''}autoplay=1&playsinline=1&rel=0`;
      }

      if (safeList) {
        return `https://www.youtube.com/embed/videoseries?list=${safeList}&autoplay=1&playsinline=1&rel=0`;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function formatHoldClock(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function UrgeHelpModal({ data, onClose }: UrgeHelpModalProps) {
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [checkedChips, setCheckedChips] = useState<number[]>([]);
  const [holdSecondsLeft, setHoldSecondsLeft] = useState<number | null>(null);
  const [worshipUrl, setWorshipUrl] = useState<string>(() =>
    loadSavedWorshipUrl()
  );
  const [editingWorshipUrl, setEditingWorshipUrl] = useState(false);
  const [worshipUrlDraft, setWorshipUrlDraft] = useState('');
  const [playingInline, setPlayingInline] = useState(false);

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

  const toggleResetChip = (idx: number) => {
    setCheckedChips((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const isCustomWorshipUrl = worshipUrl !== DEFAULT_WORSHIP_PLAYLIST_URL;
  const embedWorshipUrl = buildYoutubeEmbedUrl(worshipUrl);

  const handleSaveWorshipUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = worshipUrlDraft.trim();
    const next = clean ? getSafeYoutubeUrl(clean) : DEFAULT_WORSHIP_PLAYLIST_URL;
    setWorshipUrl(next);
    setEditingWorshipUrl(false);
    if (buildYoutubeEmbedUrl(next)) {
      setPlayingInline(true);
    }
    try {
      if (next === DEFAULT_WORSHIP_PLAYLIST_URL) {
        window.localStorage.removeItem(URGE_YT_STORAGE_KEY);
      } else {
        window.localStorage.setItem(URGE_YT_STORAGE_KEY, next);
      }
    } catch {
      // Ignore storage errors
    }
  };

  const handleResetWorshipUrl = () => {
    setWorshipUrl(DEFAULT_WORSHIP_PLAYLIST_URL);
    setWorshipUrlDraft('');
    setEditingWorshipUrl(false);
    try {
      window.localStorage.removeItem(URGE_YT_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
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

        {/* Calm Christian Worship Playlist (Inline Player + YouTube Link) */}
        <div className="urge-worship-card">
          <div className="urge-shield-head">
            <strong>🎵 Jesus Worship Reset</strong>
            <button
              type="button"
              className="urge-setup-toggle"
              onClick={() => {
                setWorshipUrlDraft(isCustomWorshipUrl ? worshipUrl : '');
                setEditingWorshipUrl((v) => !v);
              }}
            >
              {editingWorshipUrl ? 'Cancel' : 'Edit link'}
            </button>
          </div>
          <span className="urge-shield-desc">
            {isCustomWorshipUrl
              ? 'Plays your saved worship song/playlist right here inside ClearPath.'
              : 'Peace Be Still · Oceans · Rescue · It Is Well · You Say'}
          </span>

          {embedWorshipUrl ? (
            <>
              {playingInline && (
                <div className="urge-yt-player-wrap">
                  <iframe
                    src={embedWorshipUrl}
                    title="Worship Reset Player"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                    className="urge-yt-iframe"
                  />
                </div>
              )}

              <div className="urge-worship-actions">
                <button
                  type="button"
                  className="urge-worship-btn"
                  onClick={() => setPlayingInline((v) => !v)}
                >
                  {playingInline ? 'Hide Player' : '▶ Play Here (No Distractions)'}
                </button>
                <a
                  href={worshipUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="urge-worship-yt-link"
                >
                  Open YT &nearr;
                </a>
              </div>
            </>
          ) : (
            <a
              href={worshipUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="urge-worship-btn"
            >
              ▶ Play Worship Playlist on YouTube
            </a>
          )}

          {editingWorshipUrl && (
            <form
              className="urge-worship-form"
              onSubmit={handleSaveWorshipUrl}
            >
              <input
                type="url"
                className="note-input"
                placeholder="Paste your own YouTube playlist URL..."
                value={worshipUrlDraft}
                onChange={(e) => setWorshipUrlDraft(e.target.value)}
              />
              <div className="urge-worship-form-actions">
                {isCustomWorshipUrl && (
                  <button
                    type="button"
                    className="urge-setup-toggle"
                    onClick={handleResetWorshipUrl}
                  >
                    Reset default
                  </button>
                )}
                <button type="submit" className="fitness-add-btn">
                  Save
                </button>
              </div>
            </form>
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
