// 전역 게임 상태
export const TILE = 16;
export const G = {
  state: 'boot',        // boot | title | town | play | menu | result | ending
  t: 0, rt: 0,          // 게임 시간, 실제 시간
  view: { w: 480, h: 270, S: 3 },
  cam: { x: 0, y: 0 },
  shake: 0, hitstop: 0, slowmo: 0, flash: 0, redFlash: 0,
  player: null, room: null, floor: null, run: null,
  enemies: [], projs: [], pickups: [], fx: [], texts: [],
  save: null,
  mapOpen: false, mapTeleport: false,
  cut: null,            // 진행 중인 연출 {t, dur, onEnd}
  msg: null,            // 화면 알림 {text, color, t, dur}
  fadeA: 0, fadeTo: null,
  god: false,
  perf: { upd: 0, ren: 0, fps: 60 },
};
export const RARITY = [
  { name: '일반', color: '#d8d8d8' },
  { name: '희귀', color: '#5fb8ff' },
  { name: '영웅', color: '#c77dff' },
  { name: '전설', color: '#ffc94a' },
];
export function notify(text, color = '#ffffff', dur = 2.2) { G.msg = { text, color, t: dur, dur }; }
