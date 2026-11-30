// Duneheart — the day/night cycle and the desert weather. One clear job:
// tell the game what time it is, how hot or cold it feels, and when a
// sandstorm rolls in. Everything here is a pure function of elapsed time
// plus a seeded storm schedule, so a staged screenshot replays exactly.

import { DAY_LENGTH, DAY_FRACTION } from './config.js';
import { makeRng } from './random.js';

export function createClock(seed) {
  const rng = makeRng(seed ^ 0x5eed);
  // Storms are scheduled up front: each day gets 0–2 storms, each 12–20 s.
  const storms = [];
  for (let day = 0; day < 12; day++) {
    const count = rng() < 0.45 ? 1 : rng() < 0.25 ? 2 : 0;
    for (let i = 0; i < count; i++) {
      const start = day * DAY_LENGTH + 20 + rng() * (DAY_LENGTH - 45);
      storms.push({ start, end: start + 12 + rng() * 8, day: day + 1 });
    }
  }
  return { elapsed: 0, storms };
}

export function advanceClock(clock, dt) {
  clock.elapsed += dt;
}

// 0..1 through the current day, 0 = dawn.
export function dayProgress(clock) {
  return (clock.elapsed % DAY_LENGTH) / DAY_LENGTH;
}

export function dayNumber(clock) {
  return Math.floor(clock.elapsed / DAY_LENGTH) + 1;
}

export function isDay(clock) {
  return dayProgress(clock) < DAY_FRACTION;
}

// 24-hour clock for the HUD: dawn is 06:00, dusk is 06:00 + 24 * 0.6.
export function clockHour(clock) {
  return 6 + dayProgress(clock) * 24;
}

export function clockLabel(clock) {
  const h = clockHour(clock);
  const hh = Math.floor(h) % 24;
  const mm = Math.floor((h % 1) * 60);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(hh)}:${pad(mm)}`;
}

export function phaseName(clock) {
  const p = dayProgress(clock);
  if (p < 0.08) return 'Dawn';
  if (p < 0.30) return 'Morning';
  if (p < 0.48) return 'Midday';
  if (p < DAY_FRACTION) return 'Dusk';
  if (p < 0.78) return 'Night';
  return 'Deep Night';
}

// 0 at dawn/dusk, 1 at noon. Drives heat and the sky's colour.
export function sunHeight(clock) {
  const p = dayProgress(clock);
  if (p >= DAY_FRACTION) return 0;
  return Math.sin((p / DAY_FRACTION) * Math.PI);
}

export function isMiddayHeat(clock) {
  return isDay(clock) && sunHeight(clock) > 0.72;
}

export function stormNow(clock) {
  for (const s of clock.storms) {
    if (clock.elapsed >= s.start && clock.elapsed < s.end) return s;
  }
  return null;
}

export function stormIntensity(clock) {
  const s = stormNow(clock);
  if (!s) return 0;
  const fade = 2.5;
  const sinceStart = clock.elapsed - s.start;
  const toEnd = s.end - clock.elapsed;
  return Math.min(1, sinceStart / fade, toEnd / fade);
}

// Temperature in °C, for the HUD: scorching by day, cold at night.
export function temperature(clock) {
  if (isDay(clock)) return Math.round(26 + sunHeight(clock) * 18);
  const p = dayProgress(clock);
  const nightP = (p - DAY_FRACTION) / (1 - DAY_FRACTION);
  return Math.round(18 - Math.sin(nightP * Math.PI) * 12);
}
