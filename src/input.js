// 키보드·마우스·터치 입력
import { G } from './state.js';

export const I = {
  held: new Set(), pressed: new Set(), released: new Set(),
  sx: 0, sy: 0,          // 화면 좌표(CSS px)
  wx: 0, wy: 0,          // 월드 좌표
  wheel: 0, touch: false,
  stick: { x: 0, y: 0, active: false, id: null, ox: 0, oy: 0 },
  click: null,           // 이번 프레임의 클릭 {x,y} (지도용)
};
const KEYMAP = {
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  Space: 'jump', ShiftLeft: 'dash', ShiftRight: 'dash', KeyQ: 'skill', Digit1: 'slot1', Digit2: 'slot2', KeyX: 'swap',
  KeyF: 'interact', KeyE: 'interact', KeyR: 'potion', Tab: 'map', KeyM: 'map', Escape: 'pause', KeyP: 'pause', Enter: 'confirm',
  KeyJ: 'attack', KeyK: 'dash', KeyL: 'skill',
};
export function press(a) { if (!I.held.has(a)) I.pressed.add(a); I.held.add(a); }
export function release(a) { if (I.held.has(a)) I.released.add(a); I.held.delete(a); }
export const down = (a) => I.held.has(a);
export const hit = (a) => I.pressed.has(a);

export function initInput(canvas) {
  addEventListener('keydown', (e) => {
    const a = KEYMAP[e.code]; if (!a) return;
    if (e.target && (e.target.tagName === 'INPUT')) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    I.touch = false; press(a);
  });
  addEventListener('keyup', (e) => { const a = KEYMAP[e.code]; if (a) release(a); });
  addEventListener('blur', () => { for (const a of [...I.held]) release(a); });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  const setPos = (e) => { I.sx = e.clientX; I.sy = e.clientY; };
  addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; setPos(e); });
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') return;
    I.touch = false; setPos(e);
    if (e.button === 0) { press('attack'); I.click = { x: e.clientX, y: e.clientY }; }
    if (e.button === 2) press('dash');
  });
  addEventListener('pointerup', (e) => {
    if (e.pointerType === 'touch') return;
    if (e.button === 0) release('attack');
    if (e.button === 2) release('dash');
  });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); I.wheel += Math.sign(e.deltaY); }, { passive: false });
  initTouch();
}

function initTouch() {
  const zone = document.getElementById('touch'); if (!zone) return;
  const stickEl = document.getElementById('stick'), knob = document.getElementById('knob'), left = document.getElementById('touch-left');
  const showTouch = () => { I.touch = true; document.body.classList.add('is-touch'); };
  addEventListener('touchstart', showTouch, { passive: true });
  left.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    showTouch();
    const s = I.stick; s.active = true; s.id = e.pointerId; s.ox = e.clientX; s.oy = e.clientY; s.x = s.y = 0;
    stickEl.style.left = e.clientX + 'px'; stickEl.style.top = e.clientY + 'px'; stickEl.classList.add('on');
    try { left.setPointerCapture(e.pointerId); } catch (_) {}
  });
  left.addEventListener('pointermove', (e) => {
    const s = I.stick; if (!s.active || e.pointerId !== s.id) return;
    let dx = e.clientX - s.ox, dy = e.clientY - s.oy; const L = Math.hypot(dx, dy), R = 50;
    if (L > R) { dx *= R / L; dy *= R / L; }
    s.x = dx / R; s.y = dy / R;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  });
  const end = (e) => { const s = I.stick; if (e.pointerId !== s.id) return; s.active = false; s.x = s.y = 0; knob.style.transform = ''; stickEl.classList.remove('on'); };
  left.addEventListener('pointerup', end); left.addEventListener('pointercancel', end);
  for (const b of zone.querySelectorAll('[data-act]')) {
    const act = b.dataset.act;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); showTouch(); press(act); b.classList.add('down'); try { b.setPointerCapture(e.pointerId); } catch (_) {} });
    const up = () => { release(act); b.classList.remove('down'); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
  }
}
// 좌우 이동 입력 (-1..1)
export function moveX() {
  let x = 0;
  if (I.held.has('left')) x -= 1;
  if (I.held.has('right')) x += 1;
  if (I.stick.active && Math.abs(I.stick.x) > 0.25) x = Math.sign(I.stick.x);
  return x;
}
export const wantDown = () => I.held.has('down') || (I.stick.active && I.stick.y > 0.6);
export function updatePointer() {
  const S = G.view.S;
  I.wx = I.sx / S + G.cam.x; I.wy = I.sy / S + G.cam.y;
}
export function endFrame() { I.pressed.clear(); I.released.clear(); I.wheel = 0; I.click = null; }
