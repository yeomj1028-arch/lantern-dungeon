// 0x72 스프라이트 시트 로더와 그리기 도구
export const FR = {};
export const IMG = {};
const animCache = {};

function loadImg(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('이미지 로드 실패: ' + src)); i.src = src; });
}
function tinted(img, color) {
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
  return c;
}
export async function loadArt() {
  const [img, txt] = await Promise.all([loadImg('assets/art/sheet.png'), fetch('assets/art/tile_list.txt').then((r) => r.text())]);
  for (const line of txt.split(/\r?\n/)) {
    const p = line.trim().split(/\s+/); if (p.length < 5) continue;
    FR[p[0]] = { x: +p[1], y: +p[2], w: +p[3], h: +p[4] };
  }
  IMG.sheet = img;
  IMG.white = tinted(img, '#ffffff');
  IMG.red = tinted(img, '#ff2a3a');
  IMG.dark = tinted(img, '#0b0812');
  IMG.gold = tinted(img, '#ffd86b');
  IMG.purple = tinted(img, '#b35cff');
}
// 'knight_m_idle_anim' → 프레임 배열
export function anim(base) {
  if (animCache[base]) return animCache[base];
  const out = [];
  for (let i = 0; i < 12; i++) { const f = FR[`${base}_f${i}`]; if (!f) break; out.push(f); }
  if (!out.length && FR[base]) out.push(FR[base]);
  return (animCache[base] = out);
}
// 캐릭터 애니메이션 묶음 (idle/run/hit)
export function charAnims(spr) {
  const idle = anim(`${spr}_idle_anim`).length ? anim(`${spr}_idle_anim`) : anim(`${spr}_anim`);
  const run = anim(`${spr}_run_anim`).length ? anim(`${spr}_run_anim`) : idle;
  const hit = anim(`${spr}_hit_anim`);
  return { idle, run, hit: hit.length ? hit : null };
}
// 발 중앙(cx, by) 기준으로 프레임 그리기
export function drawFrame(ctx, f, cx, by, { flip = false, img = IMG.sheet, scale = 1, alpha = 1 } = {}) {
  if (!f) return;
  const w = f.w * scale, h = f.h * scale;
  if (alpha !== 1) ctx.globalAlpha = alpha;
  if (flip) {
    ctx.save(); ctx.translate(Math.round(cx), Math.round(by)); ctx.scale(-1, 1);
    ctx.drawImage(img, f.x, f.y, f.w, f.h, -w / 2, -h, w, h);
    ctx.restore();
  } else ctx.drawImage(img, f.x, f.y, f.w, f.h, Math.round(cx - w / 2), Math.round(by - h), w, h);
  if (alpha !== 1) ctx.globalAlpha = 1;
}
// 중심 기준 회전 그리기
export function drawRot(ctx, f, x, y, ang, scale = 1, img = IMG.sheet, alpha = 1) {
  if (!f) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); if (alpha !== 1) ctx.globalAlpha = alpha;
  ctx.drawImage(img, f.x, f.y, f.w, f.h, -f.w * scale / 2, -f.h * scale / 2, f.w * scale, f.h * scale);
  ctx.restore();
}
// 손잡이(아래쪽) 기준 회전: 스프라이트의 위쪽이 ang 방향을 향함
export function drawHeld(ctx, f, x, y, ang, { scale = 1, img = IMG.sheet, grip = 4, flip = false, alpha = 1 } = {}) {
  if (!f) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang + Math.PI / 2); if (flip) ctx.scale(-1, 1); if (alpha !== 1) ctx.globalAlpha = alpha;
  ctx.drawImage(img, f.x, f.y, f.w, f.h, -f.w * scale / 2, -f.h * scale + grip * scale, f.w * scale, f.h * scale);
  ctx.restore();
}
// 스프라이트 하나를 작은 캔버스로 (UI 초상화용)
export function spriteCanvas(f, scale = 3, img = IMG.sheet) {
  const c = document.createElement('canvas'); c.width = f.w * scale; c.height = f.h * scale;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  g.drawImage(img, f.x, f.y, f.w, f.h, 0, 0, c.width, c.height); return c;
}
