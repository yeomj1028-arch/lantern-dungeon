// 화면 UI: DOM 메뉴(상점·업그레이드·결과 등) + 캔버스 HUD·지도
import { G, TILE, RARITY } from './state.js';
import { HEROES, HERO_ORDER, TRAIT_COST, FACILITIES, ACCS, FOODS, WEAPONS, SKILLS, BOSSES } from './data.js';
import { NPCS, TALK, PROLOGUE, ENDING, CREDITS, GAME_TITLE, GAME_SUB } from './story.js';
import { FR, IMG, spriteCanvas, charAnims, drawFrame } from './assets.js';
import { text, textWidth } from './fx.js';
import { sfx, initAudio } from './audio.js';
import { writeSave, resetSave, upLv, traitLv } from './save.js';
import { wDef, weaponLines } from './weapons.js';
import { drawItemIcon, drawAccIcon, itemName, eatFood, teleport } from './game.js';
import { fmtTime } from './util.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let stack = []; // 열린 패널
function portrait(spr, scale = 4) { const a = charAnims(spr); const c = spriteCanvas(a.idle[0], scale); c.className = 'portrait'; return c; }
function stage() { const s = G.save; return s.flags.ending ? 5 : Math.min(4, s.stats.bestFloor); }
function talkLine(id) { const lines = TALK[id][stage()]; const n = (G.save.talk[id] = (G.save.talk[id] || 0) + 1); return lines[(n - 1) % lines.length]; }
function currencies() { const s = G.save; return `<span class="gold">● ${s.gold} G</span><span class="ember">◆ ${s.embers} 불씨</span>`; }
function runCur() { return `<span class="gold">● ${G.run.gold} G</span>`; }

function open(html, { cls = '', onClose = null, closable = true } = {}) {
  const el = document.createElement('div'); el.className = `panel ${cls}`; el.innerHTML = html;
  const wrap = document.createElement('div'); wrap.className = 'overlay'; wrap.appendChild(el);
  $('ui').appendChild(wrap);
  const entry = { wrap, el, onClose, closable }; stack.push(entry);
  el.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => { sfx('click'); close(entry); }));
  return entry;
}
function close(entry = stack[stack.length - 1]) {
  if (!entry) return; stack = stack.filter((e) => e !== entry); entry.wrap.remove(); entry.onClose && entry.onClose();
}

export const UI = {
  blocking: () => stack.length > 0 || G.mapOpen,
  escape() { const top = stack[stack.length - 1]; if (top && top.closable) { close(top); return true; } if (G.mapOpen) { G.mapOpen = false; return true; } return false; },
  closeAll() { while (stack.length) close(); },

  // ---------- 타이틀 ----------
  title(onStart) {
    const s = G.save;
    const e = open(`
      <div class="logo">${GAME_TITLE}<small>${GAME_SUB}</small></div>
      <div class="menu">
        <button id="t-start" class="big">${s.stats.runs || s.flags.prologue ? '이어하기' : '모험 시작'}</button>
        <button id="t-help">조작법</button>
        <button id="t-sound">${s.settings.mute ? '소리 켜기' : '소리 끄기'}</button>
        <button id="t-reset" class="danger">저장 초기화</button>
      </div>
      <div class="foot">${s.stats.runs ? `도전 ${s.stats.runs}회 · 최고 ${Math.min(4, s.stats.bestFloor)}층 · 클리어 ${s.stats.clears}회` : '에델라의 해가 꺼지기 전에...'}</div>`, { cls: 'title', closable: false });
    $('t-start').onclick = () => { initAudio(); sfx('select'); close(e); onStart(); };
    $('t-help').onclick = () => { initAudio(); sfx('click'); UI.help(); };
    $('t-sound').onclick = () => { initAudio(); s.settings.mute = !s.settings.mute; writeSave(); $('t-sound').textContent = s.settings.mute ? '소리 켜기' : '소리 끄기'; };
    $('t-reset').onclick = () => UI.confirm('모든 업그레이드·영웅·골드·불씨가 지워집니다. 정말 처음부터 시작할까요?', () => { resetSave(); location.reload(); });
  },
  help() {
    open(`<h2>조작법</h2><table class="keys">
      <tr><td>A · D</td><td>좌우 이동</td></tr><tr><td>W · Space</td><td>점프 (공중에서 한 번 더)</td></tr>
      <tr><td>S + 점프</td><td>발판 아래로 내려가기</td></tr><tr><td>마우스</td><td>조준</td></tr>
      <tr><td>좌클릭</td><td>공격 (누르고 있으면 연속 / 활은 모았다 놓기)</td></tr><tr><td>우클릭 · Shift</td><td>조준 방향으로 대시 (무적)</td></tr>
      <tr><td>Q</td><td>무기 스킬</td></tr><tr><td>1 · 2 · 휠</td><td>무기 교체</td></tr><tr><td>R</td><td>회복 물약</td></tr>
      <tr><td>F</td><td>줍기 · 열기 · 대화</td></tr><tr><td>Tab</td><td>지도</td></tr><tr><td>Esc</td><td>일시정지 · 닫기</td></tr></table>
      <p class="hint">휴대폰: 왼쪽 화면을 끌어 이동, 오른쪽 버튼으로 공격(자동 조준)·점프·대시</p>
      <button data-close>닫기</button>`);
  },
  confirm(msg, yes, no) {
    const e = open(`<p>${esc(msg)}</p><div class="row"><button id="c-yes" class="big">예</button><button id="c-no">아니오</button></div>`, { cls: 'small' });
    $('c-yes').onclick = () => { sfx('select'); close(e); yes(); };
    $('c-no').onclick = () => { sfx('click'); close(e); no && no(); };
  },
  // ---------- 이야기 ----------
  dialog(lines, done) {
    let i = 0;
    const e = open(`<div class="dlg"><div class="who"></div><div class="txt"></div><div class="next">클릭 / F / Space ▶</div></div>`, { cls: 'dialog', closable: false });
    const show = () => {
      const L = lines[i]; const who = e.el.querySelector('.who'); who.innerHTML = '';
      if (L.who) { who.appendChild(portrait(NPCS[L.who].spr, 4)); const n = document.createElement('b'); n.textContent = NPCS[L.who].name; who.appendChild(n); }
      e.el.querySelector('.txt').textContent = L.text;
    };
    const next = () => { sfx('click'); i++; if (i >= lines.length) { removeEventListener('keydown', key); close(e); done && done(); } else show(); };
    const key = (ev) => { if (['KeyF', 'Space', 'Enter', 'KeyE'].includes(ev.code)) { ev.preventDefault(); next(); } };
    e.el.onclick = next; addEventListener('keydown', key); show();
  },
  prologue(done) { UI.dialog(PROLOGUE, done); },
  say(id) { UI.dialog([{ who: id, text: id === 'elo' ? '어서 와! 물건은 진열대 앞에서 F로 사면 돼. 던전 할인가야, 헤헤.' : talkLine(id) }]); },
  tutorial(lines) {
    const el = $('tutorial'); el.innerHTML = '<b>조작 안내</b>' + lines.map((l) => `<div>${esc(l)}</div>`).join('') + '<small>(잠시 후 사라집니다)</small>';
    el.classList.add('on'); setTimeout(() => el.classList.remove('on'), 12000);
  },
  floorTitle(n, name) {
    const el = $('floortitle'); el.innerHTML = `<small>${n}층</small>${esc(name)}`; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  },
  bossIntro(bd, line) {
    const el = $('bossintro'); el.innerHTML = `<div class="bar top"></div><div class="bar bot"></div><div class="bname"><small>${esc(bd.title)}</small>${esc(bd.name)}</div><div class="bline">「${esc(line)}」</div>`;
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); setTimeout(() => el.classList.remove('on'), 3000);
  },
  bossBar() {},
  quickFade() { const f = $('fade'); f.style.transition = 'none'; f.style.opacity = 1; void f.offsetWidth; f.style.transition = 'opacity .25s'; f.style.opacity = 0; },
  fade(cb) {
    const f = $('fade'); f.style.transition = 'opacity .35s'; f.style.opacity = 1;
    setTimeout(() => { cb && cb(); f.style.opacity = 0; }, 380);
  },
  // ---------- 여관 시설 ----------
  facility(key) {
    const F = FACILITIES[key], npc = NPCS[F.npc]; const line = talkLine(F.npc);
    const e = open(`<div class="head"></div><div class="list"></div><div class="foot2"><div class="cur"></div><button data-close>나가기 (Esc)</button></div>`, { cls: 'shop' });
    const head = e.el.querySelector('.head'); head.appendChild(portrait(npc.spr, 4));
    head.insertAdjacentHTML('beforeend', `<div><h2>${F.name} <small>${npc.name} · ${npc.role}</small></h2><p class="say">「${esc(line)}」</p></div>`);
    const render = () => {
      e.el.querySelector('.cur').innerHTML = currencies();
      const list = e.el.querySelector('.list'); list.innerHTML = '';
      for (const it of F.items) {
        const l = upLv(it.id), maxed = l >= it.max, c = maxed ? null : it.cost(l);
        const locked = it.req && !upLv(it.req);
        const can = !maxed && !locked && G.save.gold >= c.g && G.save.embers >= c.e;
        const row = document.createElement('div'); row.className = 'row-item' + (maxed ? ' maxed' : '');
        row.innerHTML = `<div class="nm">${esc(it.name)} <span class="pips">${'■'.repeat(l)}${'□'.repeat(it.max - l)}</span></div>
          <div class="ds">${l ? `현재: ${esc(it.desc(l))}` : ''}${!maxed ? `<br>다음: ${esc(it.desc(l + 1))}` : ''}</div>
          <button ${can ? '' : 'disabled'}>${maxed ? '완료' : locked ? '이전 설계도 필요' : `${c.g} G${c.e ? ` · ${c.e} 불씨` : ''}`}</button>`;
        row.querySelector('button').onclick = () => {
          if (!can) return; G.save.gold -= c.g; G.save.embers -= c.e; G.save.up[it.id] = l + 1; writeSave(); sfx('levelup', { vol: 0.6 });
          if (G.player) { G.player.calc(); G.player.hp = G.player.s.maxHp; G.player.potions = 1 + upLv('potion'); G.player.dashN = G.player.s.dashMax; }
          render();
        };
        list.appendChild(row);
      }
    };
    render();
  },
  heroes(onPick) {
    const e = open(`<div class="head"></div><div class="list heroes"></div><div class="foot2"><div class="cur"></div><button data-close>나가기 (Esc)</button></div>`, { cls: 'shop wide' });
    const head = e.el.querySelector('.head'); head.appendChild(portrait('angel', 4));
    head.insertAdjacentHTML('beforeend', `<div><h2>영웅의 방 <small>루미 · 여관의 수호 정령</small></h2><p class="say">「${esc(talkLine('lumi'))}」</p></div>`);
    const render = () => {
      const s = G.save; e.el.querySelector('.cur').innerHTML = currencies();
      const list = e.el.querySelector('.list'); list.innerHTML = '';
      for (const id of HERO_ORDER) {
        const h = HEROES[id], owned = !!s.heroes[id], lv = traitLv(id), reqOk = !h.req || s.stats.bossKills[h.req];
        const card = document.createElement('div'); card.className = 'hero' + (s.hero === id ? ' sel' : '') + (owned ? '' : ' locked');
        card.appendChild(portrait(HEROES[id].spr, 3));
        const wpn = WEAPONS[h.weapon].name;
        card.insertAdjacentHTML('beforeend', `<div class="info"><b>${h.name}</b> <small>${h.title}</small><p>${esc(h.bio)}</p>
          <p class="tr">시작 무기: ${wpn}<br>특성 「${h.trait}」 ${lv + 1}단계: ${esc(h.traitDesc(lv))}</p></div><div class="btns"></div>`);
        const btns = card.querySelector('.btns');
        if (owned) {
          const b = document.createElement('button'); b.textContent = s.hero === id ? '선택됨' : '선택'; b.disabled = s.hero === id;
          b.onclick = () => { s.hero = id; writeSave(); sfx('select'); onPick && onPick(id); render(); }; btns.appendChild(b);
          if (lv < 2) {
            const [g, em] = TRAIT_COST[lv + 1]; const u = document.createElement('button'); u.textContent = `특성 강화 ${g} G · ${em} 불씨`;
            u.disabled = s.gold < g || s.embers < em;
            u.onclick = () => { s.gold -= g; s.embers -= em; s.traits[id] = lv + 1; writeSave(); sfx('levelup'); if (G.player && G.player.hero === id) G.player.calc(); render(); };
            btns.appendChild(u);
          }
        } else {
          const b = document.createElement('button');
          if (!reqOk) { b.textContent = '잠김: 1층 보스 처치 필요'; b.disabled = true; }
          else { b.textContent = `깨우기 · ${h.cost} 불씨`; b.disabled = s.embers < h.cost; b.onclick = () => { s.embers -= h.cost; s.heroes[id] = true; s.hero = id; writeSave(); sfx('evolve'); onPick && onPick(id); render(); }; }
          btns.appendChild(b);
        }
        list.appendChild(card);
      }
    };
    render();
  },
  heroConfirm(go) {
    const h = HEROES[G.save.hero];
    UI.confirm(`${h.name}(${h.title})(으)로 던전에 들어갈까요? 영웅은 영웅의 방(루미)에서 바꿀 수 있어요.`, go);
  },
  // ---------- 던전 ----------
  restaurant(menu) {
    const e = open(`<div class="head"></div><div class="fullbar"><span></span></div><div class="list foods"></div><div class="foot2"><div class="cur"></div><button data-close>나가기 (Esc)</button></div>`, { cls: 'shop' });
    e.el.querySelector('.head').appendChild(portrait('pumpkin_dude', 4));
    e.el.querySelector('.head').insertAdjacentHTML('beforeend', `<div><h2>던전 식당 <small>퐁 · 던전 요리사</small></h2><p class="say">「${esc(talkLine('pong'))}」</p></div>`);
    const render = () => {
      e.el.querySelector('.cur').innerHTML = runCur();
      const fb = e.el.querySelector('.fullbar'); fb.querySelector('span').style.width = G.run.full + '%'; fb.dataset.t = `포만감 ${G.run.full} / 100`;
      const list = e.el.querySelector('.list'); list.innerHTML = '';
      for (const id of menu) {
        const f = FOODS[id]; const row = document.createElement('div'); row.className = 'row-item';
        row.innerHTML = `<div class="nm">${f.name}</div><div class="ds">${f.desc} · 포만감 +${f.full}</div><button ${G.run.gold >= f.price && G.run.full + f.full <= 100 ? '' : 'disabled'}>${f.price} G</button>`;
        row.querySelector('button').onclick = () => { if (eatFood(id)) render(); };
        list.appendChild(row);
      }
    };
    render();
  },
  accSwap(newId, cb) {
    const P = G.player;
    const e = open(`<h2>장신구 칸이 가득 찼다</h2><p>새 장신구 <b style="color:${RARITY[ACCS[newId].r].color}">${ACCS[newId].name}</b>: ${ACCS[newId].desc}</p><p>무엇과 바꿀까요?</p><div class="list"></div><button id="as-no">바꾸지 않기</button>`, { cls: 'small', closable: false });
    const list = e.el.querySelector('.list');
    P.accs.forEach((a, i) => { const b = document.createElement('button'); b.className = 'acc'; b.innerHTML = `<b>${ACCS[a.id].name}</b> <small>${ACCS[a.id].desc}</small>`; b.onclick = () => { close(e); sfx('select'); cb(i); }; list.appendChild(b); });
    $('as-no').onclick = () => { close(e); cb(null); };
  },
  pause(inTown, onQuit, onTitle) {
    const s = G.save;
    const e = open(`<h2>일시정지</h2><div class="menu">
      <button data-close class="big">계속하기</button>
      <button id="p-snd">${s.settings.mute ? '소리 켜기' : '소리 끄기'}</button>
      <button id="p-shake">화면 흔들림: ${s.settings.shake ? '켜짐' : '꺼짐'}</button>
      <button id="p-help">조작법</button>
      ${inTown ? '<button id="p-title">타이틀로</button>' : '<button id="p-quit" class="danger">포기하고 여관으로</button>'}</div>
      ${inTown ? '' : inventoryHTML()}`, { cls: 'pause' });
    $('p-snd').onclick = () => { s.settings.mute = !s.settings.mute; writeSave(); $('p-snd').textContent = s.settings.mute ? '소리 켜기' : '소리 끄기'; };
    $('p-shake').onclick = () => { s.settings.shake = !s.settings.shake; writeSave(); $('p-shake').textContent = `화면 흔들림: ${s.settings.shake ? '켜짐' : '꺼짐'}`; };
    $('p-help').onclick = () => UI.help();
    if ($('p-quit')) $('p-quit').onclick = () => UI.confirm('이번 도전을 포기할까요? (모은 골드 일부와 불씨는 가져갑니다)', () => { close(e); onQuit(); });
    if ($('p-title')) $('p-title').onclick = () => { close(e); onTitle(); };
  },
  ending(done) {
    G.state = 'ending'; G.endT = 0;
    const e = open(`<div class="endtxt"></div>`, { cls: 'ending', closable: false });
    let i = 0; const box = e.el.querySelector('.endtxt');
    const step = () => {
      if (i < ENDING.length) { box.innerHTML = `<p>${esc(ENDING[i])}</p>`; box.classList.remove('on'); void box.offsetWidth; box.classList.add('on'); i++; setTimeout(step, 3600); }
      else {
        box.innerHTML = `<div class="credits">${CREDITS.map(([a, b]) => `<div><small>${esc(a)}</small><b>${esc(b)}</b></div>`).join('')}</div><button id="e-ok" class="big">여관으로</button>`;
        $('e-ok').onclick = () => { close(e); done(); };
      }
    };
    step();
  },
  result(d, done) {
    const h = HEROES[d.hero];
    const e = open(`<h2 class="${d.victory ? 'win' : 'lose'}">${d.victory ? '태양을 되찾았다!' : '등불이 당신을 데려왔다'}</h2>
      <p class="sub">${h.name} · ${d.victory ? '모든 층 돌파' : `${d.floor}층 ${esc(d.floorName)}에서 쓰러짐`}</p>
      <table class="res">
        <tr><td>모험 시간</td><td>${fmtTime(d.time)}</td></tr>
        <tr><td>처치한 적</td><td>${d.kills}</td></tr>
        <tr><td>쓰러뜨린 보스</td><td>${d.bosses.length ? d.bosses.map((b) => BOSSES[b].name).join(', ') : '-'}</td></tr>
        <tr><td>모은 골드</td><td>${d.goldTotal} G (남은 골드 ${d.gold} G)</td></tr>
        <tr class="hl"><td>여관 금고로 (${Math.round(d.rate * 100)}%)</td><td>+${d.bank} G</td></tr>
        <tr class="hl"><td>불씨 조각</td><td>+${d.embers}</td></tr>
      </table>
      <p class="sub">${currencies()}</p>
      <button id="r-ok" class="big">여관으로 돌아가기</button>`, { cls: 'result', closable: false });
    $('r-ok').onclick = () => { sfx('select'); close(e); done(); };
  },
};
function inventoryHTML() {
  const P = G.player; if (!P) return '';
  const w = P.weapons.filter(Boolean).map((w) => { const d = wDef(w); return `<div class="inv-w" style="border-color:${RARITY[d.r].color}"><b style="color:${RARITY[d.r].color}">${d.name}</b> <small>${RARITY[d.r].name}</small><br><small>${weaponLines(w).map(esc).join('<br>')}</small></div>`; }).join('');
  const a = P.accs.map((x) => `<div class="inv-a"><b style="color:${RARITY[ACCS[x.id].r].color}">${ACCS[x.id].name}</b> <small>${ACCS[x.id].desc}</small></div>`).join('') || '<small>장신구 없음</small>';
  const s = P.s;
  return `<div class="inv"><h3>장비</h3>${w}<h3>장신구 (${P.accs.length}/${P.accSlots})</h3>${a}
    <h3>능력치</h3><small>최대 체력 ${s.maxHp} · 공격력 ${Math.round(s.atk * 100)}% · 공격 속도 ${Math.round(s.spd * 100)}% · 치명타 ${Math.round(s.crit * 100)}% · 이동 ${Math.round(s.move * 100)}% · 대시 ${s.dashMax}회 · 포만감 ${G.run ? G.run.full : 0}</small></div>`;
}

// ================= 캔버스 HUD =================
export function drawHUD(ctx) {
  const P = G.player, v = G.view; if (!P) return;
  const inRun = !!G.run;
  // 체력
  const x0 = 6, y0 = 6, bw = 104;
  ctx.fillStyle = '#0b0812'; ctx.fillRect(x0 - 1, y0 - 1, bw + 2, 12);
  ctx.fillStyle = '#3a1018'; ctx.fillRect(x0, y0, bw, 10);
  const r = Math.max(0, P.hp / P.s.maxHp);
  ctx.fillStyle = r < 0.3 && Math.floor(G.rt * 4) % 2 ? '#ff7a7a' : '#e83a4a'; ctx.fillRect(x0, y0, Math.ceil(bw * r), 10);
  ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(x0, y0, Math.ceil(bw * r), 2);
  text(ctx, `${Math.ceil(P.hp)} / ${P.s.maxHp}`, x0 + bw / 2, y0 + 1, { size: 10, align: 'center' });
  // 대시
  for (let i = 0; i < P.s.dashMax; i++) { ctx.fillStyle = '#0b0812'; ctx.fillRect(x0 + i * 13 - 1, y0 + 13, 12, 5); ctx.fillStyle = i < P.dashN ? '#8fd8ff' : '#2a3a4a'; ctx.fillRect(x0 + i * 13, y0 + 14, 10, 3); }
  if (P.dashN < P.s.dashMax) { const i = P.dashN; ctx.fillStyle = '#4a8aaa'; ctx.fillRect(x0 + i * 13, y0 + 14, Math.round(10 * P.dashRegenT / 0.9), 3); }
  // 물약·골드·불씨
  let y = y0 + 22;
  if (inRun) {
    drawFrame(ctx, FR.flask_red, x0 + 6, y + 13, { scale: 0.8 }); text(ctx, `×${P.potions} [R]`, x0 + 14, y + 3, { size: 10 });
    drawFrame(ctx, FR.coin_anim_f0, x0 + 62, y + 10); text(ctx, `${G.run.gold}`, x0 + 68, y + 3, { size: 10, color: '#ffe08a' });
    y += 14; ctx.fillStyle = '#ff8a2a'; ctx.fillRect(x0 + 3, y + 3, 5, 6); text(ctx, `불씨 ${G.run.embers}`, x0 + 12, y + 1, { size: 10, color: '#ffb04a' });
  } else {
    drawFrame(ctx, FR.coin_anim_f0, x0 + 4, y + 10); text(ctx, `${G.save.gold} G`, x0 + 10, y + 3, { size: 10, color: '#ffe08a' });
    ctx.fillStyle = '#ff8a2a'; ctx.fillRect(x0 + 60, y + 4, 5, 6); text(ctx, `${G.save.embers} 불씨`, x0 + 68, y + 3, { size: 10, color: '#ffb04a' });
  }
  // 무기 칸
  const by = v.h - 34;
  for (let i = 0; i < 2; i++) {
    const w = P.weapons[i], bx = 6 + i * 32, act = i === P.cur;
    ctx.fillStyle = '#0b0812'; ctx.fillRect(bx - 1, by - 1, 30, 30); ctx.fillStyle = act ? '#2a2440' : '#16121e'; ctx.fillRect(bx, by, 28, 28);
    if (w) { const d = wDef(w); ctx.fillStyle = RARITY[d.r].color; ctx.fillRect(bx, by + 27, 28, 1); drawItemIcon(ctx, { type: 'weapon', w }, bx + 14, by + 14, act ? 1 : 0.8); }
    if (act) { ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 1; ctx.strokeRect(bx + 0.5, by + 0.5, 27, 27); }
    text(ctx, String(i + 1), bx + 2, by + 1, { size: 10, color: act ? '#ffe08a' : '#888' });
  }
  const w = P.weapon, d = wDef(w);
  if (d.skill) {
    const sx = 72; ctx.fillStyle = '#0b0812'; ctx.fillRect(sx - 1, by + 7, 22, 22); ctx.fillStyle = P.skillCd > 0 ? '#2a2030' : '#4a3a70'; ctx.fillRect(sx, by + 8, 20, 20);
    if (P.skillCd > 0) { ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(sx, by + 8, 20, 20 * Math.min(1, P.skillCd / SKILLS[d.skill].cd)); text(ctx, Math.ceil(P.skillCd) + '', sx + 10, by + 13, { size: 10, align: 'center' }); }
    else text(ctx, 'Q', sx + 10, by + 13, { size: 12, align: 'center', color: '#ffe08a' });
    text(ctx, SKILLS[d.skill].name, sx + 24, by + 14, { size: 10, color: '#c8b8ff' });
  }
  text(ctx, d.name, 6, by - 13, { size: 10, color: RARITY[d.r].color });
  // 장신구
  if (inRun) for (let i = 0; i < P.accSlots; i++) {
    const ax = v.w - 8 - (P.accSlots - i) * 18, ay = v.h - 22;
    ctx.fillStyle = '#0b0812'; ctx.fillRect(ax - 1, ay - 1, 18, 18); ctx.fillStyle = '#16121e'; ctx.fillRect(ax, ay, 16, 16);
    if (P.accs[i]) drawAccIcon(ctx, P.accs[i].id, ax + 8, ay + 8, 1.2);
  }
  // 미니맵
  if (inRun && G.floor) drawMinimap(ctx);
  // 보스 체력
  const B = G.boss;
  if (B && !B.dead) {
    const w2 = Math.min(260, v.w - 140), bx = (v.w - w2) / 2, yb = v.h - 22;
    text(ctx, B.bdef.name, v.w / 2, yb - 13, { size: 12, align: 'center', color: '#ffb0a0' });
    ctx.fillStyle = '#0b0812'; ctx.fillRect(bx - 2, yb - 2, w2 + 4, 10); ctx.fillStyle = '#3a0a10'; ctx.fillRect(bx, yb, w2, 6);
    ctx.fillStyle = B.phase2 ? '#ff3a2a' : '#c8283a'; ctx.fillRect(bx, yb, Math.ceil(w2 * Math.max(0, B.hp) / B.maxHp), 6);
  }
  // 알림
  if (G.msg && G.msg.t > 0) { const a = Math.min(1, G.msg.t * 2); text(ctx, G.msg.text, v.w / 2, 30, { size: 12, align: 'center', color: G.msg.color, alpha: a }); }
  // 상호작용 안내
  drawPrompt(ctx);
}
function drawPrompt(ctx) {
  const o = G.prompt; if (!o || UI.blocking()) return;
  const sx = o.x - G.cam.x, sy = o.y - G.cam.y;
  let label = '';
  switch (o.k) {
    case 'chest': label = '[F] 상자 열기'; break; case 'item': label = `[F] 줍기`; break;
    case 'shop': label = `[F] 구매 (${o.price} G)`; break; case 'npc': label = o.id === 'pong' ? '[F] 식사하기' : '[F] 대화'; break;
    case 'fountain': label = '[F] 샘물 마시기'; break; case 'portal': label = '[F] 순간이동'; break;
    case 'exit': label = '[F] 다음 층으로'; break; case 'heart': label = '[F] 태양의 심장 되찾기'; break; case 'sign': label = '[F] 읽기'; break;
    case 'station': label = o.s.id === 'door' ? '[F] 던전으로' : `[F] ${o.s.label}`; break;
  }
  text(ctx, label, sx, sy - (o.k === 'station' ? 90 : o.k === 'shop' ? 58 : 46), { size: 10, align: 'center', color: '#ffffff' });
  if (o.k === 'item' || o.k === 'shop') tooltip(ctx, o.item, sx, sy - 60);
}
function tooltip(ctx, it, cx, by) {
  if (it.type === 'potion') return;
  let title, lines, r;
  if (it.type === 'weapon') { const d = wDef(it.w); title = d.name; r = d.r; lines = [...weaponLines(it.w), d.desc]; }
  else { const a = ACCS[it.id]; title = a.name; r = a.r; lines = ['장신구', a.desc]; }
  const w = Math.max(textWidth(ctx, title, 12), ...lines.map((l) => textWidth(ctx, l, 10))) + 12, h = 18 + lines.length * 12;
  let x = Math.round(Math.min(Math.max(4, cx - w / 2), G.view.w - w - 4)), y = Math.round(Math.max(40, by - h));
  ctx.fillStyle = 'rgba(11,8,18,0.92)'; ctx.fillRect(x, y, w, h); ctx.strokeStyle = RARITY[r].color; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  text(ctx, title, x + 6, y + 3, { size: 12, color: RARITY[r].color, outline: null });
  text(ctx, RARITY[r].name, x + w - 6, y + 4, { size: 10, color: RARITY[r].color, align: 'right', outline: null });
  lines.forEach((l, i) => text(ctx, l, x + 6, y + 17 + i * 12, { size: 10, color: '#d8d0e8', outline: null }));
}
const ROOM_ICON = { start: '★', shop: '$', restaurant: '食', treasure: '◆', fountain: '水', boss: '☠' };
function mapLayout(F, cellW, cellH) {
  let minx = 0, maxx = 0, miny = 0, maxy = 0; for (const r of F.list) { minx = Math.min(minx, r.gx); maxx = Math.max(maxx, r.gx); miny = Math.min(miny, r.gy); maxy = Math.max(maxy, r.gy); }
  return { minx, miny, w: (maxx - minx + 1) * cellW, h: (maxy - miny + 1) * cellH };
}
function drawRooms(ctx, F, ox, oy, cw, ch, rw, rh, big) {
  for (const r of F.list) {
    if (!r.seen && !G.debugMap) continue;
    const x = ox + r.gx * cw, y = oy + r.gy * ch;
    ctx.fillStyle = '#8a7a9a';
    if (r.doors.R) ctx.fillRect(x + rw, y + rh / 2 - 1, cw - rw, 2);
    if (r.doors.D) ctx.fillRect(x + rw / 2 - 1, y + rh, 2, ch - rh);
  }
  for (const r of F.list) {
    if (!r.seen && !G.debugMap) continue;
    const x = ox + r.gx * cw, y = oy + r.gy * ch, cur = r === G.cur;
    ctx.fillStyle = cur ? (Math.floor(G.rt * 3) % 2 ? '#ffe08a' : '#c8a040') : r.visited ? '#5a4a6a' : '#241c2c';
    ctx.fillRect(x, y, rw, rh);
    if (G.mapTeleport && r.portal && r.visited && !cur) { ctx.strokeStyle = '#8fd8ff'; ctx.lineWidth = 1; ctx.strokeRect(x - 1.5, y - 1.5, rw + 3, rh + 3); }
    const ic = r.type === 'combat' ? null : ROOM_ICON[r.type];
    if (ic && (r.visited || r.type === 'boss' || big)) text(ctx, ic, x + rw / 2, y + rh / 2 + 1, { size: 10, align: 'center', base: 'middle', color: r.type === 'boss' ? '#ff6a6a' : '#ffffff' });
    else if (r.portal && r.visited) text(ctx, '○', x + rw / 2, y + rh / 2 + 1, { size: 10, align: 'center', base: 'middle', color: '#8fd8ff' });
  }
}
function drawMinimap(ctx) {
  const F = G.floor, v = G.view, cw = 12, ch = 9, rw = 9, rh = 6;
  const L = mapLayout(F, cw, ch); const W = Math.min(L.w, 130), H = Math.min(L.h, 80);
  const x0 = v.w - W - 8, y0 = 6;
  ctx.fillStyle = 'rgba(11,8,18,0.7)'; ctx.fillRect(x0 - 4, y0 - 3, W + 8, H + 6);
  ctx.save(); ctx.beginPath(); ctx.rect(x0 - 4, y0 - 3, W + 8, H + 6); ctx.clip();
  const cx = G.cur ? G.cur.gx : 0, cy = G.cur ? G.cur.gy : 0;
  let ox = x0 - L.minx * cw, oy = y0 - L.miny * ch;
  if (L.w > W) ox = x0 + W / 2 - cx * cw - rw / 2; if (L.h > H) oy = y0 + H / 2 - cy * ch - rh / 2;
  drawRooms(ctx, F, ox, oy, cw, ch, rw, rh, false); ctx.restore();
  text(ctx, `${F.n}층 ${F.def.name}`, v.w - 8, y0 + H + 5, { size: 10, align: 'right', color: '#c8b8d8' });
}
let mapRects = [];
export function drawMap(ctx) {
  const F = G.floor, v = G.view; if (!F) return;
  ctx.fillStyle = 'rgba(5,3,10,0.82)'; ctx.fillRect(0, 0, v.w, v.h);
  const cw = 34, ch = 24, rw = 26, rh = 16; const L = mapLayout(F, cw, ch);
  const ox = Math.round((v.w - L.w) / 2) - L.minx * cw, oy = Math.round((v.h - L.h) / 2) - L.miny * ch + 6;
  drawRooms(ctx, F, ox, oy, cw, ch, rw, rh, true);
  mapRects = F.list.map((r) => ({ r, x: ox + r.gx * cw, y: oy + r.gy * ch, w: rw, h: rh }));
  text(ctx, `${F.n}층 · ${F.def.name}`, v.w / 2, 10, { size: 12, align: 'center', color: '#ffe08a' });
  text(ctx, G.mapTeleport ? '파란 테두리 방을 눌러 순간이동 · Esc 닫기' : 'Tab / Esc 닫기   ★시작 $상점 食식당 ◆보물 水샘 ☠보스 ○포털', v.w / 2, v.h - 16, { size: 10, align: 'center', color: '#c8b8d8' });
}
export function mapClick(px, py) {
  if (!G.mapTeleport) return;
  for (const m of mapRects) if (px >= m.x - 2 && px <= m.x + m.w + 2 && py >= m.y - 2 && py <= m.y + m.h + 2) {
    if (m.r.portal && m.r.visited && m.r !== G.cur) teleport(m.r);
  }
}
