// 隠れ層を2倍に広げる(各ニューロンを2つに写し、出口を半分に。答えはほぼ同じ)。node train/widen.js <重み> <出力>
const fs=require('fs');const j=JSON.parse(fs.readFileSync(process.argv[2]));let a=7;const r=()=>{a=a*16807%2147483647;return a/2147483647-0.5};
const L=j.L,sizes=[j.sizes[0],j.sizes[1]*2,j.sizes[2]*2,1],out=[];
for(let l=0;l<3;l++){const {n,m,W,b}=L[l],fi=l?2:1,fo=l<2?2:1,N=n*fi,M=m*fo,W2=new Array(N*M),b2=new Array(M);
 for(let y=0;y<M;y++){b2[y]=b[y%m];for(let x=0;x<N;x++){const w=W[(y%m)*n+x%n]/fi;W2[y*N+x]=w*(1+0.2*r())}}
 out.push({n:N,m:M,W:W2,b:b2});}
fs.writeFileSync(process.argv[3],JSON.stringify({sizes,L:out}));
