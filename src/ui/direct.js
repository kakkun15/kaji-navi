// ---- じか入れ(入れ方: ボタン): シートを開かず、下の帯にじかに値ボタンを出す。値を押す = 打った+結果 ----
// 中身は今までの startAct → pend → pickVal / commitReels をそのまま使う(外から startAct(a) → commitReels(vals) と呼ばれても同じ)
// 入れ途中(pend がある・ボタンの入れ方)。無ければ null
function livePend(){ return isBtn() && pend && pend.per && pend.per.length ? pend : null; }
function sameAct(a, b){ return !!a && !!b && a.t.id === b.t.id && a.tg.join() === b.tg.join(); }
// まだ押していない推奨の叩く手: 値の候補だけ作る(pend にはしない。最初の値を押した時に startAct する)
function previewOf(a){ return initBtn(mkPend(a)); }

// 「会心が出た」スイッチ: オフが既定。局面・技・マスが変わればオフに戻る(鍵が合わなくなる)
let critSw = null;
function critKey(a, j){ return [s.F, s.temp, s.v.join(','), a.t.id, a.tg.join(','), j].join('|'); }
function critOn(a, j){ return critSw !== null && critSw === critKey(a, j); }
// 値ボタンに出す値: 'n' 会心でなくても出る値だけ(オフ)/ 'c' 会心で出うる値だけ(オン)/ '' 全部(スイッチは出さない:
// 必殺の効果中など会心の値しか無い時・会心の値が無い時・戻り)
function valMode(X, p){
  if(X.ret || X.once) return '';
  const n = p.its.some(x => x.tag !== 'c'), c = p.its.some(x => x.tag !== 'n');
  return n && c ? (critOn(X.a, p.j) ? 'c' : 'n') : '';
}
const isKeys = X => isRand(X.a) || !!X.once;       // 2回押しで入れる物(みだれ打ち・戻りの後の数字)
// ---- みだれ打ちの値: 何回当たったか分からず候補が多いので、2回押して入れる。① 十の位までのかたまり(「32_」)→ ② 値。当たっていなければ「変わらず」1回 ----
// 会心が何回も重なった時だけ出る大きい値は「もっと上」の中。randSel: { key: 局面と手とマス, g: 押したかたまり, more }
let randSel = null;
function randGet(X, j){ return randSel && randSel.key === critKey(X.a, j) ? randSel : { g: null, more: false }; }
function randBtns(p, X){
  const S = randGet(X, p.j), v = s.v[p.j], done = X.filled && X.filled[p.j] ? p.its[X.sel[p.j]].w : null, z = G.cells[p.j];
  const cls = w => w > z[1] ? 'ov my' : w >= z[0] ? 'zn' : '';
  if(p.its.length <= 9) return p.its.map((x, k) => ({ w: x.w, k })).sort((x, y) => (y.w === v) - (x.w === v) || y.w - x.w)
    .map(o => `<button type="button" class="${o.w === v ? 'rb' : cls(o.w)}${done === o.w ? ' on' : ''}" data-k="${o.k}">${o.w === v ? '変わらず' : o.w}</button>`).join('');
  if(S.g !== null){
    return p.its.map((x, k) => ({ w: x.w, k })).filter(o => o.w !== v && Math.floor(o.w / 10) === S.g)
      .map(o => `<button type="button" class="${cls(o.w)}${done === o.w ? ' on' : ''}" data-k="${o.k}">${o.w}</button>`).join('') + '<button type="button" class="rb" data-g="back">← 戻る</button>';
  }
  const g = new Map(); for(const x of p.its) if(x.w !== v){ const d = Math.floor(x.w / 10); g.set(d, (g.get(d) || 0) + x.p); }
  const all = [...g.keys()].sort((x, y) => x - y), main = all.filter(d => g.get(d) >= 0.003), L = S.more ? all : main, k0 = p.its.findIndex(x => x.w === v);
  return (k0 >= 0 ? `<button type="button" class="rb${done === v ? ' on' : ''}" data-k="${k0}">変わらず</button>` : '')
    + L.map(d => `<button type="button" class="${cls(d * 10 + 9)}${done !== null && done !== v && Math.floor(done / 10) === d ? ' on' : ''}" data-g="${d}">${d || ''}_</button>`).join('')
    + (all.length > L.length ? '<button type="button" class="rb" data-g="more">もっと上</button>' : '');
}
function wireRand(el, X, j){
  el.querySelectorAll('button').forEach(b => b.onclick = () => {
    if(b.dataset.k !== undefined){ randSel = null; directPick(X, j, +b.dataset.k); return; }
    const g = b.dataset.g, key = critKey(X.a, j);
    randSel = g === 'back' ? null : g === 'more' ? { key, g: null, more: true } : { key, g: +g, more: false };
    renderFoot(); renderPip();
  });
}
// 値を押した。まだ打っていなければ、ここで startAct してから値を入れる
function directPick(X, j, k){
  if(pend !== X){ const on = critOn(X.a, j); startAct(X.a); if(!pend) return; if(on) critSw = critKey(pend.a, j); }
  pickVal(j, k);
}
// 入れ途中のマスを選び直す(盤面の叩くマス・小窓のマス)。前に「会心が出た」で入れたマスはオンに戻す
function setCur(i){
  if(!pend || pend.ret || !pend.per.some(p => p.j === i) || (pend.fix && pend.fix[i])) return;
  pend.cur = i; critSw = pend.crit && pend.crit[i] ? critKey(pend.a, i) : null;
  if(isBtn()) render(); else renderPip();
}
// 値が6つ以上ある時は、1段に並べる数を増やして(最大7つ・幅44px以上)段を減らす。盤面が下の帯に隠れにくくなる
function denseVals(dv){
  const n = dv.children.length;
  const cols = n > 5 ? Math.min(7, Math.ceil(n / Math.ceil(n / 7))) : 5;
  dv.style.gridTemplateColumns = `repeat(${cols},1fr)`; dv.classList.toggle('dense', cols > 5);
}
// 下の帯の ②値ボタン ③「戻す」か「やめる」・「会心が出た」・(何マスが全部入ったら)「決定」
function renderDirect(X){
  const tgs = pendOrder(X).filter(i => !(X.fix && X.fix[i])), multi = tgs.length > 1, j = X.cur, p = X.per.find(x => x.j === j), mode = valMode(X, p);
  const lab = $('dLab'), dv = $('dVals'), sw = $('critSw'), live = X === pend;
  document.querySelector('.foot').classList.toggle('dmulti', multi);   // 何マスの時は叩くマスの名前の行をしまう(盤面と左の小さい図で分かる)
  lab.innerHTML = `<b>${posName(j)}</b>${isKeys(X) ? '今、画面に出てる数字を押す' : '叩いた後の値を押す'}` + (multi ? `<span>${tgs.indexOf(j) + 1}/${tgs.length}</span>` : ''); lab.hidden = false;
  dv.hidden = false;
  if(isKeys(X)){ dv.innerHTML = randBtns(p, X); wireRand(dv, X, j); dv.style.gridTemplateColumns = 'repeat(5,1fr)'; dv.classList.remove('dense'); }
  else {
    dv.innerHTML = valBtnsIn(p, X, mode);
    dv.querySelectorAll('button').forEach(b => b.onclick = () => directPick(X, j, +b.dataset.k));
    denseVals(dv);
  }
  sw.hidden = !mode; sw.setAttribute('aria-checked', String(mode === 'c'));
  sw.onclick = () => { critSw = mode === 'c' ? null : critKey(X.a, j); renderFoot(); };
  $('undo').hidden = live; $('dCancel').hidden = !live; $('dCancel').onclick = () => closeReels();
  const ok = $('dOk'); ok.hidden = !(live && multi && tgs.every(i => X.filled[i])); ok.onclick = () => commitReels();
}
// リールのシートの「会心が出た」(叩くマスごと)。会心でもそうでなくても出る値があるマスだけ。必殺の効果中・戻りは出さない
function renderReelCrit(){
  const e = $('reelCrit'), ps = !pend || pend.ret || s.hs === 2 ? [] : pend.per.filter(p => p.its.some(x => x.tag !== 'c') && p.its.some(x => x.tag !== 'n')).sort((x, y) => x.j - y.j);
  e.hidden = !ps.length; if(!ps.length){ e.innerHTML = ''; return; }
  const multi = pend.per.length > 1;
  e.innerHTML = ps.map(p => `<button type="button" class="critsw" role="switch" aria-checked="${!!(pend.crit && pend.crit[p.j])}" data-j="${p.j}"><i></i>${multi ? posName(p.j) + ' ' : ''}会心が出た</button>`).join('');
  e.querySelectorAll('button').forEach(b => b.onclick = () => { const j = +b.dataset.j; pend.crit = pend.crit || {}; pend.crit[j] = !pend.crit[j]; b.setAttribute('aria-checked', String(pend.crit[j])); });
}
// 戻り(虹色のオーブ): 青い帯+大見出し、値ボタン5つ(押したら確定)。減ったマスの選び直しは盤面のマスを押す(edit.js)
function renderRetFoot(P){
  const p = P.per[0], j = p.j, lab = $('dLab'), dv = $('dVals');
  document.querySelector('.foot').classList.add('ret');
  $('rec').innerHTML = `<div class="bigh">戻り ${posName(j)} <span class="from">${s.v[j]}→</span></div>`;
  lab.innerHTML = `減った後の値を押す<span>違うマスは盤面を押す</span>`; lab.hidden = false;
  dv.innerHTML = valBtnsIn(p, P, ''); dv.hidden = false;
  dv.querySelectorAll('button').forEach(b => b.onclick = () => pickVal(j, +b.dataset.k));
  $('go').hidden = true; $('undo').hidden = true; $('dCancel').hidden = false; $('dCancel').onclick = () => closeReels();
}
// 光ったマス選び: 候補のマスのボタンをゲームと同じ並び(2列)で出す。盤面のマスを押しても選べる
function renderLitBtns(){
  const cand = s.lit, cols = [0, 1].filter(c => G.cells.some((z, i) => z && i % 2 === c)), e = $('dLit');
  let h = '';
  for(const r of rowList()){
    if(!cols.some(c => cand.includes(2*r + c))) continue;
    for(const c of cols){ const i = 2*r + c; h += cand.includes(i) ? `<button type="button" data-i="${i}"><small>${posName(i)}</small><b>${s.v[i]}</b></button>` : '<span></span>'; }
  }
  e.style.gridTemplateColumns = `repeat(${cols.length},1fr)`; e.innerHTML = h; e.hidden = false;
  e.querySelectorAll('button').forEach(b => b.onclick = () => pickLit(+b.dataset.i));
}
// 「戻す」に、押すと何が戻るかを小さく出す(履歴の _u。名前の無い履歴は「戻す」だけ)
function renderUndo(){
  const u = hist.length ? hist[hist.length - 1]._u : '', t = u && u !== '1手' ? u.replace(/の結果$/, '').replace('光ったマス', '光') : '';
  $('undo').innerHTML = t ? `戻す<small>${t}</small>` : '戻す';
}
// ---- ほかの手を全部: 打てる手を見込み順に並べて、押したらその手を入れる(qs に打てる手が全部入っている時だけ) ----
function allActsOk(){ try{ return !!qs && qs.filter(x => x.a).length >= GM.legalActs(G, s).length; }catch(e){ return false; } }
function openAll(){
  if(!allActsOk()) return;
  // 2手先まで読んだ手(q2)を先に、残りは1手読みの見込み(q)の順
  const deep = x => x.q2 !== undefined && x.q2 >= 0, qv = x => deep(x) ? x.q2 : x.q, noPct = s.hs === 1 && qs[0].hsPick;
  const L = qs.filter(x => x.a).sort((x, y) => (deep(y) - deep(x)) || qv(y) - qv(x));
  $('allL').innerHTML = L.map((x, k) => `<button type="button" data-k="${k}"><span>${x.a.t.area ? miniMap(x.a.tg) : ''}<b>${x.a.t.name}</b> ${tgName(x.a)}</span>${noPct ? '' : `<span class="p">${pct(Math.max(0, qv(x)))}</span>`}</button>`).join('');
  $('allL').querySelectorAll('button').forEach(b => b.onclick = () => { $('allM').classList.remove('show'); const a = L[+b.dataset.k].a; if(easyOn()){ ezForce = a; ez = null; render(); } else startAct(a); });
  $('allM').classList.add('show');
}
$('allClose').onclick = () => $('allM').classList.remove('show');
$('allM').onclick = $('allClose').onclick;
