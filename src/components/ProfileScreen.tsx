import { useRef, useState, type ChangeEvent } from 'react';
import type {
  DayStatus,
  GenderOption,
  MissionState,
  OnboardingData,
  ThemeMode,
} from '../types/onboarding';
import type { UserRole } from '../utils/cloudSync';
import { computeMissionStats, computeWeeklyInsights, getTodayKey } from '../utils/mission';
import { isSoundMuted, setSoundMuted } from '../utils/sound';
import { loadPrivacyPin, savePrivacyPin } from '../utils/storage';
import { Calendar90Modal } from './Calendar90Modal';
import { UrgeHelpModal } from './UrgeHelpModal';

type ProfileView = 'menu' | 'edit' | 'notifications' | 'settings' | 'support';

interface ProfileScreenProps {
  data: OnboardingData;
  mission: MissionState;
  userEmail: string | null;
  userRole: UserRole;
  theme: ThemeMode;
  onChangeTheme: (theme: ThemeMode) => void;
  onSaveProfile: (patch: Partial<OnboardingData>) => Promise<void>;
  onBack: () => void;
  onOpenGoals: () => void;
  onOpenAuth: () => void;
  onSignOut: () => Promise<void>;
  onDeleteAccount: () => Promise<{ error?: string }>;
  onLogDate: (dateKey: string, status: DayStatus) => void;
  onSkipDate: (dateKey: string) => void;
  onLockNow: () => void;
}

const GENDERS: GenderOption[] = [
  'Male',
  'Female',
  'Non-binary',
  'Prefer not to say',
];

function computeRegisteredDays(createdAt?: string, startedAt?: string): number {
  const ref = createdAt || startedAt;
  if (!ref) return 1;
  const start = new Date(ref);
  if (Number.isNaN(start.getTime())) return 1;
  const now = new Date();
  return Math.max(1, Math.floor((now.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1);
}

function resizeImageToAvatar(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 200;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unsupported'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => reject(new Error('Invalid image'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function ChevronRight() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 18l6-6-6-6" />
    </svg>
  );
}

const REMINDER_PRESETS = [
  { label: '9:00 AM', value: '09:00' },
  { label: '2:00 PM', value: '14:00' },
  { label: '9:30 PM', value: '21:30' },
  { label: '10:30 PM', value: '22:30' },
];

function formatReminderDisplay(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = parseInt(hStr ?? '', 10);
  const m = parseInt(mStr ?? '', 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`;
}

function triggerDailyCalendarAlert(hhmm: string): void {
  const [hStr, mStr] = hhmm.split(':');
  const hour = Math.max(0, Math.min(23, parseInt(hStr ?? '21', 10) || 0));
  const minute = Math.max(0, Math.min(59, parseInt(mStr ?? '30', 10) || 0));

  const now = new Date();
  const target = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    hour,
    minute,
    0
  );
  if (target.getTime() <= now.getTime()) {
    target.setDate(target.getDate() + 1);
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  const dtStart = `${target.getFullYear()}${pad(target.getMonth() + 1)}${pad(target.getDate())}T${pad(hour)}${pad(minute)}00`;
  const appUrl =
    typeof window !== 'undefined'
      ? window.location.origin
      : 'https://clearpath-app-mauve.vercel.app';

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ClearPath//Daily Reminder//EN',
    'BEGIN:VEVENT',
    `UID:clearpath-daily-checkin-${hour}${minute}@clearpath`,
    `DTSTART:${dtStart}`,
    'DURATION:PT5M',
    'RRULE:FREQ=DAILY',
    'SUMMARY:ClearPath Daily Check-In',
    `DESCRIPTION:Protect your streak & log today in ClearPath: ${appUrl}`,
    `URL:${appUrl}`,
    'BEGIN:VALARM',
    'TRIGGER:PT0S',
    'ACTION:DISPLAY',
    'DESCRIPTION:Time for your ClearPath daily check-in',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'clearpath-daily-reminder.ics';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function ProfileScreen({
  data,
  mission,
  userEmail,
  userRole,
  theme,
  onChangeTheme,
  onSaveProfile,
  onBack,
  onOpenGoals,
  onOpenAuth,
  onSignOut,
  onDeleteAccount,
  onLogDate,
  onSkipDate,
  onLockNow,
}: ProfileScreenProps) {
  const stats = computeMissionStats(mission);
  const insights = computeWeeklyInsights(mission, stats.todayKey);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const defaultName =
    data.displayName ?? (userEmail ? userEmail.split('@')[0] : 'ClearPath Member');

  const [view, setView] = useState<ProfileView>('menu');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [urgeOpen, setUrgeOpen] = useState(false);

  const [displayName, setDisplayName] = useState(defaultName);
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | undefined>(
    data.avatarDataUrl
  );
  const [gender, setGender] = useState<GenderOption | undefined>(data.gender);
  const [heightInput, setHeightInput] = useState(
    data.heightCm ? String(data.heightCm) : ''
  );
  const [weightInput, setWeightInput] = useState(
    data.weightKg ? String(data.weightKg) : ''
  );
  const [reminderTime, setReminderTime] = useState(data.reminderTime ?? '21:30');

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busyAuth, setBusyAuth] = useState(false);
  const [soundMuted, setSoundMutedState] = useState(() => isSoundMuted());
  const [privacyPin, setPrivacyPinState] = useState<string | null>(() =>
    loadPrivacyPin()
  );
  const [pinDraft, setPinDraft] = useState('');
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);

  const registeredDays = computeRegisteredDays(data.createdAt, mission.startedAt);
  const initialLetter = (displayName || userEmail || 'C')[0].toUpperCase();

  const handleBackClick = () => {
    setSavedMsg(null);
    setErrorMsg(null);
    if (view !== 'menu') {
      setView('menu');
    } else {
      onBack();
    }
  };

  const handlePhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setSavedMsg(null);
    try {
      const resized = await resizeImageToAvatar(file);
      setAvatarDataUrl(resized);
      await onSaveProfile({ avatarDataUrl: resized });
      setSavedMsg('Profile photo updated!');
    } catch {
      setErrorMsg('Could not load that image. Please try another JPG or PNG.');
    }
  };

  const handleRemovePhoto = async () => {
    setAvatarDataUrl(undefined);
    await onSaveProfile({ avatarDataUrl: undefined });
    setSavedMsg('Profile photo removed.');
  };

  const handleSaveEditProfile = async () => {
    setSaving(true);
    setSavedMsg(null);
    setErrorMsg(null);

    const parsedHeight = heightInput.trim() ? Number(heightInput) : undefined;
    const parsedWeight = weightInput.trim() ? Number(weightInput) : undefined;

    await onSaveProfile({
      displayName: displayName.trim() || defaultName,
      avatarDataUrl,
      gender,
      heightCm:
        parsedHeight && !Number.isNaN(parsedHeight) ? Math.round(parsedHeight) : undefined,
      weightKg:
        parsedWeight && !Number.isNaN(parsedWeight)
          ? Math.round(parsedWeight * 10) / 10
          : undefined,
    });

    setSaving(false);
    setSavedMsg('Profile saved!');
  };

  const handleSaveNotifications = async () => {
    setSaving(true);
    setSavedMsg(null);
    await onSaveProfile({ reminderTime });
    setSaving(false);
    setSavedMsg(
      `Saved ${formatReminderDisplay(reminderTime)}! Tap "Add Daily Phone Alert" below so your iPhone rings daily.`
    );
  };

  const handleDelete = async () => {
    setBusyAuth(true);
    setErrorMsg(null);
    const res = await onDeleteAccount();
    setBusyAuth(false);
    if (res.error) setErrorMsg(res.error);
  };

  const viewTitleMap: Record<ProfileView, string> = {
    menu: 'Profile',
    edit: 'Edit Profile',
    notifications: 'Notifications',
    settings: 'Settings',
    support: 'Help & Support',
  };

  return (
    <section
      className={`screen${view === 'menu' ? ' tab-screen' : ''}`}
      aria-label={viewTitleMap[view]}
    >
      {view === 'menu' ? (
        <header className="dash-header" style={{ marginBottom: '10px' }}>
          <div className="dash-brand">
            <span className="dash-badge">Profile &amp; Settings</span>
          </div>
        </header>
      ) : (
        <div className="step-top" style={{ marginBottom: '20px' }}>
          <button
            type="button"
            className="back"
            onClick={handleBackClick}
            aria-label="Back to Profile"
          >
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
          <span className="step-label">{viewTitleMap[view]}</span>
        </div>
      )}

      {/* MAIN PROFILE HUB VIEW */}
      {view === 'menu' && (
        <div className="blueprint-stack">
          {/* Centered Avatar, Name & Goal */}
          <div className="profile-hero-top">
            <div className="profile-photo-wrap">
              <div className="profile-photo-circle">
                {avatarDataUrl ? (
                  <img src={avatarDataUrl} alt="Profile" className="avatar-img" />
                ) : (
                  initialLetter
                )}
              </div>
              <button
                type="button"
                className="profile-photo-edit"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Upload profile photo"
                title="Change photo"
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                  <circle cx="12" cy="13" r="4" />
                </svg>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoChange}
                style={{ display: 'none' }}
              />
            </div>

            <div className="profile-name">{displayName}</div>
            <div className="profile-goal-sub">
              Goal: {data.goal ?? 'Build self-control'}
            </div>

            <div className="profile-meta-pills">
              <span className="profile-meta-chip">
                {registeredDays} {registeredDays === 1 ? 'day' : 'days'} registered
              </span>
              {gender && <span className="profile-meta-chip">{gender}</span>}
              {userRole === 'admin' && <span className="profile-meta-chip">Admin</span>}
            </div>
          </div>

          {/* 3-Card Stat Row: Weight | Height | Clean Days */}
          <div className="profile-3stats">
            <div className="profile-3stat-card">
              <span className="profile-3stat-top">
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="3" y="4" width="18" height="16" rx="3" />
                  <path d="M8 10a4 4 0 0 1 8 0" />
                  <path d="M12 10l2-2" />
                </svg>
                {data.weightKg ? `${data.weightKg} kg` : '—'}
              </span>
              <span className="profile-3stat-lbl">Weight</span>
            </div>

            <div className="profile-3stat-card">
              <span className="profile-3stat-top">
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4" />
                </svg>
                {data.heightCm ? `${data.heightCm} cm` : '—'}
              </span>
              <span className="profile-3stat-lbl">Height</span>
            </div>

            <div className="profile-3stat-card">
              <span className="profile-3stat-top">
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                  <path d="M22 4L12 14.01l-3-3" />
                </svg>
                {stats.cleanCount}
              </span>
              <span className="profile-3stat-lbl">Clean Days</span>
            </div>
          </div>

          {/* Standalone Edit Profile Row */}
          <div className="profile-menu-card">
            <button
              type="button"
              className="profile-menu-row"
              onClick={() => setView('edit')}
            >
              <span className="profile-menu-left">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                </svg>
                <span>Edit Profile</span>
              </span>
              <span className="profile-menu-right">
                <ChevronRight />
              </span>
            </button>
          </div>

          {/* Weekly Pattern & Mood Insights */}
          <div className="profile-card">
            <div className="card-head-row">
              <span className="section-mini-title" style={{ marginBottom: 0 }}>
                Weekly Insights (Last 7 Days)
              </span>
              <span className="workout-progress-badge">
                {insights.last7SuccessPct}% clean
              </span>
            </div>
            <div className="insights-mini-row">
              <div className="insights-stat">
                <strong>{insights.last7Clean}</strong>
                <span>Clean (7d)</span>
              </div>
              <div className="insights-stat">
                <strong>{insights.last7Slip}</strong>
                <span>Slipped (7d)</span>
              </div>
              <div className="insights-stat">
                <strong>{insights.dominantMood ?? '—'}</strong>
                <span>Top Mood</span>
              </div>
            </div>
            <p className="insights-takeaway">{insights.takeaway}</p>
          </div>

          {/* Grouped Menu Rows */}
          <div className="profile-menu-card">
            <button type="button" className="profile-menu-row" onClick={onOpenGoals}>
              <span className="profile-menu-left">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="10" />
                  <circle cx="12" cy="12" r="6" />
                  <circle cx="12" cy="12" r="2" />
                </svg>
                <span>My Goals</span>
              </span>
              <span className="profile-menu-right">
                <ChevronRight />
              </span>
            </button>

            <button
              type="button"
              className="profile-menu-row"
              onClick={() => setCalendarOpen(true)}
            >
              <span className="profile-menu-left">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M3 3v18h18" />
                  <path d="M7 14l4-4 4 4 5-6" />
                </svg>
                <span>My Progress</span>
              </span>
              <span className="profile-menu-right">
                <span>{stats.bestStreak}d best</span>
                <ChevronRight />
              </span>
            </button>

            <button
              type="button"
              className="profile-menu-row"
              onClick={() => setView('notifications')}
            >
              <span className="profile-menu-left">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                </svg>
                <span>Notifications</span>
              </span>
              <span className="profile-menu-right">
                <span>{formatReminderDisplay(reminderTime)}</span>
                <ChevronRight />
              </span>
            </button>

            <button
              type="button"
              className="profile-menu-row"
              onClick={() => setView('settings')}
            >
              <span className="profile-menu-left">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.79 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.72 0-1.25.4-1.51 1z" />
                </svg>
                <span>Settings</span>
              </span>
              <span className="profile-menu-right">
                <span>{theme === 'dark' ? 'Dark' : 'Light'}</span>
                <ChevronRight />
              </span>
            </button>

            <button
              type="button"
              className="profile-menu-row"
              onClick={() => setView('support')}
            >
              <span className="profile-menu-left">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
                  <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
                </svg>
                <span>Help &amp; Support</span>
              </span>
              <span className="profile-menu-right">
                <ChevronRight />
              </span>
            </button>

            {!userEmail && (
              <button
                type="button"
                className="profile-menu-row"
                onClick={onOpenAuth}
              >
                <span className="profile-menu-left">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
                    <polyline points="10 17 15 12 10 7" />
                    <line x1="15" y1="12" x2="3" y2="12" />
                  </svg>
                  <span>Log In / Create Account</span>
                </span>
                <span className="profile-menu-right">
                  <span>Local only</span>
                  <ChevronRight />
                </span>
              </button>
            )}

            <button
              type="button"
              className="profile-menu-row danger"
              disabled={busyAuth}
              onClick={async () => {
                setBusyAuth(true);
                await onSignOut();
                setBusyAuth(false);
              }}
            >
              <span className="profile-menu-left">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
                <span>{busyAuth ? 'Logging out...' : 'Log Out'}</span>
              </span>
              <span className="profile-menu-right">
                <ChevronRight />
              </span>
            </button>
          </div>
        </div>
      )}

      {/* SUB-VIEW: EDIT PROFILE */}
      {view === 'edit' && (
        <div className="blueprint-stack">
          <div className="profile-hero-top">
            <div className="profile-photo-wrap">
              <div className="profile-photo-circle">
                {avatarDataUrl ? (
                  <img src={avatarDataUrl} alt="Profile" className="avatar-img" />
                ) : (
                  initialLetter
                )}
              </div>
              <button
                type="button"
                className="profile-photo-edit"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Upload profile photo"
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                  <circle cx="12" cy="13" r="4" />
                </svg>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoChange}
                style={{ display: 'none' }}
              />
            </div>
            {avatarDataUrl && (
              <button
                type="button"
                className="secondary-link"
                style={{ fontSize: '12.5px', padding: '4px' }}
                onClick={handleRemovePhoto}
              >
                Remove photo
              </button>
            )}
          </div>

          <div className="profile-card">
            <div className="admin-field">
              <label htmlFor="profile-name-input">Display Name</label>
              <input
                id="profile-name-input"
                type="text"
                className="admin-input"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your name or nickname"
              />
            </div>

            <div className="admin-field">
              <label>Gender</label>
              <div className="gender-grid" role="radiogroup" aria-label="Gender">
                {GENDERS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    role="radio"
                    aria-checked={gender === g}
                    className="pill-opt"
                    onClick={() => setGender(g)}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            <div className="admin-fields">
              <div className="admin-field">
                <label htmlFor="profile-height">Height (cm)</label>
                <input
                  id="profile-height"
                  type="number"
                  inputMode="numeric"
                  placeholder="e.g. 175"
                  className="admin-input"
                  value={heightInput}
                  onChange={(e) => setHeightInput(e.target.value)}
                />
              </div>

              <div className="admin-field">
                <label htmlFor="profile-weight">Weight (kg)</label>
                <input
                  id="profile-weight"
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  placeholder="e.g. 80"
                  className="admin-input"
                  value={weightInput}
                  onChange={(e) => setWeightInput(e.target.value)}
                />
              </div>
            </div>

            {savedMsg && <div className="auth-info">{savedMsg}</div>}
            {errorMsg && <div className="auth-error">{errorMsg}</div>}

            <button
              type="button"
              className="cta"
              disabled={saving}
              onClick={handleSaveEditProfile}
            >
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </div>
      )}

      {/* SUB-VIEW: NOTIFICATIONS */}
      {view === 'notifications' && (
        <div className="blueprint-stack">
          <div className="profile-card">
            <div className="section-mini-title" style={{ marginBottom: 0 }}>
              Daily Check-In Reminder
            </div>
            <p className="card-head-meta">
              Pick the best time for your daily check-in (e.g. before your
              high-risk window).
            </p>

            <div className="reminder-presets" role="group" aria-label="Quick reminder times">
              {REMINDER_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  className={`reminder-preset-btn${reminderTime === preset.value ? ' active' : ''}`}
                  onClick={() => {
                    setReminderTime(preset.value);
                    setSavedMsg(null);
                  }}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="admin-field" style={{ minWidth: 0 }}>
              <label htmlFor="profile-reminder">
                Custom time ({formatReminderDisplay(reminderTime)})
              </label>
              <input
                id="profile-reminder"
                type="time"
                className="reminder-time-input"
                value={reminderTime}
                onChange={(e) => {
                  setReminderTime(e.target.value);
                  setSavedMsg(null);
                }}
              />
            </div>

            {savedMsg && <div className="auth-info">{savedMsg}</div>}

            <button
              type="button"
              className="cta"
              disabled={saving}
              onClick={handleSaveNotifications}
            >
              {saving ? 'Saving...' : 'Save Reminder'}
            </button>
          </div>

          <div className="profile-card reminder-alert-card">
            <div className="section-mini-title" style={{ marginBottom: 0 }}>
              Schedule Real iPhone Alert
            </div>
            <p className="card-head-meta" style={{ margin: 0 }}>
              Websites cannot send background alarms while Safari is closed. Tap
              below to add a daily repeating{' '}
              <strong>{formatReminderDisplay(reminderTime)}</strong> alert to
              your iPhone Calendar (works even when the app is closed).
            </p>
            <button
              type="button"
              className="reminder-alert-btn"
              onClick={async () => {
                await onSaveProfile({ reminderTime });
                triggerDailyCalendarAlert(reminderTime);
                setSavedMsg(
                  `Calendar alert ready for ${formatReminderDisplay(reminderTime)} daily — tap "Add All" in the popup.`
                );
              }}
            >
              📅 Add Daily {formatReminderDisplay(reminderTime)} Phone Alert
            </button>
            <p className="reminder-shortcut-hint">
              Prefer Apple Shortcuts? Set a <b>Time of Day</b> automation for{' '}
              <b>{formatReminderDisplay(reminderTime)}</b> → <b>Show Notification</b>{' '}
              and <b>Open URL</b>.
            </p>
          </div>
        </div>
      )}

      {/* SUB-VIEW: SETTINGS (DARK/LIGHT MODE + DELETE ACCOUNT) */}
      {view === 'settings' && (
        <div className="blueprint-stack">
          <div className="profile-card">
            <div className="section-mini-title" style={{ marginBottom: 0 }}>
              Appearance
            </div>
            <div className="theme-toggle" role="radiogroup" aria-label="Theme mode">
              <button
                type="button"
                role="radio"
                aria-checked={theme === 'light'}
                className={`theme-opt${theme === 'light' ? ' active' : ''}`}
                onClick={() => onChangeTheme('light')}
              >
                Light Mode
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={theme === 'dark'}
                className={`theme-opt${theme === 'dark' ? ' active' : ''}`}
                onClick={() => onChangeTheme('dark')}
              >
                Dark Mode
              </button>
            </div>
          </div>

          <div className="profile-card">
            <div className="section-mini-title" style={{ marginBottom: 0 }}>
              Sound &amp; Timer Chimes
            </div>
            <div className="theme-toggle" role="radiogroup" aria-label="Sound chimes">
              <button
                type="button"
                role="radio"
                aria-checked={!soundMuted}
                className={`theme-opt${!soundMuted ? ' active' : ''}`}
                onClick={() => {
                  setSoundMuted(false);
                  setSoundMutedState(false);
                }}
              >
                Bell On
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={soundMuted}
                className={`theme-opt${soundMuted ? ' active' : ''}`}
                onClick={() => {
                  setSoundMuted(true);
                  setSoundMutedState(true);
                }}
              >
                Muted
              </button>
            </div>
          </div>

          <div className="profile-card">
            <div className="card-head-row">
              <div className="section-mini-title" style={{ marginBottom: 0 }}>
                App Privacy Lock (4-Digit PIN)
              </div>
              {privacyPin && (
                <span className="workout-progress-badge">Active</span>
              )}
            </div>
            <p className="card-head-meta" style={{ margin: 0 }}>
              Require a 4-digit PIN before opening your notes and recovery progress on this device.
            </p>

            {privacyPin ? (
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="icon-pill-btn"
                  onClick={onLockNow}
                >
                  Lock App Now
                </button>
                <button
                  type="button"
                  className="admin-danger-btn"
                  onClick={() => {
                    savePrivacyPin(null);
                    setPrivacyPinState(null);
                    setSettingsMsg('Privacy PIN removed.');
                  }}
                >
                  Remove PIN
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  placeholder="Enter 4 digits"
                  value={pinDraft}
                  onChange={(e) => {
                    setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 4));
                    setSettingsMsg(null);
                  }}
                  className="note-input"
                  style={{ maxWidth: '140px', textAlign: 'center', letterSpacing: '0.25em' }}
                  aria-label="New 4-digit privacy PIN"
                />
                <button
                  type="button"
                  className="cta"
                  style={{ flex: 1 }}
                  disabled={pinDraft.length !== 4}
                  onClick={() => {
                    savePrivacyPin(pinDraft);
                    setPrivacyPinState(pinDraft);
                    setPinDraft('');
                    setSettingsMsg('Privacy PIN enabled!');
                  }}
                >
                  Enable PIN
                </button>
              </div>
            )}

            {settingsMsg && <div className="auth-info">{settingsMsg}</div>}
          </div>

          <div className="profile-card">
            <div className="section-mini-title" style={{ marginBottom: 0 }}>
              Account &amp; Data
            </div>
            <div className="blueprint-item">
              <span className="blueprint-item-label">Signed In Email</span>
              <span className="blueprint-item-value">
                {userEmail ?? 'Local device mode'}
              </span>
            </div>

            <button
              type="button"
              className="outline-wide-btn"
              onClick={() => {
                const payload = {
                  exportedAt: new Date().toISOString(),
                  profile: { ...data, avatarDataUrl: undefined },
                  mission,
                };
                const blob = new Blob([JSON.stringify(payload, null, 2)], {
                  type: 'application/json',
                });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `clearpath-backup-${getTodayKey()}.json`;
                a.click();
                URL.revokeObjectURL(url);
                setSettingsMsg('Backup downloaded.');
              }}
            >
              Export Notes &amp; Progress (.json)
            </button>

            {errorMsg && <div className="auth-error">{errorMsg}</div>}

            {userEmail &&
              (!confirmDelete ? (
                <button
                  type="button"
                  className="admin-danger-btn"
                  onClick={() => setConfirmDelete(true)}
                >
                  Delete Account &amp; Data
                </button>
              ) : (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    padding: '12px',
                    borderRadius: '14px',
                    border: '1px solid #e3b5b5',
                  }}
                >
                  <p style={{ fontSize: '13px', color: '#9c2b2b', lineHeight: 1.4 }}>
                    Permanently deletes your email, profile, and all progress. This cannot
                    be undone.
                  </p>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <button
                      type="button"
                      className="outline-wide-btn"
                      disabled={busyAuth}
                      onClick={() => setConfirmDelete(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="admin-danger-btn"
                      disabled={busyAuth}
                      onClick={handleDelete}
                    >
                      {busyAuth ? 'Deleting...' : 'Confirm Delete'}
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* SUB-VIEW: HELP & SUPPORT */}
      {view === 'support' && (
        <div className="blueprint-stack">
          <div className="profile-card">
            <div className="section-mini-title" style={{ marginBottom: 0 }}>
              Need Immediate Help?
            </div>
            <p className="card-head-meta">
              If you feel an urge right now, pause for 60 seconds and interrupt the loop.
            </p>
            <button
              type="button"
              className="cta-urge"
              onClick={() => setUrgeOpen(true)}
            >
              Open 60-Second Urge Reset
            </button>
          </div>

          <div className="profile-card">
            <div className="section-mini-title" style={{ marginBottom: 0 }}>
              Privacy &amp; Data Promise
            </div>
            <p className="card-head-meta" style={{ lineHeight: 1.5 }}>
              Your recovery answers, daily check-ins, and mood logs stay strictly private
              to your account. Nothing is ever posted publicly or shared with third parties.
            </p>
          </div>
        </div>
      )}

      {calendarOpen && (
        <Calendar90Modal
          startKey={stats.startKey}
          todayKey={stats.todayKey}
          entryMap={stats.entryMap}
          skippedDates={mission.skippedDates}
          onLogDate={onLogDate}
          onSkipDate={onSkipDate}
          onClose={() => setCalendarOpen(false)}
        />
      )}

      {urgeOpen && <UrgeHelpModal data={data} onClose={() => setUrgeOpen(false)} />}
    </section>
  );
}
