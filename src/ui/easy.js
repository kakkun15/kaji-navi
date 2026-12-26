// ---- かんたん画面(ITEMS の easy の商材。いまは幽紋刀): 1画面に1つのことだけ。「① ゲームで この技を使う」→「② ゲームの数字を 1マスずつ うつす」→「③ これで あってる?」 ----
// 値は電話と同じ数字キーで打つ。戻り・会心・何回当たったかは聞かず、GM.easyInfer が数字から逆算する。
// 会心だったかで答えが変わる時だけ、はい/いいえ で聞く(1局に約1回。聞かないと 必殺なし 51.2% → 46.3%。1200局・種993)。
// 外から startAct → commitReels と呼ばれた時(pend がある時)は、今までの帯(foot.js)がそのまま出る
let ez = null;           // { key: 局面と手, a, X: 候補, order: 入れるマスの順, w: { マス: 値 }, cur, buf: 打ちかけの数字, err, ask }
let ezOld = [];          // 打ち終わった手の ez(「1つ前に もどる」で、入れた数字が残った「これで あってる?」の画面に戻すため)
let ezForce = null;      // おすすめ以外の技を入れる時の手(「ちがう技を使った」)
function easyOn(){ return !!G && !!G.def.easy && isBtn() && !pend; }
function ezKey(a){ return [s.temp, s.F, s.v.join(','), s.hs | 0, hist.length, a.t.id, a.tg.join()].join('|'); }
function ezOf(a){
  const k = ezKey(a); if(ez && ez.key === k) return ez;
  const X = mkPend(a); for(const p of X.per){ p.set = new Map(); for(const o of p.outs) p.set.set(o.w, (p.set.get(o.w) || 0) + o.p); }     // 出うる数字 → 確率
  const order = X.per.map(p => p.j).sort((x, y) => x - y).filter(i => !(X.fix && X.fix[i]));      // いつも 上 → 中 → 下
  return (ez = { key: k, a, X, order, w: {}, cur: order[0], buf: '', err: null, ask: false, step: 1 });
}
// 数字を入れる手か(叩く手と、打った後に戻りが来る温度の手)
// おすすめ以外の技(ezForce)は、決めた時の局面だけで有効。局面が変わったら(外から直された時など)忘れる
let ezFk = '';
function ezSk(){ return [s.temp, s.F, s.v.join(','), hist.length].join('|'); }
function ezSetForce(a){ ezForce = a; ezFk = ezSk(); }
function ezNeedsNum(a){ return !a.t.hs && (a.t.area || onceAct(a)) && ezOf(a).order.length > 0; }
function ezSet(j){ return ez.X.per.find(p => p.j === j).set; }
function ezPut(w){
  ez.w[ez.cur] = w; ez.buf = ''; ez.err = null;
  const nx = ez.order.find(i => ez.w[i] === undefined);
  if(nx !== undefined){ ez.cur = nx; ez.buf = (ez.part && ez.part[nx]) || ''; }
  else { ez.step = 3; ezGuardOn(); }
  render();
}
// ③ で「あってる」: 会心だったかで答えが変わる時だけ、もう1つ聞く
function ezOkAll(){ if(GM.needCrit(G, s, ez.a, ezBoard())){ ez.ask = true; render(); } else ezCommit(null); }
function ezBoard(){ const w = s.v.slice(); for(const j in ez.w) w[j] = ez.w[j]; return w; }
// 数字キー。打ち終わりは自分で分かる(その数字がありえて、続きの桁がありえない時)ので「決定」は無い。直す時も動きは同じ。
// ありえる = 確率が EZ_P 以上。最初のころの「17」と「171」(会心が4回続いた時だけ)は 17 で決める。
// まず出ない数字は、画面を切り替えて聞かずに、その行を黄色くするだけ(数字キーは出たまま。次に打った数字で上書き)。本当にその数字なら「○○ のまま次へ」
const EZ_P = 2e-4;
function ezMore(t){ return [...ezSet(ez.cur)].some(x => x[1] >= EZ_P && String(x[0]) !== t && String(x[0]).startsWith(t)); }
function ezMin(){ return Math.min(...[...ezSet(ez.cur)].filter(x => x[1] >= EZ_P).map(x => String(x[0]).length)); }
// 打っている途中の合図: 残りの桁数が決まっていれば「あと1桁」
function ezRest(){ const t = ez.buf, L = new Set([...ezSet(ez.cur)].filter(x => x[1] >= EZ_P && String(x[0]) !== t && String(x[0]).startsWith(t)).map(x => String(x[0]).length - t.length)); return L.size === 1 ? `あと${[...L][0]}桁` : '続けて入力'; }
function ezType(d){
  if(ez.err !== null){ ez.err = null; ez.buf = ''; }
  const t = ez.buf = (ez.buf + d).replace(/^0+(?=\d)/, '').slice(0, 3);
  if(!ezMore(t)){ if((ezSet(ez.cur).get(+t) || 0) >= EZ_P){ ezPut(+t); return; } if(t.length >= ezMin()) ezBad(+t); }
  render();
}
function ezBad(w){ ez.err = w; ez.errAt = Date.now(); }
function ezCommit(crit){
  ezGuardOn();
  ezOld.push({ n: hist.length, ez }); if(ezOld.length > 30) ezOld.shift();
  const a = ez.a, w = ezBoard(), R = GM.easyInfer(G, s, a, w, crit), ret = onceAct(a);
  snap(a.t.name); s.lastHit = null; ezLast = G.active.some(i => w[i] > G.cells[i][1] && s.v[i] <= G.cells[i][1]) && s.temp > 250 ? '超過分は後で減らせる' : '';
  if(ret && R && R.j >= 0) try{ const pre = w.slice(); pre[R.j] = R.from; const L = retLog(); L.push({ at: new Date().toISOString(), item, pred: retCell(pre), pick: R.j, before: pre, after: w[R.j], temp: s.temp + a.t.dT, guess: true });
    localStorage.setItem(RETLOG, JSON.stringify(L.slice(-RETLOG_MAX))); }catch(e){}
  if(R) s.bel = R.bel;
  GM.afterAct(G, s, a, null); s.v = w; s.ret = null; s.ezA = { id: a.t.id, tg: a.tg.join() };
  ez = null; ezForce = null; ezBackd = false; save(); recalc();
}
// 数字を入れない手(火力上げ・ひっさつ)の「やった!」。続けて打つ分は、まとめて進める
function ezDone(a, n){
  ezGuardOn();
  snap(a.t.name + (n > 1 ? `×${n}` : '')); s.lastHit = null; ezLast = a.t.hs ? '次の一打は必ず会心' : ''; if(a.t.hs) s.ezHu = 1;
  for(let k = 0; k < n; k++) GM.afterAct(G, s, a, null);
  s.ret = null; s.ezA = { id: a.t.id, tg: '' }; ez = null; ezForce = null; ezBackd = false; save(); recalc();
}
function ezBack(){          // もどる: 会心の質問 → あってる? → 1つ前のマス → 技の画面 → 1つ前の手
  if(ez && ez.ask){ ez.ask = false; render(); return; }
  if(ez && ez.step > 1){
    if(ez.step === 2 && ez.order.every(i => ez.w[i] !== undefined)){ ez.step = 3; ez.buf = ''; ez.err = null; render(); return; }      // 直すのをやめる
    const L = ez.order.filter(i => ez.w[i] !== undefined && i !== ez.cur), k = ez.order.indexOf(ez.cur), p = ez.step === 3 ? ez.order[ez.order.length - 1] : k > 0 && L.length ? ez.order[k - 1] : null;
    if(p === null) ez.step = 1; else { ez.step = 2; ez.cur = p; }
    ez.buf = ''; ez.err = null; render(); return;
  }
  if(ezEnd){ ezEnd = false; render(); return; }
  if(ezForce){ ezForce = null; ez = null; render(); return; }
  if(!hist.length){ ez = null; render(); return; }
  const o = ezOld.length && ezOld[ezOld.length - 1].n === hist.length - 1 ? ezOld.pop().ez : null;
  const h1 = s.hs === 1;
  s = hist.pop(); delete s._u; if(h1 && !s.hs && !s.ezHu) s.hs = 1;      // 伝えてある「ひっさつ」は、数値を直しに戻っても消さない(ゲームでは出たままなので)
  pend = null; critSw = null; ezLast = ''; ez = null; ezBackd = true;
  if(o){ o.key = ezKey(o.a); o.step = 3; o.back = true; o.ask = false; o.err = null; o.buf = ''; ez = o; ezSetForce(o.a); }        // 数字を入れた手なら、入れた数字を残したまま見せる
  save(); recalc();
}
let ezEnd = false;         // 仕上げた後の「おつかれさま」
let ezBackd = false;       // いま「もどった」ところか(同じ技をもう一度使うのかと思わせないように、言葉を変える)
// 技を使う場所。みだれ打ちは選ばなくてよい
// この技の後に「会心って出た?」と聞くかもしれないか(先に言っておく)
function ezCritMay(a){
  if(!a.t.area || isRand(a) || s.hs === 2) return false;
  return a.tg.some(j => { const { rs, cr } = GM.hitParams(G, s, a.t, j), o = GM.massOutcomes(G.cells[j], s.v[j], s.bel[j], rs, cr), n = new Set(o.filter(x => !x.crit).map(x => x.w)); return o.some(x => x.crit && x.w >= G.cells[j][0] && n.has(x.w)); });
}
// 場所は盤面で伝える(叩く行に技の名前が付く)。ひっさつだけ、ここに書く。みだれ打ちは選べないので何も書かない
function ezWhere(a){ return a.t.hs ? 'ゲームのひっさつ' : ''; }
let ezLast = '';         // 直前にしたこと(盤面を見ても分からない事だけ出す: 必殺・数値の修正)
// 盤面: ゲームと同じ並びの3行。いつも同じ場所にあり、叩くマスが光り、数字もここに直接入る
function ezRows(a, num){
  const st = num ? ez.step : 1;
  return `<div class="ec">${G.active.map(i => {
    const z = G.cells[i], v = s.v[i], inp = st > 1 && ez.order.includes(i), cur = st === 2 && !ez.ask && ez.cur === i, done = inp && ez.w[i] !== undefined, w = done ? ez.w[i] : v;
    const hit = st === 1 && !!a && a.t.area && !isRand(a) && a.tg.includes(i);
    const cls = [cur ? (ez.err !== null ? 'cur bad' : 'cur') : '', done && !cur ? 'ok' : '', hit ? 'hit' : '', st > 1 && !inp ? 'off' : '', w > z[1] ? 'over' : w >= z[0] ? 'in' : ''].join(' ');
    const val = cur ? (ez.err !== null ? ez.err : ez.buf) + '<i></i>' + (ez.err === null && ez.buf ? `<u>${ezRest()}</u>` : '') : inp && !done ? '' : w + (done ? '<u class="ck">✓</u>' : '');
    const sub = inp ? `前 ${v}` : w > z[1] ? `超過 ${w - z[1]}` : w >= z[0] ? '到達' : `あと ${z[0] - w}`;
    return `<button type="button" ${inp ? `data-c="${i}"` : 'tabindex="-1"'} data-i="${i}" class="${cls}"><small>${posName(i)}</small><b>${val}</b><span>${hit ? `<strong>${a.t.name}</strong>` : ''}<em class="${inp ? 'pv' : ''}">${sub}</em></span></button>`;
  }).join('')}</div>`;
}
// 「ひっさつ出た」の印: 上の段にいつも出す(開幕・打った後・数値を入れている途中、いつ出てもすぐ伝えられる)。1局に1回だけなので、使った後は消す
// 伝えると、技の画面ならすぐ技を選び直す(選び直さないと見込みが平均1.39pt下がる。150局・種777の4013局面)。もう前の技を使っていた時のために ezWas に残す
let ezWas = null;        // { a, n, k: ezSk() } 選び直す前の案内
function ezHsRender(on){
  const b = $('ezHsB'), h = s.hs | 0; b.hidden = !on || (!h && !!s.ezHu); b.disabled = h === 2 || busy || ezEnd;
  b.setAttribute('aria-checked', String(h > 0)); b.innerHTML = `<i></i>${h === 2 ? 'ひっさつ 効果中' : 'ひっさつ出た'}`;
}
function ezHsSet(h){
  if(busy || (s.hs | 0) === 2 || (s.hs | 0) === h) return;
  if(ez && ez.step > 1){ s.hs = h; ez.key = ezKey(ez.a); save(); render(); return; }      // 数値の途中: いまの技と、入れた数値はそのまま
  const a = ezForce || (qs && qs[0] && qs[0].a), n = a && ezCh.key === ezKey(a) ? ezCh.n : 1;
  ezWas = h && a && !ezForce ? { a, n, k: ezSk() } : null; s.hs = h; ez = null; save(); recalc();
}
$('ezHsB').onclick = () => { if(easyOn()) ezHsSet(s.hs ? 0 : 1); };
// 画面が切り替わった直後の二度押しで、同じ場所に出た別のボタンを押してしまわないように、少しの間だけ受け付けない
// (「3」で終わる数値の最後を二度押しすると、確認を見ないまま通っていた)。window.__ezNoGuard は試験用
let ezGuard = 0;
function ezGuardOn(){ ezGuard = window.__ezNoGuard ? 0 : Date.now() + 400; }
let ezScene = '';
// 時間だけでは、ゆっくりの二度押しが通る。画面が変わった直後(0.7秒)に、前と同じ場所(40px 以内)を押したら無視する。数字キーどうしの連打は通す
let ezTap = null;        // 最後に押した所 { x, y, t, sc: その時の画面 }
function ezTwice(e, b){
  const n = Date.now(), p = ezTap;
  if(!window.__ezNoGuard && p && p.sc !== ezScene && n - p.t < 700 && !b.closest('.ek') && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 40){ p.t = n; return true; }
  ezTap = { x: e.clientX, y: e.clientY, t: n, sc: ezScene }; return false;
}
function renderEasy(){
  const e = $('ez'), on = easyOn() && !s.dead;
  document.body.classList.toggle('easy', on); e.hidden = !on; ezHsRender(on); if(!on){ document.body.classList.remove('eznum'); return; }
  if(ezForce && ezFk !== ezSk())ezForce = null;
  document.querySelector('main').style.paddingBottom = '16px'; queueMicrotask(renderPip);
  const wait = busy || !qs, a = wait ? null : ezForce || qs[0].a, num = !!a && ezNeedsNum(a);
  document.body.classList.toggle('eznum', num && ez.step > 1);
  const st = num ? ez.step : 1, k0 = num ? ez.order.indexOf(ez.cur) : 0;
  const nmQ = i => `「${posName(i)}」へ戻る`, edit = num && st === 2 && ez.order.every(i => ez.w[i] !== undefined);
  const q = !wait && qs[0] ? (qs[0].q2 !== undefined ? qs[0].q2 : qs[0].q) : null;
  const main = (k, t, x) => `<button type="button" class="main" data-e="${k}"${x || ''}>${t}</button>`, sub = (k, t) => `<button type="button" class="ebig" data-e="${k}">${t}</button>`;
  const keys = v => `<div class="ek">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => `<button type="button" data-d="${k}">${k}</button>`).join('')}<button type="button" class="s" data-e="back">1字消す</button><button type="button" data-d="0">0</button><button type="button" class="s" data-e="same">前と同じ<br>${v}</button></div>`;
  // 上から: 計器の行 → 見出し(何をするか)→ 盤面 → 押す物。どの画面でも並びと場所は同じ
  let top = '', name = '', note = '', body = '';
  if(wait) name = '計算中';
  else if(num && ez.ask){ top = '確認'; name = '会心は出た?'; body = `<div class="ey"><button type="button" data-e="yes">会心が出た</button><button type="button" data-e="no">出ていない</button></div>` + sub('dk', 'わからない(次へ)'); }
  else if(num && ez.step === 3){
    const dn = ez.order.filter(i => ez.w[i] < s.v[i]);
    top = dn.length ? `「${dn.map(i => posName(i)).join('・')}」の減少は問題なし` : `${ez.a.t.name}の後`; name = 'ゲームと同じか確認'; note = '違う数値は押して修正'; body = main('okall', '合っている');
  } else if(num && ez.step === 2){
    const j = ez.cur;
    const nx = ez.order.find(i => i !== j && ez.w[i] === undefined), to = nx === undefined ? '確認' : posName(nx), bad = ez.err !== null;
    top = `${ez.a.t.name}の後`; name = `「${posName(j)}」の数値を入力`;
    note = bad ? '<u>めったに出ない数値</u>' : onceAct(ez.a) && ez.order.length > ez.a.tg.length ? 'ほかの段も減っている場合あり' : '';
    body = keys(s.v[j]) + (bad ? `<button type="button" class="ebig fwd wait" data-e="force">${ez.err} のまま次へ<small>ゲームと同じなら押す</small></button>`
      : `<button type="button" class="ebig fwd${ez.buf && ezMore(ez.buf) ? ' wait' : ''}" data-e="fwd"${ez.buf || ez.w[j] !== undefined ? '' : ' disabled'}>次へ:${to}${ezOld.length ? '' : '<small>打ち終わると、自動で進む</small>'}</button>`);
  } else if(a){
    const n = !a.t.area && !a.t.hs && !ezForce && !onceAct(a) ? Math.max(1, ezChain(a)) : 1, pa = s.ezA, same = pa && pa.id === a.t.id ? (pa.tg === a.tg.join() ? 2 : 1) : 0;
    top = ezBackd ? '一手戻した。使用済みなら使わない' : ezLast || (same === 2 ? (a.t.area && !isRand(a) ? '同じ技・同じ段' : '続けて同じ技') : same === 1 ? '同じ技・別の段' : '');
    name = a.t.name + (n > 1 ? `<span>${n}回</span>` : ''); note = ezWhere(a) + (ezCritMay(a) ? '<u>会心が出るか確認</u>' : '');
    const was = ezWas && ezWas.k === ezSk() && s.hs === 1 && !ezForce && !sameAct(ezWas.a, a) ? ezWas.a.t.name + (ezWas.a.tg.length && !isRand(ezWas.a) ? `(${tgName(ezWas.a)})` : '') : '';
    if(was) top = 'ひっさつに合わせて変更';
    body = main(num ? 'next' : 'done', n > 1 ? `${n}回使った` : '使った', ` data-n="${n}"`) + (was ? `<button type="button" class="eh" data-e="was">${was}を使った</button>` : '');
  } else if(ezEnd){ name = '完了'; note = 'お疲れさまでした'; body = sub('new', '次を打つ'); }
  else { top = '最後に、ゲームで選ぶ'; name = '仕上げる'; body = main('end', '仕上げた'); }
  const back = wait || (st === 1 && !hist.length && !ezEnd) ? '<span></span>' : `<button type="button" class="ebk" data-e="undo">← ${num && ez.ask ? '戻る' : edit ? '修正をやめる' : st === 3 ? nmQ(ez.order[ez.order.length - 1]) : st === 2 ? (k0 > 0 ? nmQ(ez.order[k0 - 1]) : '技へ戻る') : ezOld.length && ezOld[ezOld.length - 1].n === hist.length - 1 ? '直前の数値を修正' : '一手戻る'}</button>`;
  // 数値を入れている間は、ゲームではもう技を使った後なので、温度・集中力も使った後の値を出す(ゲームと同じ数字にする)
  const aft = num && st > 1, T = aft ? s.temp + ez.a.t.dT : s.temp, F = aft ? s.F - GM.costOf(G, s, ez.a.t) : s.F;
  const h = `<div class="ebs"><span>温度 <b>${T}</b></span><span>集中力 <b>${F}</b></span><span>大成功 <b>${q === null ? '—' : pct(q)}</b></span></div>`
    + `<div class="es"><small>${top}</small><b class="en">${name}</b><div class="ew">${note}</div></div>` + ezRows(a, num) + body + `<div class="ex">${back}<button type="button" class="ebk" data-e="help">困った時</button></div>`;
  e.innerHTML = h;
  // 画面が切り替わったら一番上から見せる(下を見たまま押すと、何を聞かれているか見えないので)
  const sc = wait ? ezScene : [st, num && ez.cur, num && ez.ask, hist.length, ezEnd].join(); if(sc !== ezScene){ ezScene = sc; window.scrollTo(0, 0); }
  $('board').hidden = true;
}
// 火力上げ・冷やし込みを続けて何回か(戻りが来る温度の手前で止める)
let ezCh = { key: '', n: 1 };
function ezChain(a){ const k = ezKey(a); if(ezCh.key !== k){ let n = 1; try{ n = calcChain(a); }catch(e){} let T = s.temp; for(let i = 1; i <= n; i++){ T += a.t.dT; if(T % 200 === 0 && retCell(s.v) >= 0){ n = Math.max(1, i - 1); break; } } ezCh = { key: k, n }; } return ezCh.n; }
$('ez').addEventListener('click', e => {
  const b = e.target.closest('button'); if(!b || !easyOn() || ezTwice(e, b) || Date.now() < ezGuard) return;
  if(b.dataset.c !== undefined){ ezTapCell(+b.dataset.c); return; }
  if(b.dataset.i !== undefined){ ezRowFix(+b.dataset.i); return; }
  if(b.dataset.d !== undefined){ ezType(b.dataset.d); return; }
  const a = ezForce || (qs && qs[0] && qs[0].a);
  switch(b.dataset.e){
    case 'next': ez.step = Object.keys(ez.w).length === ez.order.length ? 3 : 2; ezGuardOn(); render(); break;
    case 'done': ezDone(a, +b.dataset.n || 1); break;
    case 'same': if(ezSet(ez.cur).has(s.v[ez.cur])) ezPut(s.v[ez.cur]); else { ez.buf = ''; ezBad(s.v[ez.cur]); render(); } break;
    case 'force': if(window.__ezNoGuard || Date.now() - ez.errAt > 600) ezPut(ez.err); break;       // 「次へ」の二度押しで通さない
    case 'okall': ezOkAll(); break;
    case 'back': {        // 1字消す。打ち終わって次の行に進んだ後でも、前の行に戻って最後の1字を消す
      const k = ez.order.indexOf(ez.cur), p = ez.order[k - 1];
      if(ez.err !== null){ ez.buf = String(ez.err).slice(0, -1); ez.err = null; }
      else if(ez.buf) ez.buf = ez.buf.slice(0, -1);
      else if(ez.w[ez.cur] !== undefined){ ez.buf = String(ez.w[ez.cur]).slice(0, -1); delete ez.w[ez.cur]; }
      else if(k > 0 && ez.w[p] !== undefined){ ez.buf = String(ez.w[p]).slice(0, -1); delete ez.w[p]; ez.cur = p; }
      render(); break; }
    case 'fwd': {         // 次へ: 打った数値で進む(出そうにない数値なら確かめる)。打っていなければ、入れ終わっている行だけ進める
      if(!ez.buf){ if(ez.w[ez.cur] !== undefined) ezPut(ez.w[ez.cur]); break; }
      const w = +ez.buf; if((ezSet(ez.cur).get(w) || 0) >= EZ_P) ezPut(w); else { ezBad(w); render(); } break; }
    case 'yes': ezCommit(true); break;
    case 'no': ezCommit(false); break;
    case 'dk': ezCommit(null); break;
    case 'was': { const w = ezWas; ezWas = null; if(ezNeedsNum(w.a)) ezUsed(w.a); else ezDone(w.a, w.n); break; }
    case 'end': ezEnd = true; render(); break;
    case 'new': ezLast = ''; ezEnd = false; askReset(); break;
    case 'undo': ezBack(); break;
    case 'help': $('ezHsx').hidden = s.hs !== 2; $('ezGoal').innerHTML = G.active.map(i => `<span>${posName(i)} <b>${G.cells[i][0]}〜${G.cells[i][1]}</b></span>`).join(''); $('ezFix').hidden = $('ezOther').hidden = !!ez && ez.step > 1; $('ezM').classList.add('show'); break;
  }
});
// 技の画面・確認の途中で盤面の行を押した時: 直前に入れた行ならその入力に戻って直し、そうでなければ「数値の修正」を開く
function ezRowFix(i){
  if(busy || ezEnd || (ez && ez.ask)) return;
  const o = !(ez && ez.step > 1) && ezOld.length && ezOld[ezOld.length - 1].n === hist.length - 1 ? ezOld[ezOld.length - 1].ez : null;
  if(o && o.order.includes(i)){ ezBack(); ez.step = 2; ez.cur = i; ez.buf = ''; return; }
  if(ez && ez.step > 1) return;
  $('ezFix').onclick(); ezFx.cur = String(i); ezFixRender();
}
// 数字を入れる画面の「上・中・下」を押したら、そのマスを入れる番にする
function ezTapCell(i){
  if(!ez || ez.ask || !ez.order.includes(i) || (ez.step === 2 && ez.cur === i)) return;
  (ez.part = ez.part || {})[ez.cur] = ez.step === 2 && ez.err === null ? ez.buf : '';        // 打ちかけの数字は覚えておく
  ez.step = 2; ez.cur = i; ez.buf = ez.w[i] === undefined ? ez.part[i] || '' : ''; ez.err = null; render();
}
// 「こまった?」のシート
$('ezM').onclick = $('ezClose').onclick = () => $('ezM').classList.remove('show');
$('ezOther').onclick = () => { $('ezM').classList.remove('show'); ezPick(null); };
function ezUsed(a){ $('ezO').classList.remove('show'); ez = null; if(ezNeedsNum(a)){ ezSetForce(a); ez.step = 2; render(); } else ezDone(a, 1); }
function ezPick(id){
  const L = GM.legalActs(G, s), M = id ? L.filter(a => a.t.id === id) : null;
  if(M && M.length === 1){ ezUsed(M[0]); return; }
  $('ezOt').textContent = M ? `${M[0].t.name}を使った段` : '実際に使った技';
  $('ezOl').classList.toggle('one', !!M);
  $('ezOl').innerHTML = (M ? M.map((a, k) => `<button type="button" data-k="${k}">${a.tg.map(i => posName(i)).join('と')}</button>`) : [...new Map(L.map(a => [a.t.id, a.t.name]))].map(x => `<button type="button" data-id="${x[0]}">${x[1]}</button>`)).join('');
  $('ezOl').querySelectorAll('button').forEach(b => b.onclick = () => M ? ezUsed(M[+b.dataset.k]) : ezPick(b.dataset.id));
  $('ezO').classList.add('show');
}
$('ezOno').onclick = () => $('ezO').classList.remove('show');
$('ezReset').onclick = () => { $('ezM').classList.remove('show'); ezLast = ''; ez = null; ezForce = null; ezEnd = false; askReset(); };
$('ezHsx').onclick = () => { $('ezM').classList.remove('show'); snap('ひっさつ'); ez = null; s.hs = 0; s.ezHu = 0; ezLast = 'ひっさつを取り消した'; save(); recalc(); };
$('ezHow').onclick = () => { $('ezM').classList.remove('show'); $('ezH').classList.add('show'); };
// 数字を直す: いつもと同じ数字キー。押した欄を、打った数字に置きかえる
let ezFx = null;         // { w: { マス・T・F: 数字 }, cur, buf }
function ezFixRender(){
  const L = [...G.active.map(i => [String(i), posName(i)]), ['T', '温度'], ['F', '集中力']], b = x => `<button type="button" data-f="${x[0]}" class="${ezFx.cur === x[0] ? 'cur' : 'ok'}"><small>${x[1]}</small><b>${ezFx.cur === x[0] && ezFx.buf ? ezFx.buf : ezFx.w[x[0]]}</b></button>`;
  $('ezFx').innerHTML = `<div class="ec">${L.slice(0, -2).map(b).join('')}</div><div class="ec">${L.slice(-2).map(b).join('')}</div>`
    + `<div class="ek">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<button type="button" data-d="${d}">${d}</button>`).join('')}<button type="button" class="s" data-d="x">1字消す</button><button type="button" data-d="0">0</button><span></span></div>`;
}
$('ezFix').onclick = () => {
  $('ezM').classList.remove('show');
  ezFx = { w: { T: s.temp, F: s.F }, cur: String(G.active[0]), buf: '' }; for(const i of G.active) ezFx.w[i] = s.v[i];
  ezFx.o = { ...ezFx.w };
  ezFixRender(); $('ezF').classList.add('show');
};
$('ezFx').addEventListener('click', e => {
  const b = e.target.closest('button'); if(!b) return;
  if(b.dataset.f){ ezFx.cur = b.dataset.f; ezFx.buf = ''; }
  else if(b.dataset.d === 'x'){ const c = ezFx.cur; ezFx.buf = String(ezFx.buf || ezFx.w[c]).slice(0, -1); ezFx.w[c] = ezFx.buf ? +ezFx.buf : ezFx.o[c]; }       // 全部消したら、開いた時の数値に戻る
  else { ezFx.buf = (ezFx.buf + b.dataset.d).replace(/^0+(?=\d)/, '').slice(0, ezFx.cur === 'T' ? 4 : 3); if(ezFx.buf) ezFx.w[ezFx.cur] = +ezFx.buf; }
  ezFixRender();
});
$('ezFno').onclick = () => $('ezF').classList.remove('show');
$('ezFok').onclick = () => {
  const ch = [...G.active.filter(i => ezFx.w[i] !== s.v[i]).map(i => posName(i) + ' ' + ezFx.w[i]), ...(ezFx.w.T !== s.temp ? ['温度 ' + ezFx.w.T] : []), ...(ezFx.w.F !== s.F ? ['集中力 ' + ezFx.w.F] : [])];
  snap('直した数字'); s.ret = null; const w = ezFx.w, T = Math.round(w.T / 50) * 50;
  if(T !== s.temp){ s.temp = T; s.last = null; s.first = false; }
  s.F = w.F;
  for(const i of G.active) if(w[i] !== s.v[i]){ s.v[i] = w[i]; s.first = false; const n = G.cells[i][1] - G.cells[i][0] + 1; s.bel[i] = new Array(n).fill(1 / n); }
  $('ezF').classList.remove('show'); ez = null; ezForce = null; ezLast = ch.length ? ch.join('・') + ' に修正' : '変更なし'; save(); recalc();
};
$('ezSet').onclick = () => { $('ezM').classList.remove('show'); openSet(); };
// はじめて開いた時だけ、つかいかたを出す
const EZ_SEEN = 'kajiNaviEasySeen';
$('ezHok').onclick = () => { $('ezH').classList.remove('show'); try{ localStorage.setItem(EZ_SEEN, '1'); }catch(e){} };
function ezIntro(){ if(!easyOn()) return; try{ if(localStorage.getItem(EZ_SEEN)) return; }catch(e){ return; } $('ezH').classList.add('show'); }
