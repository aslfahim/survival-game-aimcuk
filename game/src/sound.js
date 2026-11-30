// Duneheart — sound. One clear job: tiny synthesized blips through the
// Web Audio API. No audio files, no network: every sound is an oscillator
// shaped in code, and silence is the default until the player interacts.

let audio = null;

function context() {
  if (audio) return audio;
  try {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    audio = new Ctor();
  } catch (e) {
    audio = null;
  }
  return audio;
}

// Unlock audio on the first user gesture; browsers block it before that.
export function unlockSound() {
  const ctx = context();
  if (ctx && ctx.state === 'suspended') ctx.resume();
}

function blip(freq, dur, type, gain, slideTo) {
  const ctx = context();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    amp.gain.setValueAtTime(gain, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  } catch (e) {
    // Sound is garnish; a failure here must never break the game.
  }
}

export function playSound(name) {
  switch (name) {
    case 'gather': blip(520, 0.12, 'sine', 0.12, 760); break;
    case 'hit': blip(190, 0.08, 'square', 0.06, 140); break;
    case 'eat': blip(340, 0.14, 'sine', 0.10, 520); break;
    case 'drink': blip(300, 0.2, 'sine', 0.10, 180); break;
    case 'swat': blip(220, 0.1, 'sawtooth', 0.08, 90); break;
    case 'craft': blip(440, 0.16, 'triangle', 0.12, 660); break;
    case 'hurt': blip(160, 0.25, 'sawtooth', 0.12, 70); break;
    case 'storm': blip(90, 0.5, 'sawtooth', 0.05, 60); break;
    case 'dawn': blip(392, 0.3, 'sine', 0.08, 587); break;
    default: break;
  }
}
