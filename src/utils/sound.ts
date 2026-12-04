const SOUND_MUTED_KEY = 'clearpath_sound_muted_v1';

export function isSoundMuted(): boolean {
  try {
    return window.localStorage.getItem(SOUND_MUTED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean): void {
  try {
    window.localStorage.setItem(SOUND_MUTED_KEY, muted ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

function playToneSequence(freqs: number[], durationMs = 130) {
  if (isSoundMuted()) return;

  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(freqs.length > 1 ? [60, 40, 80] : 50);
    }
  } catch {
    // Ignore unsupported vibration
  }

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const start = ctx.currentTime;
    const step = durationMs / 1000;

    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start + idx * step);

      gain.gain.setValueAtTime(0.001, start + idx * step);
      gain.gain.exponentialRampToValueAtTime(0.08, start + idx * step + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + (idx + 1) * step);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start + idx * step);
      osc.stop(start + (idx + 1) * step + 0.02);
    });

    window.setTimeout(() => void ctx.close(), freqs.length * durationMs + 200);
  } catch {
    // Ignore blocked audio context
  }
}

export function playTimerCue(kind: 'work-done' | 'rest-done' | 'finish') {
  if (kind === 'work-done') {
    playToneSequence([523.25, 659.25], 120);
  } else if (kind === 'rest-done') {
    playToneSequence([659.25, 783.99], 120);
  } else {
    playToneSequence([523.25, 659.25, 783.99, 1046.5], 130);
  }
}

export function playCompleteChime() {
  playToneSequence([440, 587.33], 110);
}
