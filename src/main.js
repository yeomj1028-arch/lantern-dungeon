// 진입점: 캔버스, 고정 간격 루프, 화면 상태, 그리기, 디버그 핸들
import { G, TILE, notify } from './state.js';
import { loadArt, FR } from './assets.js';
import { loadSave, writeSave } from './save.js';
import { initInput, I, hit, updatePointer, endFrame, press, release } from './input.js';
import { lights, updateFx, drawFx, drawTexts, text } from './fx.js';
import { initAudio } from './audio.js';
import { drawProjs } from './weapons.js';
import { startRun, updatePlay, updateCamera, drawPlayScene, endRun, enterRoom, enterFloor, rollItem, dropEmbers } from './game.js';
import { enterTown, updateTown, drawTown, getTownRoom, swapHero } from './town.js';
import { UI, drawHUD, drawMap, mapClick } from './ui.js';
import { spawnEnemy } from './enemies.js';
import { makeWeapon } from './weapons.js';
import { clamp } from './util.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const light = document.createElement('canvas'); const lctx = light.getContext('2d');

function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2), w = innerWidth, h = innerHeight;
  let S = h / 270; if (w / S < 420) S = w / 420;
  G.view.S = S; G.view.w = w / S; G.view.h = h / S; G.view.dpr = dpr;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  light.width = Math.ceil(G.view.w / 2); light.height = Math.ceil(G.view.h / 2);
}
addEventListener('resize', resize);

// ---------- 상태 전환 ----------
function toTitle() {
  UI.closeAll(); enterTown(); G.state = 'title';
  UI.title(() => {
    if (!G.save.flags.prologue) { G.state = 'story'; UI.prologue(() => { G.save.flags.prologue = true; writeSave(); UI.fade(() => enterTown()); }); }
    else UI.fade(() => enterTown());
  });
}
function openPause() {
  if (G.state === 'play') UI.pause(false, () => { const P = G.player; P.dead = true; endRun(false); }, toTitle);
  else if (G.state === 'town') UI.pause(true, null, () => UI.fade(toTitle));
}

// ---------- 업데이트 ----------
function step(dt) {
  G.rt += dt;
  updatePointer();
  if (hit('pause')) { if (!UI.escape()) openPause(); }
  if (hit('map') && G.state === 'play' && !(UI.blocking() && !G.mapOpen)) { G.mapOpen = !G.mapOpen; G.mapTeleport = false; }
  if (G.mapOpen && I.click) mapClick(I.click.x / G.view.S, I.click.y / G.view.S);
  const blocked = UI.blocking();
  let gdt = dt;
  if (G.hitstop > 0) { G.hitstop -= dt; gdt = dt * 0.08; }
  if (G.slowmo > 0) { G.slowmo -= dt; gdt *= 0.3; }
  if (!blocked) {
    if (G.state === 'play') { G.t += gdt; updatePlay(gdt); }
    else if (G.state === 'town') { G.t += gdt; updateTown(gdt); }
  }
  updateFx(blocked && G.state !== 'title' ? 0 : gdt);
  if (G.msg) G.msg.t -= dt;
  G.shake = Math.max(0, G.shake - dt * 2.5); G.redFlash = Math.max(0, G.redFlash - dt);
  if (G.state === 'ending') G.endT = (G.endT || 0) + dt;
  if (G.state === 'title' || G.state === 'story') { const R = G.room; G.cam.x = (Math.sin(G.rt * 0.12) * 0.5 + 0.5) * Math.max(0, R.pw - G.view.w); G.cam.y = Math.max(0, R.ph - G.view.h); }
  else if (!blocked || G.state === 'result') updateCamera(dt);
  endFrame();
}

// ---------- 그리기 ----------
function render() {
  const v = G.view, k = v.S * v.dpr;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#05030a'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  if (!G.room) return;
  let sx = 0, sy = 0; if (G.shake > 0) { const s = G.shake * G.shake * 6; sx = (Math.random() - 0.5) * s; sy = (Math.random() - 0.5) * s; }
  const camX = Math.round((G.cam.x + sx) * k) / k, camY = Math.round((G.cam.y + sy) * k) / k;
  ctx.setTransform(k, 0, 0, k, -camX * k, -camY * k);
  lights.length = 0;
  const town = G.room.town;
  if (town) drawTown(ctx); else drawPlayScene(ctx);
  for (const e of G.enemies) e.draw(ctx);
  if (G.player && G.state !== 'title' && G.state !== 'story') G.player.draw(ctx);
  drawProjs(ctx); drawFx(ctx);
  // 어둠과 빛
  const dark = town ? 0.42 : clamp(G.floor ? G.floor.def.dark - (G.cur && G.cur.type === 'boss' ? 0.12 : 0) : 0.5, 0, 0.9);
  const lw = light.width, lh = light.height, ls = lw / v.w;
  lctx.globalCompositeOperation = 'source-over'; lctx.clearRect(0, 0, lw, lh);
  lctx.fillStyle = `rgba(6,4,14,${dark})`; lctx.fillRect(0, 0, lw, lh);
  lctx.globalCompositeOperation = 'destination-out';
  for (const L of lights) {
    const x = (L.x - camX) * ls, y = (L.y - camY) * ls, r = L.r * ls;
    if (x < -r || y < -r || x > lw + r || y > lh + r) continue;
    const g = lctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(0,0,0,${L.a})`); g.addColorStop(0.55, `rgba(0,0,0,${L.a * 0.6})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = g; lctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.setTransform(k, 0, 0, k, 0, 0); ctx.imageSmoothingEnabled = true; ctx.drawImage(light, 0, 0, v.w, v.h); ctx.imageSmoothingEnabled = false;
  // 따뜻한 빛 번짐
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.07;
  for (const L of lights) { if (L.r < 40) continue; const x = L.x - camX, y = L.y - camY; const g = ctx.createRadialGradient(x, y, 0, x, y, L.r * 0.7); g.addColorStop(0, '#ffb060'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(x - L.r, y - L.r, L.r * 2, L.r * 2); }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  ctx.setTransform(k, 0, 0, k, -camX * k, -camY * k); drawTexts(ctx);
  ctx.setTransform(k, 0, 0, k, 0, 0);
  if (G.redFlash > 0) { ctx.globalAlpha = G.redFlash * 0.8; ctx.strokeStyle = '#ff2030'; ctx.lineWidth = 14; ctx.strokeRect(0, 0, v.w, v.h); ctx.globalAlpha = 1; }
  if (G.state === 'play' || G.state === 'town') drawHUD(ctx);
  if (G.mapOpen) drawMap(ctx);
  if (G.state === 'ending') drawSunrise(ctx);
}
function drawSunrise(ctx) {
  const v = G.view, t = Math.min(1, (G.endT || 0) / 14);
  const g = ctx.createLinearGradient(0, 0, 0, v.h);
  g.addColorStop(0, `rgb(${20 + 90 * t},${20 + 140 * t},${50 + 170 * t})`); g.addColorStop(1, `rgb(${40 + 215 * t},${30 + 150 * t},${40 + 60 * t})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, v.w, v.h);
  const sy = v.h * (0.95 - 0.55 * t), r = 22 + 6 * t;
  ctx.fillStyle = '#fff2a0'; ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.arc(v.w / 2, sy, r * 2.2, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  ctx.fillStyle = '#ffd34a'; ctx.fillRect(v.w / 2 - r, sy - r, r * 2, r * 2); ctx.fillStyle = '#fff6c0'; ctx.fillRect(v.w / 2 - r / 2, sy - r / 2, r, r);
  ctx.fillStyle = '#2a1a20'; for (let x = 0; x < v.w; x += 8) { const hgt = 24 + Math.sin(x * 0.05) * 10 + Math.sin(x * 0.13) * 5; ctx.fillRect(x, v.h - hgt, 8, hgt); }
}

// ---------- 루프 ----------
let last = performance.now(), acc = 0, fpsA = 0, fpsN = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const real = Math.min(0.1, (now - last) / 1000); last = now; acc += real;
  const t0 = performance.now(); let n = 0;
  while (acc >= 1 / 60 && n < 5) { step(1 / 60); acc -= 1 / 60; n++; }
  if (n === 5) acc = 0;
  const t1 = performance.now(); render(); const t2 = performance.now();
  G.perf.upd = t1 - t0; G.perf.ren = t2 - t1; fpsA += real; fpsN++; if (fpsA > 1) { G.perf.fps = fpsN / fpsA; fpsA = fpsN = 0; }
}

async function boot() {
  resize(); initInput(canvas); loadSave();
  addEventListener('pointerdown', () => initAudio(), { once: true }); addEventListener('keydown', () => initAudio(), { once: true });
  await Promise.all([loadArt(), document.fonts.load('12px Galmuri11'), document.fonts.load('12px Galmuri11B'), document.fonts.load('10px Galmuri9')]);
  getTownRoom();
  document.getElementById('loading').remove();
  toTitle();
  requestAnimationFrame(frame);
}
boot().catch((e) => { console.error(e); const l = document.getElementById('loading'); if (l) l.textContent = '불러오기 실패: ' + e.message; });

// ---------- 디버그 핸들 (검증용) ----------
window.__dbg = {
  G, UI, I,
  step(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) step(dt); render(); return G.state; },
  render,
  start(hero = 'aren') { UI.closeAll(); startRun(hero); return G.state; },
  town() { UI.closeAll(); enterTown(); return G.state; },
  god(on = true) { G.god = on; },
  goto(type) { const r = G.floor.list.find((x) => x.type === type); if (r) { enterRoom(r, null); } return r && r.key; },
  floor(n) { enterFloor(n); return G.floor.def.name; },
  killAll() { for (const e of [...G.enemies]) if (!e.dead) e.die(); },
  clearRoom() { const c = G.room.combat; if (c && !c.boss) { c.wave = c.waves; c.lockPending = false; } for (const e of [...G.enemies]) if (!e.dead) e.die(); },
  spawn(type = 'skelet', n = 10) { const sp = G.room.standSpots(3); for (let i = 0; i < n; i++) { const s = sp[(Math.random() * sp.length) | 0]; spawnEnemy(type, s.x, s.y, { floor: G.run ? G.run.floor : 1 }); } return G.enemies.length; },
  give(id) { G.player.weapons[1] = makeWeapon(id); G.player.cur = 1; G.player.calc(); },
  acc(id) { G.player.accs.push({ id }); G.player.calc(); },
  money(g = 1000, e = 50) { G.save.gold += g; G.save.embers += e; if (G.run) G.run.gold += g; writeSave(); },
  info() {
    const P = G.player, R = G.room;
    return { state: G.state, hp: P && Math.round(P.hp), maxHp: P && P.s.maxHp, x: P && Math.round(P.x), y: P && Math.round(P.y), room: G.cur && G.cur.type, floor: G.floor && G.floor.n,
      combat: R && R.combat && { wave: R.combat.wave, waves: R.combat.waves, boss: R.combat.boss, lockPending: R.combat.lockPending }, locked: R && R.locked,
      enemies: G.enemies.filter((e) => !e.dead).length, projs: G.projs.length, fx: G.fx.length, gold: G.run && G.run.gold, embers: G.run && G.run.embers, save: { gold: G.save.gold, embers: G.save.embers }, perf: G.perf, ui: UI.blocking() };
  },
  press, release,
  // 자동 전투 (검증용): 가장 가까운 적 옆으로 옮기고 조준해 공격
  fight(n = 600, god = true) {
    G.god = god; press('attack');
    for (let i = 0; i < n; i++) {
      const P = G.player; if (!P || G.state !== 'play') break;
      let best = null, bd = 1e9; for (const e of G.enemies) { if (e.dead || e.spawning > 0) continue; const dd = Math.abs(e.x - P.x) + Math.abs(e.y - P.y); if (dd < bd) { bd = dd; best = e; } }
      if (best && i % 20 === 0) { P.x = clamp(best.x + (P.x < best.x ? -16 : 16) * (best.boss ? 2 : 1), 24, G.room.pw - 24); P.y = best.fly ? P.y : best.y; P.vy = 0; }
      if (best) { I.sx = (best.x - G.cam.x) * G.view.S; I.sy = (best.y - best.h / 2 - G.cam.y) * G.view.S; }
      step(1 / 60);
    }
    release('attack'); render(); return this.info();
  },
};
