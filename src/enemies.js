// 적 AI와 보스 패턴
import { G, TILE, notify } from './state.js';
import { ENEMIES, BOSSES } from './data.js';
import { BOSS_RAGE } from './story.js';
import { charAnims, drawFrame, IMG, FR } from './assets.js';
import { moveBody, groundAhead } from './level.js';
import { burst, dust, dmgText, addShake, hitstop, ring, addLight } from './fx.js';
import { sfx, boom } from './audio.js';
import { shoot, explode } from './weapons.js';
import { rand, randi, pick, clamp, chance } from './util.js';
import { dropGold, dropEmbers, onBossDeath, onEnemyKilled } from './game.js';

const GRAV = 1100;
export function spawnEnemy(type, x, y, o = {}) { const e = new Enemy(type, x, y, o); G.enemies.push(e); return e; }
export function spawnBoss(id, x, y) { const b = new Boss(id, x, y); G.enemies.push(b); return b; }
const aliveCount = () => G.enemies.filter((e) => !e.dead).length;

export class Enemy {
  constructor(type, x, y, { elite = false, floor = 1, spawn = 0.6, minion = false } = {}) {
    const d = (this.def = ENEMIES[type]); this.type = type; this.anims = charAnims(d.spr);
    this.scale = elite ? 1.4 : 1; this.w = d.w * this.scale; this.h = d.h * this.scale;
    const fm = 1 + 0.5 * (floor - 1);
    this.maxHp = this.hp = Math.round(d.hp * fm * (elite ? 4 : 1) * (minion ? 0.6 : 1));
    this.dmg = Math.round(d.dmg * (1 + 0.25 * (floor - 1)) * (elite ? 1.3 : 1));
    this.spd = d.spd; this.elite = elite; this.minion = minion; this.floor = floor;
    this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.face = 1; this.onGround = false;
    this.state = 'idle'; this.st = 0; this.cd = rand(0.8, 2); this.flash = 0; this.slowT = 0; this.animT = rand(5); this.tpCd = 0;
    this.dead = false; this.spawning = spawn; this.hot = false; this.hpShow = 0;
    this.fly = d.ai === 'flyer';
  }
  get cx() { return this.x; }
  get cy() { return this.y - this.h / 2; }
  update(dt, room) {
    if (this.spawning > 0) { this.spawning -= dt; if (this.spawning <= 0) this.spawning = 0; if (Math.random() < 0.5) burst(this.x, this.y - 4, { n: 1, color: ['#b35cff', '#e0b0ff'], spd: [10, 40], ang: -Math.PI / 2, spread: 0.8, grav: -60 }); return; }
    this.flash -= dt; this.slowT -= dt; this.cd -= dt; this.animT += dt; this.tpCd -= dt; this.hpShow -= dt;
    const k = this.slowT > 0 ? 0.5 : 1; const ddt = dt * k;
    this.ai(ddt, room);
    if (this.fly) {
      this.x += this.vx * ddt; this.y += this.vy * ddt;
      if (!this.boss) { this.x = clamp(this.x, 24, room.pw - 24); this.y = clamp(this.y, 30, room.ph - 20); }
    } else {
      this.vy = Math.min(450, this.vy + GRAV * ddt);
      moveBody(this, ddt, room);
      if (this.y > room.ph + 40) { this.dead = true; return; }
    }
    // 접촉 피해
    const P = G.player;
    if (P && !P.dead && (this.hot || this.boss) && Math.abs(P.x - this.x) < (P.w + this.w) / 2 && P.y > this.y - this.h && P.y - P.h < this.y)
      P.hurt(this.hot ? this.dmg : Math.round(this.dmg * 0.6), this.x);
  }
  ai(dt, room) {
    const P = G.player; const dx = P.x - this.x, dy = (P.y - 9) - this.cy, adx = Math.abs(dx);
    const s = this; const ai = this.def.ai;
    if (s.state === 'stun') { s.st -= dt; s.vx *= 0.85; s.hot = false; if (s.st <= 0) s.state = 'idle'; return; }
    switch (ai) {
      case 'walker': {
        if (s.state === 'wind') { s.vx = 0; s.st -= dt; if (s.st <= 0) { s.state = 'lunge'; s.st = 0.22; s.vx = s.face * s.spd * 3.4; s.hot = true; sfx('swing', { vol: 0.25, rate: 0.8 }); } }
        else if (s.state === 'lunge') { s.st -= dt; if (s.st <= 0) { s.state = 'rest'; s.st = 0.45; s.hot = false; } }
        else if (s.state === 'rest') { s.vx *= 0.8; s.st -= dt; if (s.st <= 0) s.state = 'idle'; }
        else {
          s.face = dx > 0 ? 1 : -1;
          s.vx = adx > 10 ? s.face * s.spd : 0;
          if (s.onGround && (s.hitWall || (s.def.jumpy && dy < -40 && chance(0.03)) || (dy < -50 && chance(0.008)))) s.vy = -380;
          if (adx < 26 + s.w / 2 && Math.abs(dy) < 22 && s.cd <= 0) { s.state = 'wind'; s.st = 0.38; s.cd = 1.4; }
        }
        break;
      }
      case 'hopper': {
        s.hot = !s.onGround;
        if (s.onGround) { s.vx *= 0.75; s.st -= dt; if (s.st <= 0) { s.vy = -260 - rand(80); s.face = dx > 0 ? 1 : -1; s.vx = s.face * s.spd; s.st = rand(0.6, 1.2); } }
        break;
      }
      case 'charger': {
        if (s.state === 'wind') { s.vx = 0; s.st -= dt; if (Math.random() < 0.3) dust(s.x - s.face * 5, s.y, 1); if (s.st <= 0) { s.state = 'charge'; s.st = 0.9; s.hot = true; sfx('whoosh', { vol: 0.4, rate: 0.7 }); } }
        else if (s.state === 'charge') { s.vx = s.face * 270; s.st -= dt; if (Math.random() < 0.5) dust(s.x, s.y, 1); if (s.hitWall) { addShake(0.25); s.state = 'stun'; s.st = 0.8; s.hot = false; sfx('clang', { vol: 0.4 }); } else if (s.st <= 0) { s.state = 'rest'; s.st = 0.6; s.hot = false; } }
        else if (s.state === 'rest') { s.vx *= 0.8; s.st -= dt; if (s.st <= 0) s.state = 'idle'; }
        else { s.face = dx > 0 ? 1 : -1; s.vx = adx > 20 ? s.face * s.spd : 0; if (s.onGround && s.hitWall) s.vy = -360; if (Math.abs(dy) < 28 && adx < 220 && s.cd <= 0) { s.state = 'wind'; s.st = 0.55; s.cd = 2.2; } }
        break;
      }
      case 'shooter': case 'caster': {
        s.face = dx > 0 ? 1 : -1;
        if (s.state === 'wind') { s.vx = 0; s.st -= dt; if (s.st <= 0) { s.state = 'idle'; s.fire(P); } break; }
        if (adx < 90) s.vx = -s.face * s.spd; else if (adx > 170) s.vx = s.face * s.spd; else s.vx = 0;
        if (s.vx && !groundAhead(s, Math.sign(s.vx), room)) s.vx = 0;
        if (s.onGround && s.hitWall) s.vy = -340;
        if (s.cd <= 0 && adx < 280 && Math.abs(dy) < 160) { s.state = 'wind'; s.st = 0.5; s.cd = ai === 'caster' ? 2.6 : 2.1; }
        break;
      }
      case 'flyer': {
        const tx = P.x - Math.sign(dx || 1) * 70, ty = P.y - 70 + Math.sin(s.animT * 2) * 15;
        s.vx += clamp(tx - s.x, -1, 1) * 260 * dt; s.vy += clamp(ty - s.y, -1, 1) * 260 * dt;
        s.vx *= 0.96; s.vy *= 0.96; s.face = dx > 0 ? 1 : -1;
        if (s.state === 'wind') { s.st -= dt; if (s.st <= 0) { s.state = 'idle'; s.fire(P); } }
        else if (s.cd <= 0) { s.state = 'wind'; s.st = 0.4; s.cd = 2.4; }
        break;
      }
      case 'summoner': {
        s.face = dx > 0 ? 1 : -1; s.vx = 0;
        if (s.state === 'wind') { s.st -= dt; if (s.st <= 0) { s.state = 'idle'; const n = G.enemies.filter((e) => !e.dead && e.minion).length; if (n < 4) for (let i = 0; i < 2; i++) spawnEnemy(pick(['skelet', 'tiny_zombie']), s.x + (i ? 20 : -20), s.y, { floor: s.floor, minion: true, spawn: 0.5 }); } }
        else if (s.cd <= 0) { s.state = 'wind'; s.st = 0.8; s.cd = 4.5; }
        if (adx < 70 && Math.abs(dy) < 40 && s.tpCd <= 0) {
          const spots = room.standSpots(3).filter((p) => Math.abs(p.x - P.x) > 140);
          if (spots.length) { burst(s.x, s.cy, { n: 12, color: '#b35cff' }); const p = pick(spots); s.x = p.x; s.y = p.y; s.tpCd = 3; burst(s.x, s.cy, { n: 12, color: '#b35cff' }); sfx('whoosh', { vol: 0.3 }); }
        }
        break;
      }
      case 'bomber': {
        if (s.state === 'fuse') { s.vx = 0; s.st -= dt; s.flash = Math.floor(s.st * 14) % 2 ? 0.05 : 0; if (s.st <= 0) { s.dead = true; explode(s.x, s.cy, 40, s.dmg, 'e', '#ff8a2a'); dropGold(s.x, s.cy, s.def.gold); onEnemyKilled(s); } }
        else { s.face = dx > 0 ? 1 : -1; s.vx = s.face * s.spd; if (s.onGround && s.hitWall) s.vy = -360; if (Math.hypot(dx, dy) < 28) { s.state = 'fuse'; s.st = 0.65; sfx('click', { rate: 0.6 }); } }
        break;
      }
      case 'leaper': {
        s.hot = !s.onGround && s.state === 'leap';
        if (s.state === 'wind') { s.vx = 0; s.st -= dt; if (s.st <= 0) { s.state = 'leap'; s.vy = -430; s.vx = clamp(dx / 0.8, -230, 230); s.st = 0.15; } }
        else if (s.state === 'leap') { s.st -= dt; if (s.onGround && s.st <= 0) { s.state = 'idle'; s.vx = 0; dust(s.x, s.y, 6); } }
        else { s.face = dx > 0 ? 1 : -1; s.vx = adx > 30 ? s.face * s.spd * 0.6 : 0; if (s.onGround && s.cd <= 0 && adx < 220) { s.state = 'wind'; s.st = 0.45; s.cd = 1.9; } }
        break;
      }
    }
  }
  fire(P) {
    const a = Math.atan2(P.y - 9 - this.cy, P.x - this.x); const ai = this.def.ai;
    if (ai === 'caster') {
      if (chance(0.5)) for (let i = -1; i <= 1; i++) shoot('e', 'dark', this.x, this.cy, a + i * 0.25, 120, { dmg: this.dmg, r: 3, life: 3 });
      else shoot('e', 'dark', this.x, this.cy - 6, a, 80, { dmg: this.dmg, r: 4, life: 4, homing: 1.6 });
      sfx('ice', { vol: 0.3, rate: 0.7 });
    } else {
      const kind = this.def.proj || 'fire';
      shoot('e', kind, this.x, this.cy, a, 150, { dmg: this.dmg, r: 3, life: 3 }); sfx(kind === 'ice' ? 'ice' : 'whoosh', { vol: 0.3 });
    }
  }
  hurt(dmg, { crit = false, kx = 0, ky = 0 } = {}) {
    if (this.dead || this.spawning > 0 || this.inv) return;
    this.hp -= dmg; this.flash = 0.1; this.hpShow = 2;
    dmgText(this.x, this.y - this.h - 4, dmg, { crit });
    const res = this.boss ? 0.05 : this.elite ? 0.4 : 1;
    this.vx += kx * res; if (!this.fly) this.vy += ky * res; else this.vy += ky * res * 0.5;
    if (!this.boss && !this.elite && this.state !== 'charge' && this.state !== 'fuse' && kx) { this.state = 'stun'; this.st = 0.14; this.hot = false; }
    burst(this.x, this.cy, { n: crit ? 8 : 4, color: crit ? ['#ffd23a', '#ffffff'] : ['#ffffff', '#ff8a8a'], spd: [40, 140] });
    if (this.hp <= 0) this.die();
  }
  die() {
    this.dead = true; this.hot = false;
    burst(this.x, this.cy, { n: this.boss ? 60 : 16, color: ['#ffffff', '#c8c8d8', '#8a7a9a', '#ff9a6a'], spd: [50, 200], size: [1, 4] });
    sfx(pick(['kill0', 'kill1']), { vol: 0.6 }); hitstop(this.elite ? 0.08 : 0.03);
    if (this.boss) { onBossDeath(this); return; }
    dropGold(this.x, this.cy, Math.round((this.def.gold + this.floor * 2) * (this.elite ? 4 : 1) * (this.minion ? 0.3 : 1)));
    if (this.elite) dropEmbers(this.x, this.cy, randi(1, 2));
    onEnemyKilled(this);
  }
  frame() {
    const a = this.anims; const moving = Math.abs(this.vx) > 8 || this.fly;
    const arr = moving ? a.run : a.idle; return arr[Math.floor(this.animT * (moving ? 10 : 6)) % arr.length];
  }
  draw(ctx) {
    if (this.spawning > 0) {
      const t = this.spawning; ctx.strokeStyle = '#b35cff'; ctx.lineWidth = 2; ctx.globalAlpha = 0.8;
      ctx.beginPath(); ctx.ellipse(this.x, this.y - 2, 10 + Math.sin(t * 20) * 2, 3, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
      addLight(this.x, this.y - 6, 26, 0.6); return;
    }
    const f = this.frame(), flip = this.face < 0, sc = this.scale, by = this.y + 1;
    if (this.elite) for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) drawFrame(ctx, f, this.x + ox, by + oy, { flip, scale: sc, img: IMG.gold });
    let img = IMG.sheet;
    if (this.flash > 0) img = IMG.white;
    drawFrame(ctx, f, this.x, by, { flip, scale: sc, img });
    if ((this.state === 'wind' || this.state === 'fuse') && Math.floor(G.t * 16) % 2 === 0) drawFrame(ctx, f, this.x, by, { flip, scale: sc, img: IMG.red, alpha: 0.6 });
    if (this.slowT > 0) drawFrame(ctx, f, this.x, by, { flip, scale: sc, img: IMG.white, alpha: 0.25 });
    if (this.phase2) drawFrame(ctx, f, this.x, by, { flip, scale: sc, img: IMG.red, alpha: 0.25 + Math.sin(G.t * 8) * 0.15 });
    if (!this.boss && this.hpShow > 0 && this.hp < this.maxHp) {
      const w = Math.max(12, this.w + 4), x = Math.round(this.x - w / 2), y = Math.round(this.y - this.h * 1.0 - 6);
      ctx.fillStyle = '#1a0a10'; ctx.fillRect(x - 1, y - 1, w + 2, 4); ctx.fillStyle = '#ff3a4a'; ctx.fillRect(x, y, Math.ceil(w * this.hp / this.maxHp), 2);
    }
  }
}

// ---------- 보스 ----------
export class Boss extends Enemy {
  constructor(id, x, y) {
    super('skelet', x, y, { spawn: 0 });
    const d = (this.bdef = BOSSES[id]); this.id = id; this.boss = true;
    this.anims = charAnims(d.spr); this.scale = d.scale; this.w = d.w; this.h = d.h;
    this.maxHp = this.hp = d.hp; this.dmg = d.dmg; this.spd = 45; this.fly = !!d.fly;
    this.pat = null; this.pt = 0; this.ps = 0; this.idleT = 1.6; this.last = null; this.phase = 1; this.patterns = [...d.patterns];
    this.def = { ai: 'boss', gold: 0 };
  }
  update(dt, room) {
    this.room = room;
    if (G.cut) { this.flash -= dt; this.animT += dt; if (!this.fly) { this.vy = Math.min(450, this.vy + GRAV * dt); this.vx = 0; moveBody(this, dt, room); } return; }
    super.update(dt, room);
    if (this.dead && this.hp > 0) this.dead = false; // 보스는 방 밖으로 떨어져도 사라지지 않음
    if (!(this.pat === 'dive' && this.ps <= 2)) { this.x = clamp(this.x, this.w / 2 + TILE, room.pw - this.w / 2 - TILE); if (this.y > room.ph - TILE) { this.y = room.ph - TILE; this.vy = 0; } }
  }
  ai(dt, room) {
    const P = G.player; const dx = P.x - this.x;
    if (this.id === 'belgar' && this.phase === 1 && this.hp < this.maxHp * 0.5) {
      this.phase = 2; this.phase2 = true; this.patterns.push('spiral', 'summon'); this.pat = null; this.idleT = 1.4; this.vx = 0;
      this.inv = true; setTimeout(() => (this.inv = false), 1300);
      notify(BOSS_RAGE, '#ff6a5a', 3); addShake(0.9); boom({ dur: 1, freq: 120, vol: 0.6 }); sfx('boss');
      ring(this.x, this.cy, 10, 160, '#ff3a3a', 0.8, 4);
    }
    if (!this.pat) {
      this.hot = false;
      this.idleT -= dt;
      if (this.fly) { const tx = clamp(P.x + Math.sin(G.t * 0.7) * 80, 60, room.pw - 60), ty = room.ph * 0.5 + Math.sin(G.t * 1.7) * 14; this.vx += (tx - this.x) * dt * 2; this.vy += (ty - this.y) * dt * 3; this.vx *= 0.92; this.vy *= 0.92; }
      else { this.face = dx > 0 ? 1 : -1; this.vx = Math.abs(dx) > 40 ? this.face * this.spd * (this.phase2 ? 1.4 : 1) : 0; }
      if (this.idleT <= 0) {
        const opts = this.patterns.filter((p) => p !== this.last); this.pat = pick(opts); this.last = this.pat; (this.seen = this.seen || new Set()).add(this.pat); this.pt = 0; this.ps = 0; this.vx = 0;
      }
      return;
    }
    this.pt += dt;
    const done = PAT[this.pat](this, dt, P, room);
    if (done) { this.pat = null; this.hot = false; this.idleT = this.phase2 ? 0.6 : this.id === 'ghoul' ? 1.2 : 1.0; }
  }
  frame() {
    const a = this.anims; const moving = Math.abs(this.vx) > 8;
    const arr = moving ? a.run : a.idle; return arr[Math.floor(this.animT * (moving ? 9 : 5)) % arr.length];
  }
  draw(ctx) { super.draw(ctx); if (this.id === 'mor' || this.id === 'belgar') addLight(this.x, this.cy, 70, 0.6); }
}
const floorY = (room) => room.ph - TILE;
function windup(b, t) { b.vx = 0; if (Math.floor(b.pt * 14) % 2 === 0) b.flash = 0.03; if (b.pt >= t) { b.ps++; b.pt = 0; return true; } return false; }
function jumpTo(b, P, vy) { b.vy = -vy; b.vx = clamp((P.x - b.x) / (2 * vy / GRAV), -320, 320); b.face = P.x > b.x ? 1 : -1; }
function landWaves(b, dmg, both = true) {
  addShake(0.8); boom({ freq: 160, vol: 0.6 }); dust(b.x - 14, b.y, 8); dust(b.x + 14, b.y, 8);
  for (const dir of both ? [-1, 1] : [b.face]) shoot('e', 'wave', b.x + dir * 20, b.y, dir > 0 ? 0 : Math.PI, 190, { dmg, r: 8, life: 1.8, ground: true, unbreak: true });
}
function rockRain(b, room, n, dmg, P, opts = {}) {
  const xs = []; for (let i = 0; i < n; i++) xs.push(rand(40, room.pw - 40)); xs.push(P.x);
  xs.forEach((x, i) => shoot('e', opts.kind || 'rock', x, TILE + 6, Math.PI / 2, opts.vy || 40, { dmg, r: opts.r || 6, grav: opts.grav ?? 600, delay: 0.7 + i * (opts.stagger || 0.05), warn: { x, y: floorY(room) }, life: 4, crystal: chance(0.4), aoe: opts.aoe || 0, color: opts.color, unbreak: !!opts.unbreak }));
}
const PAT = {
  charge(b, dt, P) {
    if (b.ps === 0) { b.face = P.x > b.x ? 1 : -1; windup(b, b.phase2 ? 0.45 : 0.7); return false; }
    if (b.ps === 1) { b.vx = b.face * (b.id === 'ghoul' ? 300 : 350); b.hot = true; if (Math.random() < 0.6) dust(b.x, b.y, 1); if (b.hitWall || b.pt > 2.2) { b.hot = false; b.ps = 2; b.pt = 0; addShake(0.7); boom({ freq: 150, vol: 0.5 }); sfx('clang'); if (b.id === 'gorgon') rockRain(b, b.room, 3, b.dmg, P); } return false; }
    b.vx *= 0.8; return b.pt > (b.phase2 ? 0.4 : 0.9);
  },
  slam(b, dt, P) {
    if (b.ps === 0) { if (windup(b, 0.4)) jumpTo(b, P, 560); return false; }
    if (b.ps === 1) { if (b.onGround && b.pt > 0.2) { b.vx = 0; landWaves(b, b.dmg); b.ps = 2; b.pt = 0; } return false; }
    return b.pt > 0.6;
  },
  leap(b, dt, P) {
    if (b.ps === 0) { if (windup(b, 0.45)) jumpTo(b, P, 600); return false; }
    if (b.ps === 1) { b.hot = true; if (b.onGround && b.pt > 0.2) { b.vx = 0; b.hot = false; explode(b.x, b.y - 10, 56, b.dmg, 'e', '#c8a070'); landWaves(b, Math.round(b.dmg * 0.8)); b.ps = 2; b.pt = 0; } return false; }
    return b.pt > 0.7;
  },
  spit(b, dt, P) {
    if (b.ps === 0) { windup(b, 0.5); return false; }
    if (b.pt > 0.35) {
      b.pt = 0; b.ps++; const a = Math.atan2(P.y - 30 - b.cy, P.x - b.x);
      for (let i = -2; i <= 2; i++) shoot('e', 'poison', b.x + b.face * 12, b.cy - 10, a + i * 0.22, 230, { dmg: Math.round(b.dmg * 0.8), r: 4, grav: 320, life: 3 });
      sfx('whoosh', { vol: 0.4, rate: 0.6 });
    }
    return b.ps > 3;
  },
  summon(b, dt, P, room) {
    if (b.ps === 0) { windup(b, 0.6); return false; }
    if (b.ps === 1) {
      b.ps = 2; const type = { ghoul: 'tiny_zombie', mor: 'masked_orc', belgar: 'chort' }[b.id] || 'skelet';
      const n = b.id === 'ghoul' ? 3 : 2;
      if (aliveCount() < 7) for (let i = 0; i < n; i++) { const spots = room.standSpots(3); const p = pick(spots); spawnEnemy(type, p.x, p.y, { floor: b.id === 'belgar' ? 4 : b.id === 'mor' ? 3 : 1, minion: true }); }
      sfx('boss', { vol: 0.4, rate: 1.3 }); ring(b.x, b.cy, 10, 70, '#b35cff', 0.5, 3);
    }
    return b.pt > 0.8;
  },
  pound(b, dt, P, room) {
    if (b.ps === 0) { windup(b, 0.5); return false; }
    if (b.pt > 0.55) { b.pt = 0; b.ps++; addShake(0.6); boom({ freq: 140, vol: 0.5 }); dust(b.x, b.y, 10); rockRain(b, room, 3, b.dmg, P); }
    return b.ps > 3;
  },
  boulder(b, dt, P, room) {
    if (b.ps === 0) { b.face = P.x > b.x ? 1 : -1; windup(b, 0.6); return false; }
    if (b.ps === 1) {
      b.ps = 2; const t = 1.1; const vx = clamp((P.x - b.x) / t, -300, 300);
      const q = shoot('e', 'rock', b.x, b.y - b.h, 0, 0, { dmg: b.dmg, r: 9, grav: 520, bounce: 2, life: 5, unbreak: true });
      q.vx = vx; q.vy = -320;
      q.onEnd = (q) => { for (let i = 0; i < 6; i++) shoot('e', 'rock', q.x, q.y - 6, -Math.PI / 2 + (i - 2.5) * 0.4, 200, { dmg: Math.round(b.dmg * 0.6), r: 3, grav: 500, life: 2 }); };
      sfx('throw', { rate: 0.6 });
    }
    return b.pt > 0.8;
  },
  ring(b, dt, P) {
    if (b.ps === 0) { b.vx *= 0.9; b.vy *= 0.9; windup(b, 0.5); return false; }
    b.vx *= 0.9; b.vy *= 0.9;
    if (b.pt > 0.5) { b.pt = 0; b.ps++; const off = b.ps * 0.2; for (let i = 0; i < 16; i++) shoot('e', 'dark', b.x, b.cy, off + i * Math.PI / 8, 105, { dmg: b.dmg, r: 3, life: 5 }); sfx('ice', { vol: 0.35, rate: 0.6 }); }
    return b.ps > 3;
  },
  homing(b, dt, P) {
    b.vx *= 0.9; b.vy *= 0.9;
    if (b.ps === 0) { windup(b, 0.5); return false; }
    if (b.pt > 0.3) { b.pt = 0; b.ps++; shoot('e', 'skull', b.x, b.cy - 20, -Math.PI / 2 + rand(-1, 1), 100, { dmg: b.dmg, r: 5, life: 5, homing: 1.7 }); sfx('whoosh', { vol: 0.3 }); }
    return b.ps > 4;
  },
  pillars(b, dt, P, room) {
    b.vx *= 0.9; b.vy *= 0.9;
    if (b.ps === 0) { windup(b, 0.4); return false; }
    if (b.ps === 1) {
      b.ps = 2; const offs = [-120, -60, 0, 60, 120];
      offs.forEach((o, i) => shoot('e', 'pillar', clamp(P.x + o, 24, room.pw - 24), floorY(room), 0, 0, { dmg: b.dmg, rect: { w: 18, h: room.ph }, delay: 0.85 + i * 0.12, life: 0.85 + i * 0.12 + 0.45, color: '#b060ff', unbreak: true }));
      sfx('boss', { vol: 0.3, rate: 1.6 });
    }
    if (b.ps === 2 && b.pt > 1.8) { // 순간이동
      b.ps = 3; burst(b.x, b.cy, { n: 20, color: '#b060ff' }); b.x = rand(80, room.pw - 80); b.y = room.ph * 0.48; burst(b.x, b.cy, { n: 20, color: '#b060ff' }); sfx('whoosh');
    }
    return b.ps === 3;
  },
  breath(b, dt, P) {
    if (b.ps === 0) { b.face = P.x > b.x ? 1 : -1; windup(b, 0.5); return false; }
    if (b.pt > (b.phase2 ? 0.25 : 0.35)) {
      b.pt = 0; b.ps++; const a = Math.atan2(P.y - 9 - (b.cy - 10), P.x - b.x);
      for (let i = -3; i <= 3; i++) shoot('e', 'fire', b.x + b.face * 16, b.cy - 10, a + i * 0.16, 175, { dmg: b.dmg, r: 4, life: 3 });
      sfx('whoosh', { vol: 0.4, rate: 0.5 }); boom({ dur: 0.25, freq: 700, vol: 0.2 });
    }
    return b.ps > 3;
  },
  dive(b, dt, P, room) {
    if (b.ps === 0) { if (windup(b, 0.4)) { b.fly = true; b.vy = -520; b.vx = 0; } return false; }
    if (b.ps === 1) { b.vy = -520; if (b.y < -60) { b.ps = 2; b.pt = 0; b.vy = 0; b.mark = P.x; } return false; }
    if (b.ps === 2) { b.mark += clamp(P.x - b.mark, -200 * dt, 200 * dt); b.x = b.mark; G.fx.push({ k: 'warn', x: b.mark, y: floorY(room), w: b.w + 10, h: 6, color: '#ff3040', t: 0.05, max: 0.05 }); if (b.pt > (b.phase2 ? 0.9 : 1.2)) { b.ps = 3; b.fly = false; b.y = TILE + b.h + 2; b.vy = 700; b.hot = true; } return false; }
    if (b.ps === 3) { if (b.onGround) { b.hot = false; explode(b.x, b.y - 10, 64, b.dmg, 'e', '#ff5a3a'); landWaves(b, b.dmg); b.ps = 4; b.pt = 0; } return false; }
    return b.pt > 0.7;
  },
  meteor(b, dt, P, room) {
    if (b.ps === 0) { windup(b, 0.6); return false; }
    if (b.ps === 1) { b.ps = 2; rockRain(b, room, b.phase2 ? 10 : 7, b.dmg, P, { kind: 'fire', vy: 260, grav: 200, r: 6, aoe: 28, color: '#ff6a2a', stagger: 0.15, unbreak: true }); sfx('boss', { vol: 0.4, rate: 0.8 }); }
    return b.pt > 2;
  },
  spiral(b, dt) {
    if (b.ps === 0) { windup(b, 0.4); b.sa = 0; return false; }
    b.vx = 0; b.st2 = (b.st2 || 0) - dt;
    if (b.st2 <= 0) { b.st2 = 0.09; b.sa += 0.27; for (const o of [0, Math.PI]) shoot('e', 'fire', b.x, b.cy - 10, b.sa + o, 120, { dmg: b.dmg, r: 3, life: 4 }); }
    return b.pt > 2.6;
  },
};
