// 무기 공격·스킬·투사체 (플레이어·적 공용)
import { G, TILE, notify, RARITY } from './state.js';
import { I, hit, down } from './input.js';
import { WEAPONS, WTYPES, SKILLS, BONUSES } from './data.js';
import { FR, IMG, drawHeld, drawRot, drawFrame } from './assets.js';
import { upLv } from './save.js';
import { rand, randi, pick, shuffle, angDiff, segDist, clamp, chance } from './util.js';
import { slash, burst, ring, line, bolt, addShake, hitstop, addLight, dmgText } from './fx.js';
import { sfx, boom } from './audio.js';

export const RMUL = [1, 1.25, 1.55, 1.9];
export function makeWeapon(id, bonus = true) {
  const d = WEAPONS[id]; const w = { id, bonus: [] };
  if (bonus) {
    const n = d.r === 0 ? (chance(0.35) ? 1 : 0) : d.r === 1 ? 1 : d.r === 2 ? randi(1, 2) : 2;
    for (const b of shuffle([...BONUSES]).slice(0, n)) w.bonus.push({ k: b.k, v: randi(b.v[0], b.v[1]) + (b.pct ? d.r * 2 : 0) });
  }
  return w;
}
export const wDef = (w) => WEAPONS[w.id];
export const wType = (w) => WTYPES[WEAPONS[w.id].type];
export function weaponLines(w) {
  const d = wDef(w), t = wType(w); const m = (d.mul || 1) * RMUL[d.r] * (w.starter ? 1 + 0.15 * upLv('starter') : 1);
  const out = [`${t.label} · 피해 ${Math.round(t.dmg[0] * m)}~${Math.round(t.dmg[1] * m)} · 공격 간격 ${(t.cd * (d.cdMul || 1)).toFixed(2)}초`];
  for (const b of w.bonus) { const B = BONUSES.find((x) => x.k === b.k); out.push(`${B.name} +${b.v}${B.pct ? '%' : ''}`); }
  if (d.skill) out.push(`[Q] ${SKILLS[d.skill].name}: ${SKILLS[d.skill].desc}`);
  if (d.lifesteal) out.push('적중 시 체력 1 회복');
  if (d.beam) out.push('휘두르면 검기 발사');
  return out;
}

// 피해 계산
export function rollDmg(p, w, mult = 1) {
  const d = wDef(w), t = wType(w);
  let v = rand(t.dmg[0], t.dmg[1]) * (d.mul || 1) * RMUL[d.r] * p.s.atk * mult * p.atkMul();
  if (w.starter) v *= 1 + 0.15 * upLv('starter');
  if (t.magic) v *= p.s.magic;
  const crit = Math.random() < p.s.crit;
  if (crit) v *= 1.6 + p.s.critDmg;
  return { dmg: Math.max(1, Math.round(v)), crit };
}
// 적 한 마리 타격 + 장신구 효과
export function strike(p, e, mult = 1, kb = 100, ang = null) {
  const w = p.weapon; const { dmg, crit } = rollDmg(p, w, mult);
  const a = ang === null ? Math.atan2(e.y - e.h / 2 - p.y + 9, e.x - p.x) : ang;
  e.hurt(dmg, { crit, kx: Math.cos(a) * kb, ky: Math.min(0, Math.sin(a) * kb) - 40 });
  if (wDef(w).lifesteal && !p._ls) { p._ls = true; p.heal(1); }
  if (p.hasAcc('frost_charm') && chance(0.2)) { e.slowT = 2.5; burst(e.x, e.y - e.h / 2, { n: 6, color: '#bff4ff' }); }
  if (p.hasAcc('thunder_orb') && chance(0.15)) chain(p, e);
  return crit;
}
function chain(p, from) {
  let cur = from; const done = new Set([from]);
  for (let i = 0; i < 3; i++) {
    let best = null, bd = 95;
    for (const e of G.enemies) { if (e.dead || done.has(e)) continue; const d = Math.hypot(e.x - cur.x, e.y - cur.y); if (d < bd) { bd = d; best = e; } }
    if (!best) break;
    bolt(cur.x, cur.y - cur.h / 2, best.x, best.y - best.h / 2); best.hurt(Math.round(12 * p.s.atk), { kx: 0, ky: -40 }); done.add(best); cur = best;
  }
  sfx('ice', { vol: 0.4, rate: 1.6 });
}
// 적 AABB와 점 사이 가장 가까운 거리
function boxDist(e, x, y) { const cx = clamp(x, e.x - e.w / 2, e.x + e.w / 2), cy = clamp(y, e.y - e.h, e.y); return Math.hypot(cx - x, cy - y); }
const live = () => G.enemies.filter((e) => !e.dead && !(e.spawning > 0));

// 근접 부채꼴 공격
function meleeHit(p, range, arc, mult, kb) {
  const h = p.hand; let any = false, crit = false;
  for (const e of live()) {
    const ex = e.x, ey = e.y - e.h / 2;
    if (boxDist(e, h.x, h.y) > range) continue;
    const a = Math.atan2(ey - h.y, ex - h.x);
    if (Math.abs(angDiff(p.aim, a)) > arc / 2 + 0.35 && Math.hypot(ex - h.x, ey - h.y) > 14) continue;
    crit = strike(p, e, mult, kb) || crit; any = true;
  }
  // 적 탄환 베어내기
  for (const q of G.projs) if (q.side === 'e' && !q.unbreak && q.life > 0 && Math.hypot(q.x - h.x, q.y - h.y) < range + 4 && Math.abs(angDiff(p.aim, Math.atan2(q.y - h.y, q.x - h.x))) < arc / 2 + 0.3) { q.life = 0; burst(q.x, q.y, { n: 5, color: '#ffffff' }); }
  return { any, crit };
}
function afterHit(res, heavy) {
  if (!res.any) return;
  hitstop(heavy ? 0.09 : res.crit ? 0.06 : 0.035); addShake(heavy ? 0.4 : res.crit ? 0.25 : 0.12);
  sfx(heavy ? 'hammer' : pick(['hit0', 'hit1', 'hit2']), { vol: 0.7 });
}

function doAttack(p, w) {
  const d = wDef(w), t = wType(w); const h = p.hand; p._ls = false;
  if (t.kind === 'melee') {
    p.swingSide *= -1;
    const res = meleeHit(p, t.range, t.arc, 1, t.kb);
    slash(h.x, h.y, p.aim, t.range, t.arc, d.r === 3 ? '#ffe9a0' : '#ffffff', -p.swingSide, t.heavy ? 7 : 5);
    sfx(t.sfx, { vol: 0.5 }); afterHit(res, t.heavy);
    if (d.beam) shoot('p', 'beam', h.x, h.y, p.aim, 300, { dmg: rollDmg(p, w, 0.7), r: 8, pierce: 99, life: 0.6 });
    p.vx += Math.cos(p.aim) * (t.heavy ? 40 : 20);
  } else if (t.kind === 'thrust') {
    p.thrust = 1;
    const ex = h.x + Math.cos(p.aim) * t.range, ey = h.y + Math.sin(p.aim) * t.range; const res = { any: false, crit: false };
    for (const e of live()) if (segDist(e.x, e.y - e.h / 2, h.x, h.y, ex, ey) < e.w / 2 + 6) { res.crit = strike(p, e, 1, t.kb, p.aim) || res.crit; res.any = true; }
    line(h.x, h.y, ex, ey, '#ffffff', 0.12, 3); sfx(t.sfx, { vol: 0.5, rate: 1.4 }); afterHit(res, false);
  } else if (t.kind === 'staff') {
    shoot('p', 'orb', h.x + Math.cos(p.aim) * 12, h.y + Math.sin(p.aim) * 12, p.aim, t.speed, { dmg: rollDmg(p, w), r: 4, aoe: t.aoe, color: d.spr.includes('green') ? '#7dff9a' : '#ff8a4a', life: 1.6 });
    sfx(t.sfx, { vol: 0.4, rate: 1.6 });
  } else if (t.kind === 'throw') {
    shoot('p', 'axe', h.x, h.y, p.aim, t.speed, { dmg: rollDmg(p, w), r: 6, pierce: t.pierce, life: 0.9, spr: d.spr });
    sfx(t.sfx, { vol: 0.5 });
  }
}
function fireArrow(p, w, charge, ang = p.aim, mult = 1) {
  const t = wType(w); const h = p.hand;
  shoot('p', 'arrow', h.x, h.y, ang, t.speed * (0.6 + 0.6 * charge), { dmg: rollDmg(p, w, (0.45 + 0.85 * charge) * mult), r: 3, pierce: charge >= 1 ? 2 : 1, life: 1.2, grav: charge >= 1 ? 0 : 160 });
}

export function updateWeapon(p, dt) {
  // 무기 교체
  let sw = null;
  if (hit('slot1')) sw = 0; if (hit('slot2')) sw = 1;
  if (hit('swap') || I.wheel) sw = 1 - p.cur;
  if (sw !== null && sw !== p.cur && p.weapons[sw]) { p.cur = sw; p.charge = 0; p.calc(); sfx('click', { vol: 0.5 }); notify(`${wDef(p.weapon).name} 장착`, RARITY[wDef(p.weapon).r].color, 1); }
  const w = p.weapon; const d = wDef(w), t = wType(w);
  p.atkCd -= dt; p.skillCd -= dt; p.thrust = Math.max(0, p.thrust - dt * 6);
  const cd = t.cd * (d.cdMul || 1) / p.s.spd;
  if (t.kind === 'bow') {
    if (down('attack') && p.atkCd <= 0) p.charge = Math.min(1, p.charge + dt / t.charge * p.s.spd);
    const rel = I.released.has('attack') || (I.touch && p.charge >= 1);
    if (rel && p.charge > 0) { fireArrow(p, w, p.charge); sfx('bow', { vol: 0.5 }); p.charge = 0; p.atkCd = cd; }
  } else if (down('attack') && p.atkCd <= 0) { doAttack(p, w); p.atkCd = cd; }
  if (hit('skill')) {
    if (!d.skill) notify('이 무기에는 스킬이 없다', '#aaaaaa', 1);
    else if (p.skillCd > 0) notify(`스킬 재사용 대기 ${p.skillCd.toFixed(1)}초`, '#aaaaaa', 0.8);
    else { useSkill(p, w, d.skill); p.skillCd = SKILLS[d.skill].cd; }
  }
  // 진행 중인 스킬
  const a = p.act;
  if (a) {
    a.t -= dt; a.tick -= dt;
    if (a.tick <= 0) {
      a.tick = a.every; p._ls = false;
      if (a.k === 'spin' || a.k === 'storm') {
        const res = { any: false, crit: false };
        for (const e of live()) if (boxDist(e, p.x, p.y - 9) < a.r) { res.crit = strike(p, e, a.mult, 120) || res.crit; res.any = true; }
        ring(p.x, p.y - 9, a.r * 0.6, a.r, '#ffffff', 0.15, 3); sfx('swing', { vol: 0.4, rate: 1.3 }); afterHit(res, false);
        if (a.k === 'storm' && chance(0.6)) shoot('p', 'beam', p.x, p.y - 9, rand(Math.PI * 2), 280, { dmg: rollDmg(p, w, 0.5), r: 7, pierce: 99, life: 0.5 });
      } else if (a.k === 'flurry') {
        p.swingSide *= -1; const res = meleeHit(p, t.range + 8, t.arc || 1.6, 0.6, 50);
        slash(p.hand.x, p.hand.y, p.aim + rand(-0.3, 0.3), t.range + 8, 1.8, '#ffffff', -p.swingSide); sfx('swing', { vol: 0.35, rate: 1.4 }); afterHit(res, false);
      }
    }
    if (a.t <= 0) p.act = null;
  }
}
function useSkill(p, w, k) {
  const h = p.hand; const t = wType(w);
  sfx('evolve', { vol: 0.35, rate: 1.5 });
  switch (k) {
    case 'spin': p.act = { k: 'spin', t: 0.46, tick: 0, every: 0.15, r: 48, mult: 1 }; break;
    case 'storm': case 'bladestorm': p.act = { k: 'storm', t: 1.5, tick: 0, every: 0.12, r: 56, mult: 0.7 }; break;
    case 'flurry': p.act = { k: 'flurry', t: 0.5, tick: 0, every: 0.08 }; break;
    case 'dashslash': p.startDash(Math.cos(p.aim), Math.sin(p.aim), 560, 0.22); p.dashSkill = true; p.dashMult = 2.2; break;
    case 'arrowrain': for (let i = -2; i <= 2; i++) fireArrow(p, w, 1, p.aim + i * 0.14, 1); sfx('bow'); break;
    case 'orbs': for (let i = 0; i < 3; i++) shoot('p', 'orb', h.x, h.y, p.aim + (i - 1) * 0.5, 170, { dmg: rollDmg(p, w, 0.9), r: 4, aoe: 18, homing: 5, color: '#9dff7a', life: 2.5 }); break;
    case 'fireball': shoot('p', 'orb', h.x, h.y, p.aim, 160, { dmg: rollDmg(p, w, 2.8), r: 8, aoe: 54, color: '#ff6a2a', life: 2, big: true }); break;
    case 'quake':
      for (const dir of [-1, 1]) shoot('p', 'wave', p.x, p.y, dir > 0 ? 0 : Math.PI, 230, { dmg: rollDmg(p, w, 1.6), r: 9, pierce: 99, life: 0.8, ground: true });
      addShake(0.6); boom({ freq: 200, vol: 0.4 }); break;
    case 'sunburst': for (let i = 0; i < 12; i++) shoot('p', 'beam', h.x, h.y, i * Math.PI / 6, 260, { dmg: rollDmg(p, w, 0.9), r: 7, pierce: 99, life: 0.6, color: '#ffd34a' }); addShake(0.3); break;
  }
}
// 대시 중 타격 (질풍 칼날, 일섬)
export function dashHits(p) {
  const blade = p.hasAcc('dash_blade');
  if (!blade && !p.dashSkill) return;
  for (const e of live()) {
    if (p.dashHit.has(e) || boxDist(e, p.x, p.y - 9) > 14) continue;
    p.dashHit.add(e);
    if (p.dashSkill) { strike(p, e, p.dashMult, 80); slash(e.x, e.y - e.h / 2, Math.atan2(p.dvy, p.dvx), 18, 1.2, '#cfe8ff'); hitstop(0.04); sfx('hit1'); }
    if (blade) e.hurt(Math.round(14 * p.s.atk), { kx: 0, ky: -60 });
  }
}

// ---------- 투사체 ----------
export function shoot(side, kind, x, y, ang, speed, o = {}) {
  const q = { side, kind, x, y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, r: 3, life: 2, grav: 0, pierce: 1, hit: new Set(), aoe: 0, ...o };
  if (q.dmg && typeof q.dmg === 'number') q.dmg = { dmg: q.dmg, crit: false };
  G.projs.push(q); return q;
}
// 폭발 (side 'p'면 적에게, 'e'면 플레이어에게)
export function explode(x, y, r, dmg, side = 'p', color = '#ff8a3a', crit = false) {
  ring(x, y, 3, r, color, 0.3, 3); burst(x, y, { n: 16, color: [color, '#ffe7a0', '#5a3a2a'], spd: [40, 160], glow: true });
  boom({ freq: 420, vol: 0.35 }); addShake(0.25);
  G.fx.push({ k: 'ring', x, y, r0: r * 0.3, r1: r * 0.8, color: '#ffffff', t: 0.12, max: 0.12, width: 2 });
  if (side === 'p') { for (const e of live()) if (boxDist(e, x, y) < r) e.hurt(dmg, { crit, kx: Math.sign(e.x - x) * 140, ky: -80 }); }
  else { const p = G.player; if (p && boxDist(p, x, y) < r) p.hurt(dmg, x); for (const e of live()) if (e.def.ai === 'bomber' && boxDist(e, x, y) < r) e.hurt(dmg, {}); }
}
export function updateProjs(dt) {
  const R = G.room, P = G.player;
  for (const q of G.projs) {
    if (q.life <= 0) continue;
    q.life -= dt;
    if (q.delay > 0) { q.delay -= dt; continue; }
    if (q.homing) {
      let tx, ty;
      if (q.side === 'p') { let best = null, bd = 260; for (const e of live()) { const d = Math.hypot(e.x - q.x, e.y - e.h / 2 - q.y); if (d < bd) { bd = d; best = e; } } if (best) { tx = best.x; ty = best.y - best.h / 2; } }
      else if (P) { tx = P.x; ty = P.y - 9; }
      if (tx !== undefined) {
        const sp = Math.hypot(q.vx, q.vy), a = Math.atan2(q.vy, q.vx), b = Math.atan2(ty - q.y, tx - q.x);
        const na = a + clamp(angDiff(a, b), -q.homing * dt, q.homing * dt); q.vx = Math.cos(na) * sp; q.vy = Math.sin(na) * sp;
      }
    }
    q.vy += q.grav * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.spin = (q.spin || 0) + dt * 18;
    if (q.ground) { // 땅을 따라가는 충격파
      if (!R.solidAt(q.x, q.y + 2) && R.get(Math.floor(q.x / TILE), Math.floor((q.y + 2) / TILE)) !== 2) q.life = 0;
      if (R.solidAt(q.x + Math.sign(q.vx) * 4, q.y - 4)) q.life = 0;
      if (Math.random() < 0.5) burst(q.x, q.y, { n: 1, color: q.side === 'p' ? '#e8d8b0' : '#ff9a6a', spd: [20, 60], ang: -Math.PI / 2, spread: 1 });
    } else if (!q.rect && !q.ghost && R.solidAt(q.x, q.y)) {
      if (q.bounce > 0) { q.bounce--; q.vy = -Math.abs(q.vy) * 0.6; q.y -= 4; burst(q.x, q.y, { n: 6, color: '#a89a8a' }); boom({ freq: 200, vol: 0.25 }); }
      else { q.life = 0; if (q.aoe) explode(q.x, q.y, q.aoe, q.dmg.dmg, q.side, q.color, q.dmg.crit); else burst(q.x, q.y, { n: 5, color: q.color || '#cccccc' }); if (q.onEnd) q.onEnd(q); }
      continue;
    }
    if (q.x < -40 || q.x > R.pw + 40 || q.y > R.ph + 60 || q.y < -200) q.life = 0;
    if (q.side === 'p') {
      for (const e of live()) {
        if (q.hit.has(e)) continue;
        if (boxDist(e, q.x, q.y) > q.r) continue;
        q.hit.add(e);
        if (q.aoe) { explode(q.x, q.y, q.aoe, q.dmg.dmg, 'p', q.color, q.dmg.crit); q.life = 0; break; }
        e.hurt(q.dmg.dmg, { crit: q.dmg.crit, kx: Math.sign(q.vx) * 90, ky: -40 });
        if (P) { if (P.hasAcc('frost_charm') && chance(0.2)) e.slowT = 2.5; if (P.hasAcc('thunder_orb') && chance(0.1)) chain(P, e); }
        hitstop(0.025); sfx(pick(['hit0', 'hit1']), { vol: 0.5 });
        if (--q.pierce <= 0) { q.life = 0; break; }
      }
    } else if (P && !P.dead) {
      let touch;
      if (q.rect) touch = Math.abs(P.x - q.x) < q.rect.w / 2 + P.w / 2 && P.y > q.y - q.rect.h && P.y - P.h < q.y;
      else touch = boxDist(P, q.x, q.y) < q.r;
      if (touch && P.hurt(q.dmg.dmg, q.x)) { if (!q.rect && !q.ground) { q.life = 0; if (q.aoe) explode(q.x, q.y, q.aoe, q.dmg.dmg, 'e', q.color); } }
    }
    if (q.life <= 0 && q.onEnd) q.onEnd(q);
  }
  G.projs = G.projs.filter((q) => q.life > 0);
}
export function drawProjs(ctx) {
  for (const q of G.projs) {
    const ang = Math.atan2(q.vy, q.vx);
    if (q.delay > 0) { // 경고 표시
      if (q.rect) { ctx.globalAlpha = Math.floor(q.delay * 12) % 2 ? 0.45 : 0.2; ctx.fillStyle = q.color || '#ff3a3a'; ctx.fillRect(q.x - q.rect.w / 2, q.y - q.rect.h, q.rect.w, q.rect.h); ctx.globalAlpha = 1; }
      else if (q.warn) { ctx.globalAlpha = 0.5; ctx.fillStyle = '#ff3a3a'; ctx.fillRect(q.warn.x - 6, q.warn.y - 2, 12, 2); ctx.globalAlpha = 1; }
      continue;
    }
    switch (q.kind) {
      case 'arrow': drawRot(ctx, FR.weapon_arrow, q.x, q.y, ang + Math.PI / 2, 0.9); break;
      case 'axe': drawRot(ctx, FR[q.spr] || FR.weapon_throwing_axe, q.x, q.y, q.spin); break;
      case 'orb': case 'fire': case 'ice': case 'dark': case 'poison': {
        const c = q.color || { fire: '#ff7a2a', ice: '#9fe8ff', dark: '#c060ff', poison: '#9adf4a' }[q.kind] || '#ff8a4a';
        const r = q.r;
        ctx.fillStyle = c; ctx.fillRect(Math.round(q.x - r), Math.round(q.y - r + 1), r * 2, r * 2 - 2); ctx.fillRect(Math.round(q.x - r + 1), Math.round(q.y - r), r * 2 - 2, r * 2);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(q.x - r / 2), Math.round(q.y - r / 2), Math.max(1, r - 1), Math.max(1, r - 1));
        if (Math.random() < 0.4) burst(q.x, q.y, { n: 1, color: c, spd: [5, 20], life: [0.15, 0.3], grav: 0 });
        addLight(q.x, q.y, 18 + r * 3, 0.7); break;
      }
      case 'beam': {
        ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(ang);
        ctx.strokeStyle = q.color || '#e8f4ff'; ctx.lineWidth = 3; ctx.globalAlpha = Math.min(1, q.life * 4);
        ctx.beginPath(); ctx.arc(-4, 0, q.r + 2, -1.1, 1.1); ctx.stroke(); ctx.restore(); ctx.globalAlpha = 1;
        addLight(q.x, q.y, 22, 0.5); break;
      }
      case 'rock': {
        const r = q.r; ctx.fillStyle = '#7a6a5a'; ctx.fillRect(q.x - r, q.y - r, r * 2, r * 2); ctx.fillStyle = '#a8968a'; ctx.fillRect(q.x - r, q.y - r, r * 2, 2); ctx.fillStyle = '#4a3a30'; ctx.fillRect(q.x - r, q.y + r - 2, r * 2, 2);
        if (q.crystal) { ctx.fillStyle = '#5ff0e0'; ctx.fillRect(q.x - 1, q.y - r - 2, 3, 4); }
        break;
      }
      case 'wave': {
        ctx.fillStyle = q.side === 'p' ? '#f4e8c8' : '#ff7a4a';
        for (let i = 0; i < 4; i++) ctx.fillRect(q.x - 6 + i * 3, q.y - 4 - ((i + Math.floor(q.spin)) % 3) * 3, 2, 4 + ((i + Math.floor(q.spin)) % 3) * 3);
        addLight(q.x, q.y - 6, 20, 0.4); break;
      }
      case 'pillar': {
        const a = Math.min(1, q.life * 3);
        ctx.globalAlpha = a; ctx.fillStyle = q.color || '#ff6a2a'; ctx.fillRect(q.x - q.rect.w / 2, q.y - q.rect.h, q.rect.w, q.rect.h);
        ctx.fillStyle = '#fff2b0'; ctx.fillRect(q.x - q.rect.w / 4, q.y - q.rect.h, q.rect.w / 2, q.rect.h); ctx.globalAlpha = 1;
        addLight(q.x, q.y - q.rect.h / 2, 50, 0.8); break;
      }
      case 'skull': drawFrame(ctx, FR.skull, q.x, q.y + 8, { img: IMG.purple, alpha: 0.9 }); addLight(q.x, q.y, 20, 0.6); break;
    }
  }
}

// ---------- 손에 든 무기 그리기 ----------
export function drawWeapon(ctx, p, ghost = false) {
  const w = p.weapon; if (!w) return; const d = wDef(w), t = wType(w); const f = FR[d.spr]; const h = p.hand;
  const alpha = ghost ? 0.5 : 1;
  if (t.kind === 'bow') {
    drawRot(ctx, f, h.x + Math.cos(p.aim) * 5, h.y + Math.sin(p.aim) * 5, p.aim, 0.9, IMG.sheet, alpha);
    if (p.charge > 0) {
      const back = 6 - p.charge * 6;
      drawRot(ctx, FR.weapon_arrow, h.x + Math.cos(p.aim) * back, h.y + Math.sin(p.aim) * back, p.aim + Math.PI / 2, 0.8, p.charge >= 1 ? IMG.gold : IMG.sheet);
      if (p.charge >= 1) addLight(h.x, h.y, 22, 0.6);
    }
    return;
  }
  let ang = p.aim, off = 0;
  if (t.kind === 'melee' || t.kind === 'throw') {
    p.wAng += ((p.swingSide * 1.75) - p.wAng) * 0.45;
    ang = p.aim + p.wAng * (t.kind === 'throw' ? 0.5 : 1);
    if (p.act && (p.act.k === 'spin' || p.act.k === 'storm')) ang = G.t * 30;
  } else if (t.kind === 'thrust') { off = p.thrust * 12 - 2; }
  else if (t.kind === 'staff') { ang = p.aim - 0.25 * p.face; off = -2; }
  drawHeld(ctx, f, h.x + Math.cos(p.aim) * off, h.y + Math.sin(p.aim) * off, ang, { grip: t.kind === 'staff' ? 9 : 4, alpha });
  if (d.r === 3) addLight(h.x, h.y, 26, 0.5);
}
