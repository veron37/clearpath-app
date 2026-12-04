import { useCallback, useEffect, useState } from 'react';
import { isSupabaseConfigured } from '../lib/supabase';
import type {
  DayEntry,
  GoalOption,
  MissionState,
  OnboardingData,
} from '../types/onboarding';
import {
  adminUpdateUserTarget,
  fetchAllUsersForAdmin,
  type AdminUserSummary,
  type UserRole,
} from '../utils/cloudSync';
import { addDaysToKey, computeMissionStats, getTodayKey } from '../utils/mission';

interface AdminDashboardScreenProps {
  data: OnboardingData;
  mission: MissionState;
  userEmail: string | null;
  userRole: UserRole;
  onUpdateData: (patch: Partial<OnboardingData>) => void;
  onUpdateMission: (next: MissionState) => void;
  onResetAll: () => void;
  onOpenAuth: () => void;
  onOpenUserApp: () => void;
}

const GOALS: GoalOption[] = [
  'Quit porn completely',
  'Stop masturbation / lust habits',
  'Cut back & build self-control',
  'Just exploring',
];

function buildSequentialCleanEntries(
  daysCount: number,
  includeToday: boolean
): { entries: DayEntry[]; startedAt: string } {
  const today = getTodayKey();
  const offsetStart = includeToday ? -(daysCount - 1) : -daysCount;
  const entries: DayEntry[] = [];
  for (let i = 0; i < daysCount; i++) {
    entries.push({
      date: addDaysToKey(today, offsetStart + i),
      status: 'clean',
    });
  }
  return {
    entries,
    startedAt: addDaysToKey(today, offsetStart),
  };
}

export function AdminDashboardScreen({
  data,
  mission,
  userEmail,
  userRole,
  onUpdateData,
  onUpdateMission,
  onResetAll,
  onOpenAuth,
  onOpenUserApp,
}: AdminDashboardScreenProps) {
  const stats = computeMissionStats(mission);

  const [cloudUsers, setCloudUsers] = useState<AdminUserSummary[]>([]);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editingUserTarget, setEditingUserTarget] = useState('');

  const [targetInput, setTargetInput] = useState(String(mission.initialTarget));
  const [ageInput, setAgeInput] = useState(String(data.age ?? 22));
  const [yearsInput, setYearsInput] = useState(String(data.habitYears ?? 4));
  const [weeklyInput, setWeeklyInput] = useState(String(data.weeklyAvg ?? 4));
  const [goalInput, setGoalInput] = useState<GoalOption>(
    data.goal ?? 'Quit porn completely'
  );
  const [toast, setToast] = useState<string | null>(null);

  const loadCloudUsers = useCallback(async () => {
    if (!isSupabaseConfigured || userRole !== 'admin') return;
    setCloudLoading(true);
    setCloudError(null);
    const res = await fetchAllUsersForAdmin();
    setCloudLoading(false);
    if (res.error) {
      setCloudError(res.error);
    } else {
      setCloudUsers(res.users);
    }
  }, [userRole]);

  useEffect(() => {
    loadCloudUsers();
  }, [loadCloudUsers]);

  useEffect(() => {
    setTargetInput(String(mission.initialTarget));
  }, [mission.initialTarget]);

  const notify = (msg: string) => setToast(msg);

  const applyPresetCleanDays = (
    daysCount: number,
    includeToday: boolean,
    label: string
  ) => {
    const { entries, startedAt } = buildSequentialCleanEntries(
      daysCount,
      includeToday
    );
    onUpdateMission({
      ...mission,
      started: true,
      startedAt,
      entries,
    });
    notify(label);
  };

  const apply7CleanPlusDay8Slip = () => {
    const today = getTodayKey();
    const { entries, startedAt } = buildSequentialCleanEntries(7, false);
    entries.push({ date: today, status: 'slip' });
    onUpdateMission({
      ...mission,
      started: true,
      startedAt,
      entries,
    });
    notify('Simulated 7 clean days + Day 8 slip (kept 1 weekly gift, streak = 0).');
  };

  const advanceOneDay = () => {
    const shiftedEntries = mission.entries.map((entry) => ({
      ...entry,
      date: addDaysToKey(entry.date, -1),
    }));
    const nextStartedAt = mission.startedAt
      ? addDaysToKey(mission.startedAt, -1)
      : addDaysToKey(getTodayKey(), -1);

    onUpdateMission({
      ...mission,
      started: true,
      startedAt: nextStartedAt,
      entries: shiftedEntries,
    });
    notify('Moved timeline forward +1 day! Today is now open for your next check-in.');
  };

  const handleSaveProfile = () => {
    const nextTarget = Math.max(10, parseInt(targetInput, 10) || mission.initialTarget);
    const nextAge = Math.min(85, Math.max(13, parseInt(ageInput, 10) || 22));
    const nextYears = Math.max(0.5, parseFloat(yearsInput) || 1);
    const nextWeekly = Math.max(0.5, parseFloat(weeklyInput) || 1);

    onUpdateData({
      goal: goalInput,
      age: nextAge,
      habitYears: nextYears,
      weeklyAvg: nextWeekly,
    });
    onUpdateMission({
      ...mission,
      started: true,
      startedAt: mission.startedAt ?? getTodayKey(),
      initialTarget: nextTarget,
    });
    notify('Updated mission target & user profile.');
  };

  const toggleEntryStatus = (date: string) => {
    const nextEntries: DayEntry[] = mission.entries.map((entry) =>
      entry.date === date
        ? { ...entry, status: entry.status === 'clean' ? 'slip' : 'clean' }
        : entry
    );
    onUpdateMission({ ...mission, entries: nextEntries });
    notify(`Toggled ${date} status.`);
  };

  const removeEntry = (date: string) => {
    onUpdateMission({
      ...mission,
      entries: mission.entries.filter((e) => e.date !== date),
    });
    notify(`Removed entry ${date}.`);
  };

  return (
    <section className="screen" aria-label="Admin & Test Dashboard">
      <header className="dash-header">
        <div className="dash-brand">
          <span className="dash-badge">Admin &amp; Reward Simulator</span>
        </div>
        <div className="dash-header-actions">
          <button
            type="button"
            className="icon-pill-btn"
            onClick={onOpenUserApp}
          >
            Open User App &rarr;
          </button>
        </div>
      </header>

      <div className="admin-summary-strip" style={{ marginBottom: '16px' }}>
        <div className="admin-stat">
          <div className="admin-stat-val">{stats.remaining.toLocaleString()}</div>
          <div className="admin-stat-lbl">Remaining</div>
        </div>
        <div className="admin-stat">
          <div className="admin-stat-val">{stats.cleanCount}</div>
          <div className="admin-stat-lbl">Clean days</div>
        </div>
        <div className="admin-stat">
          <div className="admin-stat-val">{stats.currentStreak}d</div>
          <div className="admin-stat-lbl">Current streak</div>
        </div>
        <div className="admin-stat">
          <div className="admin-stat-val">
            {stats.weeklyGiftsEarned} (&minus;{stats.weeklyBonusCleared.toLocaleString()})
          </div>
          <div className="admin-stat-lbl">Weekly gifts</div>
        </div>
      </div>

      {toast && (
        <div className="clean-feedback" style={{ marginBottom: '14px' }} role="status">
          {toast}
        </div>
      )}

      {/* Real Cloud Users Section (Supabase) */}
      {isSupabaseConfigured && (
        <div className="admin-card" style={{ marginBottom: '16px' }}>
          <div className="card-head-row">
            <div>
              <h2 className="card-head-title">Registered Cloud Users (Supabase)</h2>
              <p className="card-head-meta">
                {userRole === 'admin'
                  ? `Signed in as Admin (${userEmail})`
                  : userEmail
                    ? `Signed in as ${userEmail} (role: user)`
                    : 'Not signed in yet'}
              </p>
            </div>
            {userRole === 'admin' ? (
              <button
                type="button"
                className="icon-pill-btn"
                onClick={loadCloudUsers}
                disabled={cloudLoading}
              >
                {cloudLoading ? 'Refreshing...' : 'Refresh'}
              </button>
            ) : (
              <button type="button" className="icon-pill-btn" onClick={onOpenAuth}>
                {userEmail ? 'Switch Account' : 'Admin Log In'}
              </button>
            )}
          </div>

          {userRole !== 'admin' ? (
            <div className="auth-info">
              To manage all signed-up users here, log in with your email and run this
              once in Supabase SQL Editor:{' '}
              <code>
                update public.profiles set role = &apos;admin&apos; where email =
                &apos;{userEmail ?? 'your@email.com'}&apos;;
              </code>
            </div>
          ) : cloudError ? (
            <div className="auth-error">{cloudError}</div>
          ) : cloudUsers.length === 0 ? (
            <p className="card-head-meta">No registered users yet.</p>
          ) : (
            <div className="admin-log-list" style={{ maxHeight: '260px' }}>
              {cloudUsers.map((u) => (
                <div key={u.id} className="admin-log-row" style={{ flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontWeight: 600 }}>
                      {u.email}{' '}
                      {u.role === 'admin' && (
                        <span className="admin-chip clean">admin</span>
                      )}
                    </div>
                    <div className="card-head-meta" style={{ fontSize: '12px' }}>
                      {u.goal ?? 'Onboarding'} &bull; Clean: {u.cleanCount}d &bull; Streak:{' '}
                      {u.currentStreak}d &bull; Remaining: {u.remaining.toLocaleString()}
                      {u.lastLogDate ? ` • Last: ${u.lastLogDate}` : ''}
                    </div>
                  </div>

                  {editingUserId === u.id ? (
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                      <input
                        type="number"
                        className="admin-input"
                        style={{ width: '90px', minHeight: '32px', padding: '4px 8px' }}
                        value={editingUserTarget}
                        onChange={(e) => setEditingUserTarget(e.target.value)}
                      />
                      <button
                        type="button"
                        className="icon-pill-btn"
                        onClick={async () => {
                          const nextVal = Math.max(
                            10,
                            parseInt(editingUserTarget, 10) || u.initialTarget
                          );
                          const res = await adminUpdateUserTarget(u.id, nextVal);
                          if (res.error) {
                            setCloudError(res.error);
                          } else {
                            setEditingUserId(null);
                            notify(`Updated ${u.email} target to ${nextVal}.`);
                            loadCloudUsers();
                          }
                        }}
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="icon-pill-btn"
                      onClick={() => {
                        setEditingUserId(u.id);
                        setEditingUserTarget(String(u.initialTarget));
                      }}
                    >
                      Edit Target ({u.initialTarget})
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="admin-grid">
        {/* Reward & Streak Simulator */}
        <div className="admin-card">
          <div>
            <h2 className="card-head-title">1-Click Reward Simulator</h2>
            <p className="card-head-meta">
              Jump to any day, then click &ldquo;Open User App&rdquo; to inspect.
            </p>
          </div>

          <div className="admin-preset-grid">
            <button
              type="button"
              className="admin-preset-btn"
              onClick={() =>
                applyPresetCleanDays(
                  6,
                  false,
                  'Set 6 past clean days! Open User App and tap Complete Today to test Day 7 gift.'
                )
              }
            >
              <strong>Set 6 Clean Days (Ready for Day 7)</strong>
              <span className="admin-preset-sub">
                Leaves today open so you can tap Complete Today &amp; watch the −{stats.weeklyGiftAmount} gift unlock live
              </span>
            </button>

            <button
              type="button"
              className="admin-preset-btn"
              onClick={() =>
                applyPresetCleanDays(
                  7,
                  true,
                  'Simulated 7 clean days including today! 1 weekly gift unlocked.'
                )
              }
            >
              <strong>Simulate Complete 7-Day Streak</strong>
              <span className="admin-preset-sub">
                Shows 7/7 weekly gift unlocked (−{stats.weeklyGiftAmount} bonus applied)
              </span>
            </button>

            <button
              type="button"
              className="admin-preset-btn"
              onClick={advanceOneDay}
            >
              <strong>Advance +1 Day (Simulate Tomorrow)</strong>
              <span className="admin-preset-sub">
                Shifts your history back 1 day so Day 7 becomes Day 8 (or Day 8 &rarr; Day 9)
              </span>
            </button>

            <button
              type="button"
              className="admin-preset-btn"
              onClick={() =>
                applyPresetCleanDays(
                  7,
                  false,
                  'Set 7 past clean days! Open User App to test Day 8 (clean or slip).'
                )
              }
            >
              <strong>Set 7 Clean Days (Ready for Day 8)</strong>
              <span className="admin-preset-sub">
                Week 1 gift (−{stats.weeklyGiftAmount}) already earned, with Day 8 open for today
              </span>
            </button>

            <button
              type="button"
              className="admin-preset-btn"
              onClick={apply7CleanPlusDay8Slip}
            >
              <strong>Simulate 7 Clean + Day 8 Slip</strong>
              <span className="admin-preset-sub">
                Verifies Option 1: keeps the −{stats.weeklyGiftAmount} gift while streak resets to 0
              </span>
            </button>

            <button
              type="button"
              className="admin-preset-btn"
              onClick={() =>
                applyPresetCleanDays(
                  89,
                  false,
                  'Set 89 past clean days! Tap Complete Today in User App to trigger Day 90 Mastery.'
                )
              }
            >
              <strong>Set 89 Clean Days (Ready for Day 90)</strong>
              <span className="admin-preset-sub">
                Test the 90-Day Mastery clear on your next check-in
              </span>
            </button>
          </div>
        </div>

        {/* User Profile & Target Editor */}
        <div className="admin-card">
          <div>
            <h2 className="card-head-title">Edit User &amp; Mission</h2>
            <p className="card-head-meta">
              Edits your local browser profile (ready to connect to a database later).
            </p>
          </div>

          <div className="admin-fields">
            <div className="admin-field full">
              <label htmlFor="admin-goal">Goal</label>
              <select
                id="admin-goal"
                className="admin-select"
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value as GoalOption)}
              >
                {GOALS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div className="admin-field">
              <label htmlFor="admin-target">Initial Target</label>
              <input
                id="admin-target"
                type="number"
                className="admin-input"
                value={targetInput}
                onChange={(e) => setTargetInput(e.target.value)}
              />
            </div>

            <div className="admin-field">
              <label htmlFor="admin-age">Age</label>
              <input
                id="admin-age"
                type="number"
                className="admin-input"
                value={ageInput}
                onChange={(e) => setAgeInput(e.target.value)}
              />
            </div>

            <div className="admin-field">
              <label htmlFor="admin-years">Habit Years</label>
              <input
                id="admin-years"
                type="number"
                step="0.5"
                className="admin-input"
                value={yearsInput}
                onChange={(e) => setYearsInput(e.target.value)}
              />
            </div>

            <div className="admin-field">
              <label htmlFor="admin-weekly">Weekly Avg</label>
              <input
                id="admin-weekly"
                type="number"
                step="0.5"
                className="admin-input"
                value={weeklyInput}
                onChange={(e) => setWeeklyInput(e.target.value)}
              />
            </div>
          </div>

          <button type="button" className="cta" onClick={handleSaveProfile}>
            Save Profile Changes
          </button>

          <div>
            <div className="section-mini-title" style={{ marginBottom: '6px' }}>
              Logged Days ({stats.sortedEntries.length})
            </div>
            {stats.sortedEntries.length === 0 ? (
              <p className="card-head-meta">No days logged yet.</p>
            ) : (
              <div className="admin-log-list">
                {[...stats.sortedEntries].reverse().map((entry) => (
                  <div key={entry.date} className="admin-log-row">
                    <span>{entry.date}</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <button
                        type="button"
                        className={`admin-chip ${entry.status}`}
                        style={{ border: 0, cursor: 'pointer' }}
                        onClick={() => toggleEntryStatus(entry.date)}
                        title="Click to toggle clean/slip"
                      >
                        {entry.status}
                      </button>
                      <button
                        type="button"
                        className="secondary-link"
                        style={{ marginTop: 0, padding: '2px 6px', fontSize: '12px' }}
                        onClick={() => removeEntry(entry.date)}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            className="admin-danger-btn"
            onClick={() => {
              onResetAll();
              notify('Cleared all onboarding & mission data.');
            }}
          >
            Reset All User Data
          </button>
        </div>
      </div>
    </section>
  );
}
