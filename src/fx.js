// 파티클·데미지 숫자·베기 잔상·빛·글자 그리기
import { G } from './state.js';
import { rand, clamp } from './util.js';
import { drawFrame, IMG } from './assets.js';

export const lights = []; // 매 프레임 다시 채움 {x,y,r,a}
export function addLight(x, y, r, a = 1) { lights.push({ x, y, r, a }); }

export function addShake(v) { if (!G.save || G.save.settings.shake) G.shake = Math.min(1.2, Math.max(G.shake, v)); }
export function hitstop(t) { G.hitstop = Math.max(G.hitstop, t); }

// 사각 파티클
export function burst(x, y, { n = 8, color = '#fff', spd = [40, 130], life = [0.25, 0.55], size = [1, 3], grav = 260, ang = null, spread = Math.PI * 2, up = 0, glow = false } = {}) {
  for (let i = 0; i < n; i++) {
    const a = ang === null ? rand(Math.PI * 2) : ang + rand(-spread / 2, spread / 2);
    const s = rand(spd[0], spd[1]); const l = rand(life[0], life[1]);
    G.fx.push({ k: 'p', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - up, t: l, max: l, size: Math.round(rand(size[0], size[1])), color: Array.isArray(color) ? color[(Math.random() * color.length) | 0] : color, grav, glow });
  }
}
export function dust(x, y, n = 4, color = '#cbb9a0') { burst(x, y, { n, color, spd: [10, 40], life: [0.2, 0.4], size: [1, 2], grav: -20, ang: -Math.PI / 2, spread: Math.PI }); }
export function slash(x, y, ang, range, arc, color = '#ffffff', dir = 1, width = 5) { G.fx.push({ k: 'slash', x, y, ang, range, arc, color, dir, width, t: 0.14, max: 0.14 }); }
export function ring(x, y, r0, r1, color = '#fff', dur = 0.3, width = 2) { G.fx.push({ k: 'ring', x, y, r0, r1, color, t: dur, max: dur, width }); }
export function line(x1, y1, x2, y2, color = '#fff', dur = 0.15, width = 2) { G.fx.push({ k: 'line', x1, y1, x2, y2, color, t: dur, max: dur, width }); }
export function bolt(x1, y1, x2, y2, color = '#cfc4ff') { // 지그재그 번개
  const pts = [[x1, y1]]; const n = 6;
  for (let i = 1; i < n; i++) pts.push([x1 + (x2 - x1) * i / n + rand(-6, 6), y1 + (y2 - y1) * i / n + rand(-6, 6)]);
  pts.push([x2, y2]); G.fx.push({ k: 'bolt', pts, color, t: 0.18, max: 0.18 });
}
export function flashSprite(x, y, f, scale, flip, dur = 0.25) { G.fx.push({ k: 'ghost', x, y, f, scale, flip, t: dur, max: dur }); }
export function warn(x, y, w, h, dur, color = '#ff3040') { G.fx.push({ k: 'warn', x, y, w, h, color, t: dur, max: dur }); }

export function dmgText(x, y, val, { crit = false, color = null, heal = false } = {}) {
  const str = heal ? `+${val}` : String(val);
  G.texts.push({ x: x + rand(-4, 4), y, vy: crit ? -70 : -55, t: crit ? 0.9 : 0.7, max: crit ? 0.9 : 0.7, str, color: color || (heal ? '#7dff8a' : crit ? '#ffd23a' : '#ffffff'), big: crit });
}
export function floatText(x, y, str, color = '#fff', big = false) { G.texts.push({ x, y, vy: -30, t: 1.2, max: 1.2, str, color, big }); }

export function updateFx(dt) {
  const fx = G.fx;
  for (let i = fx.length - 1; i >= 0; i--) {
    const p = fx[i]; p.t -= dt;
    if (p.t <= 0) { fx[i] = fx[fx.length - 1]; fx.pop(); continue; }
    if (p.k === 'p') { p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - 2 * dt; }
  }
  const tx = G.texts;
  for (let i = tx.length - 1; i >= 0; i--) {
    const t = tx[i]; t.t -= dt; t.y += t.vy * dt; t.vy *= 1 - 3 * dt;
    if (t.t <= 0) tx.splice(i, 1);
  }
}

export function drawFx(ctx, layer = 0) {
  for (const p of G.fx) {
    const a = clamp(p.t / p.max, 0, 1);
    switch (p.k) {
      case 'p':
        ctx.globalAlpha = Math.min(1, a * 1.6); ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x - p.size / 2), Math.round(p.y - p.size / 2), p.size, p.size);
        if (p.glow) addLight(p.x, p.y, 10 * a, 0.5);
        break;
      case 'slash': {
        const prog = 1 - a; ctx.globalAlpha = a;
        ctx.strokeStyle = p.color; ctx.lineWidth = p.width * a + 1; ctx.lineCap = 'butt';
        const a0 = p.ang - p.arc / 2, a1 = p.ang + p.arc / 2;
        const s = p.dir > 0 ? a0 : a1, e = p.dir > 0 ? a0 + (a1 - a0) * Math.min(1, prog * 2.5) : a1 - (a1 - a0) * Math.min(1, prog * 2.5);
        ctx.beginPath(); ctx.arc(p.x, p.y, p.range * (0.75 + prog * 0.2), Math.min(s, e), Math.max(s, e)); ctx.stroke();
        ctx.globalAlpha = a * 0.5; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.range * (0.55 + prog * 0.2), Math.min(s, e), Math.max(s, e)); ctx.stroke();
        break;
      }
      case 'ring':
        ctx.globalAlpha = a; ctx.strokeStyle = p.color; ctx.lineWidth = p.width;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r0 + (p.r1 - p.r0) * (1 - a), 0, Math.PI * 2); ctx.stroke();
        break;
      case 'line':
        ctx.globalAlpha = a; ctx.strokeStyle = p.color; ctx.lineWidth = p.width * a + 0.5;
        ctx.beginPath(); ctx.moveTo(p.x1, p.y1); ctx.lineTo(p.x2, p.y2); ctx.stroke();
        break;
      case 'bolt':
        ctx.globalAlpha = a; ctx.strokeStyle = p.color; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(p.pts[0][0], p.pts[0][1]); for (const q of p.pts) ctx.lineTo(q[0], q[1]); ctx.stroke();
        addLight(p.pts[0][0], p.pts[0][1], 30, 0.6);
        break;
      case 'ghost':
        drawFrame(ctx, p.f, p.x, p.y + 1, { flip: p.flip, img: IMG.white, alpha: a * 0.45 });
        break;
      case 'warn': {
        const blink = Math.floor(p.t * 12) % 2 === 0;
        ctx.globalAlpha = blink ? 0.45 : 0.22; ctx.fillStyle = p.color; ctx.fillRect(p.x - p.w / 2, p.y - p.h, p.w, p.h);
        break;
      }
    }
  }
  ctx.globalAlpha = 1;
}

// ---------- 글자 ----------
const FONTS = { 12: '12px Galmuri11', 10: '10px Galmuri9', 13: '12px Galmuri11B', 24: '24px Galmuri11B' };
export function text(ctx, str, x, y, { size = 12, color = '#fff', align = 'left', outline = '#0b0812', base = 'top', alpha = 1 } = {}) {
  ctx.font = FONTS[size] || `${size}px Galmuri11`;
  ctx.textAlign = align; ctx.textBaseline = base;
  if (alpha !== 1) ctx.globalAlpha = alpha;
  x = Math.round(x); y = Math.round(y);
  if (outline) {
    ctx.fillStyle = outline;
    ctx.fillText(str, x - 1, y); ctx.fillText(str, x + 1, y); ctx.fillText(str, x, y - 1); ctx.fillText(str, x, y + 1);
  }
  ctx.fillStyle = color; ctx.fillText(str, x, y);
  if (alpha !== 1) ctx.globalAlpha = 1;
}
export function textWidth(ctx, str, size = 12) { ctx.font = FONTS[size] || `${size}px Galmuri11`; return ctx.measureText(str).width; }

export function drawTexts(ctx) {
  for (const t of G.texts) {
    const a = clamp(t.t / t.max * 2, 0, 1);
    text(ctx, t.str, t.x, t.y, { size: t.big ? 13 : 10, color: t.color, align: 'center', base: 'middle', alpha: a });
  }
}
