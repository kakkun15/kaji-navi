// ---- お助け: もうけ(素材の値段から、どれを作るのが一番得か)と、とくぎの並び(ゲームの「職人とくぎ設定」に写す表) ----
// 素材と個数: 幽紋刀は利用者がゲームで確かめた物。ほかは攻略サイトの検索結果(2026-12-27。ゲーム画面では未確認)。コンプレシオンは dq10.i-k-e.net(2027-01-01)
// n10: 大成功で10個できる物(成功は1〜3個 → 2個で計算。利用者の損益 成功 −40万・失敗 −60万 の差とも合う)。それ以外は1回に1つで、★で値段が違う
const OT_AT = '汗と涙の結晶', OT_HI = 'ようせいのひだね', OT_CH = '超ようせいのひだね', OT_ORB = '虹色のオーブ';
const OT_REC = {
  hidane: { n10: true, m: [[OT_HI, 50], [OT_AT, 99], [OT_ORB, 30]] },
  jueki:  { n10: true, m: [['かがやきの樹液', 50], [OT_AT, 99], [OT_ORB, 30]] },
  ito:    { n10: true, m: [['あまつゆのいと', 50], [OT_AT, 99], [OT_ORB, 30]] },
  orb:    { n10: true, m: [['レッドオーブ', 3], ['ブルーオーブ', 3], ['イエローオーブ', 3], ['グリーンオーブ', 3], ['パープルオーブ', 3]] },
  yumon:  { m: [['幽門流星石', 30], ['ナドラダイト鉱石', 5], ['宵闇のジェル', 5], ['ヘビーメタル', 30], [OT_CH, 10]] },
  compre: { m: [['流星石', 30], ['プルルンジェム', 4], ['こんじきの雲', 4], ['ヘビーメタル', 10], [OT_CH, 10]] },
  lamp:   { m: [['デモニウム鉱石', 10], ['暗夜の魔石', 1], ['たそがれゴケ', 1], ['ナイトメアリーフ', 1], [OT_CH, 3]] },
  pot:    { m: [['デモニウム鉱石', 10], ['カオスベリー', 1], ['彼岸の砂', 1], ['ささやく枯れ葉', 1], [OT_CH, 3]] },
  hammer: { m: [['マデュライト', 12], ['大きなこうら', 80], [OT_AT, 30], [OT_HI, 20]] },
  pan:    { m: [['マデュライト', 12], ['大きな貝がら', 80], [OT_AT, 30], [OT_HI, 20]] },
  needle: { m: [['マデュライト', 12], ['氷の樹木', 80], [OT_AT, 30], [OT_HI, 20]] },
};
// 大成功・失敗の割合: アプリの「ふつう」・Lv80・集中力253・必殺なし(2026-12-31、引き方を直した後)。運を引いた成績で各500〜1700局、幽紋刀の大成功だけは画面と同じ条件の2400局(種9201・9202)
const OT_RATE = { hidane: [.84, .02], yumon: [.55, .06], lamp: [.78, .01], pot: [.82, .002], hammer: [.91, .005],
  pan: [.89, .01], orb: [.81, .02], jueki: [.81, .005], ito: [.67, .03], needle: [.65, .003],
  compre: [.81, .01] };      // コンプレシオンは 3000局・種67、ひだねは 2000局・種109、いとは 2000局・種134、樹液は 2000局・種141、ツボは 2000局・種151、オーブは 2000局・種161、さいほう針は 1500局・種170と171、ハンマーは 2000局・種180、フライパンは 1500局・種190(2027-01-02)
const OT_HAMMER = '光の鍛冶ハンマー ★3', OT_USES = 30, OT_FEE = 0.05;      // ハンマーは1本で30回、バザーの手数料は売上の5%
// とくぎの並び: 縦5マスの列を左から。カーソルを左上から動かす数と、前の技から動かす数の合計が一番少ない並び(上と同じ500局の技の回数から)
const OT_ORDER = {
  dougu: { show: ['karyoku', 'neppuu', 'sanbai', 'chouyon', 'naname', 'nerai', 'tataku', 'jgnerai', 'jouge', 'sayuu', 'jakunerai', 'nibai', 'hiyashi', 'tekagen', 'yonren'],
           hide: ['midare'], hot: ['neppuu', 'karyoku', 'tataku', 'nerai', 'jakunerai'], pct: 71 },
  buki:  { show: ['midare', 'neppuu', 'tataku', 'nibai', 'yonren', 'karyoku', 'jgnerai', 'nerai', 'tekagen', 'chouyon', 'sanbai', 'jouge', 'jakunerai', 'hiyashi', 'naname', 'sayuu'],      // 幽紋刀の14個 + 後ろの2つはコンプレシオンだけで使う(500局・種66で打つ回数の 2.3%・1.2%)
           hide: [], hot: ['midare', 'neppuu', 'karyoku', 'tataku', 'jgnerai'], pct: 86 },
};
const OT_JOB = { dougu: '道具鍛冶', buki: '武器鍛冶' };
const OT_STORE = 'kajiNaviPriceV1';
let otP = {}, otView = 'rank', otJob = 'dougu';
try{ const j = JSON.parse(localStorage.getItem(OT_STORE) || '{}'); for(const k in j) if(j[k] && j[k].v > 0) otP[k] = { v: j[k].v, t: +j[k].t || 0 }; }catch(e){}
function otSave(){ try{ localStorage.setItem(OT_STORE, JSON.stringify(otP)); }catch(e){} }

const otName = k => GM.ITEMS[k].name;
const otVal = k => otP[k] ? otP[k].v : null;
const otOuts = k => OT_REC[k].n10 ? [otName(k)] : [otName(k) + ' ★3', otName(k) + ' ★2以下'];
// 1回あたりの計算。値段が足りない時は miss に名前が入り、もうけは出さない
function otCalc(k){
  const R = OT_REC[k], [g, f] = OT_RATE[k], outs = otOuts(k);
  const keys = [...new Set([...R.m.map(x => x[0]), OT_HAMMER, ...outs])], miss = keys.filter(n => otVal(n) === null);
  if(miss.length) return { miss, keys };
  const cost = R.m.reduce((a, [n, c]) => a + otVal(n) * c, 0) + otVal(OT_HAMMER) / OT_USES, net = 1 - OT_FEE;
  const inG = otVal(outs[0]) * (R.n10 ? 10 : 1) * net, inS = (R.n10 ? otVal(outs[0]) * 2 : otVal(outs[1])) * net;
  const avg = g * inG + (1 - g - f) * inS - cost, rest = (1 - g - f) / (1 - g);      // rest: 大成功しなかった時に、成功で終わる割合
  return { miss, keys, cost, g: inG - cost, s: inS - cost, f: -cost, avg, need: (cost - rest * inS) / (inG - rest * inS), old: Math.min(...keys.map(n => otP[n].t)) };
}
// 124万5000G のように読める形。桁の打ち間違いに気づけるように、値段の欄の下にはこれを出す
function otRead(v){ const o = Math.floor(v / 1e8), m = Math.floor(v % 1e8 / 1e4), r = Math.round(v % 1e4); return `${o ? o + '億' : ''}${m ? m + '万' : ''}${r || !(o || m) ? r : ''}G`; }
function otMan(v, sign){ const a = Math.abs(v), t = a >= 1e6 ? Math.round(a / 1e4).toLocaleString() + '万' : a >= 1e4 ? (Math.round(a / 1e3) / 10).toFixed(1) + '万' : Math.round(a).toLocaleString(); return (v < 0 ? '−' : sign ? '+' : '') + t + 'G'; }
function otDays(t){ const d = Math.floor((Date.now() - t) / 864e5); return d >= 1 ? `${d}日前の値段` : '今日の値段'; }

function otRank(){
  const L = ITEM_ORDER.filter(k => OT_REC[k] && OT_RATE[k]).map(k => ({ k, c: otCalc(k) }));
  L.sort((a, b) => (a.c.miss.length ? 1 : 0) - (b.c.miss.length ? 1 : 0) || (a.c.miss.length ? a.c.miss.length - b.c.miss.length : b.c.avg - a.c.avg));
  const done = L.filter(x => !x.c.miss.length).length;
  return `<p class="oth">${done ? '1回打った時の平均のもうけ' : '商材を押して、バザーの値段を入れる'}<span>${done}/${L.length} 計算できた</span></p>
  <div class="otl">${L.map(({ k, c }, i) => { const ok = !c.miss.length, n = c.keys.length;
    return `<button type="button" data-k="${k}" class="${ok ? i === 0 && c.avg > 0 ? 'best' : '' : 'yet'}"><i>${ok ? i + 1 : '–'}</i><span><b>${otName(k)}</b><small>${ok ? `大成功 ${Math.round(OT_RATE[k][0] * 100)}%・${otDays(c.old)}` : `値段 ${n - c.miss.length}/${n} 入力済み`}</small></span><em class="${ok ? c.avg < 0 ? 'minus' : 'plus' : ''}">${ok ? otMan(c.avg, true) : `あと${c.miss.length}つ`}</em></button>`; }).join('')}</div>
  <p class="otn">同じ素材の値段は、1回入れれば全部の商材に入る。大成功の割合は、このアプリの「ふつう」で500局以上打たせた結果(集中力253・必殺なし)。</p>`;
}
function otRow(n, c, note){ const v = otVal(n);
  return `<label class="otr" data-n="${n}"><span><b>${n}</b><small>${note}</small></span><span class="oti"><input type="text" inputmode="numeric" autocomplete="off" enterkeyhint="next" data-n="${n}" data-c="${c}" value="${v === null ? '' : v.toLocaleString()}" aria-label="${n}の値段"><small></small></span></label>`; }
function otDetail(k){ const R = OT_REC[k];
  return `<div class="ots" id="otSum"></div><div class="otd" id="otSub"></div>
  <h3>素材の値段(1個)</h3>${R.m.map(([n, c]) => otRow(n, c, `${c}個`)).join('')}${otRow(OT_HAMMER, 1 / OT_USES, `1本で${OT_USES}回打てる`)}
  <h3>売値</h3>${otOuts(k).map((n, i) => otRow(n, 1, R.n10 ? '大成功10個・成功2個で計算' : i ? '成功した時' : '大成功した時')).join('')}
  <p class="otn">バザーの手数料 5% を引いて計算。失敗は売上0。</p>`;
}
// 値段を打つたびに、合計と欄の下の読みだけを書き換える(入力欄は作り直さない)
function otFresh(){
  const k = otView, c = otCalc(k), sum = $('otSum'); if(!sum) return;
  $('otB').querySelectorAll('.otr').forEach(r => { const i = r.querySelector('input'), v = otVal(i.dataset.n), n = +i.dataset.c;
    r.classList.toggle('no', v === null);
    if(i !== document.activeElement) i.value = v === null ? '' : v.toLocaleString();      // 同じ物の欄が2つある時(ハンマーを作る時のハンマー代と売値)
    r.querySelector('.oti small').textContent = v === null ? 'まだ' : n === 1 ? `✓ ${otRead(v)}` : n < 1 ? `✓ ${otRead(v)}(1回 ${otRead(Math.round(v * n))})` : `✓ ${otRead(v)} → 計 ${otRead(v * n)}`; });
  sum.innerHTML = c.miss.length ? `<p class="otw">あと${c.miss.length}つ入れると、もうけが出る</p>`
    : `<p class="ota"><span>平均のもうけ</span><b class="${c.avg < 0 ? 'minus' : 'plus'}">${otMan(c.avg, true)}</b></p>`;
  $('otSub').innerHTML = c.miss.length ? '' : `<div class="ot3"><span>大成功<b class="${c.g < 0 ? 'minus' : 'plus'}">${otMan(c.g, true)}</b></span><span>成功<b class="${c.s < 0 ? 'minus' : 'plus'}">${otMan(c.s, true)}</b></span><span>失敗<b class="minus">${otMan(c.f, true)}</b></span></div>
    <p class="otn">元手 ${otMan(c.cost)}。${c.g <= 0 ? '大成功しても赤字' : c.need <= 0 ? '大成功しなくても黒字' : `大成功が ${Math.ceil(c.need * 100)}% を超えれば黒字(見込み ${Math.round(OT_RATE[k][0] * 100)}%)`}</p>`;
}
function otOrder(){
  const off = offList(), all = OT_ORDER[otJob], L = all.show.filter(id => !off.includes(id)), cols = Math.ceil(L.length / 5);
  return `<div class="seg" id="otJ">${Object.keys(OT_JOB).map(j => `<button type="button" data-j="${j}" aria-pressed="${j === otJob}">${OT_JOB[j]}</button>`).join('')}</div>
  <div class="otg" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${L.map((id, i) => `<span class="${all.hot.includes(id) ? 'hot' : ''}"><i>${i + 1}</i><b>${C.TECH[id].name.replace('打ち', '<wbr>打ち')}</b></span>`).join('')}</div>
  <p class="otn">${all.hide.length ? `<b>非表示にする技:</b> ${all.hide.map(id => C.TECH[id].name).join('・')}(このアプリはすすめない)` : '<b>ななめ打ち・左右打ち:</b> コンプレシオンで使う。幽紋刀だけなら非表示でいい'}</p>
  <p class="otn"><b>ゲームでの場所:</b> さくせん → いろいろ設定 → キャラクターの設定 → 職人とくぎ設定</p>
  <p class="otn">橙は、${otJob === 'buki' ? '幽紋刀で' : ''}よく使う5つ(打つ回数の${all.pct}%)。番号は左の列の上から順。</p>`;
}
function otRender(){
  const item1 = !!OT_REC[otView];
  $('otT').textContent = item1 ? otName(otView) : 'お助け';
  $('otBack').hidden = !item1; $('otTabs').hidden = item1;
  $('otTabs').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === otView)));
  $('otB').innerHTML = item1 ? otDetail(otView) : otView === 'order' ? otOrder() : otRank();
  if(item1) otFresh();
  $('otM').querySelector('.sheet').scrollTop = 0;
}
function openOt(){ otView = 'rank'; otJob = item === 'yumon' || item === 'compre' ? 'buki' : 'dougu'; otRender(); $('otM').classList.add('show'); }
$('otOpen').onclick = openOt;
$('otOpen2').onclick = () => { $('setM').classList.remove('show'); openOt(); };      // 幅の狭い画面は、上の段に置くと商材の名前が切れるので設定の中
$('ezOt2').onclick = () => { $('ezM').classList.remove('show'); openOt(); };
$('otClose').onclick = () => $('otM').classList.remove('show');
$('otM').onclick = $('otClose').onclick;
$('otBack').onclick = () => { otView = 'rank'; otRender(); };
$('otTabs').addEventListener('click', e => { const b = e.target.closest('button'); if(b){ otView = b.dataset.v; otRender(); } });
$('otB').addEventListener('click', e => { const b = e.target.closest('button'); if(!b) return; if(b.dataset.j){ otJob = b.dataset.j; otRender(); } else if(b.dataset.k){ otView = b.dataset.k; otRender(); } });
$('otB').addEventListener('input', e => { const i = e.target, n = i.dataset.n; if(!n) return;
  const v = parseInt(i.value.replace(/[\uFF10-\uFF19]/g, x => String.fromCharCode(x.charCodeAt(0) - 0xFEE0)).replace(/[^0-9]/g, ''), 10);      // 全角の数字・コンマ・G も読む
  if(v > 0) otP[n] = { v, t: Date.now() }; else delete otP[n];
  otSave(); otFresh(); });
$('otB').addEventListener('focusin', e => { if(e.target.dataset.n) e.target.select(); });
$('otB').addEventListener('focusout', e => { const n = e.target.dataset.n; if(n) e.target.value = otVal(n) === null ? '' : otVal(n).toLocaleString(); });
// Enter(スマホの「次へ」)で、次のまだ入っていない欄へ。全部入ったらキーボードをしまう
$('otB').addEventListener('keydown', e => { if(e.key !== 'Enter' || !e.target.dataset.n) return; e.preventDefault();
  const L = [...$('otB').querySelectorAll('input')], k = L.indexOf(e.target), t = [...L.slice(k + 1), ...L.slice(0, k)].find(i => otVal(i.dataset.n) === null);
  if(t) t.focus(); else e.target.blur(); });
