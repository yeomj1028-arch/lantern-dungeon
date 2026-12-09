// 플레이어: 이동·점프·대시·피격·능력치
import { G, TILE, notify } from './state.js';
import { I, moveX, wantDown, hit, down } from './input.js';
import { moveBody, onSpike, PLAT } from './level.js';
import { charAnims, drawFrame, IMG } from './assets.js';
import { HEROES, ACCS } from './data.js';
import { upLv, traitLv } from './save.js';
import { burst, dust, dmgText, addShake, hitstop, addLight, ring, floatText } from './fx.js';
import { sfx, blip } from './audio.js';
import { makeWeapon, updateWeapon, drawWeapon, dashHits, explode } from './weapons.js';
import { approach, clamp } from './util.js';
import { onPlayerDeath } from './game.js';

const GRAV = 1100, JUMP = 385, JUMP2 = 350, MAXFALL = 430, RUN = 112;

export class Player {
  constructor(heroId) {
    this.hero = heroId; this.def = HEROES[heroId]; this.anims = charAnims(this.def.spr);
    this.x = 0; this.y = 0; this.w = 10; this.h = 18; this.vx = 0; this.vy = 0; this.drop = 0;
    this.face = 1; this.aim = 0; this.onGround = false;
    const w = makeWeapon(this.def.weapon, false); w.starter = true;
    this.weapons = [w, null]; this.cur = 0;
    this.accs = []; this.inv = 0; this.dashT = 0; this.dvx = 0; this.dvy = 0; this.dashSkill = false;
    this.coyote = 0; this.jbuf = 0; this.jumps = 0; this.defT = 0; this.animT = 0; this.hurtT = 0;
    this.atkCd = 0; this.skillCd = 0; this.charge = 0; this.swingSide = 1; this.wAng = 1.7; this.thrust = 0; this.act = null;
    this.skullStack = 0; this.dead = false; this.spikeCd = 0; this.ghostT = 0;
    this.calc(); this.hp = this.s.maxHp;
    this.potions = 1 + upLv('potion');
    this.dashN = this.s.dashMax; this.dashRegenT = 0;
  }
  get weapon() { return this.weapons[this.cur]; }
  hasAcc(id) { return this.accs.some((a) => a.id === id); }
  get accSlots() { return 4 + upLv('slot'); }
  calc() {
    const lv = traitLv(this.hero);
    const s = { maxHp: 80 + 8 * upLv('hp'), atk: 1 + 0.05 * upLv('atk'), spd: 1, crit: 0.05 + 0.04 * upLv('crit'), critDmg: 0, move: 1, dashMax: 2 + upLv('dash'),
      def: 0, gold: 1, magic: 1, heal: 0, jumps: 2, dashRegen: 1, airMove: 1, guard: 0, chestGold: 1, killGold: 0, light: 1 };
    if (this.hero === 'aren') s.guard = [0.3, 0.45, 0.6][lv];
    if (this.hero === 'rine') { s.dashMax += 1; s.airMove += [0.15, 0.25, 0.35][lv]; }
    if (this.hero === 'bark') { s.maxHp += [20, 30, 40][lv]; s.chestGold = [2, 2.5, 3][lv]; }
    if (this.hero === 'momo') { s.magic += [0.3, 0.45, 0.6][lv]; s.maxHp -= 15; }
    if (this.hero === 'koko') { s.crit += [0.15, 0.2, 0.25][lv]; s.killGold = [0.5, 0.75, 1][lv]; }
    const w = this.weapon;
    if (w) for (const b of w.bonus) {
      if (b.k === 'atk') s.atk += b.v / 100; if (b.k === 'spd') s.spd += b.v / 100; if (b.k === 'crit') s.crit += b.v / 100;
      if (b.k === 'move') s.move += b.v / 100; if (b.k === 'hp') s.maxHp += b.v; if (b.k === 'heal') s.heal += b.v;
    }
    const A = (id) => this.hasAcc(id);
    if (A('feather_boots')) s.dashMax += 1; if (A('magnet')) s.gold += 0.2; if (A('swift_glove')) s.spd += 0.18; if (A('giant_belt')) s.maxHp += 25;
    if (A('eagle_eye')) s.crit += 0.1; if (A('wind_cape')) s.move += 0.15; if (A('iron_shield')) s.def += 0.15; if (A('lucky_coin')) s.gold += 0.1;
    if (A('cloud_shoes')) s.jumps = 3; if (A('rage_rune')) s.critDmg += 0.5; if (A('lantern')) s.light = 1.35;
    if (A('skull_neck')) s.atk += Math.min(0.25, this.skullStack * 0.005);
    const f = G.run ? G.run.food : null;
    if (f) { s.maxHp += f.hp || 0; s.atk += (f.atk || 0) / 100; s.spd += (f.spd || 0) / 100; s.crit += (f.crit || 0) / 100; s.dashRegen += (f.dashRegen || 0) / 100; }
    const old = this.s ? this.s.maxHp : s.maxHp;
    this.s = s;
    if (this.hp !== undefined) { if (s.maxHp > old) this.hp += s.maxHp - old; this.hp = Math.min(this.hp, s.maxHp); }
    if (this.dashN !== undefined) this.dashN = Math.min(this.dashN, s.dashMax);
  }
  get hand() { return { x: this.x + this.face * 2, y: this.y - 9 }; }
  atkMul() { return this.hasAcc('berserk_helm') && this.hp <= this.s.maxHp * 0.5 ? 1.35 : 1; }

  update(dt, room, controls = true) {
    const s = this.s;
    this.inv -= dt; this.defT -= dt; this.drop -= dt; this.spikeCd -= dt; this.animT += dt; this.hurtT -= dt;
    // 조준
    const hd = this.hand;
    if (I.touch) {
      let best = null, bd = 220;
      for (const e of G.enemies) { if (e.dead) continue; const d = Math.hypot(e.x - this.x, e.y - e.h / 2 - hd.y); if (d < bd) { bd = d; best = e; } }
      this.aim = best ? Math.atan2(best.y - best.h / 2 - hd.y, best.x - hd.x) : (this.face > 0 ? 0 : Math.PI);
      if (!best && moveX()) this.face = moveX();
    } else this.aim = Math.atan2(I.wy - hd.y, I.wx - hd.x);
    if (!I.touch || G.enemies.some((e) => !e.dead)) this.face = Math.cos(this.aim) >= 0 ? 1 : -1;
    const mx = controls ? moveX() : 0;
    // 대시 충전
    if (this.dashN < s.dashMax) { this.dashRegenT += dt * s.dashRegen; if (this.dashRegenT >= 0.9) { this.dashRegenT = 0; this.dashN++; } }
    if (this.dashT > 0) {
      this.dashT -= dt; this.vx = this.dvx; this.vy = this.dvy;
      this.ghostT -= dt; if (this.ghostT <= 0) { this.ghostT = 0.03; G.fx.push({ k: 'ghost', x: this.x, y: this.y, f: this.frame(), flip: this.face < 0, t: 0.2, max: 0.2 }); }
      dashHits(this);
      if (this.dashT <= 0) { this.vx *= 0.35; this.vy *= 0.3; this.dashSkill = false; }
    } else {
      const air = !this.onGround;
      const sp = RUN * s.move * (air ? s.airMove : 1);
      this.vx = approach(this.vx, mx * sp, (this.onGround ? 1500 : 1000) * dt);
      this.vy = Math.min(MAXFALL, this.vy + GRAV * dt);
    }
    // 점프
    if (this.onGround) { this.coyote = 0.1; this.jumps = 0; } else this.coyote -= dt;
    if (controls && (hit('jump') || hit('up'))) this.jbuf = 0.12; else this.jbuf -= dt;
    if (this.jbuf > 0 && this.dashT <= 0) {
      const onPlat = this.onGround && room.get(Math.floor(this.x / TILE), Math.floor((this.y + 1) / TILE)) === PLAT;
      if (wantDown() && onPlat) { this.drop = 0.22; this.jbuf = 0; this.vy = 60; }
      else if (this.coyote > 0) { this.vy = -JUMP; this.coyote = 0; this.jumps = 1; this.jbuf = 0; dust(this.x, this.y); blip(320, 0.05); }
      else if (this.jumps < s.jumps) { this.jumps = Math.max(this.jumps, 1) + 1; this.vy = -JUMP2; this.jbuf = 0; ring(this.x, this.y, 2, 12, '#ffffff', 0.2, 1); blip(460, 0.05); }
    }
    if ((I.released.has('jump') || I.released.has('up')) && this.vy < -140 && this.dashT <= 0) this.vy = -140;
    // 대시
    if (controls && hit('dash') && this.dashN >= 1 && this.dashT <= 0) {
      let dx = Math.cos(this.aim), dy = Math.sin(this.aim);
      if (I.touch) { dx = mx || this.face; dy = I.stick.active ? clamp(I.stick.y, -1, 1) : 0; const L = Math.hypot(dx, dy); dx /= L; dy /= L; }
      this.startDash(dx, dy, 430, 0.15); this.dashN--;
    }
    if (controls && hit('potion')) this.usePotion();
    const wasGround = this.onGround, fallV = this.vy;
    moveBody(this, dt, room);
    if (!wasGround && this.onGround && fallV > 250) dust(this.x, this.y, 5);
    if (onSpike(this, room) && this.spikeCd <= 0) { this.spikeCd = 0.5; if (this.hurt(10, this.x - this.face, { spike: true })) this.vy = -280; }
    if (controls) updateWeapon(this, dt);
    // 등불 빛
    addLight(this.x, this.y - 12, 140 * s.light, 1);
  }
  startDash(dx, dy, speed, dur) {
    this.dashT = dur; this.dvx = dx * speed; this.dvy = dy * speed; this.inv = Math.max(this.inv, dur + 0.06);
    this.dashHit = new Set(); sfx('whoosh', { vol: 0.5, rate: 1.3 });
  }
  usePotion() {
    if (this.potions <= 0) { notify('물약이 없다', '#ff8a8a', 1.2); return; }
    if (this.hp >= this.s.maxHp) { notify('체력이 가득 찼다', '#cccccc', 1.2); return; }
    this.potions--; this.heal(Math.round(this.s.maxHp * (0.3 + 0.1 * upLv('potpow'))));
    sfx('heal'); burst(this.x, this.y - 10, { n: 14, color: ['#ff5a6a', '#ffb0b8'], up: 60, grav: -40 });
  }
  heal(n) {
    n = Math.min(n, this.s.maxHp - this.hp); if (n <= 0) return;
    this.hp += n; dmgText(this.x, this.y - 22, Math.round(n), { heal: true });
  }
  hurt(dmg, sx, opts = {}) {
    if (this.dead || this.inv > 0 || this.dashT > 0 || G.god || G.cut) return false;
    let d = dmg * (1 - this.s.def); if (this.defT > 0) d *= 1 - this.s.guard;
    d = Math.max(1, Math.round(d)); this.hp -= d;
    this.inv = 0.85; this.hurtT = 0.25; if (this.s.guard) this.defT = 2;
    this.vx = Math.sign(this.x - sx || 1) * 150; this.vy = -170;
    dmgText(this.x, this.y - 22, d, { color: '#ff4a4a' });
    addShake(0.4); hitstop(0.07); G.redFlash = 0.35; sfx('hurt');
    burst(this.x, this.y - 9, { n: 10, color: ['#ff4a4a', '#a01020'] });
    if (this.hasAcc('thorn_mail')) { ring(this.x, this.y - 9, 4, 50, '#c8d870', 0.3); for (const e of G.enemies) if (!e.dead && Math.hypot(e.x - this.x, e.y - this.y) < 54) e.hurt(20, { kx: Math.sign(e.x - this.x) * 120 }); }
    if (this.hp <= 0) this.die();
    return true;
  }
  die() {
    const ph = this.accs.findIndex((a) => a.id === 'phoenix');
    if (ph >= 0) { this.accs.splice(ph, 1); this.calc(); this.revive(0.5, '불사조 깃털이 타올랐다!'); return; }
    if (upLv('feather') && G.run && !G.run.featherUsed) { G.run.featherUsed = true; this.revive(0.4, '부활 깃털의 힘으로 일어났다!'); return; }
    this.hp = 0; this.dead = true; sfx('gameover');
    burst(this.x, this.y - 10, { n: 30, color: ['#ffd34a', '#ff7a1a', '#ffffff'], spd: [40, 180] });
    onPlayerDeath();
  }
  revive(r, msg) {
    this.hp = Math.round(this.s.maxHp * r); this.inv = 2.2; notify(msg, '#ffcf6a', 2.5);
    ring(this.x, this.y - 10, 4, 80, '#ffcf6a', 0.6, 3); burst(this.x, this.y - 10, { n: 30, color: ['#ffcf6a', '#ff8a3a'], up: 80 }); sfx('evolve');
    for (const e of G.enemies) if (!e.dead && Math.hypot(e.x - this.x, e.y - this.y) < 90) e.hurt(30, { kx: Math.sign(e.x - this.x) * 200 });
  }
  onKill(e) {
    if (this.hasAcc('fang')) this.heal(2);
    if (this.s.heal) this.heal(this.s.heal);
    if (this.hasAcc('skull_neck') && this.skullStack < 50) { this.skullStack++; this.calc(); }
    if (this.hasAcc('ember_ring')) explode(e.x, e.y - e.h / 2, 34, Math.round(15 * this.s.atk), 'p', '#ff7b3a');
  }
  frame() {
    const a = this.anims;
    if (this.hurtT > 0 && a.hit) return a.hit[0];
    if (!this.onGround) return a.run[1];
    const moving = Math.abs(this.vx) > 15;
    const arr = moving ? a.run : a.idle; return arr[Math.floor(this.animT * (moving ? 11 : 6)) % arr.length];
  }
  draw(ctx) {
    if (this.dead) return;
    if (this.inv > 0 && this.dashT <= 0 && Math.floor(this.inv * 18) % 2 === 0) return drawWeapon(ctx, this, true);
    const behind = Math.sin(this.aim) < -0.3;
    if (behind) drawWeapon(ctx, this);
    drawFrame(ctx, this.frame(), this.x, this.y + 1, { flip: this.face < 0 });
    if (this.dashT > 0) drawFrame(ctx, this.frame(), this.x, this.y + 1, { flip: this.face < 0, img: IMG.white, alpha: 0.5 });
    if (!behind) drawWeapon(ctx, this);
  }
}
