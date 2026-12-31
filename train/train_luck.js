// 運を引いた点数で学ぶ。node train/train_luck.js <始めの重み> <出力の名前> <回数> <1回の局数> <種>
// 環境変数: DEP(打ち手 1=1手読み 2=アプリと同じ2手読み)、LR(既定 3e-4)、NW(並べる数)、LAM(λ。既定1)、KEEP(残す回数)、RAW=1(対照: 運を引かず、最後の結果をそのまま教える)、
// ITEM・PEN(luck.js と同じ。既定 lamp・1)、HS=1(必殺も学ぶ。ver 4 の重み。1手ごとに本当の確率 GAME.HS_STEP でたまる。たまった局面を多めに見せるため、打ち始めは2割)、OVERS(途中の局面でゾーンを超えたマスを混ぜる割合。戻りの地金用)、DEP=auto(幽紋刀の evalAuto で打つ)、
// MIN(分。この時間で区切って止める。同じ命令でもう一度呼ぶと続きから)
const fs=require('fs'),{fork}=require('child_process');const {G,load,GAME,V,seeded,val,expNext}=require('./luck.js');
const [INIT,OUT,IT=10,NG=400,SEED=1]=process.argv.slice(2).map((x,i)=>i<2?x:+x);
const DEP=process.env.DEP==='auto'?'auto':+(process.env.DEP||1),PEN=+(process.env.PEN??1),HS=process.env.HS==='1',OVERS=+(process.env.OVERS||0),MIN=+(process.env.MIN||1e9),LAM=+(process.env.LAM||1),RAW=process.env.RAW==='1',MUT=0.5;
function sampleState(r){ // 途中の局面(終盤〜序盤)。train.js と同じ考え
  const s=GAME.newState(G);s.first=false;const u=r();
  for(const i of G.active){const z=G.cells[i],x=r();
    if(x<0.15+0.5*u)s.v[i]=z[0]+Math.floor(r()*(z[1]-z[0]+1));else if(x<0.25+0.6*u)s.v[i]=Math.max(0,z[0]-1-Math.floor(r()*45));else s.v[i]=Math.floor(z[0]*(r()*(0.3+0.7*u)));
    if(r()<0.25){const I=z[0]+Math.floor(r()*(z[1]-z[0]+1)),b=Math.max(0,s.v[i]-Math.floor(r()*30)),rs=[12,13,14,15,16,17,18].map(n=>Math.ceil(n*(0.6+r()*0.5))),rr=rs[Math.floor(r()*7)],w=I>b?Math.min(b+2*rr,I):b;if(w<=z[1]&&w>=0){s.v[i]=w;s.bel[i]=GAME.critPosterior(z,b,w,s.bel[i],rs)}}}
  if(OVERS)for(const i of G.active)if(r()<OVERS)s.v[i]=G.cells[i][1]+1+Math.floor(r()*25);
  if(HS){const h=r();s.hs=h<0.25?1:h<0.4?2:0}
  s.temp=50*(1+Math.floor(r()*(u<0.3?44:30)));s.F=Math.floor(G.focus*Math.min(1,Math.max(0,(1-u)*1.1+(r()-0.5)*0.5)));return s}
function game(net,r,buf,X,Y){
  const start=r()<0.3?sampleState(r):GAME.newState(G),s=start;
  const I=G.cells.map((z,i)=>{if(!z)return null;let u=r();const b=s.bel[i];for(let k=0;k<b.length;k++){u-=b[k];if(u<=0)return z[0]+k}return z[1]});
  const o={K:32,KR:4,late:{KR2:4},N2:4,K2:16,lhs:1,overPen:PEN,rnd:r,buf};if(HS&&s.first&&r()<0.2)s.hs=1;let m0=-1,m1=-1;if(r()<MUT){m0=Math.floor(r()*22);m1=m0+1+Math.floor(r()*3)}
  const T=[];
  for(let k=0;k<80&&!s.dead;k++){
    const lt=DEP==='auto'&&s.F<G.def.late,qs=DEP==='auto'?V.evalAuto(net,G,s,o):DEP===2?V.evalActs2(net,G,s,o):V.evalActs(net,G,s,o),key=DEP===2||lt?'q2':'q';let b=qs[0];for(const x of qs)if(x[key]>b[key])b=x;
    let p=b;if(k>=m0&&k<m1){const c=qs.filter(x=>x.a&&x!==b&&x.q>=b.q*0.3);if(c.length)p=c[Math.floor(r()*c.length)]}
    const f=V.features(G,s,null,net.ver),v=val(net,s),q=b.a?expNext(net,s,b.a,r):GAME.stopProb(G,s);
    T.push({f,v,q,g:p===b,stop:!p.a});if(!p.a)break;GAME.play(G,s,p.a,I,r);if(HS&&!s.hs&&!s.hsd&&r()<GAME.HS_STEP)s.hs=1}
  // y_t = q_t + λ (y_{t+1} − V(s_{t+1}))。わざと外れた所では尾を切る
  let y=s.dead?0:GAME.stopProb(G,s),vn=y;
  for(let t=T.length-1;t>=0;t--){const x=T[t];
    y=RAW?(x.g||x.stop?y:x.q):x.stop?x.q:x.g?x.q+LAM*(y-vn):x.q;vn=x.v;X.push(x.f);Y.push(Math.max(-0.3,Math.min(1.3,y)))}}
if(process.send){try{require('os').setPriority(19)}catch(e){}process.on('message',m=>{const net=load(m.w),r=seeded(m.seed),buf=new Float32Array(200),X=[],Y=[];for(let g=0;g<m.n;g++)game(net,r,buf,X,Y);
  const D=X[0].length,A=new Float32Array(X.length*(D+1));X.forEach((f,i)=>{A.set(f,i*(D+1));A[i*(D+1)+D]=Y[i]});fs.writeFileSync(m.out,Buffer.from(A.buffer));process.send({ok:1})})}
else (async()=>{
  const NW=+(process.env.NW||4),LR=+(process.env.LR||3e-4),KEEP=+(process.env.KEEP||5);fs.mkdirSync(__dirname+'/tmp2',{recursive:true});
  const kids=Array.from({length:NW},()=>fork(__filename,process.argv.slice(2)));const net=load(INIT),L=net.L,D=net.sizes[0];
  const ad=L.map(l=>({mW:new Float32Array(l.W.length),vW:new Float32Array(l.W.length),mb:new Float32Array(l.m),vb:new Float32Array(l.m)}));let T=0,rnd=seeded(SEED*77);
  const cur=`${__dirname}/tmp2/${OUT}_cur.json`,save=(LL,f)=>fs.writeFileSync(f,JSON.stringify({sizes:net.sizes,L:LL.map(l=>({n:l.n,m:l.m,W:Array.from(l.W),b:Array.from(l.b)}))}));save(L,cur);const stF=`${__dirname}/tmp2/${OUT}_state.json`;let it0=1;const END=Date.now()+MIN*60e3;
  const avg=L.map(l=>({n:l.n,m:l.m,W:new Float64Array(l.W.length),b:new Float64Array(l.m)}));let an=0;const bufs=[],names=[];
  const [l1,l2,l3]=L,H=l1.m;const h1=new Float32Array(H),h2=new Float32Array(H),d1=new Float32Array(H),d2=new Float32Array(H);
  const g=L.map(l=>({W:new Float32Array(l.W.length),b:new Float32Array(l.m)}));
  // 続きから
  if(fs.existsSync(stF)){const j=JSON.parse(fs.readFileSync(stF));it0=j.it+1;T=j.T;an=j.an;const get=(n,C)=>{const b=fs.readFileSync(`${__dirname}/tmp2/${OUT}_${n}.st`);return new C(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))};
    L.forEach((l,i)=>{l.W.set(get('W'+i,Float32Array));l.b.set(get('b'+i,Float32Array));for(const k of ['mW','vW','mb','vb'])ad[i][k].set(get(k+i,Float32Array));avg[i].W.set(get('aW'+i,Float64Array));avg[i].b.set(get('ab'+i,Float64Array))});
    for(const n of j.bufs)bufs.push(n.map(f=>{const b=fs.readFileSync(f);return new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))})),names.push(n);net._wz=undefined;rnd=seeded(SEED*77+it0);save(L,cur)}
  const put=()=>{const w=(n,a)=>fs.writeFileSync(`${__dirname}/tmp2/${OUT}_${n}.st`,Buffer.from(a.buffer,a.byteOffset,a.byteLength));L.forEach((l,i)=>{w('W'+i,l.W);w('b'+i,l.b);for(const k of ['mW','vW','mb','vb'])w(k+i,ad[i][k]);w('aW'+i,avg[i].W);w('ab'+i,avg[i].b)})};
  let tick=0;for(let it=it0;it<=IT;it++){const t0=Date.now();if(t0+tick*1.15>END)break;
    await Promise.all(kids.map((c,k)=>new Promise(res=>{c.once('message',res);c.send({w:cur,n:Math.ceil(NG/NW),seed:SEED*1e6+it*1000+k,out:`${__dirname}/tmp2/${OUT}_${it%(KEEP+1)}_${k}.bin`})})));
    const tg=Date.now();const parts=kids.map((_,k)=>{const b=fs.readFileSync(`${__dirname}/tmp2/${OUT}_${it%(KEEP+1)}_${k}.bin`);return new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))});bufs.push(parts);names.push(kids.map((_,k)=>`${__dirname}/tmp2/${OUT}_${it%(KEEP+1)}_${k}.bin`));if(bufs.length>KEEP){bufs.shift();names.shift()}
    const all=bufs.flat(),idx=[];all.forEach((A,a)=>{for(let i=0;i<A.length/(D+1);i++)idx.push([A,i*(D+1)])});
    let mse=0,n=0;const lr=LR*(it<=IT*0.6?1:Math.max(0.1,1-(it-IT*0.6)/(IT*0.4)*0.9));
    for(let ep=0;ep<2;ep++){for(let i=idx.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]}
      for(let b0=0;b0+256<=idx.length;b0+=256){for(const x of g){x.W.fill(0);x.b.fill(0)}
        for(let q=0;q<256;q++){const [A,o]=idx[b0+q];
          for(let j=0;j<H;j++){let z=l1.b[j];const w=j*D;for(let k=0;k<D;k++)z+=l1.W[w+k]*A[o+k];h1[j]=Math.tanh(z)}
          let z3=l3.b[0];for(let j=0;j<H;j++){let z=l2.b[j];const w=j*H;for(let k=0;k<H;k++)z+=l2.W[w+k]*h1[k];h2[j]=Math.tanh(z);z3+=l3.W[j]*h2[j]}
          const p=V.sigmoid(z3),e=p-A[o+D];mse+=e*e;n++;
          g[2].b[0]+=e;d1.fill(0);for(let j=0;j<H;j++){g[2].W[j]+=e*h2[j];const d=e*l3.W[j]*(1-h2[j]*h2[j]);g[1].b[j]+=d;const w=j*H;for(let k=0;k<H;k++){g[1].W[w+k]+=d*h1[k];d1[k]+=d*l2.W[w+k]}}
          for(let j=0;j<H;j++){const d=d1[j]*(1-h1[j]*h1[j]);g[0].b[j]+=d;const w=j*D;for(let k=0;k<D;k++)g[0].W[w+k]+=d*A[o+k]}}
        T++;const c1=1-0.9**T,c2=1-0.999**T;
        L.forEach((l,i)=>{const a=ad[i];const up=(P,G_,M,Q)=>{for(let k=0;k<P.length;k++){const x=G_[k]/256;M[k]=0.9*M[k]+0.1*x;Q[k]=0.999*Q[k]+0.001*x*x;P[k]-=lr*(M[k]/c1)/(Math.sqrt(Q[k]/c2)+1e-8)}};up(l.W,g[i].W,a.mW,a.vW);up(l.b,g[i].b,a.mb,a.vb)})}}
    net._wz=undefined;save(L,cur);if(it>IT*0.5){an++;L.forEach((l,i)=>{l.W.forEach((x,k)=>avg[i].W[k]+=x);l.b.forEach((x,k)=>avg[i].b[k]+=x)});save(avg.map(l=>({n:l.n,m:l.m,W:l.W.map(x=>x/an),b:l.b.map(x=>x/an)})),`${__dirname}/w2_${OUT}.json`)}
    put();fs.writeFileSync(stF,JSON.stringify({it,T,an,bufs:names}));tick=Date.now()-t0;
    console.log(`it ${it} 局面 ${idx.length} ずれ(rmse) ${Math.sqrt(mse/n).toFixed(4)} 打つ ${((tg-t0)/1000).toFixed(0)}s 学ぶ ${((Date.now()-tg)/1000).toFixed(0)}s`)}
  kids.forEach(c=>c.disconnect())})();
