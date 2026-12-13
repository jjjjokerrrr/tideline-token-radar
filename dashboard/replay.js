(G=>{
"use strict";
const SOLVES=20,HUBER=Math.log(3),SEED=20261114,REPS=120;
const EXCL=new Set(["Bridge","Canonical Bridge","Cross Chain Bridge","Liquid Staking","Liquid Restaking","Restaked BTC","CEX"]);
const BAL=new Set(["vault balances","supplied balance","staked balance","venue balance","reserve value","shielded balance"]);
const log=Math.log,exp=Math.exp,abs=Math.abs;
const median=(v)=>{ if(!v.length)return NaN;const a=v.slice().sort((p,q)=>p - q),m=a.length >> 1;return a.length % 2?a[m]:(a[m - 1]+ a[m])/ 2;};
const age=(p,at)=>{
if(!p.listed_at)return null;
const d=(Date.parse(at +"T00:00:00Z")- Date.parse(p.listed_at +"T00:00:00Z"))/ 864e5;
return d>=0 && d===d?d:null;
};
const Gf=(c)=>(c==null || c!==c?1:Math.sqrt(1 + Math.max(-50,Math.min(50,c))/ 100));
const Mf=(d)=>(d==null || d!==d || d < 0?1:Math.max(.8,Math.min(1.2,Math.pow((180 + d)/ 545,.2))));
const size=(tvl)=>log(tvl / 1e8)- .5 * log(1 + tvl / 5e7);
function library(snap){
const seenG=new Set(),seenS=new Set(),out=[];
snap.protocols.filter(p=>(p.gecko_id!=null || p.symbol!=null)&& p.mcap_usd > 0 && p.tvl_usd > 0)
.slice().sort((a,b)=>b.tvl_usd - a.tvl_usd ||(a.slug < b.slug?-1:1))
.forEach(p=>{
if(p.gecko_id!=null){ if(seenG.has(p.gecko_id))return;seenG.add(p.gecko_id);}
if(p.symbol!=null){ if(seenS.has(p.symbol))return;seenS.add(p.symbol);}
out.push(p);
});
return out.sort((a,b)=>(a.slug < b.slug?-1:a.slug > b.slug?1:0));
}
const population=(lib)=>lib.filter(p=>!EXCL.has(p.category ||"")).map(p=>({
slug:p.slug,name:p.name,category:p.category??"*",chains:new Set(p.chains).size,
tvl:p.tvl_usd,mcap:p.mcap_usd,change:p.change_7d,age:null,
}));
const moments=(rows)=>{
const xs=rows.map(r=>size(r.tvl)),cs=rows.map(r=>log(1 + r.chains));
const mean=(v)=>v.reduce((a,q)=>a + q,0)/ v.length;
const sd=(v,m)=>Math.sqrt(v.reduce((a,q)=>a +(q - m)** 2,0)/ v.length)|| 1;
const ms=mean(xs),mc=mean(cs);
return { sizeMean:ms,sizeSd:sd(xs,ms),chainsMean:mc,chainsSd:sd(cs,mc)};
};
function solve(A,b){
const n=b.length;
for(let i=0;i < n;i++){
let p=i;
for(let j=i + 1;j < n;j++)if(abs(A[j][i])> abs(A[p][i]))p=j;
[A[i],A[p]]=[A[p],A[i]];[b[i],b[p]]=[b[p],b[i]];
const d=A[i][i]|| 1e-12;
for(let j=i + 1;j < n;j++){
const f=A[j][i]/ d;
if(!f)continue;
for(let k=i;k < n;k++)A[j][k]-=f * A[i][k];
b[j]-=f * b[i];
}
}
const x=new Array(n).fill(0);
for(let i=n - 1;i>=0;i--){
let s=b[i];
for(let j=i + 1;j < n;j++)s -=A[i][j]* x[j];
x[i]=s /(A[i][i]|| 1e-12);
}
return x;
}
function fit(rows){
const cats=[...new Set(rows.map(r=>r.category))].sort();
const m=moments(rows),n=rows.length,p=3 + cats.length;
const pen=[0,3,3].concat(cats.map(()=>10));
const x=rows.map(r=>[1,(size(r.tvl)- m.sizeMean)/ m.sizeSd,(log(1 + r.chains)- m.chainsMean)/ m.chainsSd]
.concat(cats.map(c=>(c===r.category?1:0))));
const y=rows.map(r=>log(r.mcap / 1e7)- log(Gf(r.change))- log(Mf(r.age)));
let beta=new Array(p).fill(1);
for(let it=0;it < SOLVES;it++){
const w=new Array(n).fill(1);
if(it > 0)for(let i=0;i < n;i++){
const r=y[i]- x[i].reduce((a,q,j)=>a + q * beta[j],0);
w[i]=abs(r)<=HUBER?1:HUBER / abs(r);
}
const A=Array.from({ length:p },()=>new Array(p).fill(0)),rhs=new Array(p).fill(0);
for(let i=0;i < n;i++)for(let a=0;a < p;a++){
rhs[a]+=w[i]* x[i][a]* y[i];
for(let b=0;b < p;b++)A[a][b]+=w[i]* x[i][a]* x[i][b];
}
for(let a=0;a < p;a++)A[a][a]+=pen[a];
beta=solve(A,rhs);
}
const byCategory={};
cats.forEach((c,i)=>{ byCategory[c]=beta[3 + i];});
return { beta,cats,byCategory,sizeMean:m.sizeMean,sizeSd:m.sizeSd,chainsMean:m.chainsMean,chainsSd:m.chainsSd };
}
function valueOf(f,s){
const chains=typeof s.chains==="number"?s.chains:new Set(s.chains).size;
const zs=(size(s.tvl)- f.sizeMean)/ f.sizeSd,zc=(log(1 + chains)- f.chainsMean)/ f.chainsSd;
const cat=s.category??null;
const cc=cat!=null && f.byCategory[cat]!=null?f.byCategory[cat]:0;
const baseLog=f.beta[0]+ f.beta[1]* zs + f.beta[2]* zc + cc;
const g=Gf(s.change),m=Mf(s.age);
const value=Math.round(1e7 * exp(baseLog)* g * m);
return { value,base:Math.round(1e7 * exp(baseLog)),g,m };
}
function symbolRule(lib,all){
const kept=[],dropped=[];
for(const p of lib){
const sym=p.symbol??null;
const rival=sym==null?null:all.find(q=>q.tvl_usd > p.tvl_usd &&(q.symbol??null)===sym);
if(rival)dropped.push({ slug:p.slug,symbol:sym,rival:rival.slug });else kept.push(p);
}
return { kept,dropped };
}
const lcg=(seed)=>{ let s=seed >>> 0;return()=>{ s=(Math.imul(s,1664525)+ 1013904223)>>> 0;return s / 4294967296;};};
function resample(rows,subjects){
const rand=lcg(SEED),fits=[],ranks=subjects.map(()=>[]),top=new Array(subjects.length).fill(0);
for(let b=0;b < REPS;b++){
const sample=[];
for(let i=0;i < rows.length;i++)sample.push(rows[Math.floor(rand()* rows.length)]);
const f=fit(sample);
fits.push(f);
const vals=subjects.map(s=>valueOf(f,s).value);
const order=subjects.map((s,i)=>({ i,v:vals[i]})).sort((p,q)=>q.v - p.v ||(subjects[p.i].slug < subjects[q.i].slug?-1:1));
order.forEach((o,r)=>{ ranks[o.i].push(r + 1);if(r < 10)top[o.i]++;});
}
const q=(xs,f)=>{ const a=xs.slice().sort((p,z)=>p - z);return a[Math.min(a.length - 1,Math.max(0,Math.round(f *(a.length - 1))))];};
return { fits,bands:subjects.map((s,i)=>({ slug:s.slug,p10:q(ranks[i],.1),p90:q(ranks[i],.9),median:q(ranks[i],.5),top10:top[i]}))};
}
function audit(train,subjects,own){
const best=new Map(subjects.map(s=>[s.slug,{ slug:null,value:own.get(s.slug),rank:0,d:-1 }]));
for(const drop of train){
const f=fit(train.filter(r=>r.slug!==drop.slug));
const vals=subjects.map(s=>valueOf(f,s).value);
const order=subjects.map((s,i)=>({ i,v:vals[i]})).sort((p,q)=>q.v - p.v ||(subjects[p.i].slug < subjects[q.i].slug?-1:1));
const rank=new Map(order.map((o,r)=>[subjects[o.i].slug,r + 1]));
subjects.forEach((s,i)=>{
const d=abs(log(Math.max(1,vals[i])/ Math.max(1,own.get(s.slug))));
const cur=best.get(s.slug);
if(d > cur.d)best.set(s.slug,{ slug:drop.slug,value:vals[i],rank:rank.get(s.slug),d });
});
}
return best;
}
const basisOf=(r)=>(r.scenario && r.scenario.guard?"identity":(r.scenario && r.scenario.trial?r.scenario.trial.basis:"unit"));
function runner(base,fits){
return(opts)=>{
const o=Object.assign({ pool:1,eligible:25,capital:1500,hour:60,apr:5,fee:10,notional:false,tvl:{} },opts || {});
const out=base.map(r=>{
const t=o.tvl && o.tvl[r.slug]!=null?Number(o.tvl[r.slug]):r.raw.tvl_usd;
const s={ category:r.category,chains:r.chains,tvl:t,age:r.age.status==="known"?r.age.days:null,change:r.raw.change_7d };
const est=valueOf(fits.main,s);
return Object.assign({},r,{ t,value:est.value,base:est.base,g:est.g,m:est.m });
});
out.sort((a,b)=>b.value - a.value ||(a.slug < b.slug?-1:1));
out.forEach((r,i)=>{ r.pos=i + 1;});
out.forEach(r=>{
const minutes=(r.farm_steps ||[]).reduce((a,x)=>a + x.minutes,0);
const cost=Math.round((minutes * o.hour / 60 + o.capital * 30 * o.apr / 36500 + o.fee)* 100)/ 100;
const basis=basisOf(r);
let blocked="";
if(basis==="identity")blocked="identity: confirm ownership before any paper trial";
else if(basis==="unit")blocked="no denominator in the recorded unit";
else if(basis==="proxy" && !o.notional)blocked="proxy: not enabled without a 1:1 TVL basis";
if(blocked){ r.bill={ cost,share:null,gross:null,net:null,need:null,cover:null,blocked };return;}
const share=o.capital /(o.capital + r.t * o.eligible / 100);
const gross=r.value * o.pool / 100 * share;
const net=gross - cost;
const need=100 * cost /(r.value * share);
let cover=0;
for(const f of fits.all){
const v=valueOf(f,{ category:r.category,chains:r.chains,tvl:r.t,age:r.age.status==="known"?r.age.days:null,change:r.raw.change_7d }).value;
if(v * o.pool / 100 * share>=cost)cover++;
}
r.bill={ cost,share,gross,net,need,cover,blocked };
});
return out;
};
}
const absLog=(pred,actual)=>abs(log(pred / actual));
const q80=(xs)=>{ const a=xs.slice().sort((p,z)=>p - z);return a[Math.min(a.length - 1,Math.ceil(.8 *(a.length - 1)))];};
const score=(rows,k)=>{
const errs=rows.map(r=>absLog(r[k],r.actual));
let hits=0,pairs=0;
const byFold=new Map();
rows.forEach(r=>byFold.set(r.fold,(byFold.get(r.fold)||[]).concat([r])));
for(const g of byFold.values())for(let i=0;i < g.length;i++)for(let j=i + 1;j < g.length;j++){
if(g[i].actual===g[j].actual)continue;
pairs++;
if((g[i][k]- g[j][k])*(g[i].actual - g[j].actual)> 0)hits++;
}
return { median:exp(median(errs)),p80:exp(q80(errs)),within3x:errs.filter(e=>e<=HUBER).length,hits,pairs,n:errs.length };
};
function contrast(D,errs){
const c=(D.refit && D.refit.contrast)|| {};
const out={};
for(const side of["family","dated"]){
const src=c[side],rows=src && Array.isArray(src.rows)?src.rows:[];
if(!rows.length){ push(errs,"contrast "+ side +" missing");continue;}
out[side]={ v7:score(rows,"v7"),v8:score(rows,"v8"),rows:rows.length };
for(const k of["v7","v8"]){
const ref=src[k];
if(!ref)continue;
if(abs(ref.median_exp - out[side][k].median)> 1e-3)push(errs,side +" "+ k +" median");
if(abs(ref.p80_exp - out[side][k].p80)> 1e-2)push(errs,side +" "+ k +" p80");
if(ref.order_hits!==out[side][k].hits || ref.pairs!==out[side][k].pairs)push(errs,side +" "+ k +" pairs");
}
}
return out;
}
function push(errs,m){ if(errs.length < 12)errs.push(m);}
function replayRadar(D){
const errs=[];
const snap=D && D.snapshot;
if(!snap || !Array.isArray(snap.protocols))return { ok:false,errors:["no snapshot"]};
const at=snap.as_of || D.as_of ||"";
const lib=library(snap);
const pop=population(lib);
pop.forEach(r=>{ r.age=age(snap.protocols.find(p=>p.slug===r.slug),at);});
const ruled=symbolRule(lib,snap.protocols);
const kept=new Set(ruled.kept.map(p=>p.slug));
const train=pop.filter(r=>kept.has(r.slug)).sort((a,b)=>(a.slug < b.slug?-1:1));
if(pop.length!==90)push(errs,"test population "+ pop.length);
if(train.length!==86)push(errs,"training rows "+ train.length);
const subjects=(D.rows ||[]).map(r=>({ slug:r.slug,category:r.category,chains:r.chains,tvl:r.raw.tvl_usd,age:r.age.status==="known"?r.age.days:null,change:r.raw.change_7d }));
const main=fit(train);
const own=new Map(subjects.map(s=>[s.slug,valueOf(main,s).value]));
const boot=resample(train,subjects);
const by={};
const bandOf=new Map(boot.bands.map(b=>[b.slug,b]));
const impact=audit(train,subjects,own);
const ranked=subjects.map(s=>({ slug:s.slug,v:own.get(s.slug)})).sort((a,b)=>b.v - a.v ||(a.slug < b.slug?-1:1));
ranked.forEach((x,i)=>{
const b=bandOf.get(x.slug),im=impact.get(x.slug);
by[x.slug]={ rank:i + 1,value:x.v,p10:b?b.p10:0,p90:b?b.p90:0,median:b?b.median:0,top10:b?b.top10:0,
impact:{ slug:im.slug,value:im.value,rank:im.rank } };
});
(D.rows ||[]).forEach(r=>{
const mine=by[r.slug];
if(!mine)return push(errs,"missing row "+ r.slug);
if(mine.value!==r.implied_value_usd || mine.rank!==r.rank)push(errs,"value/rank "+ r.slug);
const rb=r.refit && r.refit.rank_band;
if(rb &&(rb.p10!==mine.p10 || rb.p90!==mine.p90 || rb.top10!==mine.top10))push(errs,"band "+ r.slug);
});
const tests=contrast(D,errs);
const run=runner(D.rows ||[],{ main,all:boot.fits });
return { ok:!errs.length,errors:errs,train,by,run,tests,values:Object.fromEntries(subjects.map(s=>[s.slug,own.get(s.slug)])),reps:REPS,seed:SEED };
}
G.replayRadar=replayRadar;
})(typeof window!=="undefined"?window:globalThis);
