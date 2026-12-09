// 한 판 진행: 층·방 이동, 웨이브, 보상, 상점, 보스, 결과
import { G, TILE, notify, RARITY } from './state.js';
import { FLOORS, WEAPONS, ACCS, FOODS, ENEMIES } from './data.js';
import { NPCS, TUTORIAL, BOSS_LINES, BOSS_DEATH } from './story.js';
import { genFloor, buildRoom, neighbor, OPP, moveBody, drawRoom } from './level.js';
import { Player } from './player.js';
import { spawnEnemy, spawnBoss } from './enemies.js';
import { makeWeapon, wDef, updateProjs } from './weapons.js';
import { FR, IMG, anim, charAnims, drawFrame } from './assets.js';
import { burst, ring, addShake, floatText, addLight, text, hitstop } from './fx.js';
import { sfx, boom } from './audio.js';
import { hit } from './input.js';
import { upLv, writeSave } from './save.js';
import { rand, randi, pick, weighted, shuffle, clamp, chance } from './util.js';
import { UI } from './ui.js';
import { enterTown } from './town.js';

// ---------- 시작 ----------
export function startRun(heroId) {
  const s = G.save; s.hero = heroId;
  G.run = { hero: heroId, floor: 1, gold: 50 * upLv('sgold'), embers: 0, kills: 0, time: 0, food: {}, full: 0, featherUsed: false, bosses: [], goldTotal: 0 };
  G.player = new Player(heroId);
  G.state = 'play';
  enterFloor(1);
  if (!s.flags.tutorial) { s.flags.tutorial = true; writeSave(); UI.tutorial(TUTORIAL); }
}
export function enterFloor(n) {
  G.run.floor = n;
  G.floor = genFloor(FLOORS[n - 1]);
  enterRoom(G.floor.start, null);
  UI.floorTitle(n, FLOORS[n - 1].name);
}

// ---------- 방 입장 ----------
export function enterRoom(info, travel) {
  const F = G.floor, theme = F.def.theme;
  if (!info.room) { info.room = buildRoom(info, theme); setupObjects(info); }
  const R = info.room; G.room = R;
  G.enemies = []; G.projs = []; G.fx = []; G.texts = []; G.boss = null; G.cut = null;
  const P = G.player; P.vx = 0; P.vy = 0; P.dashT = 0; P.act = null;
  const cx = Math.floor(R.W / 2) * TILE;
  if (travel === 'R') { P.x = 26; P.y = (R.H - 1) * TILE; }
  else if (travel === 'L') { P.x = R.pw - 26; P.y = (R.H - 1) * TILE; }
  else if (travel === 'U') { P.x = cx; P.y = R.ph - 3; P.vy = -440; }
  else if (travel === 'D') { P.x = cx; P.y = 26; }
  else { P.x = info.type === 'boss' ? 60 : cx - 40; P.y = (R.H - 1) * TILE; }
  if (!info.visited) { info.visited = true; G.run.full = Math.max(0, G.run.full - 8); }
  info.seen = true; for (const d in info.doors) { const nb = neighbor(F, info, d); if (nb) nb.seen = true; }
  G.cur = info;
  R.combat = null; R.lock(false);
  if (info.type === 'combat' && !info.cleared) {
    const n = 2 + (G.run.floor >= 3 ? 1 : 0) + (chance(0.3) ? 1 : 0);
    R.combat = { wave: 0, waves: n, t: 0.5, lockPending: true, elite: false };
  }
  if (info.type === 'boss' && !info.cleared) {
    R.combat = { boss: true, lockPending: true, t: 0 };
  }
  snapCamera();
}
function setupObjects(info) {
  const R = info.room, objs = (info.data.objs = []); const cx = Math.floor(R.W / 2) * TILE, gy = (R.H - 1) * TILE;
  const fl = G.floor.n;
  switch (info.type) {
    case 'start': objs.push({ k: 'portal', x: cx + 60, y: gy }); objs.push({ k: 'sign', x: cx - 70, y: gy, text: `${fl}층 · ${G.floor.def.name}` }); break;
    case 'shop': {
      objs.push({ k: 'npc', id: 'elo', x: cx + 100, y: gy }); objs.push({ k: 'portal', x: cx - 150, y: gy });
      const disc = 1 - 0.08 * upLv('discount');
      const items = [rollItem(fl, 'weapon', 0.4), rollItem(fl, 'acc', 0.4), rollItem(fl, chance(0.5) ? 'weapon' : 'acc', 0.6)];
      items.forEach((it, i) => objs.push({ k: 'shop', x: cx - 80 + i * 50, y: gy, item: it, price: Math.round(itemPrice(it, fl) * disc) }));
      objs.push({ k: 'shop', x: cx + 60, y: gy, item: { type: 'potion' }, price: Math.round((40 + 15 * fl) * disc) });
      break;
    }
    case 'restaurant': objs.push({ k: 'npc', id: 'pong', x: cx, y: gy }); objs.push({ k: 'table', x: cx - 60, y: gy }); objs.push({ k: 'table', x: cx + 60, y: gy }); objs.push({ k: 'portal', x: cx - 150, y: gy }); info.data.menu = shuffle(Object.keys(FOODS)).slice(0, 4); break;
    case 'treasure': objs.push({ k: 'chest', x: cx, y: gy, rarity: rollRarity(fl, 1) }); break;
    case 'fountain': objs.push({ k: 'fountain', x: cx, y: gy }); objs.push({ k: 'portal', x: cx - 120, y: gy }); break;
  }
}

// ---------- 보상 ----------
export function rollRarity(floor, bias = 0) {
  const lg = upLv('legend') * 0.06 + (G.player && G.player.hasAcc('lucky_coin') ? 0.08 : 0);
  const w = [Math.max(10, 62 - floor * 9 - bias * 20), 30 + floor * 3, 6 + floor * 4 + bias * 10 + lg * 100, 1 + floor + bias * 3 + lg * 60];
  return weighted(w.map((v, i) => [i, v]));
}
function weaponPool() {
  return Object.keys(WEAPONS).filter((id) => { const p = WEAPONS[id].pack; return p === 0 || (p === 1 && upLv('pack1')) || (p === 2 && upLv('pack2')) || (p === 3 && upLv('pack3')); });
}
export function rollItem(floor, type, bias = 0, rarity = null) {
  let r = rarity ?? rollRarity(floor, bias);
  if (type === 'weapon') {
    const pool = weaponPool();
    for (; r >= 0; r--) { const c = pool.filter((id) => WEAPONS[id].r === r); if (c.length) return { type: 'weapon', w: makeWeapon(pick(c)) }; }
  } else {
    const owned = new Set(G.player ? G.player.accs.map((a) => a.id) : []);
    for (; r >= 0; r--) { const c = Object.keys(ACCS).filter((id) => ACCS[id].r === r && !owned.has(id)); if (c.length) return { type: 'acc', id: pick(c) }; }
  }
  return { type: 'weapon', w: makeWeapon('rusty_sword') };
}
const itemRarity = (it) => (it.type === 'weapon' ? WEAPONS[it.w.id].r : it.type === 'acc' ? ACCS[it.id].r : 0);
function itemPrice(it, fl) { return [60, 120, 220, 380][itemRarity(it)] * (1 + 0.15 * (fl - 1)); }
export const itemName = (it) => (it.type === 'weapon' ? WEAPONS[it.w.id].name : it.type === 'acc' ? ACCS[it.id].name : '회복 물약');

export function dropGold(x, y, amount, chest = false) {
  const P = G.player; if (!P) return;
  amount = Math.round(amount * (chest ? P.s.chestGold : 1 + P.s.killGold));
  let n = 0;
  while (amount > 0 && n < 14) { const v = amount >= 30 ? 10 : amount >= 8 ? 5 : 1; amount -= v; n++; G.pickups.push({ k: 'coin', v, x, y, vx: rand(-90, 90), vy: rand(-220, -100), w: 4, h: 4, age: 0 }); }
  if (amount > 0) G.pickups.push({ k: 'coin', v: amount, x, y, vx: 0, vy: -150, w: 4, h: 4, age: 0 });
}
export function dropEmbers(x, y, n) { for (let i = 0; i < n; i++) G.pickups.push({ k: 'ember', v: 1, x, y, vx: rand(-80, 80), vy: rand(-260, -140), w: 5, h: 5, age: 0 }); }
export function onEnemyKilled(e) {
  G.run.kills++; G.save.stats.kills++;
  if (G.player && !e.minion) G.player.onKill(e); else if (G.player) G.player.onKill(e);
}

// ---------- 매 프레임 ----------
export function updatePlay(dt) {
  const P = G.player, R = G.room, info = G.cur; if (!P || !R) return;
  G.run.time += dt;
  if (G.cut) { G.cut.t += dt; if (G.cut.t >= G.cut.dur) { const f = G.cut.onEnd; G.cut = null; f && f(); } }
  P.update(dt, R, !G.cut && !P.dead);
  for (const e of G.enemies) if (!e.dead) e.update(dt, R);
  G.enemies = G.enemies.filter((e) => !e.dead);
  updateProjs(dt);
  updatePickups(dt);
  updateCombat(dt);
  if (!P.dead && !G.cut) { checkExit(); checkInteract(); }
}
function updateCombat(dt) {
  const R = G.room, c = R.combat, P = G.player, info = G.cur; if (!c) return;
  if (c.lockPending) {
    const inside = P.x > 20 && P.x < R.pw - 20 && P.y > 30 && P.y < R.ph - TILE - 0.5 + 1 && P.onGround;
    if (inside) {
      c.lockPending = false; R.lock(true); sfx('clang', { vol: 0.6 }); addShake(0.2);
      if (c.boss) startBoss();
    }
    return;
  }
  if (c.boss) return;
  const alive = G.enemies.filter((e) => !e.dead).length;
  if (alive > 0) return;
  c.t -= dt; if (c.t > 0) return;
  if (c.wave < c.waves) { spawnWave(c); c.wave++; c.t = 0.8; return; }
  roomCleared();
}
function spawnWave(c) {
  const R = G.room, P = G.player, def = G.floor.def, fl = G.floor.n;
  const spots = R.standSpots(3).filter((s) => Math.hypot(s.x - P.x, s.y - P.y) > 90);
  const n = 2 + fl + randi(0, 2) + (R.W > 45 ? 1 : 0);
  for (let i = 0; i < n && spots.length; i++) {
    const type = weighted(def.pool); const sp = spots.splice(randi(0, spots.length - 1), 1)[0];
    const elite = !c.elite && chance(0.1 + 0.06 * fl);
    if (elite) c.elite = true;
    const fly = ENEMIES[type].ai === 'flyer';
    spawnEnemy(type, sp.x, fly ? sp.y - 40 : sp.y, { floor: fl, elite, spawn: 0.6 + i * 0.08 });
  }
  sfx('whoosh', { vol: 0.4, rate: 0.6 });
}
function roomCleared() {
  const R = G.room, info = G.cur, P = G.player;
  R.combat = null; info.cleared = true; R.lock(false);
  sfx('levelup', { vol: 0.5 }); notify('방 정리 완료!', '#ffe08a', 1.6);
  if (P.hasAcc('moss')) P.heal(6);
  for (const p of G.pickups) p.age = 99;
  if (chance(0.3)) { const spots = R.standSpots(4); const s = spots.reduce((a, b) => (Math.abs(b.x - R.pw / 2) + Math.abs(b.y - R.ph) < Math.abs(a.x - R.pw / 2) + Math.abs(a.y - R.ph) ? b : a), spots[0]); info.data.objs.push({ k: 'chest', x: s.x, y: s.y, rarity: rollRarity(G.floor.n), pop: 0.4 }); burst(s.x, s.y - 8, { n: 16, color: '#ffe08a' }); }
}
function updatePickups(dt) {
  const P = G.player, R = G.room; const mag = P.hasAcc('magnet') ? 90 : 40;
  for (const p of G.pickups) {
    p.age += dt;
    const dx = P.x - p.x, dy = (P.y - 9) - p.y, d = Math.hypot(dx, dy);
    if (p.age > 0.45 && (d < mag || p.age > 50) && !P.dead) { const sp = 260 + p.age * 40; p.x += (dx / d) * sp * dt; p.y += (dy / d) * sp * dt; p.vx = p.vy = 0; }
    else { p.vy = Math.min(400, p.vy + 900 * dt); const oy = p.y; p.y += 0; moveBody(p, dt, R); if (p.onGround) p.vx *= 0.85; }
    if (d < 10 && p.age > 0.2) {
      p.dead = true;
      if (p.k === 'coin') { const v = Math.round(p.v * P.s.gold); G.run.gold += v; G.run.goldTotal += v; sfx('coin', { vol: 0.35, gap: 0.03 }); }
      else { G.run.embers += p.v; sfx('gem', { vol: 0.6 }); floatText(P.x, P.y - 26, '불씨 조각 +1', '#ffb04a'); }
    }
  }
  G.pickups = G.pickups.filter((p) => !p.dead);
}
function collectAll() { for (const p of G.pickups) { if (p.k === 'coin') { const v = Math.round(p.v * G.player.s.gold); G.run.gold += v; G.run.goldTotal += v; } else G.run.embers += p.v; } G.pickups = []; }
function checkExit() {
  const P = G.player, R = G.room, info = G.cur; let d = null;
  if (P.x < 3) d = 'L'; else if (P.x > R.pw - 3) d = 'R'; else if (P.y < 8 && P.vy < 0) d = 'U'; else if (P.y > R.ph + 6) d = 'D';
  if (!d) return;
  const nb = !R.locked && info.doors[d] && neighbor(G.floor, info, d);
  if (!nb) { P.x = clamp(P.x, 8, R.pw - 8); if (P.y > R.ph) { P.y = (R.H - 1) * TILE; P.vy = 0; } return; }
  collectAll();
  UI.quickFade(); enterRoom(nb, d);
}
export function teleport(info) { if (G.room.combat) return; collectAll(); G.mapOpen = false; G.mapTeleport = false; sfx('whoosh'); UI.quickFade(); enterRoom(info, null); const p = info.data.objs.find((o) => o.k === 'portal'); if (p) G.player.x = p.x + 24; }

// ---------- 상호작용 ----------
function checkInteract() {
  const P = G.player, objs = (G.cur.data.objs || []); let best = null, bd = 26;
  for (const o of objs) {
    if (o.gone || (o.k === 'chest' && o.opened) || o.k === 'table' || (o.k === 'shop' && o.sold) || (o.k === 'fountain' && o.used)) continue;
    const d = Math.abs(o.x - P.x); if (d < bd && Math.abs(o.y - P.y) < 34) { bd = d; best = o; }
  }
  G.prompt = best;
  if (best && hit('interact')) interact(best);
}
function interact(o) {
  const P = G.player, run = G.run;
  switch (o.k) {
    case 'chest': openChest(o); break;
    case 'item': takeItem(o); break;
    case 'shop':
      if (run.gold < o.price) { notify('골드가 부족하다', '#ff8a8a', 1.2); sfx('click', { rate: 0.6 }); return; }
      if (o.item.type === 'potion') { run.gold -= o.price; P.potions++; o.sold = true; sfx('coin'); notify('회복 물약 +1', '#ff9aa8'); return; }
      run.gold -= o.price; o.sold = true; sfx('coin');
      giveItem(o.item, o.x, o.y);
      break;
    case 'npc': if (o.id === 'pong') UI.restaurant(G.cur.data.menu); else UI.say(o.id); break;
    case 'fountain': o.used = true; P.heal(Math.round(P.s.maxHp * 0.6)); sfx('heal'); burst(o.x, o.y - 20, { n: 30, color: ['#8fd8ff', '#ffffff'], up: 80 }); notify('샘물을 마셨다. 몸이 가벼워진다.', '#8fd8ff'); break;
    case 'portal': G.mapOpen = true; G.mapTeleport = true; sfx('select'); break;
    case 'exit': o.gone = true; nextFloor(); break;
    case 'heart': o.gone = true; UI.ending(() => endRun(true)); break;
    case 'sign': notify(o.text, '#ffe08a'); break;
  }
}
function openChest(o) {
  o.opened = true; o.openT = 0; sfx('chestopen'); addShake(0.15);
  burst(o.x, o.y - 10, { n: 20, color: [RARITY[o.rarity].color, '#ffffff'], up: 80 });
  dropGold(o.x, o.y - 12, (8 + 6 * G.floor.n) * (1 + o.rarity), true);
  const it = rollItem(G.floor.n, chance(0.6) ? 'weapon' : 'acc', 0, o.rarity);
  G.cur.data.objs.push({ k: 'item', x: o.x, y: o.y - 14, item: it, vy: -200, fall: true });
}
function giveItem(it, x, y) {
  const P = G.player;
  if (it.type === 'weapon') {
    if (!P.weapons[1]) { P.weapons[1] = it.w; P.cur = 1; }
    else { const old = P.weapons[P.cur]; P.weapons[P.cur] = it.w; G.cur.data.objs.push({ k: 'item', x, y: y - 4, item: { type: 'weapon', w: old }, vy: -150, fall: true }); }
    P.calc(); sfx('select'); notify(`${WEAPONS[it.w.id].name} 획득!`, RARITY[WEAPONS[it.w.id].r].color);
  } else if (it.type === 'acc') {
    if (P.accs.length < P.accSlots) { P.accs.push({ id: it.id }); P.calc(); sfx('evolve', { vol: 0.5 }); notify(`${ACCS[it.id].name} 장착!`, RARITY[ACCS[it.id].r].color); }
    else UI.accSwap(it.id, (idx) => {
      if (idx === null) { G.cur.data.objs.push({ k: 'item', x, y: y - 4, item: it, vy: -100, fall: true }); return; }
      const old = P.accs[idx]; P.accs[idx] = { id: it.id }; P.calc();
      G.cur.data.objs.push({ k: 'item', x, y: y - 4, item: { type: 'acc', id: old.id }, vy: -150, fall: true });
      notify(`${ACCS[it.id].name} 장착!`, RARITY[ACCS[it.id].r].color);
    });
  }
}
function takeItem(o) { o.gone = true; G.cur.data.objs = G.cur.data.objs.filter((x) => x !== o); giveItem(o.item, o.x, o.y); }
export function eatFood(id) {
  const f = FOODS[id], run = G.run, P = G.player;
  if (run.gold < f.price) { notify('골드가 부족하다', '#ff8a8a', 1.2); return false; }
  if (run.full + f.full > 100) { notify('배가 너무 불러서 못 먹겠다', '#ffb08a', 1.4); return false; }
  run.gold -= f.price; run.full += f.full;
  for (const k in f.fx) if (k !== 'heal') run.food[k] = (run.food[k] || 0) + f.fx[k];
  P.calc(); if (f.fx.heal) P.heal(f.fx.heal);
  sfx('heal'); notify(`${f.name} 냠냠! ${f.desc}`, '#ffe08a'); return true;
}

// ---------- 보스 ----------
function startBoss() {
  const R = G.room, F = G.floor; const id = F.def.boss;
  const b = spawnBoss(id, R.pw - 140, (R.H - 1) * TILE);
  if (b.fly) b.y = R.ph * 0.4;
  b.face = -1; G.boss = b;
  sfx('boss'); addShake(0.5);
  G.cut = { t: 0, dur: 3.0, onEnd: null };
  UI.bossIntro(b.bdef, pick(BOSS_LINES[id]));
}
export function onBossDeath(b) {
  const R = G.room, F = G.floor, run = G.run, P = G.player;
  G.slowmo = 1.4; addShake(1); boom({ dur: 1.2, freq: 140, vol: 0.7 }); sfx('boss', { rate: 0.7 });
  for (let i = 0; i < 6; i++) setTimeout(() => burst(b.x + rand(-20, 20), b.cy + rand(-20, 20), { n: 20, color: ['#ffd34a', '#ff7a2a', '#ffffff'], spd: [60, 220], glow: true }), i * 120);
  for (const e of G.enemies) if (!e.dead && e !== b) e.die();
  G.projs = G.projs.filter((q) => q.side === 'p');
  dropEmbers(b.x, b.cy, 4 + F.n * 2 + (P.hasAcc('lantern') ? 2 : 0)); dropGold(b.x, b.cy, 50 * F.n, true);
  run.bosses.push(b.id); G.save.stats.bossKills[b.id] = true; writeSave();
  notify(BOSS_DEATH[b.id], '#ffe08a', 4);
  UI.bossBar(null); G.boss = null;
  G.cur.cleared = true; R.combat = null;
  setTimeout(() => {
    if (G.room !== R) return;
    R.lock(false);
    const gy = (R.H - 1) * TILE, cx = Math.floor(R.W / 2) * TILE;
    const objs = G.cur.data.objs;
    objs.push({ k: 'chest', x: cx - 50, y: gy, rarity: Math.max(2, rollRarity(F.n, 2)), pop: 0.4 });
    objs.push(F.n < 4 ? { k: 'exit', x: cx + 40, y: gy } : { k: 'heart', x: cx + 40, y: gy });
    ring(cx + 40, gy - 16, 4, 60, '#ffe08a', 0.6, 3);
  }, 1600);
}
function nextFloor() {
  const run = G.run; collectAll();
  run.embers += 2; floatText(G.player.x, G.player.y - 30, '층 돌파 보너스: 불씨 조각 +2', '#ffb04a', true);
  G.save.stats.bestFloor = Math.max(G.save.stats.bestFloor, run.floor + 1); writeSave();
  UI.fade(() => enterFloor(run.floor + 1));
}

// ---------- 끝 ----------
export function onPlayerDeath() {
  G.slowmo = 1.5; addShake(0.8);
  setTimeout(() => endRun(false), 1800);
}
export function endRun(victory) {
  if (!G.run || G.run.ended) return; const run = G.run; run.ended = true;
  collectAll();
  const s = G.save, rate = 0.4 + 0.1 * upLv('vault');
  const bank = Math.floor(run.gold * rate);
  s.gold += bank; s.embers += run.embers;
  s.stats.runs++; if (victory) { s.stats.clears++; s.flags.ending = true; } else s.stats.deaths++;
  s.stats.bestFloor = Math.max(s.stats.bestFloor, victory ? 5 : run.floor);
  writeSave();
  G.state = 'result';
  UI.result({ victory, hero: run.hero, floor: run.floor, floorName: FLOORS[run.floor - 1].name, time: run.time, kills: run.kills, gold: run.gold, goldTotal: run.goldTotal, bank, rate, embers: run.embers, bosses: run.bosses }, () => UI.fade(() => { G.run = null; enterTown(); }));
}

// ---------- 카메라 ----------
export function snapCamera() { updateCamera(1, true); }
export function updateCamera(dt, snap = false) {
  const P = G.player, R = G.room, v = G.view; if (!P || !R) return;
  let tx = P.x - v.w / 2, ty = P.y - 14 - v.h / 2;
  if (!snap && G.state === 'play') { tx += clamp(Math.cos(P.aim) * 30, -30, 30); ty += clamp(Math.sin(P.aim) * 20, -20, 20); }
  tx = R.pw <= v.w ? (R.pw - v.w) / 2 : clamp(tx, 0, R.pw - v.w);
  ty = R.ph + 44 <= v.h ? (R.ph - v.h) / 2 + 22 : clamp(ty, 0, R.ph - v.h + 44);
  if (snap) { G.cam.x = tx; G.cam.y = ty; return; }
  const k = 1 - Math.exp(-8 * dt); G.cam.x += (tx - G.cam.x) * k; G.cam.y += (ty - G.cam.y) * k;
}

// ---------- 방 물건 그리기 ----------
export function drawObjects(ctx) {
  const objs = (G.cur && G.cur.data.objs) || [];
  for (const o of objs) {
    if (o.gone) continue;
    switch (o.k) {
      case 'chest': {
        const fr = anim('chest_full_open_anim'); let i = 0;
        if (o.opened) { o.openT = (o.openT || 0) + 1 / 60; i = Math.min(fr.length - 1, Math.floor(o.openT * 12)); }
        if (o.pop > 0) { o.pop -= 1 / 60; }
        const sc = 1.3, by = o.y - Math.max(0, (o.pop || 0)) * 30;
        if (!o.opened) { ctx.globalAlpha = 0.35 + Math.sin(G.rt * 4) * 0.15; ctx.fillStyle = RARITY[o.rarity].color; ctx.fillRect(o.x - 12, o.y - 2, 24, 2); ctx.globalAlpha = 1; addLight(o.x, o.y - 10, 30, 0.5); }
        drawFrame(ctx, fr[i], o.x, by, { scale: sc, img: o.rarity >= 3 && !o.opened ? IMG.gold : IMG.sheet });
        if (o.rarity >= 2 && !o.opened) drawFrame(ctx, fr[i], o.x, by, { scale: sc, img: o.rarity === 3 ? IMG.sheet : IMG.purple, alpha: o.rarity === 3 ? 0.5 : 0.35 });
        break;
      }
      case 'item': {
        if (o.fall) { o.vy += 900 / 60; o.y += o.vy / 60; const gy = groundBelow(o.x, o.y - 10); if (o.y >= gy && o.vy > 0) { o.y = gy; o.fall = false; } }
        const bob = Math.sin(G.rt * 3 + o.x) * 2; drawItemIcon(ctx, o.item, o.x, o.y - 12 + bob);
        const c = RARITY[itemRarity(o.item)].color; ctx.globalAlpha = 0.5; ctx.fillStyle = c; ctx.fillRect(o.x - 6, o.y - 1, 12, 1); ctx.globalAlpha = 1; addLight(o.x, o.y - 10, 24, 0.4);
        break;
      }
      case 'shop': {
        ctx.fillStyle = '#4a3a30'; ctx.fillRect(o.x - 9, o.y - 8, 18, 8); ctx.fillStyle = '#6a5040'; ctx.fillRect(o.x - 10, o.y - 9, 20, 2);
        if (!o.sold) { drawItemIcon(ctx, o.item, o.x, o.y - 22 + Math.sin(G.rt * 2 + o.x) * 1.5); text(ctx, `${o.price}G`, o.x, o.y - 44, { size: 10, color: G.run.gold >= o.price ? '#ffe08a' : '#ff8a8a', align: 'center' }); }
        break;
      }
      case 'npc': { const a = charAnims(NPCS[o.id].spr); drawFrame(ctx, a.idle[Math.floor(G.rt * 6) % a.idle.length], o.x, o.y + 1, { flip: G.player.x < o.x }); text(ctx, NPCS[o.id].name, o.x, o.y - 34, { size: 10, color: '#ffe08a', align: 'center' }); break; }
      case 'table': ctx.fillStyle = '#6a4a30'; ctx.fillRect(o.x - 14, o.y - 12, 28, 3); ctx.fillRect(o.x - 12, o.y - 9, 2, 9); ctx.fillRect(o.x + 10, o.y - 9, 2, 9); drawFrame(ctx, FR.flask_big_yellow, o.x - 5, o.y - 12, { scale: 0.6 }); drawFrame(ctx, FR.flask_red, o.x + 6, o.y - 12, { scale: 0.6 }); break;
      case 'fountain': {
        const top = anim('wall_fountain_mid_blue_anim'), bas = anim('wall_fountain_basin_blue_anim'); const i = Math.floor(G.rt * 6);
        drawFrame(ctx, FR.wall_fountain_top_1, o.x, o.y - 32); drawFrame(ctx, top[i % top.length], o.x, o.y - 16); drawFrame(ctx, bas[i % bas.length], o.x, o.y);
        if (!o.used) addLight(o.x, o.y - 16, 50, 0.7); break;
      }
      case 'portal': case 'exit': drawPortal(ctx, o.x, o.y, o.k === 'exit' ? '#ffd34a' : '#8fd8ff'); if (o.k === 'exit') text(ctx, '다음 층으로', o.x, o.y - 50, { size: 10, color: '#ffe08a', align: 'center' }); break;
      case 'heart': {
        const r = 7 + Math.sin(G.rt * 4) * 1.5; const y = o.y - 24 + Math.sin(G.rt * 2) * 3;
        ctx.fillStyle = '#ffb02a'; ctx.fillRect(o.x - r, y - r, r * 2, r * 2); ctx.fillStyle = '#fff2a0'; ctx.fillRect(o.x - r / 2, y - r / 2, r, r);
        addLight(o.x, y, 120, 1); if (Math.random() < 0.3) burst(o.x, y, { n: 1, color: '#ffe08a', grav: -40, spd: [10, 40] });
        text(ctx, '태양의 심장', o.x, o.y - 52, { size: 10, color: '#ffe08a', align: 'center' }); break;
      }
      case 'sign': ctx.fillStyle = '#5a4030'; ctx.fillRect(o.x - 1, o.y - 16, 3, 16); ctx.fillStyle = '#8a6a48'; ctx.fillRect(o.x - 12, o.y - 22, 25, 10); ctx.fillStyle = '#3a2a1a'; ctx.fillRect(o.x - 9, o.y - 18, 19, 1); break;
    }
  }
  for (const p of G.pickups) {
    if (p.k === 'coin') { const fr = anim('coin_anim'); drawFrame(ctx, fr[Math.floor(G.rt * 10 + p.x) % fr.length], p.x, p.y + 3, { scale: p.v >= 10 ? 1.5 : p.v >= 5 ? 1.2 : 1 }); }
    else { const s = 2 + Math.sin(G.rt * 10 + p.x); ctx.fillStyle = '#ff8a2a'; ctx.fillRect(p.x - s, p.y - s - 1, s * 2, s * 2 + 2); ctx.fillStyle = '#ffe08a'; ctx.fillRect(p.x - 1, p.y - 1, 2, 2); addLight(p.x, p.y, 18, 0.7); }
  }
}
function groundBelow(x, y) { const R = G.room; for (let ty = Math.floor(y / TILE); ty < R.H; ty++) { const t = R.get(Math.floor(x / TILE), ty); if (t === 1 || t === 2) return ty * TILE; } return R.ph - TILE; }
function drawPortal(ctx, x, y, color) {
  const cy = y - 18; ctx.strokeStyle = color; ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) { ctx.globalAlpha = 0.8 - i * 0.2; ctx.beginPath(); ctx.ellipse(x, cy, 9 + i * 3 + Math.sin(G.rt * 4 + i) * 1.5, 16 + i * 2, 0, 0, Math.PI * 2); ctx.stroke(); }
  ctx.globalAlpha = 1; addLight(x, cy, 50, 0.8);
  if (Math.random() < 0.2) burst(x + rand(-8, 8), y - 4, { n: 1, color, grav: -80, spd: [5, 20] });
}
// 아이템 아이콘 (무기 스프라이트 / 장신구 도트 아이콘)
export function drawItemIcon(ctx, it, x, y, scale = 1) {
  if (it.type === 'weapon') { const f = FR[WEAPONS[it.w.id].spr]; const s = Math.min(1, 22 / f.h) * scale; ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.drawImage(IMG.sheet, f.x, f.y, f.w, f.h, -f.w * s / 2, -f.h * s / 2, f.w * s, f.h * s); ctx.restore(); }
  else if (it.type === 'acc') drawAccIcon(ctx, it.id, x, y, scale);
  else drawFrame(ctx, FR.flask_big_red, x, y + 8 * scale, { scale });
}
const ICONS = {
  fang: ['..XX..XX..', '..XX..XX..', '.XXX..XXX.', '.XX....XX.', '.XX....XX.', '..X....X..', '..X....X..', '...X..X...'],
  boot: ['...XXX....', '...XXX....', '...XXX....', '...XXX....', '...XXXX...', '..XXXXXXX.', '.XXXXXXXXX', '.XXXXXXXXX'],
  ring: ['...XXXX...', '..X.oo.X..', '.X......X.', '.X......X.', '.X......X.', '.X......X.', '..X....X..', '...XXXX...'],
  coin: ['..XXXXX...', '.XXoooXX..', 'XXo.X.oXX.', 'XXo.X..XX.', 'XXo.X..XX.', 'XXo...oXX.', '.XXoooXX..', '..XXXXX...'],
  feather: ['.......XX.', '......XXX.', '.....XXX..', '....XXXX..', '...XXXX...', '..XXXX....', '.XXX......', 'X.........'],
  glove: ['..X.X.X...', '..X.X.X.X.', '..XXXXXXX.', '.XXXXXXXX.', '.XXXXXXXX.', '..XXXXXX..', '..XXXXX...', '..XXXXX...'],
  belt: ['..........', '..........', 'XXXXXXXXXX', 'XXXXooXXXX', 'XXXXo.XXXX', 'XXXXooXXXX', 'XXXXXXXXXX', '..........'],
  eye: ['..........', '..XXXXXX..', '.XX....XX.', 'XX..oo..XX', 'XX..oo..XX', '.XX....XX.', '..XXXXXX..', '..........'],
  shield: ['XXXXXXXXXX', 'XooooooooX', 'XoooXXoooX', 'XooXXXXooX', '.XoooXooX.', '.XooooooX.', '..XooooX..', '...XXXX...'],
  cape: ['...XXXX...', '..XXXXXX..', '..XXXXXX..', '.XXXXXXXX.', '.XXXXXXXX.', 'XXXXXXXXXX', 'XXXXXXXXXX', 'XX.XX.XX.X'],
  amulet: ['.X......X.', '..X....X..', '...X..X...', '....XX....', '...XXXX...', '..XXooXX..', '..XXooXX..', '...XXXX...'],
  orb: ['...XXXX...', '.XXooXXXX.', '.XoXXXXXX.', 'XXXXXXXXXX', 'XXXXXXXXXX', '.XXXXXXXX.', '.XXXXXXXX.', '...XXXX...'],
  skull: ['..XXXXXX..', '.XXXXXXXX.', '.X..XX..X.', '.X..XX..X.', '.XXXXXXXX.', '..XX..XX..', '..XXXXXX..', '..X.XX.X..'],
  gem: ['..XXXXXX..', '.XooXXXXX.', 'XXXXXXXXXX', '.XXXXXXXX.', '..XXXXXX..', '...XXXX...', '....XX....', '..........'],
  moss: ['..........', '....X.....', '...XXX.X..', '..XXXXXXX.', '.XXXXXXXXX', 'XXXXXXXXXX', 'XXXXXXXXXX', '..........'],
  helm: ['...XXXX...', '.XXXXXXXX.', 'XXXXXXXXXX', 'XX......XX', 'XX.XXXX.XX', 'XX.XXXX.XX', 'XX......XX', '.X......X.'],
  rune: ['.XXXXXXXX.', 'XX......XX', 'X...XX...X', 'X..X..X..X', 'X...XX...X', 'X...XX...X', 'XX......XX', '.XXXXXXXX.'],
  lantern: ['....XX....', '...X..X...', '..XXXXXX..', '..XooooX..', '..XooooX..', '..XooooX..', '..XXXXXX..', '...XXXX...'],
};
export function drawAccIcon(ctx, id, x, y, scale = 1) {
  const a = ACCS[id], m = ICONS[a.icon] || ICONS.orb; const ox = Math.round(x - 5 * scale), oy = Math.round(y - 4 * scale);
  ctx.fillStyle = '#0b0812';
  for (let j = 0; j < m.length; j++) for (let i = 0; i < 10; i++) if (m[j][i] !== '.') ctx.fillRect(ox + (i - 0.5) * scale, oy + (j - 0.5) * scale, scale * 2, scale * 2);
  for (let j = 0; j < m.length; j++) for (let i = 0; i < 10; i++) { const c = m[j][i]; if (c === '.') continue; ctx.fillStyle = c === 'o' ? '#ffffff' : a.color; ctx.fillRect(ox + i * scale, oy + j * scale, scale, scale); }
}
export function drawPlayScene(ctx) {
  drawRoom(ctx, G.room); drawObjects(ctx);
}
