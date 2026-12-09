// 등불 여관 (마을): 걸어 다니며 NPC에게 업그레이드
import { G, TILE } from './state.js';
import { buildTown, drawRoom } from './level.js';
import { Player } from './player.js';
import { NPCS } from './story.js';
import { FACILITIES, HEROES } from './data.js';
import { charAnims, drawFrame, FR, IMG } from './assets.js';
import { text, addLight, burst } from './fx.js';
import { hit } from './input.js';
import { UI } from './ui.js';
import { startRun, updateCamera } from './game.js';

export const TOWN_THEME = { back: '#2a1a12', wall: '#c89a6a', tint: 'rgba(160,100,50,0.35)', plat: '#7a5232', platTop: '#b07a48', accent: '#ffcf6a', banner: 'yellow', fog: '#120a06' };
export const STATIONS = [
  { id: 'lumi', fac: 'heroes', x: 8 * TILE, label: '영웅의 방', roof: '#5a6aa8' },
  { id: 'gron', fac: 'training', x: 19 * TILE, label: '훈련장', roof: '#8a3a2a' },
  { id: 'mag', fac: 'smithy', x: 31 * TILE, label: '대장간', roof: '#4a4a52' },
  { id: 'doc', fac: 'alchemy', x: 44 * TILE, label: '연금 공방', roof: '#3a7a4a' },
  { id: 'elo', fac: 'merchant', x: 55 * TILE, label: '상인 마차', roof: '#a8803a' },
  { id: 'door', x: 66 * TILE, label: '던전 입구' },
];
let townRoom = null;
export function getTownRoom() { if (!townRoom) townRoom = buildTown(TOWN_THEME); return townRoom; }

export function enterTown() {
  const R = getTownRoom(); G.room = R; G.cur = null; G.floor = null; G.run = null;
  G.enemies = []; G.projs = []; G.pickups = []; G.fx = []; G.texts = []; G.boss = null;
  G.player = new Player(G.save.hero); G.player.x = 13 * TILE; G.player.y = (R.H - 1) * TILE;
  G.state = 'town'; G.prompt = null;
  updateCamera(1, true);
}
export function swapHero(id) { const P = G.player; const x = P.x, y = P.y; G.player = new Player(id); G.player.x = x; G.player.y = y; burst(x, y - 12, { n: 20, color: ['#ffe08a', '#ffffff'], up: 60 }); }

export function updateTown(dt) {
  const P = G.player, R = G.room;
  P.update(dt, R, true);
  let best = null, bd = 30;
  for (const s of STATIONS) { const d = Math.abs(s.x - P.x); if (d < bd) { bd = d; best = s; } }
  G.prompt = best ? { k: 'station', s: best, x: best.x, y: (R.H - 1) * TILE } : null;
  if (best && hit('interact')) {
    if (best.id === 'door') UI.heroConfirm(() => UI.fade(() => startRun(G.save.hero)));
    else if (best.fac === 'heroes') UI.heroes(swapHero);
    else UI.facility(best.fac);
  }
}
export function drawTown(ctx) {
  const R = G.room; drawRoom(ctx, R);
  const gy = (R.H - 1) * TILE;
  for (const s of STATIONS) {
    if (s.id === 'door') {
      ctx.fillStyle = '#0a0608'; ctx.fillRect(s.x - 22, gy - 56, 44, 56);
      ctx.fillStyle = '#5a4a40'; ctx.fillRect(s.x - 26, gy - 60, 52, 6); ctx.fillRect(s.x - 26, gy - 56, 5, 56); ctx.fillRect(s.x + 21, gy - 56, 5, 56);
      drawFrame(ctx, FR.doors_leaf_closed, s.x, gy, { scale: 1.3, alpha: 0.85 });
      ctx.globalAlpha = 0.25 + Math.sin(G.rt * 2) * 0.1; ctx.fillStyle = '#b35cff'; ctx.fillRect(s.x - 20, gy - 50, 40, 50); ctx.globalAlpha = 1;
      text(ctx, s.label, s.x, gy - 74, { size: 12, color: '#ffb0ff', align: 'center' });
      continue;
    }
    // 가게 부스
    ctx.fillStyle = '#4a3020'; ctx.fillRect(s.x - 34, gy - 52, 4, 52); ctx.fillRect(s.x + 30, gy - 52, 4, 52);
    ctx.fillStyle = s.roof; ctx.fillRect(s.x - 40, gy - 60, 80, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; for (let i = 0; i < 80; i += 10) ctx.fillRect(s.x - 40 + i, gy - 60, 5, 10);
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(s.x - 40, gy - 50, 80, 2);
    ctx.fillStyle = '#6a4a30'; ctx.fillRect(s.x - 28, gy - 14, 56, 4); ctx.fillStyle = '#4a3020'; ctx.fillRect(s.x - 26, gy - 10, 3, 10); ctx.fillRect(s.x + 23, gy - 10, 3, 10);
    deco(ctx, s, gy);
    const a = charAnims(NPCS[s.id].spr); const fr = a.idle[Math.floor(G.rt * 6 + s.x) % a.idle.length];
    const fy = s.id === 'lumi' ? gy - 16 + Math.sin(G.rt * 2) * 3 : gy - 10;
    drawFrame(ctx, fr, s.x, fy + 1, { flip: G.player.x < s.x });
    text(ctx, s.label, s.x, gy - 74, { size: 12, color: '#ffe08a', align: 'center' });
    text(ctx, NPCS[s.id].name, s.x, gy - 48, { size: 10, color: '#ffffff', align: 'center' });
    addLight(s.x, gy - 40, 70, 0.8);
  }
  // 여관 간판
  text(ctx, '등불 여관', 13 * TILE, 3 * TILE, { size: 24, color: '#ffcf6a', align: 'center' });
  drawLantern(ctx, 13 * TILE, 6 * TILE);
}
function deco(ctx, s, gy) {
  if (s.fac === 'smithy') { ctx.fillStyle = '#2a2a30'; ctx.fillRect(s.x + 14, gy - 22, 14, 8); ctx.fillStyle = '#ff6a2a'; ctx.fillRect(s.x + 16, gy - 24, 10, 2 + Math.round(Math.sin(G.rt * 10))); addLight(s.x + 21, gy - 24, 30, 0.6); drawFrame(ctx, FR.weapon_big_hammer, s.x - 20, gy - 14, { scale: 0.6 }); }
  if (s.fac === 'alchemy') { drawFrame(ctx, FR.flask_big_green, s.x + 18, gy - 14, { scale: 0.7 }); drawFrame(ctx, FR.flask_big_blue, s.x - 18, gy - 14, { scale: 0.7 }); drawFrame(ctx, FR.flask_red, s.x - 8, gy - 14, { scale: 0.6 }); }
  if (s.fac === 'training') { ctx.fillStyle = '#8a6a40'; ctx.fillRect(s.x + 20, gy - 26, 3, 26); ctx.fillRect(s.x + 15, gy - 22, 13, 3); ctx.fillStyle = '#c8a870'; ctx.fillRect(s.x + 17, gy - 30, 9, 6); }
  if (s.fac === 'merchant') { ctx.fillStyle = '#5a3a20'; ctx.beginPath(); ctx.arc(s.x - 20, gy - 4, 6, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#a8803a'; ctx.fillRect(s.x - 26, gy - 22, 20, 12); drawFrame(ctx, FR.coin_anim_f0, s.x + 18, gy - 14); }
  if (s.fac === 'heroes') { for (let i = 0; i < 3; i++) drawFrame(ctx, FR.flask_yellow, s.x - 22 + i * 22, gy - 14, { scale: 0.5 }); }
}
function drawLantern(ctx, x, y) {
  const f = Math.sin(G.rt * 6) * 1;
  ctx.fillStyle = '#3a2a1a'; ctx.fillRect(x - 1, y - 18, 2, 8); ctx.fillStyle = '#6a5030'; ctx.fillRect(x - 7, y - 10, 14, 2); ctx.fillRect(x - 7, y + 8, 14, 2);
  ctx.fillStyle = '#ffcf6a'; ctx.fillRect(x - 5, y - 8, 10, 16); ctx.fillStyle = '#fff2b0'; ctx.fillRect(x - 2, y - 4 - f, 4, 8);
  addLight(x, y, 110 + f * 8, 1);
}
