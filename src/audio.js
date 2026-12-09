// WebAudio 효과음 (Kenney CC0) + 짧은 합성음
import { G } from './state.js';
const SFX_FILES = ['hit0', 'hit1', 'hit2', 'kill0', 'kill1', 'hurt', 'boss', 'hammer', 'ice', 'clang', 'swing', 'swing2', 'throw', 'bow', 'axe',
  'coin', 'chest', 'chestopen', 'whoosh', 'gem', 'levelup', 'evolve', 'select', 'click', 'gameover', 'heal'];
let ac = null, gain, buffers = {}, lastPlay = {}, voices = 0;
export function initAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) { return; }
  gain = ac.createGain(); gain.gain.value = 0.55; gain.connect(ac.destination);
  for (const n of SFX_FILES) fetch(`assets/sfx/${n}.ogg`).then((r) => r.arrayBuffer()).then((b) => ac.decodeAudioData(b)).then((buf) => (buffers[n] = buf)).catch(() => {});
}
const muted = () => G.save && G.save.settings.mute;
export function sfx(name, { vol = 1, rate = 1, gap = 0.05, jitter = 0.08 } = {}) {
  if (!ac || muted() || !buffers[name] || voices > 18) return;
  const now = ac.currentTime; if (now - (lastPlay[name] || 0) < gap) return; lastPlay[name] = now;
  const s = ac.createBufferSource(); s.buffer = buffers[name]; s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * jitter);
  const g = ac.createGain(); g.gain.value = vol; s.connect(g); g.connect(gain);
  voices++; s.onended = () => voices--; s.start();
}
// 합성 폭발음
export function boom({ dur = 0.45, freq = 500, vol = 0.5, gap = 0.08 } = {}) {
  if (!ac || muted()) return; const now = ac.currentTime; if (now - (lastPlay['_b' + freq] || 0) < gap) return; lastPlay['_b' + freq] = now;
  const len = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
  const s = ac.createBufferSource(); s.buffer = buf;
  const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(freq * 3, now); f.frequency.exponentialRampToValueAtTime(Math.max(40, freq / 3), now + dur);
  const g = ac.createGain(); g.gain.value = vol; s.connect(f); f.connect(g); g.connect(gain); s.start();
}
// 짧은 신스음 (점프·UI)
export function blip(freq = 600, dur = 0.06, type = 'square', vol = 0.06) {
  if (!ac || muted()) return; const now = ac.currentTime;
  const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, now); o.frequency.exponentialRampToValueAtTime(freq * 1.5, now + dur);
  const g = ac.createGain(); g.gain.setValueAtTime(vol, now); g.gain.exponentialRampToValueAtTime(0.001, now + dur);
  o.connect(g); g.connect(gain); o.start(now); o.stop(now + dur + 0.02);
}
