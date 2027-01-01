// 鍛冶ナビ ゲームの再現: 局面・打てる手・手を打った結果・理想値の見当・大成功の確率。
// 仕組みは docs/仕様.md。威力・会心率は core.js。
(function (root) {
  'use strict';
  const CORE = (typeof module !== 'undefined' && module.exports) ? require('./core.js') : root.KajiCore;

  // ---- 商材 -------------------------------------------------------------
  // 盤面は横2列。cells[i] は i = 2*行 + 列 のマスのゾーン [下限, 上限]、使わないマスは null。
  // ゾーンは利用者がゲーム画面で確かめた値。T は大成功の誤差合計(docs/仕様.md 7)。
  const ITEMS = {
    lamp:   { name: 'まおうの錬金ランプ', trait: 'shuchu', T: 3,
              cells: [[200, 208], [250, 256], [250, 256], [200, 208]] },
    hidane: { name: '超ようせいのひだね', trait: 'hikari', T: 7,
              cells: [[180, 190], [250, 258], [210, 216], [250, 258], [210, 216], [145, 155]] },
    hammer: { name: '光の鍛冶ハンマー', trait: 'hikari', T: 5,
              cells: [[120, 126], [180, 186], [236, 245], [140, 149], [160, 170], null] },
    pan:    { name: '光のフライパン', trait: 'hikari', T: 9,
              cells: [[92, 102], [110, 120], [134, 146], [158, 164], [158, 164], [92, 102], [92, 102], null] },
    // 光のさいほう針: 左の列の2マス。ゾーンは利用者が確かめた値(上 460〜474・下 376〜382、2026-10-21)。
    // 地金特性は倍半(たたき変化。meluce.jp)。許容誤差 0(2マスとも理想値ぴったりで大成功。さいほう針の値。docs/仕様.md)
    // 虹色のオーブ: 左上A 85〜95・右上B 140〜148・左中C 115〜121・右中D 140〜148・左下E 115〜121・右下F 85〜95、誤差合計7以下
    // (位置: dqxikoan.blog.jp/archives/5705931.html、誤差: rumayer.hatenablog.com 2023/08/30)。
    // 地金特性「戻り」(メーター減少): 温度がちょうど200の倍数になった時、1マスが 12〜16 減る(量: gameranbu.jp)。
    // 減るのは、超えたマスがあれば一番超えているマス、無ければゾーンに一番近いマス(retTarget)。ゾーン内・0のマスは減らない。
    // 熱風おろしで200の倍数をまたげば起きない。ゾーンを超えても戻せるので、超えただけでは失敗にしない(仕上げた時にゾーンの外なら失敗)。
    orb:    { name: '虹色のオーブ', trait: 'modori', T: 7,
              cells: [[85, 95], [140, 148], [115, 121], [140, 148], [115, 121], [85, 95]] },
    needle: { name: '光のさいほう針', trait: 'tataki', T: 0,
              cells: [[460, 474], null, [376, 382], null] },    // あくまの錬金ツボ: ゾーンは利用者が確かめた値(2026-11-02)。地金はたたき変化(400℃の倍数で威力2倍・200℃の倍数で半分、切り上げ)。誤差合計7以下
    // 超かがやきの樹液: A155〜161 B220〜230 / C155〜161 D220〜230 / E140〜150 F140〜150、地金は集中力変化、誤差合計7以下
    // (mi-mi-dqx.blazeworks.jp/archives/6474・note.com/hiyokosora・ameblo amenitywithdqx で一致。2026-11-21)
    jueki:  { name: '超かがやきの樹液', trait: 'shuchu', T: 7,
              cells: [[155, 161], [220, 230], [155, 161], [220, 230], [140, 150], [140, 150]] },
    // 超あまつゆのいと: A180〜190 B245〜251 / C150〜156 D180〜190 / E180〜190 F245〜251、地金はたたき変化(倍半)、誤差合計7以下
    // (note.com/enptcan_dq・YouTube の数値で一致。倍半: futaba-aoi.blog。2026-11-21)
    ito:    { name: '超あまつゆのいと', trait: 'tataki', T: 7,
              cells: [[180, 190], [245, 251], [150, 156], [180, 190], [180, 190], [245, 251]] },
    // 幽紋刀(片手剣): 縦1列3マス。上 500〜508・中 300〜308・下 405〜413、地金は戻り、誤差合計2以下(meluce.jp・KajiToolV2 PR#13 の説明で一致。2026-12-23)。
    // easy: 値は「全部終わった後に画面に出ている数字」だけ入れる(戻りで減る前の値は聞かず、retInfer で逆算する)
    // midare: みだれ打ちも使う(3マスに合計1205入れるので、無いと集中力が足りない)。ret: 戻りで減るマスの決まり(retTarget)
    yumon:  { name: '幽紋刀', trait: 'modori', T: 2, midare: true, ret: 'ratio', easy: true, late: 80,
              cells: [[500, 508], null, [300, 308], null, [405, 413], null] },
    // コンプレシオン(ハンマー・武器鍛冶): 左上A 260〜268・右上B 140〜148 / 左中C 150〜158・右中D 305〜314 / 左下E 80〜88・右下F 110〜118、地金は集中力変化
    // (並び・数値: games.meluce.jp。同じサイトの ひだね・樹液・いと・ツボ・ランプ・オーブ・ハンマー・幽紋刀 はこの表と全部合う)。
    // 誤差合計7以下(ハンマーの★3は 0〜7: mi-mi-dqx.blazeworks.jp/archives/4728、公式ガイドブックの表。2027-01-01)
    compre: { name: 'コンプレシオン', trait: 'shuchu', T: 7,
              cells: [[260, 268], [140, 148], [150, 158], [305, 314], [80, 88], [110, 118]] },
    pot:    { name: 'あくまの錬金ツボ', trait: 'tataki', T: 7,
              cells: [[190, 200], [130, 136], [130, 136], [190, 200], [130, 138], [130, 138]] },
  };

  const START_TEMP = 1000;
  const TEMP_MAX = 2200;              // 火力上げで上げられる上限(これより上は威力が増えないので使わない)

  // ---- 叩く範囲 ---------------------------------------------------------
  // 技の範囲ごとの、叩けるマスの組。4連打ち(2×2)だけは、使うマスの段の中なら空いたマスを含んでもよい(空いたマスは叩かない)。
  function areaSets(item) {
    const n = item.cells.length, rows = n / 2;
    const on = i => i >= 0 && i < n && item.cells[i] !== null;
    const usedRows = [];
    for (let r = 0; r < rows; r++) if (on(2 * r) || on(2 * r + 1)) usedRows.push(r);
    const r0 = Math.min(...usedRows), r1 = Math.max(...usedRows);
    const out = { one: [], col: [], row: [], diag: [], sq: [] };
    for (let i = 0; i < n; i++) if (on(i)) out.one.push([i]);
    for (let r = 0; r + 1 < rows; r++) {
      for (let c = 0; c < 2; c++) if (on(2 * r + c) && on(2 * r + 2 + c)) out.col.push([2 * r + c, 2 * r + 2 + c]);
      if (on(2 * r + 1) && on(2 * r + 2)) out.diag.push([2 * r + 1, 2 * r + 2]);     // 右上と左下
      if (r >= r0 && r + 1 <= r1) {
        const g = [2 * r, 2 * r + 1, 2 * r + 2, 2 * r + 3].filter(on);
        if (g.length) out.sq.push(g);
      }
    }
    for (let r = 0; r < rows; r++) if (on(2 * r) && on(2 * r + 1)) out.row.push([2 * r, 2 * r + 1]);
    return out;
  }

  // ---- 局面 -------------------------------------------------------------
  // cfg: { item(キー), level, hammer, star, focus(開始の集中力), techs(使う技の id。無ければ Lv で決める) }
  function setup(cfg) {
    const item = ITEMS[cfg.item];
    const active = [];
    item.cells.forEach((z, i) => { if (z) active.push(i); });
    const techs = (cfg.techs || CORE.TECHS.filter(t => t.lv <= cfg.level && (t.id !== 'midare' || item.midare)).map(t => t.id))
      .map(id => CORE.TECH[id]);
    const sets = areaSets(item); sets.rand = [active];     // みだれ打ち: 使うマスのどれに当たるか分からないので、全部のマスを1組にする
    // 打てる手の一覧(温度と集中力で毎回しぼる)
    const acts = [];
    for (const t of techs) {
      if (!t.area) { acts.push({ t, tg: [] }); continue; }
      for (const g of sets[t.area] || []) acts.push({ t, tg: g });
    }
    return Object.assign({}, cfg, { def: item, T: item.T, trait: item.trait, active, acts, cells: item.cells });
  }

  // 理想値の見当: ゾーンの値ごとの確率(初めは一様)
  function uniformBelief(z) { const w = z[1] - z[0] + 1; return new Array(w).fill(1 / w); }

  function newState(G) {
    return {
      v: G.cells.map(z => z ? 0 : null),          // 今の値
      bel: G.cells.map(z => z ? uniformBelief(z) : null),
      temp: START_TEMP,
      F: G.focus,
      first: true,                                  // まだ1手も打っていない(地金特性が乗らない)
      lit: null,                                    // 光っているマス(威力会心率上昇)
      dead: false,                                  // どこかのマスがゾーンを超えた
      hs: 0,                                        // 必殺(ヘパイトスの炎): 0 なし / 1 チャージ済み / 2 使った後(次に叩く技は必ず会心)
      last: null,                                   // 直前に打った技の id(火力上げ → 冷やし込み のような行って戻るだけの手を外すため)
    };
  }
  function cloneState(s) {
    return { v: s.v.slice(), bel: s.bel.map(b => b && b.slice()), temp: s.temp, F: s.F,
             first: s.first, lit: s.lit, dead: s.dead, hs: s.hs | 0, hsd: s.hsd | 0, last: s.last || null, ret: s.ret || null };
  }

  // ---- 必殺(ヘパイトスの炎) ---------------------------------------------
  // 鍛冶の途中にランダムでチャージされ、1回の鍛冶で1回だけ使える。集中力は使わず、温度は −50。
  // 使うと、次に叩く技は当たったマスがすべて会心になる。火力上げ・冷やし込みでは効果は消えない。
  // チャージが来る確率は公表されていないので、計算ではチャージを起こさない(画面で「チャージが来た」と入れた時だけ使う)。
  const HS_TECH = { id: 'hissatsu', name: 'ヘパイトスの炎', lv: 0, mp: 0, pow: 0, area: null, dT: -50, hs: true };
  // 記録から数えた確率(2026-12-31): 打ち始めにもうたまっている 58/593 局・途中は1手につき 103/10921(叩く手も温度の手も同じくらい)。学習と成績だけが使う
  const HS_START = 0.10, HS_STEP = 0.01;
  const HS_ACT = { t: HS_TECH, tg: [] };

  // ---- ゾーンを超えた時 ---------------------------------------------------
  // ふつうは超えたら終わり。戻りの地金は減って戻れるので、超えただけでは終わらない(仕上げた時にゾーンの外なら失敗)
  function overDead(G, j, w) { return G.trait !== 'modori' && w > G.cells[j][1]; }
  // 戻りで減るマス(無ければ -1)。超えたマスがあれば一番超えているマス、無ければゾーンに一番近い(届いていない差が一番小さい)マス。
  // 同じ差が並んだ時は番号の小さいマス(実機の決まりは不明)。値0のマス・ゾーン内のマスは減らない
  // (超えたマスが先: dqx-blog.com・tomahawkch.com・まさとるてぃあ、無ければ一番近いマス: dqx-blog.com・トワログ。2026-11-21 に比率から直した)
  // 商材に ret:'ratio' があれば、届いていないマスどうしは進んだ割合(今の値÷ゾーンの上限)が一番高いマス(meluce.jp・dopr.net。マスの大きさがそろったオーブではほぼ同じ)
  const RET_MIN = 12, RET_MAX = 16, RET_MEAN = 14;
  function retTarget(G, s) {
    let over = -1, od = 0, near = -1, nd = Infinity;
    const ratio = G.def && G.def.ret === 'ratio';
    for (const i of G.active) {
      const z = G.cells[i], v = s.v[i];
      if (v <= 0 || (v >= z[0] && v <= z[1])) continue;
      if (v > z[1]) { if (v - z[1] > od) { od = v - z[1]; over = i; } }
      else { const d = ratio ? -v / z[1] : z[0] - v; if (d < nd) { nd = d; near = i; } }
    }
    return over >= 0 ? over : near;
  }

  // ---- 手 ---------------------------------------------------------------
  function costOf(G, s, t) { return t.hs ? 0 : CORE.cost(t.id, s.temp, G.trait, s.first); }
  // 火力上げ(+300)の直後の冷やし込み(−300)、冷やし込みの直後の火力上げは、温度が元に戻って集中力を使うだけなので打たない
  // (温度の上限 2200 を越える火力上げは打てないので、この2つを続けると必ず同じ温度に戻る)
  // 光の地金(ひだね)は打つ: 200℃ の倍数に戻るともう一度光る抽選があり、光るマスを引き直せる(1手読み 4000局 種960〜963: 80.13% → 80.30%、片方だけ 4/11)
  const UNDO = { karyoku: 'hiyashi', hiyashi: 'karyoku' };
  const undoBan = (G, s) => G.trait !== 'hikari' && s.last && UNDO[s.last];
  // 温度が 0℃ になったら強制終了。50℃ で叩く技は打てる(叩いた後に 0℃ で終わる)。叩かない手で 0℃ にするのは意味が無いので打たない
  function tempOk(t, nt) { return nt >= 0 && nt <= TEMP_MAX && (nt > 0 || !!t.area); }
  function legalActs(G, s) {
    if (s.dead || s.temp <= 0) return [];
    const out = [], ban = undoBan(G, s);
    for (const a of G.acts) {
      if (ban && a.t.id === ban) continue;
      const c = costOf(G, s, a.t);
      if (c > s.F) continue;
      if (!tempOk(a.t, s.temp + a.t.dT)) continue;
      out.push(a);
    }
    if (s.hs === 1 && s.temp - 50 > 0) out.push(HS_ACT);   // 必殺は使った後に叩けないと意味が無い
    return out;
  }
  // 打てる手が1つでもあるか(legalActs の早く終わる版。一覧は作らない)
  function hasLegal(G, s) {
    if (s.dead || s.temp <= 0) return false;
    if (s.hs === 1 && s.temp - 50 > 0) return true;
    const ban = undoBan(G, s);
    for (const a of G.acts) {
      if (ban && a.t.id === ban) continue;
      if (costOf(G, s, a.t) > s.F) continue;
      if (!tempOk(a.t, s.temp + a.t.dT)) continue;
      return true;
    }
    return false;
  }
  // マス j を技 t で叩く時の、伸びの7通りと会心率
  function hitParams(G, s, t, j) {
    const lit = s.lit === j;
    const mult = CORE.powerMult(G.trait, s.temp, lit, s.first);
    const rs = CORE.rolls(t.id, s.temp, mult);
    const cr = s.hs === 2 ? 1 : CORE.critRate(t.id, { temp: s.temp, trait: G.trait, lit, first: s.first,
                                     level: G.level, hammer: G.hammer, star: G.star });
    return { rs, cr };
  }

  // 1マスを叩いた結果の一覧 [{ w: 新しい値, p: 確率, crit, bel: 新しい見当 }]
  // 会心は、理想値 I が今の値より上なら min(今+2r, I) で止まり、I 以下なら動かない。
  function massOutcomes(z, v, bel, rs, cr) {
    const out = new Map();
    const add = (w, p, crit, likeOfI) => {
      const key = w + (crit ? 'c' : 'n');
      let o = out.get(key);
      if (!o) { o = { w, p: 0, crit, post: crit ? new Array(bel.length).fill(0) : null }; out.set(key, o); }
      o.p += p;
      if (crit) for (let k = 0; k < bel.length; k++) o.post[k] += likeOfI[k];
    };
    const pr = 1 / rs.length;
    if (cr < 1) for (const r of rs) add(v + r, pr * (1 - cr), false, null);     // 必殺の後(会心率1)は会心の結果だけ
    if (cr > 0) {
      for (const r of rs) {
        // 理想値ごとに止まる先が違うので、止まる先ごとにまとめる
        const groups = new Map();
        for (let k = 0; k < bel.length; k++) {
          if (bel[k] === 0) continue;
          const I = z[0] + k;
          const w = I > v ? Math.min(v + 2 * r, I) : v;
          let g = groups.get(w);
          if (!g) { g = new Array(bel.length).fill(0); groups.set(w, g); }
          g[k] += bel[k];
        }
        // 見当に入っていない(ゾーンの外まで届く)場合: 理想値はゾーン内なので、v+2r がゾーン下限より下なら全部その値
        for (const [w, g] of groups) {
          let m = 0; for (const x of g) m += x;
          const like = g.map(x => x * pr * cr);
          add(w, m * pr * cr, true, like);
        }
      }
    }
    const res = [];
    for (const o of out.values()) {
      let post;
      if (o.crit) {
        let m = 0; for (const x of o.post) m += x;
        post = o.post.map(x => x / m);
      } else post = bel;
      res.push({ w: o.w, p: o.p, crit: o.crit, bel: post });
    }
    return res;
  }

  // 手を打った後の温度・集中力・光ったマスの決め方(叩いた結果を盤面に入れた後に呼ぶ)
  function afterAct(G, s, a, rnd) {
    s.F -= costOf(G, s, a.t);
    s.last = a.t.id;
    s.temp += a.t.dT;
    if (a.t.hs) { s.hs = 2; s.hsd = 1; }          // hsd: この局の必殺はもう使った(1局1回)
    else if (s.hs === 2 && a.t.area) s.hs = 0;
    s.first = false;
    s.lit = null;
    s.ret = null;
    // 戻り: rnd が無い時(先読み)は平均の 14 で減らす。s.ret に減ったマスと減る前の値を残す(画面で実際の値を入れてもらう)
    if (G.trait === 'modori' && s.temp > 0 && s.temp % 200 === 0) {
      const j = retTarget(G, s);
      if (j >= 0) {
        const d = rnd ? RET_MIN + Math.floor(rnd() * (RET_MAX - RET_MIN + 1)) : RET_MEAN;
        s.ret = { j, from: s.v[j] };
        s.v[j] = Math.max(0, s.v[j] - d);
      }
    }
    if (G.trait === 'hikari' && s.temp > 0 && s.temp % 200 === 0) {
      const cand = G.active.filter(i => s.v[i] < G.cells[i][0]);
      // 候補が1マスだけなら選ぶまでもない(2026-11-07: 5マス届いていると毎回「光ったマスを選んで」を出していた)
      if (cand.length) s.lit = cand.length === 1 ? cand[0] : rnd ? cand[Math.floor(rnd() * cand.length)] : cand;   // rnd 無しなら候補の一覧を返す
    }
  }

  // みだれ打ち: 使うマスのどれかに4回当たる(同じマスに何回も当たることがある)。盤面 s をその場で進める。
  // seq: 当たるマスの並び(無ければ引く)。ideal: 本当の理想値(無ければ見当から引く = 読みの中)
  const RAND_HITS = 4;
  function randHits(G, s, a, seq, rnd, ideal) {
    const I = ideal || [], par = [];
    for (let k = 0; k < RAND_HITS; k++) {
      const j = seq ? seq[k] : G.active[Math.floor(rnd() * G.active.length)], z = G.cells[j], v = s.v[j];
      if (I[j] === undefined) { const b = s.bel[j]; let u = rnd(), q = 0; for (; q < b.length - 1; q++) { u -= b[q]; if (u <= 0) break; } I[j] = z[0] + q; }
      const { rs, cr } = par[j] || (par[j] = hitParams(G, s, a.t, j)), r = rs[Math.floor(rnd() * rs.length)];
      if (rnd() < cr) { const w = I[j] > v ? Math.min(v + 2 * r, I[j]) : v; s.bel[j] = critPosterior(z, v, w, s.bel[j], rs); s.v[j] = w; }
      else s.v[j] = v + r;
      if (overDead(G, j, s.v[j])) s.dead = true;
    }
  }
  // みだれ打ちの当たり方(順番は問わない)の一覧 [{ seq, p }]。3マスなら 3^4 = 81 通りが 15 組になる
  const PATS = {};
  function randPats(G) {
    const n = G.active.length, id = G.active.join();
    if (PATS[id]) return PATS[id];
    const m = new Map(), N = Math.pow(n, RAND_HITS);
    for (let c = 0; c < N; c++) {
      const q = []; for (let k = 0, x = c; k < RAND_HITS; k++, x = Math.floor(x / n)) q.push(G.active[x % n]);
      q.sort((x, y) => x - y);
      const e = m.get(q.join()) || { seq: q, p: 0 }; e.p += 1 / N; m.set(q.join(), e);
    }
    return (PATS[id] = [...m.values()]);
  }
  // みだれ打ちの後にマス j がなりうる値の一覧(massOutcomes と同じ形)。何回当たったか・会心だったかは分からないものとして全部まぜる(画面で値を入れる用)
  function randOutcomes(G, s, a, j) {
    const z = G.cells[j], bel = s.bel[j], { rs, cr } = hitParams(G, s, a.t, j), n = G.active.length, out = new Map();
    const C4 = [1, 4, 6, 4, 1];
    for (let k = 0; k < bel.length; k++) {
      if (!bel[k]) continue;
      const I = z[0] + k; let cur = new Map([[s.v[j], 1]]);
      for (let h = 0; h <= RAND_HITS; h++) {
        const ph = C4[h] * Math.pow(1 / n, h) * Math.pow(1 - 1 / n, RAND_HITS - h);
        for (const [w, p] of cur) { let o = out.get(w); if (!o) out.set(w, o = new Array(bel.length).fill(0)); o[k] += bel[k] * p * ph; }
        const nx = new Map(), add = (w, p) => nx.set(w, (nx.get(w) || 0) + p);
        for (const [v, p] of cur) for (const r of rs) {
          if (cr < 1) add(v + r, p * (1 - cr) / rs.length);
          if (cr > 0) add(I > v ? Math.min(v + 2 * r, I) : v, p * cr / rs.length);
        }
        cur = nx;
      }
    }
    return [...out].map(([w, o]) => { const p = o.reduce((x, y) => x + y, 0); return { w, p, crit: false, bel: o.map(x => x / p) }; });
  }
  // 戻りが済んだ後の画面の数字 w だけから、どのマスが減ったか・理想値の見当を逆算する(減る前の値は聞かない)。
  // outs[j]: 叩いたマスの、減る前の値の一覧(massOutcomes / randOutcomes)。無いマスは叩いていない(減る前は s.v[j])。
  // 「減ったマス × 減った量」を全部ためし、減る前の盤面の出やすさで重みを付ける。決まり(retTarget)と違うマスも少しだけ残す(実機の決まりが違うかもしれないので)
  // 返り値 { bel, j: 減ったマス(無ければ -1), from: 減る前の値, ok: 出うる数字か }
  function retInfer(G, s, outs, w) {
    const P = {}, acc = {}, best = { p: 0, j: -1, from: 0 }; let tot = 0;
    for (const j of G.active) {
      const m = P[j] = new Map();
      if (!outs[j]) { m.set(s.v[j], { p: 1, bel: s.bel[j] }); continue; }
      for (const o of outs[j]) {
        const e = m.get(o.w) || { p: 0, bel: new Array(o.bel.length).fill(0) };
        for (let k = 0; k < o.bel.length; k++) e.bel[k] = (e.bel[k] * e.p + o.bel[k] * o.p) / (e.p + o.p);
        e.p += o.p; m.set(o.w, e);
      }
    }
    for (const j of G.active) acc[j] = new Array(s.bel[j].length).fill(0);
    const tryPre = (c, from, pd) => {
      const pre = w.slice(); if (c >= 0) pre[c] = from;
      let p = pd; for (const j of G.active) { const e = P[j].get(pre[j]); if (!e) return; p *= e.p; }
      if (retTarget(G, { v: pre }) !== c) p *= c < 0 ? 0.001 : 0.02;
      if (!(p > 0)) return;
      tot += p; if (p > best.p) { best.p = p; best.j = c; best.from = from; }
      for (const j of G.active) { const b = P[j].get(pre[j]).bel; for (let k = 0; k < b.length; k++) acc[j][k] += p * b[k]; }
    };
    tryPre(-1, 0, 1);
    for (const c of G.active) for (let d = RET_MIN; d <= RET_MAX; d++) {
      if (w[c] > 0) tryPre(c, w[c] + d, 1 / 5);
      else for (let f = 1; f <= d; f++) tryPre(c, f, 1 / 5);
    }
    if (!(tot > 0)) return { bel: s.bel, j: -1, from: 0, ok: false };
    const bel = s.bel.map((b, j) => b && acc[j].map(x => x / tot));
    return { bel, j: best.j, from: best.from, ok: true };
  }
  // かんたん画面(ui/easy.js)用: 打った後の画面の数字 w だけから、理想値の見当(と、戻りで減ったマス)を求める。
  // crit: 会心の文字が出たか(true / false。null = 聞いていない)。何マスの技で true の時は、どのマスが会心か分からないのでしぼらない
  // 返り値 { bel, j, from }。出るはずのない数字なら null(見当は変えない)
  function easyInfer(G, s, a, w, crit) {
    const outs = {}, nt = s.temp + a.t.dT;
    for (const j of a.tg) {
      if (a.t.area === 'rand') { outs[j] = randOutcomes(G, s, a, j); continue; }
      const { rs, cr } = hitParams(G, s, a.t, j), all = massOutcomes(G.cells[j], s.v[j], s.bel[j], rs, cr);
      const q = crit === false || (crit === true && a.tg.length === 1) ? all.filter(o => o.crit === crit) : all;
      outs[j] = q.length ? q : all;
    }
    if (G.trait === 'modori' && nt > 0 && nt % 200 === 0) { const R = retInfer(G, s, outs, w); return R.ok ? R : null; }
    const bel = s.bel.slice();
    for (const j of a.tg) {
      let t = 0; const b = new Array(s.bel[j].length).fill(0);
      for (const o of outs[j]) if (o.w === w[j]) { t += o.p; for (let k = 0; k < b.length; k++) b[k] += o.p * o.bel[k]; }
      if (!(t > 0)) return null;
      bel[j] = b.map(x => x / t);
    }
    return { bel, j: -1, from: 0 };
  }
  // 会心だったかで見当が変わるか(変わる時だけ画面で聞く)
  function needCrit(G, s, a, w) {
    if (!a.tg.length || a.t.area === 'rand' || s.hs === 2) return false;
    const y = easyInfer(G, s, a, w, true), n = easyInfer(G, s, a, w, false);
    return !!y && !!n && a.tg.some(j => y.bel[j].some((x, k) => Math.abs(x - n.bel[j][k]) > 0.02));
  }
  // 本当の理想値 ideal を使って1手打つ(試合の進行・試験用)。結果の観察(会心か、伸び)も返す
  function play(G, s, a, ideal, rnd) {
    const obs = [];
    if (a.t.area === 'rand') randHits(G, s, a, null, rnd, ideal);
    else if (a.t.area) {
      for (const j of a.tg) {
        const z = G.cells[j], v = s.v[j];
        const { rs, cr } = hitParams(G, s, a.t, j);
        const r = rs[Math.floor(rnd() * rs.length)];
        const crit = rnd() < cr;
        let w;
        if (crit) w = ideal[j] > v ? Math.min(v + 2 * r, ideal[j]) : v;
        else w = v + r;
        obs.push({ j, v, w, crit, rs, cr });
        s.v[j] = w;
        if (overDead(G, j, w)) s.dead = true;
      }
      // 見当を更新(会心の時だけ情報がある)
      for (const o of obs) if (o.crit) s.bel[o.j] = critPosterior(G.cells[o.j], o.v, o.w, s.bel[o.j], o.rs);
    }
    afterAct(G, s, a, rnd);
    return obs;
  }
  // 会心で v → w になった時の見当
  function critPosterior(z, v, w, bel, rs) {
    const post = bel.map((p, k) => {
      if (!p) return 0;
      const I = z[0] + k;
      let like = 0;
      for (const r of rs) if ((I > v ? Math.min(v + 2 * r, I) : v) === w) like++;
      return p * like;
    });
    const m = post.reduce((a, b) => a + b, 0);
    return m > 0 ? post.map(x => x / m) : bel;
  }

  // 必殺の後(確定会心)で v → w になった時の理想値の見当。会心かどうかを見分けられなくても、会心として絞る。
  // 今の見当と合わない時(入れ間違い・読み間違いなど)は、見当をゾーン全体に戻してやり直し、
  // それでも合わなければ、w がゾーン内なら理想値は w とみなす。ゾーンの外なら見当はそのまま。
  function critBelief(z, v, w, bel, rs) {
    const tryPost = b => {
      let m = 0;
      const post = b.map((p, k) => {
        if (!p) return 0;
        const I = z[0] + k;
        let like = 0;
        for (const r of rs) if ((I > v ? Math.min(v + 2 * r, I) : v) === w) like++;
        m += p * like;
        return p * like;
      });
      return m > 0 ? post.map(x => x / m) : null;
    };
    return tryPost(bel) || tryPost(uniformBelief(z))
      || (w >= z[0] && w <= z[1] ? bel.map((_, k) => z[0] + k === w ? 1 : 0) : bel);
  }

  // ---- 大成功の確率(今やめた場合) ----------------------------------------
  // マスごとの誤差の分布を掛け合わせ、合計が T 以下の確率
  function massErrDist(z, v, bel) {
    const d = [0, 0, 0, 0, 0];
    for (let k = 0; k < bel.length; k++) if (bel[k]) d[Math.min(4, Math.abs(z[0] + k - v))] += bel[k];
    return d;
  }
  function stopProb(G, s) {
    if (s.dead) return 0;
    let dist = [1];
    for (const i of G.active) {
      const z = G.cells[i], v = s.v[i];
      if (v < z[0] || v > z[1]) return 0;
      const d = massErrDist(z, v, s.bel[i]);
      const nd = new Array(Math.min(G.T, dist.length - 1 + 4) + 1).fill(0);
      for (let a = 0; a < dist.length; a++) if (dist[a]) for (let e = 0; e <= 4; e++) if (a + e <= G.T) nd[a + e] += dist[a] * d[e];
      dist = nd;
    }
    return dist.reduce((a, b) => a + b, 0);
  }
  // 本当の理想値での誤差の合計と大成功か(試合の採点)
  function judge(G, s, ideal) {
    let err = 0, reached = true;
    for (const i of G.active) {
      const z = G.cells[i];
      if (s.v[i] < z[0] || s.v[i] > z[1]) reached = false;
      err += CORE.massError(s.v[i], ideal[i], z);
    }
    return { great: reached && err <= G.T, reached, over: s.dead, err };
  }

  const GAME = { easyInfer, needCrit, retInfer, randHits, randPats, randOutcomes, HS_ACT, HS_START, HS_STEP, overDead, retTarget, RET_MIN, RET_MAX, hasLegal, ITEMS, START_TEMP, TEMP_MAX, areaSets, setup, newState, cloneState, legalActs, costOf,
                 hitParams, massOutcomes, afterAct, play, critPosterior, critBelief, massErrDist, stopProb, judge };
  if (typeof module !== 'undefined' && module.exports) module.exports = GAME;
  else root.KajiGame = GAME;
})(typeof window !== 'undefined' ? window : globalThis);
