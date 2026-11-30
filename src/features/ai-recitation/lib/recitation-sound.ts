/**
 * Web Audio API synthesizer for instant, offline sound effects in AI Recitation.
 * No external audio files or network dependencies required.
 */

let audioCtx: AudioContext | null = null;
let lastErrorSoundTime = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioContextClass) {
        audioCtx = new AudioContextClass();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch (e) {
    console.warn('AudioContext not available:', e);
    return null;
  }
}

/**
 * Plays a clear, soft error buzz/chime when a recitation mistake is detected.
 * Debounced to prevent overlapping blasts of noise.
 */
export function playRecitationErrorSound(): void {
  const now = Date.now();
  if (now - lastErrorSoundTime < 800) {
    return; // Debounce 800ms
  }
  lastErrorSoundTime = now;

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const startTime = ctx.currentTime;

    // Dual-tone low frequency buzzer: 240Hz -> 180Hz
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, startTime);
    osc.frequency.exponentialRampToValueAtTime(160, startTime + 0.28);

    // Low-pass filter to soften the harshness of the sawtooth wave
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(800, startTime);
    filter.frequency.exponentialRampToValueAtTime(300, startTime + 0.28);

    // Smooth envelope (attack, sustain, decay)
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(0.18, startTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.3);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + 0.3);
  } catch (err) {
    console.warn('Could not play error sound:', err);
  }
}

/**
 * Plays a pleasant, uplifting soft chime when an ayah is completed or corrected.
 */
export function playRecitationSuccessChime(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const startTime = ctx.currentTime;

    // Tone 1: C5 (523.25 Hz)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(523.25, startTime);
    gain1.gain.setValueAtTime(0.001, startTime);
    gain1.gain.linearRampToValueAtTime(0.12, startTime + 0.03);
    gain1.gain.exponentialRampToValueAtTime(0.001, startTime + 0.35);

    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(startTime);
    osc1.stop(startTime + 0.35);

    // Tone 2: E5 (659.25 Hz) slightly delayed
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(659.25, startTime + 0.1);
    gain2.gain.setValueAtTime(0.001, startTime + 0.1);
    gain2.gain.linearRampToValueAtTime(0.15, startTime + 0.14);
    gain2.gain.exponentialRampToValueAtTime(0.001, startTime + 0.5);

    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(startTime + 0.1);
    osc2.stop(startTime + 0.5);
  } catch (err) {
    console.warn('Could not play success chime:', err);
  }
}

/**
 * Plays a subtle ding when the student clicks "أظهر الآية" (Reveal Ayah).
 */
export function playRecitationHintSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const startTime = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, startTime); // A4
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(0.1, startTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.25);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + 0.25);
  } catch (err) {
    console.warn('Could not play hint sound:', err);
  }
}
