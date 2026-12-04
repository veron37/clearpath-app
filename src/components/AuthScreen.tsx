import { useEffect, useState, type FormEvent } from 'react';
import {
  clearPasswordRecoveryFlag,
  isSupabaseConfigured,
  supabase,
} from '../lib/supabase';
import type { OnboardingData } from '../types/onboarding';

export type AuthMode = 'signup' | 'login' | 'forgot' | 'recovery';

interface AuthScreenProps {
  initialMode: AuthMode;
  onboardingData: OnboardingData;
  showBack?: boolean;
  canContinueOffline?: boolean;
  onBack: () => void;
  onAuthenticated: (
    userId: string,
    email: string,
    isNewSignup: boolean,
    metadataOnboarding?: OnboardingData
  ) => Promise<void>;
  onContinueOffline?: () => void;
}

export function AuthScreen({
  initialMode,
  onboardingData,
  showBack = true,
  canContinueOffline = false,
  onBack,
  onAuthenticated,
  onContinueOffline,
}: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (!isSupabaseConfigured || !supabase) {
      setError(
        'Cloud sync is not connected yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local.'
      );
      return;
    }

    if (mode === 'forgot') {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !cleanEmail.includes('@')) {
        setError('Please enter your account email address.');
        return;
      }
      setLoading(true);
      try {
        const { error: resetErr } = await supabase.auth.resetPasswordForEmail(
          cleanEmail,
          { redirectTo: window.location.origin }
        );
        if (resetErr) {
          setError(resetErr.message);
          return;
        }
        setInfo(
          'Password reset link sent! Open the link in your email to set a new password.'
        );
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === 'recovery') {
      if (password.length < 6) {
        setError('New password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      setLoading(true);
      try {
        const { data, error: updateErr } = await supabase.auth.updateUser({
          password,
        });
        if (updateErr) {
          setError(updateErr.message);
          return;
        }
        if (data.user) {
          clearPasswordRecoveryFlag();
          window.history.replaceState(null, '', window.location.pathname || '/');
          await onAuthenticated(
            data.user.id,
            data.user.email ?? email.trim().toLowerCase(),
            false,
            data.user.user_metadata?.onboarding as OnboardingData | undefined
          );
        }
      } finally {
        setLoading(false);
      }
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signup') {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: {
              onboarding: onboardingData,
            },
          },
        });
        if (signUpErr) {
          setError(signUpErr.message);
          return;
        }
        if (data.session && data.user) {
          await onAuthenticated(
            data.user.id,
            cleanEmail,
            true,
            data.user.user_metadata?.onboarding as OnboardingData | undefined
          );
        } else {
          setInfo(
            'Account created! Click the confirmation link in your email—your answers are saved and will open straight to your mission.'
          );
        }
      } else {
        const { data, error: signInErr } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (signInErr) {
          setError(signInErr.message);
          return;
        }
        if (data.user) {
          await onAuthenticated(
            data.user.id,
            data.user.email ?? cleanEmail,
            false,
            data.user.user_metadata?.onboarding as OnboardingData | undefined
          );
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const title =
    mode === 'forgot'
      ? 'Reset your password'
      : mode === 'recovery'
        ? 'Choose a new password'
        : mode === 'signup'
          ? 'Create your private account'
          : 'Log in to your mission';

  const subtitle =
    mode === 'forgot'
      ? 'Enter your email and we will send you a password reset link.'
      : mode === 'recovery'
        ? 'Enter a new password (at least 6 characters) to get back in.'
        : mode === 'signup'
          ? 'Sync your mission and daily progress across phone and PC.'
          : 'Pick up right where you left off on any device.';

  return (
    <section className="screen" aria-label="Account Sign In">
      <div className="step-top step-top-spaced">
        {showBack ? (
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
        ) : (
          <div className="dash-brand">
            <span className="desktop-brand-icon" aria-hidden="true">
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#184e43"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="M3 18h18M6 18a6 6 0 0 1 12 0M12 5v3M4.9 8.9l1.8 1.8M19.1 8.9l-1.8 1.8" />
              </svg>
            </span>
            <span className="desktop-brand-name" style={{ fontSize: '17px' }}>
              ClearPath
            </span>
          </div>
        )}
        <span className="step-label">
          {mode === 'forgot'
            ? 'Password Reset'
            : mode === 'recovery'
              ? 'New Password'
              : mode === 'signup'
                ? 'Create Account'
                : 'Welcome Back'}
        </span>
      </div>

      <h2 className="q-title">{title}</h2>
      <p className="q-sub">{subtitle}</p>

      {(mode === 'signup' || mode === 'login') && (
        <div className="auth-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            className={`auth-tab${mode === 'signup' ? ' active' : ''}`}
            onClick={() => {
              setMode('signup');
              setError(null);
              setInfo(null);
            }}
          >
            Create Account
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={`auth-tab${mode === 'login' ? ' active' : ''}`}
            onClick={() => {
              setMode('login');
              setError(null);
              setInfo(null);
            }}
          >
            Log In
          </button>
        </div>
      )}

      <form className="auth-form" onSubmit={handleSubmit}>
        {mode !== 'recovery' && (
          <div className="auth-field">
            <label htmlFor="auth-email">Email address</label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              className="auth-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
        )}

        {mode !== 'forgot' && (
          <div className="auth-field">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
              }}
            >
              <label htmlFor="auth-password">
                {mode === 'recovery' ? 'New password' : 'Password'}
              </label>
              {mode === 'login' && (
                <button
                  type="button"
                  className="secondary-link"
                  style={{ padding: 0, marginTop: 0, fontSize: '12.5px' }}
                  onClick={() => {
                    setMode('forgot');
                    setError(null);
                    setInfo(null);
                  }}
                >
                  Forgot password?
                </button>
              )}
            </div>
            <div className="password-wrap">
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                placeholder="Minimum 6 characters"
                className="auth-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                className="password-eye-btn"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                title={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? (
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
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </svg>
                ) : (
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
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        )}

        {mode === 'recovery' && (
          <div className="auth-field">
            <label htmlFor="auth-confirm-password">Confirm new password</label>
            <div className="password-wrap">
              <input
                id="auth-confirm-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Re-enter your new password"
                className="auth-input"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
              <button
                type="button"
                className="password-eye-btn"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                title={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? (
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
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </svg>
                ) : (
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
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}

        {info && (
          <div className="auth-info" role="status">
            {info}
          </div>
        )}

        <div className="footer-area" style={{ marginTop: 'auto' }}>
          <p className="note">Your email stays private and is never shared.</p>
          <button type="submit" className="cta" disabled={loading}>
            {loading
              ? 'Please wait...'
              : mode === 'forgot'
                ? 'Send Reset Link →'
                : mode === 'recovery'
                  ? 'Update Password →'
                  : mode === 'signup'
                    ? showBack
                      ? 'Save & Start Mission →'
                      : 'Create Account →'
                    : 'Log In →'}
          </button>

          {mode === 'forgot' && (
            <button
              type="button"
              className="secondary-link"
              onClick={() => {
                setMode('login');
                setError(null);
                setInfo(null);
              }}
              style={{ width: '100%', textAlign: 'center', marginTop: '8px' }}
            >
              &larr; Back to Log In
            </button>
          )}

          {(mode === 'login' || mode === 'signup') &&
            canContinueOffline &&
            onContinueOffline && (
              <button
                type="button"
                className="secondary-link"
                onClick={onContinueOffline}
                style={{ width: '100%', textAlign: 'center', marginTop: '8px' }}
              >
                Continue without account (device only)
              </button>
            )}
        </div>
      </form>
    </section>
  );
}
