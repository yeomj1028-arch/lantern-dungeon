// localStorage 영구 저장
import { G } from './state.js';
const KEY = 'lantern_dungeon_save_v1';
export function defaultSave() {
  return {
    v: 1, gold: 0, embers: 0,
    up: {},                       // 업그레이드 id → 단계
    heroes: { aren: true }, traits: {}, hero: 'aren',
    stats: { runs: 0, deaths: 0, clears: 0, bestFloor: 0, bossKills: {}, kills: 0 },
    flags: { prologue: false, tutorial: false, ending: false },
    talk: {},                     // NPC별 대화 횟수
    settings: { mute: false, shake: true },
  };
}
export function loadSave() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) { s = null; }
  const d = defaultSave();
  if (!s || s.v !== 1) return (G.save = d);
  for (const k of Object.keys(d)) if (s[k] === undefined) s[k] = d[k];
  for (const k of ['stats', 'flags', 'settings']) s[k] = Object.assign({}, d[k], s[k]);
  return (G.save = s);
}
export function writeSave() { try { localStorage.setItem(KEY, JSON.stringify(G.save)); } catch (_) {} }
export function resetSave() { try { localStorage.removeItem(KEY); } catch (_) {} G.save = defaultSave(); writeSave(); }
export const upLv = (id) => (G.save && G.save.up[id]) || 0;
export const traitLv = (hero) => (G.save && G.save.traits[hero]) || 0;
