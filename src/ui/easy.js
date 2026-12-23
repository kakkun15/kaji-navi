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
  else if(ez.order.length === 1 && !ez.back){ ezOkAll(); return; }      // 1つだけの時は「おなじ?」を出さない(毎回だと、見ないで押すようになる)
  else ez.step = 3;
  render();
}
// ③ で「あってる」: 会心だったかで答えが変わる時だけ、もう1つ聞く
function ezOkAll(){ if(GM.needCrit(G, s, ez.a, ezBoard())){ ez.ask = true; render(); } else ezCommit(null); }
function ezBoard(){ const w = s.v.slice(); for(const j in ez.w) w[j] = ez.w[j]; return w; }
// 数字キー。打ち終わりは自分で分かる(その数字がありえて、続きの桁がありえない時)ので「決定」は無い。直す時も動きは同じ。
// ありえる = 確率が EZ_P 以上。最初のころの「17」と「171」(会心が4回続いた時だけ)は 17 で決める。
// まず出ない数字は「ほんとに?」と聞く(打ち間違いに気づけるように)。本当にその数字なら、そのまま入れられる
const EZ_P = 2e-4;
function ezMore(t){ return [...ezSet(ez.cur)].some(x => x[1] >= EZ_P && String(x[0]) !== t && String(x[0]).startsWith(t)); }
function ezMin(){ return Math.min(...[...ezSet(ez.cur)].filter(x => x[1] >= EZ_P).map(x => String(x[0]).length)); }
// 打っている途中の合図: 残りの桁数が決まっていれば「あと1桁」
function ezRest(){ const t = ez.buf, L = new Set([...ezSet(ez.cur)].filter(x => x[1] >= EZ_P && String(x[0]) !== t && String(x[0]).startsWith(t)).map(x => String(x[0]).length - t.length)); return L.size === 1 ? `あと${[...L][0]}桁` : '続けて入力'; }
function ezType(d){
  if(ez.err !== null){ ez.err = null; ez.buf = ''; }
  const t = ez.buf = (ez.buf + d).replace(/^0+(?=\d)/, '').slice(0, 3);
  if(!ezMore(t)){ if((ezSet(ez.cur).get(+t) || 0) >= EZ_P){ ezPut(+t); return; } if(t.length >= ezMin()) ez.err = +t; }
  render();
}
function ezCommit(crit){
  ezOld.push({ n: hist.length, ez }); if(ezOld.length > 30) ezOld.shift();
  const a = ez.a, w = ezBoard(), R = GM.easyInfer(G, s, a, w, crit), ret = onceAct(a);
  snap(a.t.name); s.lastHit = null; ezLast = `${ez.order.slice().sort((x, y) => x - y).map(i => posName(i) + ' ' + w[i]).join(' / ')} を記録`;
  if(ret && R && R.j >= 0) try{ const pre = w.slice(); pre[R.j] = R.from; const L = retLog(); L.push({ at: new Date().toISOString(), item, pred: retCell(pre), pick: R.j, before: pre, after: w[R.j], temp: s.temp + a.t.dT, guess: true });
    localStorage.setItem(RETLOG, JSON.stringify(L.slice(-RETLOG_MAX))); }catch(e){}
  if(R) s.bel = R.bel;
  GM.afterAct(G, s, a, null); s.v = w; s.ret = null; s.ezA = { id: a.t.id, tg: a.tg.join() }; s.ezN = (s.ezN | 0) + 1;
  ez = null; ezForce = null; ezBackd = ezPin = false; save(); recalc();
}
// 数字を入れない手(火力上げ・ひっさつ)の「やった!」。続けて打つ分は、まとめて進める
function ezDone(a, n){
  snap(a.t.name + (n > 1 ? `×${n}` : '')); s.lastHit = null; ezLast = `${a.t.name}${n > 1 ? ` ${n}回` : ''} 使用`; if(a.t.hs) ezLast = '必殺を発動。数値は変わりません';
  for(let k = 0; k < n; k++) GM.afterAct(G, s, a, null);
  s.ret = null; s.ezA = { id: a.t.id, tg: '' }; s.ezN = (s.ezN | 0) + n; ez = null; ezForce = null; ezBackd = ezPin = false; save(); recalc();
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
  if(ezForce && !ezPin){ ezForce = null; ez = null; render(); return; }
  ezForce = null; ezPin = false; if(!hist.length){ ez = null; render(); return; }
  const o = ezOld.length && ezOld[ezOld.length - 1].n === hist.length - 1 ? ezOld.pop().ez : null;
  s = hist.pop(); delete s._u; pend = null; critSw = null; ezLast = ''; ez = null; ezBackd = true;
  if(o){ o.step = 3; o.back = true; o.ask = false; o.err = null; o.buf = ''; ez = o; ezSetForce(o.a); }        // 数字を入れた手なら、入れた数字を残したまま見せる
  save(); recalc();
}
let ezPin = false;         // 「ひっさつ」を押した後も、いま案内している技を変えない(もう使っているかもしれないので)
let ezEnd = false;         // 仕上げた後の「おつかれさま」
let ezBackd = false;       // いま「もどった」ところか(同じ技をもう一度使うのかと思わせないように、言葉を変える)
// 技を使う場所。みだれ打ちは選ばなくてよい
// この技の後に「会心って出た?」と聞くかもしれないか(先に言っておく)
function ezCritMay(a){
  if(!a.t.area || isRand(a) || s.hs === 2) return false;
  return a.tg.some(j => { const { rs, cr } = GM.hitParams(G, s, a.t, j), o = GM.massOutcomes(G.cells[j], s.v[j], s.bel[j], rs, cr), n = new Set(o.filter(x => !x.crit).map(x => x.w)); return o.some(x => x.crit && x.w >= G.cells[j][0] && n.has(x.w)); });
}
function ezWhere(a){ return a.t.hs ? '必殺技の発動' : isRand(a) || !a.t.area ? '場所は問わない' : `<small>場所</small><b>${a.tg.map(i => posName(i)).join('・')}</b>${a.tg.length > 1 ? '<br><small>隣り合う2か所に当たる技</small>' : ''}${ezCritMay(a) ? '<br><u>「会心」が出るか見ておく</u>' : ''}`; }
// 1つ前に入れた物(ちゃんと入ったか分かるように、次の画面の上に出す)
let ezLast = '';
// 今の数字とゴール(1マス1行)。技を使う画面の下に出す
function ezBoardHtml(){
  return G.active.map(i => {
    const z = G.cells[i], w = s.v[i], st = w > z[1] ? ['over', `超過 ${w - z[1]}`] : w >= z[0] ? ['in', '到達'] : ['', `あと ${z[0] - w}`];
    return `<div class="cell ez ${st[0]}" data-i="${i}" style="--p:${Math.min(100, w / z[0] * 100).toFixed(1)}%"><b class="ep">${posName(i)}</b><b class="v">${w}</b><span class="eg"><small>目標 ${z[0]}〜${z[1]}</small><em>${st[1]}</em></span></div>`;
  }).join('');
}
function ezHsHtml(){ const h = s.hs | 0;
  return h === 2 ? '' : h ? '<div class="eh on"><b>必殺 温存中</b><small>使う時は、この画面で指示します</small></div>'
    : '<button type="button" class="eh" data-e="hs">ゲームに「ひっさつ」が出たら押す</button>'; }
// 何手目か(漢数字)と、刀身の形の進み具合。数字の進みと集中力の減りの半分ずつ(数字だけだと、最後の何手かで動かない)
function ezKan(n){ const K = '〇一二三四五六七八九'; return n < 10 ? K[n] : n < 100 ? (n >= 20 ? K[Math.floor(n / 10)] : '') + '十' + (n % 10 ? K[n % 10] : '') : String(n); }
function ezBar(){
  let a = 0, b = 0; for(const i of G.active){ b += G.cells[i][0]; a += Math.min(G.cells[i][0], s.v[i]); }
  const p = Math.min(96, Math.round(50 * a / b + 50 * (1 - s.F / Math.max(1, G.focus)))), blade = 'M17 5 Q150 1 276 5 L299 14 Q150 9 17 13 Z';
  return `<div class="epr"><b>第${ezKan((s.ezN | 0) + 1)}手</b><small>${p >= 92 ? '仕上げ間近' : p >= 62 ? '終盤' : p >= 35 ? '中盤' : '序盤'}</small></div>`
    + `<svg class="ebl" viewBox="0 0 300 18" aria-hidden="true"><defs><linearGradient id="ezg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#8f959b"/><stop offset=".45" stop-color="#e9ecee"/><stop offset=".6" stop-color="#b9bfc4"/><stop offset="1" stop-color="#f7f8f8"/></linearGradient><clipPath id="ezc"><rect x="0" y="0" width="${(17 + 2.83 * p).toFixed(0)}" height="18"/></clipPath></defs>`
    + `<rect x="0" y="6" width="11" height="6" rx="1" fill="#3b3128"/><rect x="12" y="1" width="3.5" height="16" rx="1" fill="#b8954f"/><path d="${blade}" fill="#2a2826"/><path d="${blade}" fill="url(#ezg)" clip-path="url(#ezc)"/></svg>`;
}
let ezScene = '';
function renderEasy(){
  const e = $('ez'), on = easyOn() && !s.dead;
  document.body.classList.toggle('easy', on); e.hidden = !on; if(!on){ document.body.classList.remove('eznum'); return; }
  if(ezForce && ezFk !== ezSk()){ ezForce = null; ezPin = false; }
  document.querySelector('main').style.paddingBottom = '16px'; queueMicrotask(renderPip);
  const wait = busy || !qs, a = wait ? null : ezForce || qs[0].a, num = !!a && ezNeedsNum(a);
  document.body.classList.toggle('eznum', num && ez.step > 1);
  const st = num ? ez.step : 1, k0 = num ? ez.order.indexOf(ez.cur) : 0;
  const nmQ = i => `「${posName(i)}」へ戻る`, edit = num && st === 2 && ez.order.every(i => ez.w[i] !== undefined);
  const back = `<button type="button" class="ebk" data-e="undo">← ${num && ez.ask ? '戻る' : edit ? '修正をやめる' : st === 3 ? nmQ(ez.order[ez.order.length - 1]) : st === 2 ? (k0 > 0 ? nmQ(ez.order[k0 - 1]) : '技へ戻る') : '一手戻る'}</button>`, help = '<button type="button" class="ebk" data-e="help">困った時は</button>';
  let h = '';
  if(wait) h = '<div class="es wait"><b class="en">次の一手を計算中</b></div>';
  else if(num && ez.ask) h = `<div class="eq2"><b>「会心」</b>は出ましたか</div><div class="ey"><button type="button" data-e="yes">出た</button><button type="button" data-e="no">出ていない</button></div><button type="button" class="ebig" data-e="dk">わからない(そのまま進む)</button><div class="ex">${back}${help}</div>`;
  else if(num && ez.step === 3){
    // ③ これで あってる?(違う数字だけ押して直す)
    const dn = ez.order.filter(i => ez.w[i] < s.v[i]);
    h = `<div class="eq2">ゲームの数値と<b>同じ</b>ですか</div><div class="ec big">${ez.order.slice().sort((x, y) => x - y).map(i => `<button type="button" data-c="${i}" class="ok"><small>${posName(i)}</small><b>${ez.w[i]}</b></button>`).join('')}</div>`
      + `<div class="em2">違う数値は、押して修正${dn.length ? `<br><b>「${dn.map(i => posName(i)).join('・')}」は減っていて問題ありません</b>` : ''}</div><button type="button" class="main" data-e="okall">同じ</button>`
      + ezHsHtml() + `<div class="ex">${back}${help}</div>`;
  } else if(num && ez.step === 2){
    // ② 数字を うつす(1マスずつ)
    const j = ez.cur;
    if(ez.err !== null) h = `<div class="eq2">「${posName(j)}」は <b class="d">${ez.err}</b> で正しいですか</div><div class="ee">想定にない数値です。<br>ゲームの表示をもう一度確認してください。</div><button type="button" class="main" data-e="back">入力し直す</button><button type="button" class="ebig" data-e="force">確認した。${ez.err} で正しい</button>`;
    else {
      const all3 = onceAct(ez.a) && ez.a.t.area && ez.order.length > ez.a.tg.length;
      h = `<div class="eq2">${ez.buf ? `<b>「${posName(j)}」</b>${ez.buf} … ${ezRest()}` : ez.order.length === 1 ? `今回は<b>「${posName(j)}」</b>の数値のみ` : `ゲームの<b>「${posName(j)}」</b>の数値`}</div>`
        + `<div class="ec">${ez.order.slice().sort((x, y) => x - y).map(i => `<button type="button" data-c="${i}" class="${i === j ? 'cur' : ez.w[i] !== undefined ? 'ok' : ''}"><small>${posName(i)}</small><b>${i === j ? ez.buf + '<i></i>' : ez.w[i] !== undefined ? ez.w[i] : ''}</b></button>`).join('')}</div>`
        + `<div class="ek">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<button type="button" data-d="${d}">${d}</button>`).join('')}<button type="button" class="s" data-e="back">1字消す</button><button type="button" data-d="0">0</button><button type="button" class="s" data-e="same">前と同じ<br>${s.v[j]}</button></div>`
        + (all3 ? '<div class="em2">ほかの数値も、減っている場合があります</div>' : '') + ezHsHtml();
    }
    h += `<div class="ex">${back}${help}</div>`;
  } else {
    // ① 技を つかう
    const n = a && !a.t.area && !a.t.hs && (!ezForce || ezPin) && !onceAct(a) ? Math.max(1, ezChain(a)) : 1;
    const pa = s.ezA, same = a && pa && pa.id === a.t.id ? (pa.tg === a.tg.join() ? 2 : 1) : 0;
    if(a) h += ezBar();
    if(ezLast && !ezEnd) h += `<div class="eok"><span>${ezLast}</span>${ezOld.length && ezOld[ezOld.length - 1].n === hist.length - 1 ? '<button type="button" data-e="undo">修正</button>' : ''}</div>`;
    if(a) h += `<div class="es"><small>${ezLast ? (same === 2 ? 'もう一度、同じ技' : same === 1 ? '同じ技で、<b>場所が変わる</b>' : 'ゲームで次の技を使う') : ezBackd ? '一手戻りました' : 'ゲームで次の技を使う'}</small><b class="en">${a.t.name}${n > 1 ? `<span>${n}回</span>` : ''}</b><span class="ew">${ezWhere(a)}</span></div>`
      + `<button type="button" class="main" data-e="${num ? 'next' : 'done'}" data-n="${n}">${a.t.name}を${n > 1 ? `${n}回` : ''}使った</button>` + (ezBackd ? '<div class="em2">ゲームで使用済みなら、もう使わずに「使った」を押す</div>' : '') + (a.t.hs ? '' : ezHsHtml());
    else if(ezEnd) h += '<div class="es"><b class="en">鍛冶 完了</b><span class="ew">お疲れさまでした。</span></div><button type="button" class="ebig" data-e="new">次の一振りを打つ</button>';
    else h += '<div class="es"><small>最後の一手。ゲームで選ぶ</small><b class="en">仕上げる</b></div><button type="button" class="main" data-e="end">仕上げた</button>';
    h += `<div class="ex">${hist.length ? back : '<span></span>'}${help}</div>`;
  }
  e.innerHTML = h;
  // 画面が切り替わったら一番上から見せる(下を見たまま押すと、何を聞かれているか見えないので)
  const sc = wait ? ezScene : [st, num && ez.cur, num && ez.err !== null, num && ez.ask, hist.length, ezEnd].join(); if(sc !== ezScene){ ezScene = sc; window.scrollTo(0, 0); }
  const q = !wait && qs[0] ? (qs[0].q2 !== undefined ? qs[0].q2 : qs[0].q) : null;
  $('board').hidden = !wait && num && ez.step > 1;
  $('board').className = 'board';
  $('board').innerHTML = '<div class="ebt">現在の数値</div>' + ezBoardHtml() + `<div class="ebs"><span><small>温度</small><b>${s.temp}<em>℃</em></b></span><span><small>集中力</small><b>${s.F}</b></span><span><small>大成功の見込み</small><b>${q === null ? '—' : pct(q)}</b></span></div>`;
}
// 火力上げ・冷やし込みを続けて何回か(戻りが来る温度の手前で止める)
let ezCh = { key: '', n: 1 };
function ezChain(a){ const k = ezKey(a); if(ezCh.key !== k){ let n = 1; try{ n = calcChain(a); }catch(e){} let T = s.temp; for(let i = 1; i <= n; i++){ T += a.t.dT; if(T % 200 === 0 && retCell(s.v) >= 0){ n = Math.max(1, i - 1); break; } } ezCh = { key: k, n }; } return ezCh.n; }
$('ez').addEventListener('click', e => {
  const b = e.target.closest('button'); if(!b || !easyOn()) return;
  if(b.dataset.c !== undefined){ ezTapCell(+b.dataset.c); return; }
  if(b.dataset.d !== undefined){ ezType(b.dataset.d); return; }
  const a = ezForce || (qs && qs[0] && qs[0].a);
  switch(b.dataset.e){
    case 'next': ez.step = Object.keys(ez.w).length === ez.order.length ? 3 : 2; render(); break;
    case 'done': ezDone(a, +b.dataset.n || 1); break;
    case 'same': if(ezSet(ez.cur).has(s.v[ez.cur])) ezPut(s.v[ez.cur]); else { ez.buf = ''; ez.err = s.v[ez.cur]; render(); } break;
    case 'force': ezPut(ez.err); break;
    case 'okall': ezOkAll(); break;
    case 'back': ez.buf = ez.err !== null ? '' : ez.buf.slice(0, -1); ez.err = null; render(); break;
    case 'yes': ezCommit(true); break;
    case 'no': ezCommit(false); break;
    case 'dk': ezCommit(null); break;
    case 'hs': {          // いまの案内と、入れかけの数字は そのまま残す
      const n = ezCh.key === ezKey(a) ? ezCh.n : 1; s.hs = 1; ezSetForce(a); ezPin = true; ezLast = '必殺を記録';
      if(ez) ez.key = ezKey(ez.a); ezCh = { key: ezKey(a), n }; save(); recalc(); break; }
    case 'end': ezEnd = true; render(); break;
    case 'new': ezLast = ''; ezEnd = false; askReset(); break;
    case 'undo': ezBack(); break;
    case 'help': $('ezHsx').hidden = !s.hs; $('ezHsy').hidden = !!s.hs; $('ezFix').hidden = $('ezOther').hidden = !!ez && ez.step > 1; $('ezM').classList.add('show'); break;
  }
});
// 数字を入れる画面の「上・中・下」を押したら、そのマスを入れる番にする
function ezTapCell(i){
  if(!ez || ez.ask || !ez.order.includes(i) || (ez.step === 2 && ez.cur === i)) return;
  (ez.part = ez.part || {})[ez.cur] = ez.step === 2 && ez.err === null ? ez.buf : '';        // 打ちかけの数字は覚えておく
  ez.step = 2; ez.cur = i; ez.buf = ez.w[i] === undefined ? ez.part[i] || '' : ''; ez.err = null; render();
}
// 「こまった?」のシート
$('ezM').onclick = $('ezClose').onclick = () => $('ezM').classList.remove('show');
$('ezOther').onclick = () => { $('ezM').classList.remove('show'); ezPick(null); };
function ezUsed(a){ $('ezO').classList.remove('show'); ezPin = false; ez = null; if(ezNeedsNum(a)){ ezSetForce(a); ez.step = 2; render(); } else ezDone(a, 1); }
function ezPick(id){
  const L = GM.legalActs(G, s), M = id ? L.filter(a => a.t.id === id) : null;
  if(M && M.length === 1){ ezUsed(M[0]); return; }
  $('ezOt').textContent = M ? `「${M[0].t.name}」を使った場所` : '実際に使った技';
  $('ezOl').classList.toggle('one', !!M);
  $('ezOl').innerHTML = (M ? M.map((a, k) => `<button type="button" data-k="${k}">${a.tg.map(i => posName(i)).join('と')}</button>`) : [...new Map(L.map(a => [a.t.id, a.t.name]))].map(x => `<button type="button" data-id="${x[0]}">${x[1]}</button>`)).join('');
  $('ezOl').querySelectorAll('button').forEach(b => b.onclick = () => M ? ezUsed(M[+b.dataset.k]) : ezPick(b.dataset.id));
  $('ezO').classList.add('show');
}
$('ezOno').onclick = () => $('ezO').classList.remove('show');
$('ezHsy').onclick = () => { $('ezM').classList.remove('show'); const b = $('ez').querySelector('[data-e=hs]'); if(b) b.click(); };
$('ezReset').onclick = () => { $('ezM').classList.remove('show'); ezLast = ''; ez = null; ezForce = null; ezPin = ezEnd = false; askReset(); };
$('ezHsx').onclick = () => { $('ezM').classList.remove('show'); snap('必殺'); ez = null; s.hs = 0; ezLast = '必殺を取り消し'; save(); recalc(); };
$('ezHow').onclick = () => { $('ezM').classList.remove('show'); $('ezH').classList.add('show'); };
// 数字を直す: いつもと同じ数字キー。押した欄を、打った数字に置きかえる
let ezFx = null;         // { w: { マス・T・F: 数字 }, cur, buf }
function ezFixRender(){
  const L = [...G.active.map(i => [String(i), posName(i)]), ['T', '温度'], ['F', '集中力']], b = x => `<button type="button" data-f="${x[0]}" class="${ezFx.cur === x[0] ? 'cur' : 'ok'}"><small>${x[1]}</small><b>${ezFx.cur === x[0] && ezFx.buf ? ezFx.buf : ezFx.w[x[0]]}</b></button>`;
  $('ezFx').innerHTML = `<div class="ec">${L.slice(0, -2).map(b).join('')}</div><div class="ec">${L.slice(-2).map(b).join('')}</div>`
    + `<div class="ek">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<button type="button" data-d="${d}">${d}</button>`).join('')}<button type="button" class="s" data-d="x">消す</button><button type="button" data-d="0">0</button><span></span></div>`;
}
$('ezFix').onclick = () => {
  $('ezM').classList.remove('show');
  ezFx = { w: { T: s.temp, F: s.F }, cur: String(G.active[0]), buf: '' }; for(const i of G.active) ezFx.w[i] = s.v[i];
  ezFixRender(); $('ezF').classList.add('show');
};
$('ezFx').addEventListener('click', e => {
  const b = e.target.closest('button'); if(!b) return;
  if(b.dataset.f){ ezFx.cur = b.dataset.f; ezFx.buf = ''; }
  else { ezFx.buf = b.dataset.d === 'x' ? '' : (ezFx.buf + b.dataset.d).replace(/^0+(?=\d)/, '').slice(0, ezFx.cur === 'T' ? 4 : 3); if(ezFx.buf) ezFx.w[ezFx.cur] = +ezFx.buf; }
  ezFixRender();
});
$('ezFno').onclick = () => $('ezF').classList.remove('show');
$('ezFok').onclick = () => {
  const ch = [...G.active.filter(i => ezFx.w[i] !== s.v[i]).map(i => posName(i) + ' ' + ezFx.w[i]), ...(ezFx.w.T !== s.temp ? ['温度 ' + ezFx.w.T] : []), ...(ezFx.w.F !== s.F ? ['集中力 ' + ezFx.w.F] : [])];
  snap('直した数字'); s.ret = null; const w = ezFx.w, T = Math.round(w.T / 50) * 50;
  if(T !== s.temp){ s.temp = T; s.last = null; s.first = false; }
  s.F = w.F;
  for(const i of G.active) if(w[i] !== s.v[i]){ s.v[i] = w[i]; s.first = false; const n = G.cells[i][1] - G.cells[i][0] + 1; s.bel[i] = new Array(n).fill(1 / n); }
  $('ezF').classList.remove('show'); ez = null; ezForce = null; ezPin = false; ezLast = ch.length ? ch.join('・') + ' に修正' : '変更なし'; save(); recalc();
};
$('ezSet').onclick = () => { $('ezM').classList.remove('show'); openSet(); };
// はじめて開いた時だけ、つかいかたを出す
const EZ_SEEN = 'kajiNaviEasySeen';
$('ezHok').onclick = () => { $('ezH').classList.remove('show'); try{ localStorage.setItem(EZ_SEEN, '1'); }catch(e){} };
function ezIntro(){ if(!easyOn()) return; try{ if(localStorage.getItem(EZ_SEEN)) return; }catch(e){ return; } $('ezH').classList.add('show'); }
