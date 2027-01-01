// 運を引いた成績。node train/luck.js <組.json> <種> <局数> [並べる数]。環境変数 ITEM(既定 lamp。d に "auto" で幽紋刀の読み)・LEVEL・FOCUS(既定 80・253)・PEN(罰。既定1、ひだねは 0.6)
// 組.json: { "base": 物差しにする重み, "arms": { 名前: { "w": 重み(配列なら合議), "d": 1|2|3, "o": { K, N2, K2, lhs … }, "lateF": 幽紋刀で2手読みにする集中力 } } }。1つ目が基準
// 1局の点 = V(始め) + Σ_t ( E[V(次)|打った手] − V(今) )。期待値は 生の結果(最後の見込み)と同じで、会心・伸びの運の分だけ揺れが小さい
const fs=require('fs'),{fork}=require('child_process'),R=require('path').join(__dirname,'..')+'/';
const GAME=require(R+'src/game.js'),V=require(R+'src/value.js'),{seeded}=require(R+'train/scripted.js');
const G=GAME.setup({item:process.env.ITEM||'lamp',level:+(process.env.LEVEL||80),hammer:'hikari',star:3,focus:+(process.env.FOCUS||253)});
function one(f){const j=JSON.parse(fs.readFileSync(f));return {sizes:j.sizes,L:j.L}}
function load(list){ const ns=[].concat(list).map(one),M=ns.length;let sizes,L;
  if(M===1){sizes=ns[0].sizes;L=ns[0].L}
  else{const D=ns[0].sizes[0],H=ns.reduce((a,n)=>a+n.sizes[1],0);sizes=[D,H,H,1];
    const W1=new Float32Array(H*D),b1=new Float32Array(H),W2=new Float32Array(H*H),b2=new Float32Array(H),W3=new Float32Array(H),b3=new Float32Array(1);let o=0;
    for(const n of ns){const h=n.sizes[1];for(let y=0;y<h;y++){for(let x=0;x<D;x++)W1[(o+y)*D+x]=n.L[0].W[y*D+x];b1[o+y]=n.L[0].b[y];for(let x=0;x<h;x++)W2[(o+y)*H+o+x]=n.L[1].W[y*h+x];b2[o+y]=n.L[1].b[y];W3[o+y]=n.L[2].W[y]/M}b3[0]+=n.L[2].b[0]/M;o+=h}
    L=[{n:D,m:H,W:W1,b:b1},{n:H,m:H,W:W2,b:b2},{n:H,m:1,W:W3,b:b3}]}
  const net={sizes,L:L.map(l=>({n:l.n,m:l.m,W:Float32Array.from(l.W),b:Float32Array.from(l.b)}))};net.ver=V.verOf(G,sizes[0]);return net}
module.exports={G,load,GAME,V,seeded,val,expNext};
const buf=new Float32Array(200);
function val(B,s){if(Array.isArray(s.lit)){const c=s.lit;let q=0;for(const x of c){s.lit=x;q+=val(B,s)}s.lit=c;return q/c.length}   // 光るマスは候補の平均(どれが光るかも運として引く)
  return s.dead?0:GAME.hasLegal(G,s)?V.value?V.value(B,G,s,buf):Math.max(GAME.stopProb(G,s),V.sigmoid(V.forward(B,V.features(G,s,buf,B.ver)))):GAME.stopProb(G,s)}
// 手を打った後の値。戻りの地金は、減る量 12〜16 を全部ためして平均する
// HS=1: 必殺を本当の確率でたまらせる(打ち始め HS_START・1手ごと HS_STEP・1局1回)。たまる運も引く
const HS=process.env.HS==='1';
function valH(B,s){const v=val(B,s);if(!HS||s.hs||s.hsd||s.dead)return v;s.hs=1;const w=val(B,s);s.hs=0;return v+GAME.HS_STEP*(w-v)}
function after(B,t,a){if(G.trait!=='modori'){GAME.afterAct(G,t,a,null);return valH(B,t)}
  const c=GAME.cloneState(t);GAME.afterAct(G,c,a,null);if(!c.ret)return valH(B,c);let q=0;for(let d=0;d<5;d++){const x=GAME.cloneState(t);GAME.afterAct(G,x,a,()=>(d+0.5)/5);q+=valH(B,x)/5}return q}
function expNext(B,s,a,rnd){
  if(a.t.area==='rand'){let q=0;const N=12;for(const {seq,p} of GAME.randPats(G))for(let k=0;k<N;k++){const t=GAME.cloneState(s);GAME.randHits(G,t,a,seq,rnd,null);if(!t.dead)q+=p/N*after(B,t,a)}return q}   // みだれ打ち: 当たり方は全部、伸びは12回ずつ
 // 打った手の後の V の期待値(2マスまでは全部数える、4マスは 200 回引く)
  if(!a.t.area){const t=GAME.cloneState(s);return after(B,t,a)}
  const per=a.tg.map(j=>{const {rs,cr}=GAME.hitParams(G,s,a.t,j);return {j,outs:GAME.massOutcomes(G.cells[j],s.v[j],s.bel[j],rs,cr)}});
  const fin=os=>{const t=GAME.cloneState(s);os.forEach((o,k)=>{const j=per[k].j;t.v[j]=o.w;t.bel[j]=o.bel;if(GAME.overDead(G,j,o.w))t.dead=true});if(t.dead)return 0;return after(B,t,a)};
  if(per.length===1){let q=0;for(const o of per[0].outs)q+=o.p*fin([o]);return q}
  if(per.length===2){let q=0;for(const o of per[0].outs)for(const p of per[1].outs)q+=o.p*p.p*fin([o,p]);return q}
  let q=0;const N=200;for(let k=0;k<N;k++){q+=fin(per.map(({outs})=>{let u=rnd(),o=outs[outs.length-1];for(const x of outs){u-=x.p;if(u<=0){o=x;break}}return o}))}return q/N}
if(require.main===module){
const [cf,SEED,N,NW=4]=process.argv.slice(2).map((x,i)=>i?+x:x);const cfg=JSON.parse(fs.readFileSync(cf)),names=Object.keys(cfg.arms);
if(process.send){const w=+process.env.W;try{require('os').setPriority(19)}catch(e){}const B=load(cfg.base),nets=names.map(n=>load(cfg.arms[n].w));
  for(let g=w;g<N;g+=NW){const out={g};names.forEach((n,k)=>{const A=cfg.arms[n],net=nets[k],r=seeded(SEED*100003+g),s=GAME.newState(G),I=G.cells.map(z=>z?z[0]+Math.floor(r()*(z[1]-z[0]+1)):null);
    const o={K:12,N2:4,K2:8,overPen:+(process.env.PEN??1),...A.o,rnd:seeded(SEED*7+g),buf:new Float32Array(200)},re=seeded(SEED*13+g);const t0=process.cpuUsage().user;let ms=0;
    let adj=val(B,s);const rc=seeded(SEED*31+g);let ch=0;if(HS){s.hs=1;const w=val(B,s);s.hs=0;adj+=GAME.HS_START*(w-adj);if(rc()<GAME.HS_START)s.hs=ch=1}
    for(let k=0;k<80&&!s.dead;k++){const c0=process.cpuUsage().user;if(A.lateF!==undefined)G.def=Object.assign({},G.def,{late:A.lateF});const au=A.d==='auto'&&V.evalAuto(net,G,s,o),qs=au||(s.hs&&net.ver!==4?V.evalActsHS(net,G,s,o):A.d===3?V.evalActs3(net,G,s,o):A.d===2?V.evalActs2(net,G,s,o):V.evalActs(net,G,s,o));const key=A.d>1&&!(s.hs&&net.ver!==4)?'q2':'q',qv=x=>x.q2!==undefined?x.q2:x.q;let b=au?au[0]:qs.reduce((a,b)=>b[key]>a[key]?b:a);if(au){const st=au.find(x=>!x.a);if(qv(st)>=qv(b)-1e-6&&(!b.a||!b.a.t.area||qv(st)>0))b=st}   // auto: 幽紋刀の画面と同じ(evalAuto)
      ms+=process.cpuUsage().user-c0;
      if(!b.a){adj+=GAME.stopProb(G,s)-val(B,s);break}
      adj+=expNext(B,s,b.a,re)-val(B,s);GAME.play(G,s,b.a,I,r);if(HS&&rc()<GAME.HS_STEP&&!s.hs&&!s.hsd)s.hs=ch=1}
    const jj=GAME.judge(G,s,I);out[n]=[jj.great?1:0,adj,ms/1000,jj.great||(!jj.over&&jj.reached)?0:1]});process.send(out)}process.disconnect()}
else{const res=[];let live=NW;const t0=Date.now();for(let w=0;w<NW;w++){const c=fork(__filename,process.argv.slice(2),{env:{...process.env,W:w}});c.on('message',m=>res.push(m));c.on('exit',()=>{if(--live)return;
  const st=a=>{const m=a.reduce((x,y)=>x+y,0)/a.length;return [m,Math.sqrt(a.reduce((x,y)=>x+(y-m)**2,0)/(a.length-1)/a.length)]};
  const f=x=>(100*x).toFixed(2);console.log(res.length+'局 種'+SEED,((Date.now()-t0)/1000).toFixed(0)+'秒');
  for(const n of names){const a=st(res.map(r=>r[n][0])),b=st(res.map(r=>r[n][1])),d=st(res.map(r=>r[n][1]-r[names[0]][1])),dr=st(res.map(r=>r[n][0]-r[names[0]][0]));
   console.log(n.padEnd(8),'生',f(a[0]),'±'+f(a[1]),'| 運を引く',f(b[0]),'±'+f(b[1]),'| 差',f(d[0]),'±'+f(d[1]),'z',(d[0]/(d[1]||1)).toFixed(1),'(生の差',f(dr[0]),'±'+f(dr[1])+')',(st(res.map(r=>r[n][2]))[0]/1000).toFixed(2)+'秒/局 失敗(生)',f(st(res.map(r=>r[n][3]))[0]))}})}}
}
