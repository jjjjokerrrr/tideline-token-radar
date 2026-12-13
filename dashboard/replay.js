(G=>{
"use strict";
const SOLVES=20,HUBER=Math.log(3),SEED=20261114,REPS=120;
const EXCL=new Set(["Bridge","Canonical Bridge","Cross Chain Bridge","Liquid Staking","Liquid Restaking","Restaked BTC","CEX"]);
const log=Math.log,exp=Math.exp,abs=Math.abs;
const median=v=>{if(!v.length)return NaN;const a=v.slice().sort((p,q)=>p - q),m=a.length>>1;return a.length % 2?a[m]:(a[m - 1]+a[m])/2;};
const age=(p,at)=>{
if(!p.listed_at)return null;
const d=(Date.parse(at+"T00:00:00Z")- Date.parse(p.listed_at+"T00:00:00Z"))/864e5;
return d>=0&&d===d?d:null;
};
const Gf=c=>(c==null||c!==c?1:Math.sqrt(1+Math.max(-50,Math.min(50,c))/100));
const Mf=d=>(d==null||d!==d||d<0?1:Math.max(.8,Math.min(1.2,Math.pow((180+d)/545,.2))));
const size=tvl=>log(tvl / 1e8)- .5 * log(1 + tvl / 5e7);
function library(snap){
const seenG=new Set(),seenS=new Set(),out=[];
snap.protocols.filter(p=>(p.gecko_id!=null||p.symbol!=null)&&p.mcap_usd>0&&p.tvl_usd>0)
.slice().sort((a,b)=>b.tvl_usd - a.tvl_usd||(a.slug<b.slug?-1:1))
.forEach(p=>{
if(p.gecko_id!=null){if(seenG.has(p.gecko_id))return;seenG.add(p.gecko_id);}
if(p.symbol!=null){if(seenS.has(p.symbol))return;seenS.add(p.symbol);}
out.push(p);
});
return out.sort((a,b)=>(a.slug<b.slug?-1:a.slug>b.slug?1:0));
}
const population=lib=>lib.filter(p=>!EXCL.has(p.category||"")).map(p=>({
slug:p.slug,name:p.name,category:p.category??"*",chains:new Set(p.chains).size,first:p.chains[0]||"",
tvl:p.tvl_usd,mcap:p.mcap_usd,change:p.change_7d,age:null,
}));
const sizeT=tvl=>log(tvl/1e8);
const moments=(rows,sizeFn)=>{
if(!sizeFn)sizeFn=size;
const xs=rows.map(r=>sizeFn(r.tvl)),cs=rows.map(r=>log(1+r.chains));
const mean=v=>v.reduce((a,q)=>a+q,0)/v.length;
const sd=(v,m)=>Math.sqrt(v.reduce((a,q)=>a+(q - m)**2,0)/v.length)||1;
const ms=mean(xs),mc=mean(cs);
return{sizeMean:ms,sizeSd:sd(xs,ms),chainsMean:mc,chainsSd:sd(cs,mc)};
};
function solve(A,b){
const n=b.length;
for(let i=0;i<n;i++){
let p=i;
for(let j=i+1;j<n;j++)if(abs(A[j][i])>abs(A[p][i]))p=j;
[A[i],A[p]]=[A[p],A[i]];[b[i],b[p]]=[b[p],b[i]];
const d=A[i][i]||1e-12;
for(let j=i+1;j<n;j++){
const f=A[j][i]/d;
if(!f)continue;
for(let k=i;k<n;k++)A[j][k]-=f*A[i][k];
b[j]-=f*b[i];
}
}
const x=new Array(n).fill(0);
for(let i=n - 1;i>=0;i--){
let s=b[i];
for(let j=i+1;j<n;j++)s -=A[i][j]*x[j];
x[i]=s/(A[i][i]||1e-12);
}
return x;
}
function fit(rows,mode){
if(!mode)mode="full";
const pure=mode==="tvl",prior=mode==="prior";
const offG=pure||mode==="noG"||mode==="bare",offM=pure||mode==="noM"||mode==="bare";
const cats=pure?[]:[...new Set(rows.map(r=>r.category))].sort();
const seen={};
if(!pure&&!prior)for(const r of rows)if(r.first){(seen[r.first]??=new Set()).add(r.slug);}
const firsts=pure?[]:Object.keys(seen).filter(k=>seen[k].size>=2).sort();
const m=moments(rows,pure?sizeT:null),n=rows.length,p=pure?2:3+cats.length+firsts.length;
const pen=pure?[0,3]:[0,3,3].concat(cats.map(()=>10),firsts.map(()=>10));
let beta=new Array(p).fill(1);
const x=rows.map(r=>{
const base=pure?[1,(sizeT(r.tvl)- m.sizeMean)/m.sizeSd]:[1,(size(r.tvl)- m.sizeMean)/m.sizeSd,(log(1+r.chains)- m.chainsMean)/m.chainsSd];
return base.concat(cats.map(c=>(c===r.category?1:0)),firsts.map(c=>(c===r.first?1:0)));
});
const y=rows.map(r=>log(r.mcap/1e7)- log(offG?1:Gf(r.change))- log(offM?1:Mf(r.age)));
for(let it=0;it<SOLVES;it++){
const w=new Array(n).fill(1);
if(it>0)for(let i=0;i<n;i++){
const r=y[i]- x[i].reduce((a,q,j)=>a+q*beta[j],0);
w[i]=abs(r)<=HUBER?1:HUBER/abs(r);
}
const A=Array.from({length:p},()=>new Array(p).fill(0)),rhs=new Array(p).fill(0);
for(let i=0;i<n;i++)for(let a=0;a<p;a++){
if(x[i][a]===0)continue;
rhs[a]+=w[i]*x[i][a]*y[i];
for(let b=0;b<p;b++)A[a][b]+=w[i]*x[i][a]*x[i][b];
}
for(let a=0;a<p;a++)A[a][a]+=pen[a];
beta=solve(A,rhs);
}
const byCategory={},byFirst={};
cats.forEach((c,i)=>{byCategory[c]=beta[3+i];});
firsts.forEach((c,i)=>{byFirst[c]=beta[3+cats.length+i];});
return{beta,cats,byCategory,byFirst,firsts,sizeMean:m.sizeMean,sizeSd:m.sizeSd,chainsMean:m.chainsMean,chainsSd:m.chainsSd,mode,pure,offG,offM};
}
function valueOf(f,s){
const chains=typeof s.chains==="number"?s.chains:new Set(s.chains).size;
const zs=((f.pure?sizeT(s.tvl):size(s.tvl))- f.sizeMean)/f.sizeSd,zc=(log(1+chains)- f.chainsMean)/f.chainsSd;
const cat=s.category??null;
const cc=cat!=null&&f.byCategory[cat]!=null?f.byCategory[cat]:0;
const first=typeof s.chains==="number"?s.first??null:(s.chains[0]??s.first??null);
const fc=first!=null&&f.byFirst&&f.byFirst[first]!=null?f.byFirst[first]:0;
const baseLog=f.pure?f.beta[0]+f.beta[1]*zs:f.beta[0]+f.beta[1]*zs+f.beta[2]*zc+cc+fc;
const g=f.offG?1:Gf(s.change),m=f.offM?1:Mf(s.age);
const value=Math.round(1e7*exp(baseLog)*g*m);
return{value,base:Math.round(1e7*exp(baseLog)),g,m,fc,sc:cc};
}
const symbolRule=(lib,all)=>({kept:lib.filter(p=>p.symbol==null||!all.some(q=>q.symbol===p.symbol&&q.tvl_usd>p.tvl_usd))});
const lcg=seed=>{let s=seed>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};};
function ranked(f,subjects){
return subjects.map((s,i)=>({i,v:valueOf(f,s).value,z:s.slug})).sort((p,q)=>q.v - p.v||(p.z<q.z?-1:1));
}
const q=(a,t)=>[...a].sort((a,b)=>a-b)[Math.round(t*(a.length-1))];
function resample(rows,subjects){
const rand=lcg(SEED),fits=[],ranks=subjects.map(()=>[]);
for(let b=0;b<REPS;b++){
const f=fit(rows.map(()=>rows[Math.floor(rand()*rows.length)]));
fits.push(f);
ranked(f,subjects).forEach(({i},j)=>ranks[i].push(j+1));
}
return{fits,bands:subjects.map((s,i)=>({slug:s.slug,p10:q(ranks[i],.1),p90:q(ranks[i],.9),median:q(ranks[i],.5),top10:ranks[i].filter(x=>x<=10).length}))};
}
function audit(train,subjects,own){
const best=new Map(),seen=subjects.map(()=>[]),omit={};
for(const drop of train){
const f=fit(train.filter(r=>r.slug!==drop.slug)),one={};
omit[drop.slug]=one;
const factor=drop.mcap/valueOf(f,drop).value;
ranked(f,subjects).forEach(({i,v,z},j)=>{
one[z]={value:v,rank:j+1};
seen[i].push(v*factor);
const d=abs(log(Math.max(1,v)/Math.max(1,own.get(z))));
if(d>(best.get(z)?.d??-1))best.set(z,{slug:drop.slug,value:v,rank:j+1,d});
});
}
best.forEach((v,z)=>{const i=subjects.findIndex(s=>s.slug===z);v.lo=Math.round(q(seen[i],.25));v.hi=Math.round(q(seen[i],.75));});
return {best,omit};
}
const basisOf=r=>r.scenario?.guard?"identity":r.scenario?.trial?.basis??"unit";
const subject=(r,t=r.raw.tvl_usd)=>({slug:r.slug,category:r.category,chains:r.chains,first:(r.chains||[])[0]||"",tvl:t,age:r.age.status==="known"?r.age.days:null,change:r.raw.change_7d});
function runner(base,fits){
return opts=>{
const o=Object.assign({pool:1,eligible:25,capital:1500,hour:60,apr:5,fee:10,notional:false,tvl:{}},opts||{});
const out=base.map(r=>{
const t=o.tvl&&o.tvl[r.slug]!=null?Number(o.tvl[r.slug]):r.raw.tvl_usd;
return {...r,t,...valueOf(fits.main,subject(r,t))};
});
out.sort((a,b)=>b.value - a.value||(a.slug<b.slug?-1:1));
out.forEach((r,i)=>{r.pos=i+1;});
out.forEach(r=>{
const minutes=(r.farm_steps||[]).reduce((a,x)=>a+x.minutes,0);
const hours=minutes/60;
const cost=Math.round((minutes * o.hour / 60 + o.capital * 30 * o.apr / 36500 + o.fee)* 100)/ 100;
const basis=basisOf(r);
const blocked=basis==="identity"?"Verify ID":basis==="unit"?"No unit":basis==="proxy"&&!o.notional?"Proxy off":"";
const share=o.capital /(o.capital + r.t * o.eligible / 100);
const tag=basis==="identity"?"Verify ID":basis==="unit"?"No unit":"Proxy off";
if(blocked){
r.bill={cost,hours,share:null,gross:null,net:null,need:null,cover:null,netHour:null,baseNet:null,stress:null,noReward:null,tag,blocked};
return;
}
const gross=r.value*o.pool/100*share,net=gross - cost;
const need=100*cost/(r.value*share);
const baseNet=r.value*.01*share - cost,stress=gross/2 - cost;
let cover=0;
for(const f of fits.all)if(valueOf(f,subject(r,r.t)).value*o.pool/100*share>=cost)cover++;
const verdict=net<0?"Short":stress<0?"Fragile":"Holds";
r.bill={cost,hours,share,gross,net,need,cover,netHour:net/hours,baseNet,stress,noReward:-cost,tag:verdict,blocked:""};
});
return out;};
}
const absLog=(pred,actual)=>abs(log(pred/actual));
const q80=xs=>{const a=xs.slice().sort((p,z)=>p - z);return a[Math.min(a.length - 1,Math.ceil(.8*(a.length - 1)))];};
const score=(rows,k)=>{
const errs=rows.map(r=>absLog(r[k],r.actual));
let hits=0,pairs=0;
const byFold=new Map();
rows.forEach(r=>byFold.set(r.fold,(byFold.get(r.fold)||[]).concat([r])));
for(const g of byFold.values())for(let i=0;i<g.length;i++)for(let j=i+1;j<g.length;j++){
if(g[i].actual===g[j].actual)continue;
pairs++;
if((g[i][k]- g[j][k])*(g[i].actual - g[j].actual)>0)hits++;
}
return{median:exp(median(errs)),p80:exp(q80(errs)),within3x:errs.filter(e=>e<=HUBER).length,hits,pairs,n:errs.length};
};
function contrast(D,errs,pop,train,snap){
const modes=["full","prior","tvl","noG","noM","bare"];
const node=D.refit?.contrast??{},blocks=node.dated?.blocks??[];
const listed=new Map(snap.protocols.map(q=>[q.slug,q.listed_at]));
const dateOf=r=>listed.get(r.slug)??null;
const fam=slug=>slug.toLowerCase().replace(/[- ]v?[0-9]+(\.[0-9]+)*$/,"");
const group=fn=>[...new Set(pop.map(fn))].filter(v=>v!=null&&v!=="").sort();
const runFolds=folds=>{
const rows=[];
folds.forEach(([held,tr],fold)=>{
const fits=Object.fromEntries(modes.map(k=>[k,fit(tr,k)]));
for(const h of held){const r={slug:h.slug,fold,category:h.category,actual:h.mcap,nTrain:tr.length};for(const k of modes)r[k]=valueOf(fits[k],h).value;rows.push(r);}
});
const out={rows};
for(const k of modes)out[k]=score(rows,k);
return out;
};
const by=fn=>group(fn).map(v=>[pop.filter(r=>fn(r)===v),train.filter(r=>fn(r)!==v)]);
const category=runFolds(by(r=>r.category));
const first=runFolds(by(r=>r.first));
// The bucket numbers come from the exported SHA-256 splits. The page checks the groups and refits itself.
const raw=node.family?.rows??[],foldOf=new Map(raw.map(n=>[n.slug,n.fold])),bucket=r=>foldOf.get(r.slug);
const fams=new Map(pop.map(r=>[fam(r.slug),bucket(r)]));
if(raw.length!==pop.length||foldOf.size!==pop.length||group(bucket).join()!=="0,1,2,3,4"||pop.some(r=>!Number.isInteger(bucket(r))))push(errs,"family folds");
for(const [k,v] of fams)if(pop.some(r=>fam(r.slug)===k&&bucket(r)!==v))push(errs,"family split "+k);
const family=runFolds(by(bucket));
if(!blocks.length)push(errs,"no dated blocks");
const dated=runFolds(blocks.map(bl=>{
const held=pop.filter(r=>{const d=dateOf(r);return d!=null&&d>=bl.start&&(bl.end==null||d<bl.end);});
const fams=new Set(held.map(r=>fam(r.slug)));
const early=pop.filter(r=>{const d=dateOf(r);return d!=null&&d<bl.start&&!fams.has(fam(r.slug));});
const pool=snap.protocols.filter(q=>q.listed_at!=null&&q.listed_at<bl.start);
const keep=new Set(symbolRule(pool,pool).kept.map(q=>q.slug));
return [held,early.filter(r=>keep.has(r.slug))];
}));
for(const [key,mine] of[["family",family],["dated",dated]]){
const ref=node[key]?.rows??[],ix=new Map(mine.rows.map(r=>[r.slug,r]));
for(const n of ref){const r=ix.get(n.slug);
if(!r)push(errs,key+" row "+n.slug+" missing");
else if(r.actual!==n.actual||r.fold!==n.fold||r.full!==n.v10||r.prior!==n.v9)push(errs,key+" "+n.slug);}
if(ref.length!==mine.rows.length)push(errs,key+" rows "+mine.rows.length+" vs "+ref.length);
}
return{category,family,dated,first};
}
function push(errs,m){if(errs.length<12)errs.push(m);}
function replayRadar(D){
const errs=[],{snapshot:snap,refit:meta={},rows}=D;
if(!snap||!Array.isArray(snap.protocols))return{ok:false,errors:["no snapshot"]};
const at=snap.as_of||D.as_of||"";
const lib=library(snap),pop=population(lib);
pop.forEach(r=>{r.age=age(snap.protocols.find(p=>p.slug===r.slug),at);});
const kept=new Set(symbolRule(lib,snap.protocols).kept.map(p=>p.slug));
const train=pop.filter(r=>kept.has(r.slug));
if(meta.test_rows!=null&&pop.length!==meta.test_rows)push(errs,"test population "+pop.length+" vs "+meta.test_rows);
if(meta.training_rows!=null&&train.length!==meta.training_rows)push(errs,"training rows "+train.length+" vs "+meta.training_rows);
const subjects=rows.map(r=>subject(r));
const main=fit(train),order=ranked(main,subjects),own=new Map(order.map(({z,v})=>[z,v]));
const pri=new Map(ranked(fit(train,"prior"),subjects).map(({z,v},j)=>[z,{prior:v,prev:j+1}]));
const boot=resample(train,subjects),{best:impact,omit}=audit(train,subjects,own),by={};
const lastChain=new Map(snap.protocols.map((p)=>[p.slug,(p.chains||[]).at(-1)||""]));
const revTrain=train.map((r)=>({...r,first:lastChain.get(r.slug)||""}));
const revSubjects=subjects.map((s)=>({...s,chains:(s.chains||[]).slice().reverse()}));
const rev=new Map(ranked(fit(revTrain),revSubjects).map(({z,v},j)=>[z,{revValue:v,revRank:j+1}]));
order.forEach(({z,v,i},j)=>{
const s=subjects[i],bands=boot.bands[i],im=impact.get(z)??{},p=pri.get(z)??{},pool=[];
let near=null,gap=null;
for(const q of train)if(q.category===s.category){
pool.push(q);
const d=Math.max(q.tvl/s.tvl,s.tvl/q.tvl);
if(gap==null||d<gap){gap=d;near=q.slug;}
}
const ranks=Object.values(omit).map(o=>o[z].rank);
const rv=rev.get(z);
by[z]={rank:j+1,value:v,...p,...rv,minRank:Math.min(...ranks),maxRank:Math.max(...ranks),holds:ranks.filter((k)=>k<=10).length,p10:bands.p10,p90:bands.p90,median:bands.median,top10:bands.top10,impact:{slug:im.slug,value:im.value,rank:im.rank},lo:im.lo,hi:im.hi,peers:pool.length,near,gap};
});
for(const r of rows){
const mine=by[r.slug];
if(!mine){push(errs,"missing row "+r.slug);continue;}
const rb=r.refit?.rank_band??{};
if(mine.value!==r.implied_value_usd||mine.rank!==r.rank||rb.p10!==mine.p10||rb.p90!==mine.p90||rb.median!==mine.median||rb.top10!==mine.top10||rb.reps!==REPS)push(errs,"rank/value/band "+r.slug);
}
const tests=contrast(D,errs,pop,train,snap);
return{ok:!errs.length,errors:errs,train,by,omit,run:runner(rows,{main,all:boot.fits}),tests,reps:REPS,seed:SEED};
}
const money=n=>(Number(n)||0).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
const fill=(text,map)=>String(text||"").replace(/\{(TVL|RANK|CAP|COST|FLOOR|HALF|PART)\}/g,(m,k)=>map[k]==null?m:map[k]);
G.paperSteps=(r,opts)=>{
const o=Object.assign({fee:10,capital:1500},opts||{});
const steps=r.farm_steps||[],t=r.t,sum=steps.reduce((a,x)=>a+(x.paper_ops||0),0);
let run=0;
const usd=n=>"$"+Math.round(n).toLocaleString("en-US");
const map={TVL:usd(t),RANK:String(r.pos||""),CAP:"$"+money(o.capital),COST:"$"+money((r.bill&&r.bill.cost)||0),FLOOR:usd(t*.9),HALF:"$"+money(o.capital/2),PART:"$"+money(o.capital/4)};
const cents=Math.round(o.fee*100);
let given=0,done=0;
return steps.map(x=>{
const ops=x.paper_ops||0;run+=ops;done++;
const upto=done===steps.length?cents:Math.round(cents *(sum?run / sum:1)),fee=(upto - given)/ 100;given=upto;
return{fee,brief:fill(x.live||x.brief,map),stop:fill(x.stopLive||x.stopBrief,map)};
});
};
G.replayRadar=replayRadar;
})(typeof window!=="undefined"?window:globalThis);
