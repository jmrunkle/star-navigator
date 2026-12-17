let audioCtx = null;

function getCtx() {
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) audioCtx = new AudioContext();
  }
  return audioCtx;
}

function playTone(freq, duration = 0.14, type = 'sine', delay = 0) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playCorrect(muted) {
  if (muted) return;
  playTone(523.25, 0.12, 'triangle', 0);
  playTone(659.25, 0.16, 'triangle', 0.09);
}

export function playWrong(muted) {
  if (muted) return;
  playTone(220, 0.18, 'sine', 0);
  playTone(185, 0.22, 'sine', 0.12);
}

export function playLevelUp(muted) {
  if (muted) return;
  playTone(523.25, 0.14, 'triangle', 0);
  playTone(659.25, 0.14, 'triangle', 0.1);
  playTone(783.99, 0.16, 'triangle', 0.2);
  playTone(1046.5, 0.28, 'triangle', 0.32);
}