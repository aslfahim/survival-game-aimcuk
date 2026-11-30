// Duneheart — the renderer. One clear job: draw everything the player
// sees. The desert, the oasis, the survivor, the scorpions, the day/night
// light, the sandstorm, and the HUD — all on one canvas, in the same art.

import { WORLD, VIEW, COLORS, RECIPES, PLAYER } from './config.js';
import { clamp } from './random.js';
import { dayProgress, isDay, sunHeight, clockLabel, phaseName, stormIntensity } from './daynight.js';
import { SLOTS, SLOT_INFO, canAfford } from './inventory.js';
import { nearestNode, inWater, nearestWell } from './world.js';

// Reused offscreen canvas for the night-lighting mask.
let lightCanvas = null;
let lightCtx = null;

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function mixColor(c1, c2, t) {
  return [
    Math.round(lerp(c1[0], c2[0], t)),
    Math.round(lerp(c1[1], c2[1], t)),
    Math.round(lerp(c1[2], c2[2], t)),
  ];
}

const SAND_DAY = [232, 201, 138];
const SAND_DUSK = [217, 160, 95];
const SAND_NIGHT = [44, 42, 74];

export function sandColor(clock) {
  const p = dayProgress(clock);
  if (isDay(clock)) {
    const dusk = p > 0.45 ? (p - 0.45) / 0.15 : 0;
    return mixColor(SAND_DAY, SAND_DUSK, clamp(dusk, 0, 1));
  }
  const nightP = (p - 0.6) / 0.4;
  const dusk = nightP < 0.2 ? 1 - nightP / 0.2 : 0;
  return mixColor(SAND_NIGHT, SAND_DUSK, dusk * 0.6);
}

function rgb(c, a = 1) {
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}

// ---- world ----

function drawDunes(ctx, game) {
  for (const d of game.world.dunes) {
    ctx.fillStyle = `rgba(120, 85, 40, ${d.shade})`;
    ctx.beginPath();
    ctx.ellipse(d.x, d.y, d.rx, d.ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawOasis(ctx, game, time) {
  const o = game.world.oasis;
  // Wet sand ring, then the pond.
  ctx.fillStyle = '#c9a86a';
  ctx.beginPath();
  ctx.arc(o.x, o.y, o.r + 26, 0, Math.PI * 2);
  ctx.fill();
  const grad = ctx.createRadialGradient(o.x, o.y, o.r * 0.2, o.x, o.y, o.r);
  grad.addColorStop(0, '#7fd4ef');
  grad.addColorStop(1, '#2b7ea3');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
  ctx.fill();
  // Shimmer arcs drifting across the water.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const a = time * 0.35 + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(o.x, o.y, o.r * (0.35 + i * 0.22), a, a + 0.9);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('✦ OASIS ✦', o.x, o.y + o.r + 26);
}

function drawNode(ctx, node, time) {
  const sway = Math.sin(time * 1.4 + node.sway) * 0.05;
  const s = node.size;
  ctx.save();
  ctx.translate(node.x, node.y);
  ctx.rotate(sway);
  ctx.scale(s, s);
  if (node.kind === 'palm') {
    ctx.strokeStyle = '#6b4a26';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(6, -28, 2, -52);
    ctx.stroke();
    ctx.fillStyle = '#2f7d3a';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * 24, -52 + Math.sin(a) * 12, 26, 8, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#7a4a21';
    ctx.beginPath();
    ctx.arc(-6, -34, 5, 0, Math.PI * 2);
    ctx.arc(8, -38, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (node.kind === 'cactus') {
    ctx.fillStyle = '#3f9e4d';
    ctx.beginPath();
    ctx.roundRect(-9, -46, 18, 46, 8);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(-26, -30, 10, 22, 5);
    ctx.roundRect(16, -36, 10, 22, 5);
    ctx.fill();
    // Fruit: the red dots worth gathering.
    ctx.fillStyle = '#e4576b';
    for (let i = 0; i < node.hitsLeft + 1; i++) {
      ctx.beginPath();
      ctx.arc(-14 + i * 13, -48 - (i % 2) * 6, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-4, -44);
    ctx.lineTo(-4, -8);
    ctx.moveTo(4, -44);
    ctx.lineTo(4, -8);
    ctx.stroke();
  } else if (node.kind === 'rock') {
    ctx.fillStyle = '#8a8d94';
    ctx.beginPath();
    ctx.moveTo(-22, 0);
    ctx.lineTo(-14, -24);
    ctx.lineTo(4, -30);
    ctx.lineTo(20, -12);
    ctx.lineTo(18, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a9adb4';
    ctx.beginPath();
    ctx.moveTo(-14, -24);
    ctx.lineTo(4, -30);
    ctx.lineTo(10, -14);
    ctx.lineTo(-6, -10);
    ctx.closePath();
    ctx.fill();
  } else {
    // Dry grass tuft.
    ctx.strokeStyle = '#c9a86a';
    ctx.lineWidth = 2.5;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 4, 0);
      ctx.quadraticCurveTo(i * 7, -18, i * 9, -26 - Math.abs(i));
      ctx.stroke();
    }
  }
  ctx.restore();

  // Hits left, as small pips under a worked node.
  if (node.hitsLeft < node.maxHits && node.hitsLeft > 0) {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < node.hitsLeft; i++) {
      ctx.beginPath();
      ctx.arc(node.x - 8 + i * 9, node.y + 12, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawStructure(ctx, s, time) {
  if (s.kind === 'tent') {
    ctx.fillStyle = '#d9a05f';
    ctx.beginPath();
    ctx.moveTo(s.x - 52, s.y + 18);
    ctx.lineTo(s.x, s.y - 42);
    ctx.lineTo(s.x + 52, s.y + 18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#b07a3e';
    ctx.beginPath();
    ctx.moveTo(s.x - 52, s.y + 18);
    ctx.lineTo(s.x, s.y - 42);
    ctx.lineTo(s.x, s.y + 18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5d3a1a';
    ctx.beginPath();
    ctx.moveTo(s.x - 12, s.y + 18);
    ctx.lineTo(s.x, s.y - 8);
    ctx.lineTo(s.x + 12, s.y + 18);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#8a5a28';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y - 42);
    ctx.lineTo(s.x, s.y - 56);
    ctx.stroke();
    ctx.fillStyle = '#e4576b';
    ctx.beginPath();
    ctx.moveTo(s.x, s.y - 56);
    ctx.lineTo(s.x + 16, s.y - 51);
    ctx.lineTo(s.x, s.y - 46);
    ctx.closePath();
    ctx.fill();
  } else if (s.kind === 'well') {
    ctx.fillStyle = '#7d7468';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1d4e63';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6b4a26';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(s.x - 26, s.y - 6);
    ctx.lineTo(s.x - 26, s.y - 44);
    ctx.moveTo(s.x + 26, s.y - 6);
    ctx.lineTo(s.x + 26, s.y - 44);
    ctx.stroke();
    ctx.strokeStyle = '#8a5a28';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(s.x - 30, s.y - 44);
    ctx.lineTo(s.x + 30, s.y - 44);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y - 44);
    ctx.lineTo(s.x, s.y - 22);
    ctx.stroke();
  } else if (s.kind === 'campfire') {
    ctx.fillStyle = '#6f6a63';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + 6, 34, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    const flick = Math.sin(time * 9) * 4 + Math.sin(time * 23) * 2;
    const flames = [['#ffdd55', 22 + flick], ['#ff9a2e', 16 + flick * 0.7], ['#e4572e', 10 + flick * 0.5]];
    for (const [color, h] of flames) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(s.x - 9, s.y + 4);
      ctx.quadraticCurveTo(s.x - 12, s.y - h, s.x, s.y - h - 8);
      ctx.quadraticCurveTo(s.x + 12, s.y - h, s.x + 9, s.y + 4);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawScorpion(ctx, s, time) {
  ctx.save();
  ctx.translate(s.x, s.y);
  if (s.burrow > 0) ctx.globalAlpha = 1 - s.burrow;
  // Legs.
  ctx.strokeStyle = '#3a2a1a';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 3; i++) {
    const spread = (i - 1) * 0.5;
    ctx.beginPath();
    ctx.moveTo(-6, -4 + i * 4);
    ctx.lineTo(-16, -12 + spread * 14 + Math.sin(time * 8 + i) * 2);
    ctx.moveTo(-6, -4 + i * 4);
    ctx.lineTo(-16, 10 - spread * 10 + Math.cos(time * 8 + i) * 2);
    ctx.stroke();
  }
  // Body and head.
  ctx.fillStyle = s.flash > 0 ? '#ffffff' : '#4a3220';
  ctx.beginPath();
  ctx.ellipse(0, 0, 16, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(14, 0, 7, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Tail curled up with a stinger.
  ctx.strokeStyle = s.flash > 0 ? '#ffffff' : '#4a3220';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-14, 0);
  ctx.quadraticCurveTo(-26, -8, -22, -20);
  ctx.quadraticCurveTo(-18, -28, -10, -24);
  ctx.stroke();
  ctx.fillStyle = '#c22e2e';
  ctx.beginPath();
  ctx.moveTo(-10, -24);
  ctx.lineTo(-4, -22);
  ctx.lineTo(-9, -16);
  ctx.closePath();
  ctx.fill();
  // Eyes.
  ctx.fillStyle = '#ff4d3d';
  ctx.beginPath();
  ctx.arc(17, -3, 2, 0, Math.PI * 2);
  ctx.arc(17, 3, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPlayer(ctx, p, time) {
  const bob = p.moving ? Math.sin(p.walkCycle) * 2.5 : Math.sin(time * 2) * 0.8;
  ctx.save();
  ctx.translate(p.x, p.y + bob * 0.3);
  // Shadow.
  ctx.fillStyle = 'rgba(60, 35, 10, 0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 16, 16, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Robe.
  ctx.fillStyle = '#e8dcc0';
  ctx.beginPath();
  ctx.moveTo(-11, 14);
  ctx.quadraticCurveTo(-13, -6, -7, -10);
  ctx.lineTo(7, -10);
  ctx.quadraticCurveTo(13, -6, 11, 14);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#b07a3e';
  ctx.fillRect(-11, 8, 22, 3);
  // Head and wide-brim hat.
  ctx.fillStyle = '#d9a066';
  ctx.beginPath();
  ctx.arc(0, -16, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8a5a28';
  ctx.beginPath();
  ctx.ellipse(0, -19, 15, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -21, 7, Math.PI, 0);
  ctx.fill();
  // Torch in hand, when lit it glows.
  if (p.torchLit) {
    const fx = p.facing * 16;
    ctx.strokeStyle = '#6b4a26';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(fx * 0.6, -2);
    ctx.lineTo(fx, -14);
    ctx.stroke();
    const flick = Math.sin(time * 11) * 2;
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(fx, -18 + flick * 0.3, 6 + flick * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffdd55';
    ctx.beginPath();
    ctx.arc(fx, -18, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ---- lighting & weather ----

function drawLighting(ctx, game, cam) {
  const night = !game.isDay;
  if (!night && !game.storm) return;
  if (!lightCanvas) {
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = VIEW.width;
    lightCanvas.height = VIEW.height;
    lightCtx = lightCanvas.getContext('2d');
  }
  const p = dayProgress(game.clock);
  const nightP = night ? clamp((p - 0.6) / 0.4, 0, 1) : 0;
  const darkness = night ? 0.28 + 0.5 * Math.sin(Math.min(nightP, 1) * Math.PI * 0.5 + 0.35) : 0;
  const stormDark = game.storm ? 0.18 : 0;
  lightCtx.clearRect(0, 0, VIEW.width, VIEW.height);
  lightCtx.fillStyle = `rgba(8, 10, 38, ${clamp(darkness + stormDark, 0, 0.82)})`;
  lightCtx.fillRect(0, 0, VIEW.width, VIEW.height);
  if (night) {
    // Punch light holes: the player, the torch, campfires, the moonlit pond.
    lightCtx.globalCompositeOperation = 'destination-out';
    const holes = [];
    const pr = game.player.torchLit ? 260 : 130;
    holes.push([game.player.x - cam.x, game.player.y - cam.y, pr]);
    for (const s of game.world.structures) {
      if (s.kind === 'campfire') holes.push([s.x - cam.x, s.y - cam.y, 220]);
    }
    const o = game.world.oasis;
    holes.push([o.x - cam.x, o.y - cam.y, o.r * 0.9]);
    for (const [hx, hy, hr] of holes) {
      const g = lightCtx.createRadialGradient(hx, hy, hr * 0.15, hx, hy, hr);
      g.addColorStop(0, 'rgba(0,0,0,0.95)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lightCtx.fillStyle = g;
      lightCtx.beginPath();
      lightCtx.arc(hx, hy, hr, 0, Math.PI * 2);
      lightCtx.fill();
    }
    lightCtx.globalCompositeOperation = 'source-over';
  }
  ctx.drawImage(lightCanvas, 0, 0);
}

function drawStorm(ctx, game, time) {
  const intensity = stormIntensity(game.clock);
  if (intensity <= 0) return;
  ctx.fillStyle = `rgba(214, 178, 110, ${0.22 * intensity})`;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.strokeStyle = `rgba(180, 140, 80, ${0.5 * intensity})`;
  ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const y = ((i * 67 + time * 260) % (VIEW.height + 40)) - 20;
    const x = ((i * 173 + time * 420) % (VIEW.width + 200)) - 100;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 60 + (i % 5) * 12, y + 8);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(20,16,10,0.8)';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('⚠ SANDSTORM — find shelter! (a tent, or hug a rock)', VIEW.width / 2, 116);
}

// ---- HUD ----

function bar(ctx, x, y, w, h, frac, color, label, value) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 5);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x + 2, y + 2, Math.max(0, (w - 4) * clamp(frac, 0, 1)), h - 4, 4);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${label} ${value}`, x + 8, y + h / 2 + 4);
}

export function hudZones(game) {
  // Clickable rectangles, in canvas coordinates. main.js hit-tests them.
  const zones = { craft: [], slots: [] };
  const panelX = VIEW.width - 268;
  const panelY = VIEW.height - 262;
  RECIPES.forEach((r, i) => {
    zones.craft.push({ id: r.id, x: panelX + 8, y: panelY + 34 + i * 42, w: 252, h: 38 });
  });
  SLOTS.forEach((kind, i) => {
    zones.slots.push({ kind, x: 16 + i * 72, y: VIEW.height - 76, w: 64, h: 64 });
  });
  return zones;
}

function drawHud(ctx, game) {
  const p = game.player;
  const zones = hudZones(game);

  // Top bar: vitals.
  ctx.fillStyle = COLORS.hudPanel;
  ctx.beginPath();
  ctx.roundRect(12, 10, 610, 96, 10);
  ctx.fill();
  const hpColor = p.health > 50 ? COLORS.hudGood : p.health > 25 ? COLORS.hudWarn : COLORS.hudBad;
  const huColor = p.hunger > 50 ? '#ffd166' : p.hunger > 25 ? COLORS.hudWarn : COLORS.hudBad;
  const thColor = p.thirst > 50 ? '#4db8e8' : p.thirst > 25 ? COLORS.hudWarn : COLORS.hudBad;
  bar(ctx, 24, 20, 300, 20, p.health / 100, hpColor, '♥ Health', Math.ceil(p.health));
  bar(ctx, 24, 46, 300, 20, p.hunger / 100, huColor, '🍖 Hunger', Math.ceil(p.hunger));
  bar(ctx, 24, 72, 300, 20, p.thirst / 100, thColor, '💧 Thirst', Math.ceil(p.thirst));
  ctx.fillStyle = COLORS.hudText;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Day ${game.dayNumber} — ${phaseName(game.clock)} ${clockLabel(game.clock)}`, 336, 32);
  ctx.fillText(`${game.tempC}°C${game.hot ? ' ☀ scorching' : ''}${game.shaded ? ' · shaded' : ''}`, 336, 52);
  ctx.fillText(`Score ${game.score}`, 336, 72);
  ctx.fillText(`Days survived: ${game.dayNumber - 1} · Gathered ${p.gathered} · Built ${p.built}`, 336, 92);

  // Inventory, bottom left: 5 slots.
  ctx.fillStyle = COLORS.hudPanel;
  ctx.beginPath();
  ctx.roundRect(8, VIEW.height - 88, 372, 80, 10);
  ctx.fill();
  SLOTS.forEach((kind, i) => {
    const z = zones.slots[i];
    const info = SLOT_INFO[kind];
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.roundRect(z.x, z.y, z.w, z.h, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = info.color;
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(info.icon, z.x + z.w / 2, z.y + 30);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(String(game.inventory[kind]), z.x + z.w / 2, z.y + 52);
  });
  ctx.fillStyle = COLORS.hudText;
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Click fruit to eat (F) · Click water to drink (Q)', 16, VIEW.height - 92);

  // Crafting panel, bottom right.
  if (game.craftOpen) {
    const panelX = VIEW.width - 268;
    const panelY = VIEW.height - 262;
    ctx.fillStyle = COLORS.hudPanel;
    ctx.beginPath();
    ctx.roundRect(panelX, panelY, 260, 254, 10);
    ctx.fill();
    ctx.fillStyle = COLORS.hudText;
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Craft  (C to hide)', panelX + 12, panelY + 22);
    RECIPES.forEach((r, i) => {
      const z = zones.craft[i];
      const ok = canAfford(game.inventory, r.cost);
      ctx.fillStyle = ok ? 'rgba(126, 224, 129, 0.25)' : 'rgba(255,255,255,0.07)';
      ctx.beginPath();
      ctx.roundRect(z.x, z.y, z.w, z.h, 6);
      ctx.fill();
      ctx.fillStyle = ok ? '#c9f5cb' : '#cbbd9a';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText(`[${r.key}] ${r.name}`, z.x + 8, z.y + 16);
      ctx.font = '11px system-ui, sans-serif';
      const costText = Object.entries(r.cost).map(([k, v]) => `${v} ${k}`).join(' + ');
      ctx.fillText(costText, z.x + 8, z.y + 31);
    });
  } else {
    ctx.fillStyle = COLORS.hudPanel;
    ctx.beginPath();
    ctx.roundRect(VIEW.width - 268, VIEW.height - 40, 260, 32, 8);
    ctx.fill();
    ctx.fillStyle = COLORS.hudText;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Press C for crafting', VIEW.width - 256, VIEW.height - 19);
  }

  // Context hint: what the player can do right here. It sits above the
  // message log so the two never print over each other.
  const hint = game.hintText;
  if (hint) {
    ctx.font = 'bold 15px system-ui, sans-serif';
    const w = ctx.measureText(hint).width + 24;
    ctx.fillStyle = 'rgba(20,16,10,0.72)';
    ctx.beginPath();
    ctx.roundRect((VIEW.width - w) / 2, VIEW.height - 168, w, 30, 8);
    ctx.fill();
    ctx.fillStyle = '#ffe9b8';
    ctx.textAlign = 'center';
    ctx.fillText(hint, VIEW.width / 2, VIEW.height - 148);
  }

  // Message log, bottom centre.
  ctx.textAlign = 'left';
  game.messages.slice(-3).forEach((m, i) => {
    const age = game.time - m.at;
    if (age > 6) return;
    ctx.globalAlpha = clamp(1 - (age - 4) / 2, 0.25, 1);
    ctx.fillStyle = '#fff';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(m.text, 400, VIEW.height - 108 + i * 17);
    ctx.globalAlpha = 1;
  });
}

function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(30, 18, 6, 0.82)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffcf7d';
  ctx.font = 'bold 72px Georgia, serif';
  ctx.fillText('DUNEHEART', VIEW.width / 2, 190);
  ctx.fillStyle = '#ffe9b8';
  ctx.font = 'italic 22px Georgia, serif';
  ctx.fillText('A desert oasis survival game', VIEW.width / 2, 232);
  ctx.font = '16px system-ui, sans-serif';
  const lines = [
    'You wake at the edge of a desert oasis with nothing but the sun on your back.',
    'Gather cactus fruit and palm wood. Build a shade tent and a well. Keep water in your skin.',
    'By day the sun will parch you — hide in shade. By night the cold bites and scorpions hunt.',
    'A torch keeps them back. A campfire keeps you warm. Survive as many days as you can.',
    '',
    'Move: WASD / arrows · Gather: E or click · Eat: F · Drink: Q · Torch: T · Craft: 1–5 or click · Hide panel: C',
    '',
    'Click or press Enter to begin',
  ];
  lines.forEach((line, i) => {
    ctx.fillText(line, VIEW.width / 2, 300 + i * 28);
  });
}

function drawGameOver(ctx, game) {
  ctx.fillStyle = 'rgba(20, 8, 8, 0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff8a7a';
  ctx.font = 'bold 56px Georgia, serif';
  ctx.fillText('THE DESERT CLAIMS YOU', VIEW.width / 2, 300);
  ctx.fillStyle = '#ffe9b8';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText(`You survived ${game.dayNumber - 1} day${game.dayNumber - 1 === 1 ? '' : 's'} · Score ${game.score}`, VIEW.width / 2, 350);
  ctx.fillText(`Gathered ${game.player.gathered} · Built ${game.player.built} · Scorpions faced ${game.threats.spawnedTonight}`, VIEW.width / 2, 382);
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('Press R to try again', VIEW.width / 2, 440);
}

// ---- main entry ----

export function render(ctx, game) {
  const time = game.time;
  const cam = game.camera;

  // Sand.
  const sand = sandColor(game.clock);
  ctx.fillStyle = rgb(sand);
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  ctx.save();
  ctx.translate(-cam.x, -cam.y);

  drawDunes(ctx, game);
  drawOasis(ctx, game, time);

  // Gather prompts float above the nearest node in reach.
  const near = nearestNode(game.world, game.player.x, game.player.y, PLAYER.gatherRange);
  const nearWater = inWater(game.world, game.player.x, game.player.y)
    || nearestWell(game.world, game.player.x, game.player.y, 110);

  // Draw nodes and structures sorted by y, so nearer things overlap right.
  const drawables = [];
  for (const n of game.world.nodes) if (n.hitsLeft > 0) drawables.push({ y: n.y, draw: () => drawNode(ctx, n, time) });
  for (const s of game.world.structures) drawables.push({ y: s.y, draw: () => drawStructure(ctx, s, time) });
  for (const s of game.threats.scorpions) drawables.push({ y: s.y, draw: () => drawScorpion(ctx, s, time) });
  drawables.push({ y: game.player.y, draw: () => drawPlayer(ctx, game.player, time) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();

  // Gather prompt.
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  if (near) {
    ctx.fillStyle = 'rgba(20,16,10,0.75)';
    const label = `E — Gather ${near.kind}`;
    const w = ctx.measureText(label).width + 16;
    ctx.beginPath();
    ctx.roundRect(near.x - w / 2, near.y - 78, w, 24, 6);
    ctx.fill();
    ctx.fillStyle = '#ffe9b8';
    ctx.fillText(label, near.x, near.y - 61);
  } else if (nearWater) {
    ctx.fillStyle = 'rgba(20,16,10,0.75)';
    const label = 'E — Fill water skin';
    const w = ctx.measureText(label).width + 16;
    ctx.beginPath();
    ctx.roundRect(game.player.x - w / 2, game.player.y - 78, w, 24, 6);
    ctx.fill();
    ctx.fillStyle = '#9fdcf5';
    ctx.fillText(label, game.player.x, game.player.y - 61);
  }

  // World edge: a soft border so the desert reads as bounded.
  ctx.strokeStyle = 'rgba(90, 60, 20, 0.5)';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, WORLD.width - 6, WORLD.height - 6);

  ctx.restore();

  drawLighting(ctx, game, cam);
  drawStorm(ctx, game, time);

  // A red flash when the survivor is hurt: the hit must read instantly.
  if (game.hurtFlash > 0) {
    ctx.fillStyle = `rgba(200, 30, 20, ${game.hurtFlash * 0.45})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  if (game.state === 'title') drawTitle(ctx, game);
  else if (game.state === 'over') drawGameOver(ctx, game);
  else drawHud(ctx, game);
}
