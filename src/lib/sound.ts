/* Thryve Signature Notification Sound (Scissors Snip + Subtle Chime)
 * Uses Web Audio API so no external copyrighted audio file is needed.
 * Respects user preference stored in localStorage and browser autoplay rules.
 */

const SOUND_PREF_KEY = "thryve_sound_enabled";

export function isNotificationSoundEnabled(): boolean {
  try {
    return localStorage.getItem(SOUND_PREF_KEY) !== "false";
  } catch {
    return true;
  }
}

export function setNotificationSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_PREF_KEY, enabled ? "true" : "false");
  } catch {
    /* ignore storage errors */
  }
}

export function playThryveNotificationSound(force = false): void {
  if (!force && !isNotificationSoundEnabled()) return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // 1. Crisp metallic scissors snip (short high-pass filtered noise burst)
    const bufferSize = Math.floor(ctx.sampleRate * 0.065);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      const env = Math.pow(1 - i / bufferSize, 2.2);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const highpass = ctx.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.setValueAtTime(3200, now);
    const snipGain = ctx.createGain();
    snipGain.gain.setValueAtTime(0.22, now);
    snipGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    noise.connect(highpass);
    highpass.connect(snipGain);
    snipGain.connect(ctx.destination);
    noise.start(now);

    // 2. Subtle warm chime right after the snip
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.22);
    const chimeGain = ctx.createGain();
    chimeGain.gain.setValueAtTime(0.001, now + 0.075);
    chimeGain.gain.linearRampToValueAtTime(0.11, now + 0.095);
    chimeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(chimeGain);
    chimeGain.connect(ctx.destination);
    osc.start(now + 0.075);
    osc.stop(now + 0.44);

    window.setTimeout(() => {
      void ctx.close();
    }, 600);
  } catch {
    /* ignore autoplay / audio errors */
  }
}
