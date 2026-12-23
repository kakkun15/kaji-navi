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
function ezType(d){
  if(ez.err !== null){ ez.err = null; ez.buf = ''; }
  const t = ez.buf = (ez.buf + d).replace(/^0+(?=\d)/, '').slice(0, 3);
  if(!ezMore(t)){ if((ezSet(ez.cur).get(+t) || 0) >= EZ_P){ ezPut(+t); return; } if(t.length >= ezMin()) ez.err = +t; }
  render();
}
function ezCommit(crit){
  ezOld.push({ n: hist.length, ez }); if(ezOld.length > 30) ezOld.shift();
  const a = ez.a, w = ezBoard(), R = GM.easyInfer(G, s, a, w, crit), ret = onceAct(a);
  snap(a.t.name); s.lastHit = null; ezLast = `${ez.order.slice().sort((x, y) => x - y).map(i => posName(i) + w[i]).join('・')} が 入ったよ`;
  if(ret && R && R.j >= 0) try{ const pre = w.slice(); pre[R.j] = R.from; const L = retLog(); L.push({ at: new Date().toISOString(), item, pred: retCell(pre), pick: R.j, before: pre, after: w[R.j], temp: s.temp + a.t.dT, guess: true });
    localStorage.setItem(RETLOG, JSON.stringify(L.slice(-RETLOG_MAX))); }catch(e){}
  if(R) s.bel = R.bel;
  GM.afterAct(G, s, a, null); s.v = w; s.ret = null; s.ezA = { id: a.t.id, tg: a.tg.join() };
  ez = null; ezForce = null; ezBackd = ezPin = false; save(); recalc();
}
// 数字を入れない手(火力上げ・ひっさつ)の「やった!」。続けて打つ分は、まとめて進める
function ezDone(a, n){
  snap(a.t.name + (n > 1 ? `×${n}` : '')); s.lastHit = null; ezLast = `${a.t.name}${n > 1 ? ` ${n}回` : ''} 使ったよ`; if(a.t.hs) ezLast = 'ひっさつ 使ったよ(数字は そのまま)';
  for(let k = 0; k < n; k++) GM.afterAct(G, s, a, null);
  s.ret = null; s.ezA = { id: a.t.id, tg: '' }; ez = null; ezForce = null; ezBackd = ezPin = false; save(); recalc();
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
function ezWhere(a){ return isRand(a) ? '場所は えらばなくて OK' : a.t.area ? `場所は <b>${a.tg.map(i => posName(i)).join('と')}</b>${a.tg.length > 1 ? '<br><small>(となりどうしの 2つに あたる技だよ)</small>' : ''}${ezCritMay(a) ? '<br><u>「会心」と 出るか 見ててね(聞くかも)</u>' : ''}` : a.t.hs ? '「ひっさつ」のことだよ' : '場所は えらばなくて OK'; }
// 1つ前に入れた物(ちゃんと入ったか分かるように、次の画面の上に出す)
let ezLast = '';
// 今の数字とゴール(1マス1行)。技を使う画面の下に出す
function ezBoardHtml(){
  return G.active.map(i => {
    const z = G.cells[i], w = s.v[i], st = w > z[1] ? ['over', 'すこし 行きすぎ'] : w >= z[0] ? ['in', 'ゴール!'] : ['', `あと ${z[0] - w}`];
    return `<div class="cell ez ${st[0]}" data-i="${i}"><b class="ep">${posName(i)}</b><b class="v">${w}</b><span class="eg"><small>ゴールは ${z[0]}〜${z[1]}</small><em>${st[1]}</em></span></div>`;
  }).join('');
}
function ezHsHtml(){ const h = s.hs | 0;
  return h === 2 ? '' : h ? '<div class="eh on"><b>★ ひっさつ たまってるよ</b><small>まだ 使わないでね。使う時は 教えるよ</small></div>'
    : '<button type="button" class="eh" data-e="hs">ゲームに「ひっさつ」が 出た時だけ 押す</button>'; }
// できあがりまでの棒(数字は出さない)
function ezBar(){          // 数字の進みと、集中力の減りの半分ずつ(数字だけだと、最後の何手かで棒が動かない)
  let a = 0, b = 0; for(const i of G.active){ b += G.cells[i][0]; a += Math.min(G.cells[i][0], s.v[i]); }
  const p = Math.min(96, Math.round(50 * a / b + 50 * (1 - s.F / Math.max(1, G.focus))));
  return `<div class="epr"><small>${p >= 92 ? 'もうすぐ!' : p >= 62 ? 'あと すこし' : p >= 45 ? '半分くらい' : 'できあがりまで'}</small><span><i style="width:${p}%"></i></span></div>`;
}
function renderEasy(){
  const e = $('ez'), on = easyOn() && !s.dead;
  document.body.classList.toggle('easy', on); e.hidden = !on; if(!on){ document.body.classList.remove('eznum'); return; }
  if(ezForce && ezFk !== ezSk()){ ezForce = null; ezPin = false; }
  document.querySelector('main').style.paddingBottom = '16px'; queueMicrotask(renderPip);
  const wait = busy || !qs, a = wait ? null : ezForce || qs[0].a, num = !!a && ezNeedsNum(a);
  document.body.classList.toggle('eznum', num && ez.step > 1);
  const st = num ? ez.step : 1, k0 = num ? ez.order.indexOf(ez.cur) : 0;
  const nmQ = i => `「${posName(i)}」に もどる`, edit = num && st === 2 && ez.order.every(i => ez.w[i] !== undefined);
  const back = `<button type="button" class="ebk" data-e="undo">← ${num && ez.ask ? 'もどる' : edit ? 'なおさない' : st === 3 ? nmQ(ez.order[ez.order.length - 1]) : st === 2 ? (k0 > 0 ? nmQ(ez.order[k0 - 1]) : '技に もどる') : '1つ前に もどる'}</button>`, help = '<button type="button" class="ebk" data-e="help">こまった?</button>';
  let h = '';
  if(wait) h = '<div class="es"><b class="en">かんがえ中…</b></div>';
  else if(num && ez.ask) h = `<div class="eq2">ゲームに <b>「会心」</b>って 出た?</div><div class="ey"><button type="button" data-e="yes">出た</button><button type="button" data-e="no">出てない</button></div><button type="button" class="ebig" data-e="dk">わからない(それでも OK)</button><div class="ex">${back}${help}</div>`;
  else if(num && ez.step === 3){
    // ③ これで あってる?(違う数字だけ押して直す)
    const dn = ez.order.filter(i => ez.w[i] < s.v[i]);
    h = `<div class="eq2">ゲームと <b>おなじ</b>?</div><div class="ec big">${ez.order.slice().sort((x, y) => x - y).map(i => `<button type="button" data-c="${i}" class="ok"><small>${posName(i)}</small><b>${ez.w[i]}</b></button>`).join('')}</div>`
      + `<div class="em2">ちがう 数字は、押すと なおせるよ${dn.length ? `<br><b>「${dn.map(i => posName(i)).join('・')}」が へったけど、だいじょうぶ</b>` : ''}</div><button type="button" class="main" data-e="okall">おなじ!</button>`
      + ezHsHtml() + `<div class="ex">${back}${help}</div>`;
  } else if(num && ez.step === 2){
    // ② 数字を うつす(1マスずつ)
    const j = ez.cur;
    if(ez.err !== null) h = `<div class="eq2">「${posName(j)}」は ほんとに <b>${ez.err}</b> ?</div><div class="ee">アプリが 思っていた 数字と ちがうよ。<br>ゲームを もう一度 見てね。</div><button type="button" class="main" data-e="back">打ちなおす</button><button type="button" class="ebig" data-e="force">見たよ。ほんとに ${ez.err}</button>`;
    else {
      const all3 = onceAct(ez.a) && ez.a.t.area && ez.order.length > ez.a.tg.length;
      h = `<div class="eq2">${ez.buf ? `<b>「${posName(j)}」</b>は ${ez.buf}… つづけて 打ってね` : all3 ? `ほかも へったかも。<b>「${posName(j)}」</b>は?` : ez.order.length === 1 ? `<b>「${posName(j)}」</b>だけで いいよ。いくつ?` : `ゲームの <b>「${posName(j)}」</b>の 数字は いくつ?`}</div>`
        + `<div class="ec">${ez.order.slice().sort((x, y) => x - y).map(i => `<button type="button" data-c="${i}" class="${i === j ? 'cur' : ez.w[i] !== undefined ? 'ok' : ''}"><small>${posName(i)}</small><b>${i === j ? ez.buf + '<i></i>' : ez.w[i] !== undefined ? ez.w[i] : ''}</b></button>`).join('')}</div>`
        + `<div class="ek">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<button type="button" data-d="${d}">${d}</button>`).join('')}<button type="button" class="s" data-e="back">1文字 けす</button><button type="button" data-d="0">0</button><button type="button" class="s" data-e="same">さっきと同じ<br>${s.v[j]}</button></div>`
        + ezHsHtml();
    }
    h += `<div class="ex">${back}${help}</div>`;
  } else {
    // ① 技を つかう
    const n = a && !a.t.area && !a.t.hs && (!ezForce || ezPin) && !onceAct(a) ? Math.max(1, ezChain(a)) : 1;
    const pa = s.ezA, same = a && pa && pa.id === a.t.id ? (pa.tg === a.tg.join() ? 2 : 1) : 0;
    if(a) h += ezBar();
    if(ezLast && !ezEnd) h += `<div class="eok"><span>✓ ${ezLast}</span>${ezOld.length && ezOld[ezOld.length - 1].n === hist.length - 1 ? '<button type="button" data-e="undo">なおす</button>' : ''}</div>`;
    if(a) h += `<div class="es"><small>${ezLast ? (same === 2 ? 'もう1回 同じ技を 使ってね' : same === 1 ? '同じ技。こんどは <b>場所が ちがうよ</b>' : 'つぎは ゲームで この技を 使ってね') : ezBackd ? '1つ前に もどったよ。これは もう 使った?' : 'ゲームで この技を 使ってね'}</small><b class="en">${a.t.name}${n > 1 ? `<span>を ${n}回</span>` : ''}</b><span class="ew">${ezWhere(a)}</span></div>`
      + `<button type="button" class="main" data-e="${num ? 'next' : 'done'}" data-n="${n}">${`${a.t.name}${n > 1 ? ` ${n}回` : ''} 使ったよ`}</button>` + (ezBackd ? '<div class="em2">もう 使ったなら、ゲームでは 使わないで「使ったよ」を 押してね</div>' : '') + (a.t.hs ? '' : ezHsHtml());
    else if(ezEnd) h += '<div class="es"><b class="en">おつかれさま!</b><span class="ew">大成功なら やったね!<br>ちがっても、運だから だいじょうぶ</span></div><button type="button" class="ebig" data-e="new">もう1本 作る</button>';
    else h += '<div class="es"><small>さいごだよ。ゲームで これを えらんでね</small><b class="en">仕上げる</b></div><button type="button" class="main" data-e="end">仕上げたよ</button>';
    h += `<div class="ex">${hist.length ? back : '<span></span>'}${help}</div>`;
  }
  e.innerHTML = h;
  const q = !wait && qs[0] ? (qs[0].q2 !== undefined ? qs[0].q2 : qs[0].q) : null;
  $('board').hidden = !wait && num && ez.step > 1;
  $('board').className = 'board';
  $('board').innerHTML = `<div class="ebt">いまの 数字 <small>(アプリが 考えるから、見なくても OK)</small></div>` + ezBoardHtml() + `<div class="ebs">温度 ${s.temp}℃・集中力 ${s.F}${q === null ? '' : `・大成功しそう ${pct(q)}`}</div>`;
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
      const n = ezCh.key === ezKey(a) ? ezCh.n : 1; s.hs = 1; ezSetForce(a); ezPin = true; ezLast = 'ひっさつ おぼえたよ';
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
  $('ezOt').textContent = M ? `「${M[0].t.name}」を どこに 使った?` : 'どの技を 使っちゃった?';
  $('ezOl').classList.toggle('one', !!M);
  $('ezOl').innerHTML = (M ? M.map((a, k) => `<button type="button" data-k="${k}">${a.tg.map(i => posName(i)).join('と')}</button>`) : [...new Map(L.map(a => [a.t.id, a.t.name]))].map(x => `<button type="button" data-id="${x[0]}">${x[1]}</button>`)).join('');
  $('ezOl').querySelectorAll('button').forEach(b => b.onclick = () => M ? ezUsed(M[+b.dataset.k]) : ezPick(b.dataset.id));
  $('ezO').classList.add('show');
}
$('ezOno').onclick = () => $('ezO').classList.remove('show');
$('ezHsy').onclick = () => { $('ezM').classList.remove('show'); const b = $('ez').querySelector('[data-e=hs]'); if(b) b.click(); };
$('ezReset').onclick = () => { $('ezM').classList.remove('show'); ezLast = ''; ez = null; ezForce = null; ezPin = ezEnd = false; askReset(); };
$('ezHsx').onclick = () => { $('ezM').classList.remove('show'); snap('ひっさつ'); ez = null; s.hs = 0; ezLast = 'ひっさつを なしに したよ'; save(); recalc(); };
$('ezHow').onclick = () => { $('ezM').classList.remove('show'); $('ezH').classList.add('show'); };
// 数字を直す: いつもと同じ数字キー。押した欄を、打った数字に置きかえる
let ezFx = null;         // { w: { マス・T・F: 数字 }, cur, buf }
function ezFixRender(){
  const L = [...G.active.map(i => [String(i), posName(i)]), ['T', '温度'], ['F', '集中力']], b = x => `<button type="button" data-f="${x[0]}" class="${ezFx.cur === x[0] ? 'cur' : 'ok'}"><small>${x[1]}</small><b>${ezFx.cur === x[0] && ezFx.buf ? ezFx.buf : ezFx.w[x[0]]}</b></button>`;
  $('ezFx').innerHTML = `<div class="ec">${L.slice(0, -2).map(b).join('')}</div><div class="ec">${L.slice(-2).map(b).join('')}</div>`
    + `<div class="ek">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<button type="button" data-d="${d}">${d}</button>`).join('')}<button type="button" class="s" data-d="x">けす</button><button type="button" data-d="0">0</button><span></span></div>`;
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
  const ch = [...G.active.filter(i => ezFx.w[i] !== s.v[i]).map(i => posName(i) + ezFx.w[i]), ...(ezFx.w.T !== s.temp ? ['温度' + ezFx.w.T] : []), ...(ezFx.w.F !== s.F ? ['集中力' + ezFx.w.F] : [])];
  snap('直した数字'); s.ret = null; const w = ezFx.w, T = Math.round(w.T / 50) * 50;
  if(T !== s.temp){ s.temp = T; s.last = null; s.first = false; }
  s.F = w.F;
  for(const i of G.active) if(w[i] !== s.v[i]){ s.v[i] = w[i]; s.first = false; const n = G.cells[i][1] - G.cells[i][0] + 1; s.bel[i] = new Array(n).fill(1 / n); }
  $('ezF').classList.remove('show'); ez = null; ezForce = null; ezPin = false; ezLast = ch.length ? ch.join('・') + ' に 直したよ' : 'そのままに したよ'; save(); recalc();
};
$('ezSet').onclick = () => { $('ezM').classList.remove('show'); openSet(); };
// はじめて開いた時だけ、つかいかたを出す
const EZ_SEEN = 'kajiNaviEasySeen';
$('ezHok').onclick = () => { $('ezH').classList.remove('show'); try{ localStorage.setItem(EZ_SEEN, '1'); }catch(e){} };
function ezIntro(){ if(!easyOn()) return; try{ if(localStorage.getItem(EZ_SEEN)) return; }catch(e){ return; } $('ezH').classList.add('show'); }
