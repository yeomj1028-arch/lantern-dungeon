// 방(타일맵)·물리·층 생성·방 그리기
import { TILE, G } from './state.js';
import { FR, IMG, anim } from './assets.js';
import { rng, randi, pick, shuffle, weighted } from './util.js';
import { addLight } from './fx.js';

export const EMPTY = 0, SOLID = 1, PLAT = 2, SPIKE = 3;
export const DIRS = { L: [-1, 0], R: [1, 0], U: [0, -1], D: [0, 1] };
export const OPP = { L: 'R', R: 'L', U: 'D', D: 'U' };
const SIZES = { normal: [40, 19], wide: [52, 19], tall: [36, 27], special: [34, 17], start: [34, 17], boss: [46, 21] };

export class Room {
  constructor(W, H) { this.W = W; this.H = H; this.g = new Uint8Array(W * H); this.deco = []; this.torches = []; this.glows = []; this.doorCells = {}; this.locked = false; this.canvas = null; }
  get(tx, ty) { if (tx < 0 || ty < 0 || tx >= this.W || ty >= this.H) return EMPTY; return this.g[ty * this.W + tx]; }
  set(tx, ty, v) { if (tx < 0 || ty < 0 || tx >= this.W || ty >= this.H) return; this.g[ty * this.W + tx] = v; }
  rect(x, y, w, h, v) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, v); }
  solidAt(px, py) { return this.get(Math.floor(px / TILE), Math.floor(py / TILE)) === SOLID; }
  get pw() { return this.W * TILE; }
  get ph() { return this.H * TILE; }
  // 서 있을 수 있는 위치 목록 (적 소환용)
  standSpots(margin = 3) {
    const out = [];
    for (let y = 1; y < this.H - 1; y++) for (let x = margin; x < this.W - margin; x++) {
      const below = this.get(x, y + 1);
      if (this.get(x, y) === EMPTY && this.get(x, y - 1) === EMPTY && (below === SOLID || below === PLAT)) out.push({ x: x * TILE + 8, y: (y + 1) * TILE });
    }
    return out;
  }
  // 문 잠금: 문 칸을 벽으로 막음
  lock(on) {
    this.locked = on;
    for (const d in this.doorCells) for (const [x, y] of this.doorCells[d]) this.set(x, y, on ? (d === 'D' ? SOLID : SOLID) : (d === 'D' ? PLAT : EMPTY));
  }
}

// ---------- 물리 ----------
// b: x(중앙), y(발), w, h, vx, vy, drop(발판 통과 타이머)
export function moveBody(b, dt, room) {
  const prevBottom = b.y; const hw = b.w / 2;
  b.onGround = false; b.hitWall = 0; b.hitCeil = false;
  if (b.vx !== 0) {
    let nx = b.x + b.vx * dt;
    const ty0 = Math.floor((b.y - b.h + 1) / TILE), ty1 = Math.floor((b.y - 1) / TILE);
    if (b.vx > 0) {
      const tx = Math.floor((nx + hw) / TILE);
      for (let ty = ty0; ty <= ty1; ty++) if (room.get(tx, ty) === SOLID) { nx = tx * TILE - hw - 0.01; b.vx = 0; b.hitWall = 1; break; }
    } else {
      const tx = Math.floor((nx - hw) / TILE);
      for (let ty = ty0; ty <= ty1; ty++) if (room.get(tx, ty) === SOLID) { nx = (tx + 1) * TILE + hw + 0.01; b.vx = 0; b.hitWall = -1; break; }
    }
    b.x = nx;
  }
  let ny = b.y + b.vy * dt;
  const tx0 = Math.floor((b.x - hw + 0.5) / TILE), tx1 = Math.floor((b.x + hw - 0.5) / TILE);
  if (b.vy >= 0) {
    const ty = Math.floor(ny / TILE), top = ty * TILE;
    for (let tx = tx0; tx <= tx1; tx++) {
      const t = room.get(tx, ty);
      if (t === SOLID || (t === PLAT && !(b.drop > 0) && prevBottom <= top + 0.5)) { ny = top; b.vy = 0; b.onGround = true; break; }
    }
  } else {
    const ty = Math.floor((ny - b.h) / TILE);
    for (let tx = tx0; tx <= tx1; tx++) if (room.get(tx, ty) === SOLID) { ny = (ty + 1) * TILE + b.h; b.vy = 0; b.hitCeil = true; break; }
  }
  b.y = ny;
}
export function onSpike(b, room) {
  const ty = Math.floor((b.y - 2) / TILE);
  for (let tx = Math.floor((b.x - b.w / 2 + 1) / TILE); tx <= Math.floor((b.x + b.w / 2 - 1) / TILE); tx++) if (room.get(tx, ty) === SPIKE && b.y - ty * TILE > 9) return true;
  return false;
}
// 앞쪽 발밑이 비었는지 (적 낭떠러지 판단)
export function groundAhead(b, dir, room) {
  const tx = Math.floor((b.x + dir * (b.w / 2 + 2)) / TILE), ty = Math.floor((b.y + 2) / TILE);
  const t = room.get(tx, ty); return t === SOLID || t === PLAT;
}
export function lineClear(room, x1, y1, x2, y2) {
  const n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 8);
  for (let i = 1; i < n; i++) if (room.solidAt(x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n)) return false;
  return true;
}

// ---------- 방 지형 템플릿 ----------
const ri = (r, a, b) => Math.floor(a + r() * (b - a + 1));
const ARCH = {
  halls(R, r) {
    for (let y = R.H - 6; y > 2; y -= 4) { let x = 2 + ri(r, 0, 3); while (x < R.W - 6) { const w = ri(r, 4, 7); if (r() < 0.75) R.rect(x, y, w, 1, PLAT); x += w + ri(r, 2, 5); } }
  },
  pillars(R, r) {
    const n = ri(r, 2, 3);
    for (let i = 0; i < n; i++) {
      const x = Math.floor((i + 1) * R.W / (n + 1)) + ri(r, -2, 2), h = ri(r, 3, 5);
      R.rect(x - 1, R.H - 1 - h, 3, h, SOLID);
      R.rect(x - 4, R.H - 1 - h - 4, 9, 1, PLAT);
    }
    for (let y = R.H - 6; y > 3; y -= 4) if (r() < 0.6) R.rect(ri(r, 2, 5), y, 5, 1, PLAT);
  },
  pit(R, r) {
    const a = ri(r, 8, 11), b = R.W - ri(r, 8, 11);
    for (let x = a; x < b; x++) R.set(x, R.H - 2, SPIKE);
    for (let x = a - 1; x < b; x += 7) R.rect(x, R.H - 6, 4, 1, PLAT);
    for (let x = a + 2; x < b - 2; x += 9) R.rect(x, R.H - 10, 5, 1, PLAT);
    R.rect(1, R.H - 6, 5, 1, PLAT); R.rect(R.W - 6, R.H - 6, 5, 1, PLAT);
  },
  steps(R, r) {
    for (let i = 0; i < 4; i++) { R.rect(3 + i * 3, R.H - 2 - i, 3, i + 1, SOLID); R.rect(R.W - 6 - i * 3, R.H - 2 - i, 3, i + 1, SOLID); }
    R.rect(14, R.H - 9, 5, 1, PLAT); R.rect(R.W - 19, R.H - 9, 5, 1, PLAT);
    for (let y = R.H - 13; y > 2; y -= 4) R.rect(ri(r, 3, 8), y, 6, 1, PLAT);
  },
  balcony(R, r) {
    const y = R.H - 7, w = ri(r, 6, 9);
    R.rect(1, y, w, 1, SOLID); R.rect(R.W - 1 - w, y, w, 1, SOLID);
    R.rect(w + 3, R.H - 5, 4, 1, PLAT); R.rect(R.W - w - 7, R.H - 5, 4, 1, PLAT);
    for (let yy = y - 4; yy > 2; yy -= 4) { R.rect(ri(r, 2, 6), yy, 5, 1, PLAT); R.rect(R.W - ri(r, 7, 11), yy, 5, 1, PLAT); }
  },
  mounds(R, r) {
    let x = 6; while (x < R.W - 8) { const w = ri(r, 3, 6), h = ri(r, 1, 2); R.rect(x, R.H - 1 - h, w, h, SOLID); x += w + ri(r, 3, 7); }
    for (let y = R.H - 6; y > 2; y -= 4) { const x0 = ri(r, 3, 10); for (let xx = x0; xx < R.W - 6; xx += ri(r, 10, 14)) R.rect(xx, y, 5, 1, PLAT); }
  },
  cage(R, r) {
    const cx = Math.floor(R.W / 2);
    R.rect(cx - 10, R.H - 8, 5, 2, SOLID); R.rect(cx + 5, R.H - 8, 5, 2, SOLID);
    R.rect(cx - 13, R.H - 5, 4, 1, PLAT); R.rect(cx + 9, R.H - 5, 4, 1, PLAT);
    for (let y = R.H - 12; y > 2; y -= 4) { R.rect(cx - 12, y, 5, 1, PLAT); R.rect(cx + 7, y, 5, 1, PLAT); }
  },
  zigzag(R, r) {
    let left = r() < 0.5;
    for (let y = R.H - 5; y > 2; y -= 3) { const w = ri(r, 6, 9); R.rect(left ? ri(r, 2, 6) : R.W - w - ri(r, 2, 6), y, w, 1, PLAT); left = !left; }
    if (r() < 0.5) for (let x = 12; x < R.W - 12; x++) if (r() < 0.35) R.set(x, R.H - 2, SPIKE);
  },
  flat(R, r) {
    R.rect(3, R.H - 6, 5, 1, PLAT); R.rect(R.W - 8, R.H - 6, 5, 1, PLAT);
  },
  arena(R, r) { // 보스방
    R.rect(4, R.H - 6, 7, 1, PLAT); R.rect(R.W - 11, R.H - 6, 7, 1, PLAT);
    R.rect(Math.floor(R.W / 2) - 5, R.H - 10, 10, 1, PLAT);
    R.rect(2, R.H - 13, 6, 1, PLAT); R.rect(R.W - 8, R.H - 13, 6, 1, PLAT);
  },
};
const COMBAT_ARCH = ['halls', 'pillars', 'pit', 'steps', 'balcony', 'mounds', 'cage', 'zigzag'];

// ---------- 층 생성 ----------
export function genFloor(def) {
  const target = randi(def.rooms[0], def.rooms[1]);
  const map = new Map(); const list = [];
  const key = (x, y) => `${x},${y}`;
  const add = (x, y) => { const info = { key: key(x, y), gx: x, gy: y, type: 'combat', doors: {}, seed: (Math.random() * 1e9) | 0, visited: false, seen: false, cleared: false, room: null, data: {} }; map.set(info.key, info); list.push(info); return info; };
  const link = (a, b, d) => { a.doors[d] = true; b.doors[OPP[d]] = true; };
  const start = add(0, 0); start.type = 'start';
  let guard = 0;
  while (list.length < target - 1 && guard++ < 2000) {
    const from = Math.random() < 0.6 ? list[Math.max(0, list.length - 1 - randi(0, 2))] : pick(list);
    const d = weighted([['L', 3], ['R', 3], ['U', 1], ['D', 1]]);
    const nx = from.gx + DIRS[d][0], ny = from.gy + DIRS[d][1];
    if (Math.abs(ny) > 3) continue;
    const ex = map.get(key(nx, ny));
    if (ex) { if (Math.random() < 0.12 && ex !== start) link(from, ex, d); continue; }
    link(from, add(nx, ny), d);
  }
  // 시작방에서 가장 먼 곳에 보스방
  const dist = bfs(map, start);
  const cand = [...list].sort((a, b) => dist.get(b.key) - dist.get(a.key));
  let boss = null;
  for (const c of cand) {
    if (c === start) continue;
    for (const d of shuffle(['L', 'R']).concat(shuffle(['U', 'D']))) {
      const nx = c.gx + DIRS[d][0], ny = c.gy + DIRS[d][1];
      if (map.has(key(nx, ny))) continue;
      boss = add(nx, ny); boss.type = 'boss'; link(c, boss, d); break;
    }
    if (boss) break;
  }
  // 방 종류 배치 (막다른 방 우선)
  const others = shuffle(list.filter((r) => r !== start && r !== boss));
  others.sort((a, b) => Object.keys(a.doors).length - Object.keys(b.doors).length);
  const specials = ['shop', 'restaurant', 'treasure'];
  if (list.length >= 10) specials.push('treasure');
  if (Math.random() < 0.6) specials.push('fountain');
  for (const t of specials) { const r = others.find((o) => o.type === 'combat' && others.filter((q) => q.type === 'combat').length > 4); if (r) r.type = t; }
  for (const r of list) {
    r.size = r.type === 'combat' ? weighted([['normal', 5], ['wide', 2], ['tall', 2]]) : r.type === 'boss' ? 'boss' : r.type === 'start' ? 'start' : 'special';
    r.arch = r.type === 'combat' ? pick(COMBAT_ARCH) : r.type === 'boss' ? 'arena' : 'flat';
    r.cleared = !(r.type === 'combat' || r.type === 'boss');
    r.portal = ['start', 'shop', 'restaurant', 'fountain'].includes(r.type);
  }
  return { def, n: def.n, map, list, start, boss };
}
function bfs(map, start) {
  const dist = new Map([[start.key, 0]]); const q = [start];
  while (q.length) {
    const c = q.shift();
    for (const d in c.doors) { const k = `${c.gx + DIRS[d][0]},${c.gy + DIRS[d][1]}`; if (!dist.has(k) && map.has(k)) { dist.set(k, dist.get(c.key) + 1); q.push(map.get(k)); } }
  }
  return dist;
}
export const neighbor = (floor, info, d) => floor.map.get(`${info.gx + DIRS[d][0]},${info.gy + DIRS[d][1]}`);

// ---------- 방 만들기 ----------
export function buildRoom(info, theme) {
  const [W, H] = SIZES[info.size];
  const R = new Room(W, H); const r = rng(info.seed);
  R.rect(0, 0, W, 1, SOLID); R.rect(0, H - 1, W, 1, SOLID); R.rect(0, 0, 1, H, SOLID); R.rect(W - 1, 0, 1, H, SOLID);
  ARCH[info.arch](R, r);
  const cx = Math.floor(W / 2);
  // 문 주변 정리
  if (info.doors.L) { R.rect(1, H - 6, 5, 5, EMPTY); R.doorCells.L = [[0, H - 4], [0, H - 3], [0, H - 2]]; }
  if (info.doors.R) { R.rect(W - 6, H - 6, 5, 5, EMPTY); R.doorCells.R = [[W - 1, H - 4], [W - 1, H - 3], [W - 1, H - 2]]; }
  if (info.doors.U) {
    R.rect(cx - 3, 1, 6, H - 2, EMPTY);
    for (let y = H - 5; y >= 2; y -= 4) R.rect(cx - 3, y, 6, 1, PLAT);
    R.doorCells.U = [[cx - 2, 0], [cx - 1, 0], [cx, 0], [cx + 1, 0]];
  }
  if (info.doors.D) {
    R.rect(cx - 3, H - 4, 6, 3, EMPTY);
    R.doorCells.D = [[cx - 2, H - 1], [cx - 1, H - 1], [cx, H - 1], [cx + 1, H - 1]];
  }
  for (const d in R.doorCells) for (const [x, y] of R.doorCells[d]) R.set(x, y, d === 'D' ? PLAT : EMPTY);
  // 문 앞 가시 제거
  for (let x = 1; x < 7; x++) { if (R.get(x, H - 2) === SPIKE) R.set(x, H - 2, EMPTY); if (R.get(W - 1 - x, H - 2) === SPIKE) R.set(W - 1 - x, H - 2, EMPTY); }
  for (let x = cx - 4; x < cx + 4; x++) if (R.get(x, H - 2) === SPIKE) R.set(x, H - 2, EMPTY);
  // 장식
  for (let x = 4 + ri(r, 0, 3); x < W - 3; x += ri(r, 7, 10)) {
    const y = H - 6 - ri(r, 0, 2);
    if (R.get(x, y) === EMPTY && R.get(x, y + 1) !== SOLID) R.torches.push({ x: x * TILE + 8, y: y * TILE + 6, ph: r() * 10 });
  }
  for (let i = 0; i < 3; i++) { const x = ri(r, 3, W - 4), y = ri(r, 2, H - 8); if (R.get(x, y) === EMPTY) R.deco.push({ k: 'banner', x, y }); }
  for (let i = 0; i < 4; i++) { const x = ri(r, 2, W - 3); R.deco.push({ k: 'column', x, y: H - 1 }); }
  for (const s of R.standSpots(2)) {
    const rr = r();
    if (rr < 0.05) R.deco.push({ k: 'skull', x: s.x, y: s.y });
    else if (rr < 0.08) R.deco.push({ k: 'crate', x: s.x, y: s.y });
    else if (rr < 0.12 && theme.crystals) R.deco.push({ k: 'crystal', x: s.x, y: s.y, s: 0.6 + r() * 0.6 });
  }
  R.theme = theme; R.info = info;
  renderRoom(R, r);
  return R;
}

// 마을(등불 여관) 지형
export function buildTown(theme) {
  const W = 70, H = 17; const R = new Room(W, H);
  R.rect(0, 0, W, 1, SOLID); R.rect(0, H - 1, W, 1, SOLID); R.rect(0, 0, 1, H, SOLID); R.rect(W - 1, 0, 1, H, SOLID);
  R.rect(28, H - 6, 6, 1, PLAT); R.rect(36, H - 9, 5, 1, PLAT);
  for (let x = 5; x < W - 4; x += 8) R.torches.push({ x: x * TILE + 8, y: (H - 7) * TILE + 6, ph: x });
  R.theme = theme; R.town = true; R.info = { type: 'town' };
  renderRoom(R, rng(7));
  return R;
}

// ---------- 방 미리 그리기 ----------
function tile(g, name, x, y, img = IMG.sheet) { const f = FR[name]; if (f) g.drawImage(img, f.x, f.y, f.w, f.h, x, y, f.w, f.h); }
export function renderRoom(R, r) {
  const th = R.theme, W = R.W, H = R.H;
  const c = document.createElement('canvas'); c.width = W * TILE; c.height = H * TILE;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  // 뒷벽
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = r();
    tile(g, v < 0.03 ? 'wall_hole_1' : v < 0.05 ? 'wall_hole_2' : v < 0.07 && !R.town ? 'wall_goo' : 'wall_mid', x * TILE, y * TILE);
  }
  g.fillStyle = th.back; g.globalAlpha = R.town ? 0.5 : 0.68; g.fillRect(0, 0, c.width, c.height); g.globalAlpha = 1;
  const grd = g.createLinearGradient(0, 0, 0, c.height); grd.addColorStop(0, 'rgba(0,0,0,0.35)'); grd.addColorStop(0.5, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,0.2)');
  g.fillStyle = grd; g.fillRect(0, 0, c.width, c.height);
  // 배경 기둥·깃발
  for (const d of R.deco) {
    if (d.k === 'column') { g.globalAlpha = 0.35; tile(g, 'column', d.x * TILE, (d.y - 3) * TILE, IMG.dark); g.globalAlpha = 1; }
    if (d.k === 'banner') { g.globalAlpha = 0.85; tile(g, `wall_banner_${th.banner}`, d.x * TILE, d.y * TILE); g.globalAlpha = 1; }
  }
  // 단단한 벽
  const sc = document.createElement('canvas'); sc.width = c.width; sc.height = c.height;
  const sg = sc.getContext('2d'); sg.imageSmoothingEnabled = false;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (R.get(x, y) === SOLID) tile(sg, 'wall_mid', x * TILE, y * TILE);
  sg.globalCompositeOperation = 'source-atop'; sg.fillStyle = th.tint; sg.fillRect(0, 0, sc.width, sc.height);
  sg.globalCompositeOperation = 'source-over';
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (R.get(x, y) !== SOLID) continue;
    let depth = 0; while (depth < 3 && R.get(x, y - depth - 1) === SOLID) depth++;
    const exposedTop = y > 0 && R.get(x, y - 1) !== SOLID;
    if (depth > 0) { sg.fillStyle = `rgba(5,3,10,${0.18 * depth})`; sg.fillRect(x * TILE, y * TILE, TILE, TILE); }
    if (exposedTop) { sg.fillStyle = th.wall; sg.fillRect(x * TILE, y * TILE, TILE, 2); sg.fillStyle = 'rgba(0,0,0,0.35)'; sg.fillRect(x * TILE, y * TILE + 2, TILE, 1); }
    if (y < H - 1 && R.get(x, y + 1) !== SOLID && y > 0) { sg.fillStyle = 'rgba(0,0,0,0.45)'; sg.fillRect(x * TILE, y * TILE + TILE - 2, TILE, 2); }
    if (x > 0 && R.get(x - 1, y) !== SOLID) { sg.fillStyle = 'rgba(255,255,255,0.08)'; sg.fillRect(x * TILE, y * TILE, 1, TILE); }
    if (x < W - 1 && R.get(x + 1, y) !== SOLID) { sg.fillStyle = 'rgba(0,0,0,0.3)'; sg.fillRect(x * TILE + TILE - 1, y * TILE, 1, TILE); }
  }
  g.drawImage(sc, 0, 0);
  // 발판·가시
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = R.get(x, y), px = x * TILE, py = y * TILE;
    if (t === PLAT) {
      const grate = y === H - 1;
      g.fillStyle = grate ? '#3a3440' : th.plat; g.fillRect(px, py, TILE, 5);
      g.fillStyle = grate ? '#6a6070' : th.platTop; g.fillRect(px, py, TILE, 1);
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(px, py + 4, TILE, 1);
      if (grate) { g.fillStyle = '#1a141c'; for (let k = 2; k < TILE; k += 4) g.fillRect(px + k, py + 1, 2, 3); }
      else { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(px + 7, py + 1, 1, 3); }
      if (!grate && R.get(x - 1, y) !== PLAT) { g.fillStyle = th.plat; g.fillRect(px + 1, py + 5, 2, 4); }
      if (!grate && R.get(x + 1, y) !== PLAT) { g.fillStyle = th.plat; g.fillRect(px + TILE - 3, py + 5, 2, 4); }
    } else if (t === SPIKE) {
      for (let k = 0; k < 4; k++) {
        const bx = px + k * 4;
        for (let j = 0; j < 7; j++) { const w = Math.max(1, Math.round((j + 1) * 4 / 7)); g.fillStyle = j < 2 ? '#e8ecf4' : '#9aa0b2'; g.fillRect(bx + 2 - Math.ceil(w / 2), py + 9 + j, w, 1); }
      }
      g.fillStyle = '#4a4250'; g.fillRect(px, py + TILE - 1, TILE, 1);
    }
  }
  // 문틀 표시
  for (const d in R.doorCells) {
    g.fillStyle = 'rgba(0,0,0,0.55)';
    for (const [x, y] of R.doorCells[d]) if (d !== 'D') g.fillRect(x * TILE, y * TILE, TILE, TILE);
  }
  // 앞 장식
  for (const d of R.deco) {
    if (d.k === 'skull') tile(g, 'skull', d.x - 8, d.y - 16);
    if (d.k === 'crate') { const f = FR.crate; g.drawImage(IMG.sheet, f.x, f.y, f.w, f.h, d.x - 8, d.y - 24, 16, 24); }
    if (d.k === 'crystal') { drawCrystal(g, d.x, d.y, d.s, th.accent); R.glows.push({ x: d.x, y: d.y - 6, r: 34 * d.s, a: 0.5 }); }
  }
  R.canvas = c;
}
function drawCrystal(g, x, y, s, color) {
  const shards = [[-4, 10, 3], [0, 16, 4], [4, 8, 3]];
  for (const [ox, h, w] of shards) {
    const hh = Math.round(h * s), ww = Math.max(2, Math.round(w * s));
    g.fillStyle = color; g.fillRect(Math.round(x + ox * s - ww / 2), y - hh, ww, hh);
    g.fillStyle = '#ffffff'; g.globalAlpha = 0.6; g.fillRect(Math.round(x + ox * s - ww / 2), y - hh, 1, hh - 1); g.globalAlpha = 1;
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(Math.round(x + ox * s + ww / 2) - 1, y - hh + 2, 1, hh - 2);
  }
}

// ---------- 매 프레임 그리기 ----------
export function drawRoom(ctx, R) {
  const v = G.view, cam = G.cam;
  ctx.fillStyle = R.theme.fog; ctx.fillRect(cam.x - 2, cam.y - 2, v.w + 4, v.h + 4);
  const sx = Math.max(0, Math.floor(cam.x)), sy = Math.max(0, Math.floor(cam.y));
  const sw = Math.min(R.canvas.width - sx, Math.ceil(v.w) + 2), sh = Math.min(R.canvas.height - sy, Math.ceil(v.h) + 2);
  if (sw > 0 && sh > 0) ctx.drawImage(R.canvas, sx, sy, sw, sh, sx, sy, sw, sh);
  // 횃불
  for (const t of R.torches) {
    if (t.x < cam.x - 20 || t.x > cam.x + v.w + 20) continue;
    const fl = Math.sin(G.rt * 13 + t.ph) * 0.5 + Math.sin(G.rt * 7.3 + t.ph * 2) * 0.5;
    ctx.fillStyle = '#3a2a1a'; ctx.fillRect(t.x - 1, t.y, 3, 6); ctx.fillStyle = '#5a4030'; ctx.fillRect(t.x - 2, t.y, 5, 2);
    const h = 5 + Math.round(fl * 1.5);
    ctx.fillStyle = '#ff7a1a'; ctx.fillRect(t.x - 2, t.y - h, 5, h);
    ctx.fillStyle = '#ffd34a'; ctx.fillRect(t.x - 1, t.y - h + 2, 3, h - 2);
    ctx.fillStyle = '#fff6c0'; ctx.fillRect(t.x, t.y - 2, 1, 2);
    addLight(t.x, t.y - 3, 62 + fl * 6, 0.9);
  }
  for (const gl of R.glows) addLight(gl.x, gl.y, gl.r * (0.9 + Math.sin(G.rt * 2 + gl.x) * 0.1), gl.a);
  // 잠긴 문 창살
  if (R.locked) {
    for (const d in R.doorCells) for (const [x, y] of R.doorCells[d]) {
      const px = x * TILE, py = y * TILE;
      ctx.fillStyle = '#1c1820'; ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = '#8a8296';
      if (d === 'L' || d === 'R') { for (let k = 2; k < TILE; k += 5) ctx.fillRect(px + 4, py + k, 8, 2); ctx.fillRect(px + 3, py, 2, TILE); ctx.fillRect(px + 11, py, 2, TILE); }
      else { for (let k = 2; k < TILE; k += 5) ctx.fillRect(px + k, py + 3, 2, 10); ctx.fillRect(px, py + 3, TILE, 2); ctx.fillRect(px, py + 11, TILE, 2); }
      ctx.fillStyle = '#ff5a4a'; if ((G.rt * 2 | 0) % 2) ctx.fillRect(px + 7, py + 7, 2, 2);
    }
  }
}
