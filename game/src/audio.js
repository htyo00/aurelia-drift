// AURELIA DRIFT — sound, synthesized live with WebAudio. No audio files:
// a thrust hum, a scan tick, a discovery chime, a warning beep and a dock
// clunk, all built from oscillators so the game loads nothing over the wire.

export function makeAudio() {
  return {
    ctx: null,
    muted: false,
    thrustNodes: null,
  };
}

// Browsers only let audio start after a user gesture; call this from the
// first key or click.
export function ensureAudio(audio) {
  if (audio.ctx) {
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
    return;
  }
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    audio.ctx = new Ctx();
  } catch {
    audio.ctx = null;
  }
}

function tone(audio, freq, duration, type, gainValue, when) {
  if (!audio.ctx || audio.muted) return;
  const t0 = audio.ctx.currentTime + (when || 0);
  const osc = audio.ctx.createOscillator();
  const gain = audio.ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(gainValue || 0.08, t0 + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain);
  gain.connect(audio.ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.05);
}

// A short two-note chime when a discovery lands.
export function playDiscovery(audio) {
  tone(audio, 523.25, 0.35, 'sine', 0.1, 0);
  tone(audio, 783.99, 0.5, 'sine', 0.1, 0.12);
  tone(audio, 1046.5, 0.6, 'sine', 0.07, 0.24);
}

// The scanner's tick while a scan holds.
export function playScanTick(audio) {
  tone(audio, 880, 0.07, 'square', 0.03, 0);
}

// A low warning beep for fuel, hull and the flare zone.
export function playWarning(audio) {
  tone(audio, 220, 0.18, 'square', 0.05, 0);
  tone(audio, 220, 0.18, 'square', 0.05, 0.22);
}

// A soft clunk when docking or scooping starts.
export function playDock(audio) {
  tone(audio, 130, 0.25, 'triangle', 0.12, 0);
}

// A rising blip when a new site is revealed on the scope.
export function playReveal(audio) {
  tone(audio, 392, 0.2, 'sine', 0.08, 0);
  tone(audio, 587.33, 0.3, 'sine', 0.08, 0.1);
  tone(audio, 880, 0.4, 'sine', 0.07, 0.2);
}

// Thrust hum: a low sawtooth loop that follows the throttle.
export function setThrustHum(audio, on) {
  if (!audio.ctx || audio.muted) {
    if (audio.thrustNodes) {
      try { audio.thrustNodes.osc.stop(); } catch { /* already stopped */ }
      audio.thrustNodes = null;
    }
    return;
  }
  if (on && !audio.thrustNodes) {
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    const filter = audio.ctx.createBiquadFilter();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(52, audio.ctx.currentTime);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(220, audio.ctx.currentTime);
    gain.gain.setValueAtTime(0.035, audio.ctx.currentTime);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(audio.ctx.destination);
    osc.start();
    audio.thrustNodes = { osc, gain };
  } else if (!on && audio.thrustNodes) {
    try { audio.thrustNodes.osc.stop(); } catch { /* already stopped */ }
    audio.thrustNodes = null;
  }
}

export function setMuted(audio, muted) {
  audio.muted = muted;
  if (muted) setThrustHum(audio, false);
}
