(G=>{
"use strict";
const SOLVES=20,HUBER=Math.log(3),PEN=[0,3,3,5],log=Math.log,exp=Math.exp,abs=Math.abs;
const EXCL=["Bridge","Canonical Bridge","Cross Chain Bridge","Liquid Staking","Liquid Restaking","Restaked BTC","CEX"];
const Gf=c=>(c==null||!isFinite(c)?1:Math.sqrt(1+Math.max(-50,Math.min(50,c))/100));
const Mf=d=>(d==null||!isFinite(d)||d<0?1:Math.max(.8,Math.min(1.2,Math.pow((180+d)/545,.2))));
const age=(p,at)=>{
if(!p.listed_at)return null;
const d=(Date.parse(at+"T00:00:00Z")-Date.parse(p.listed_at+"T00:00:00Z"))/864e5;
return isFinite(d)&&d>=0?d:null;
};
const median=v=>{const s=v.slice().sort((a,b)=>a-b),n=s.length;return n?(n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2):NaN;};
const bySlugMap=list=>{const m=new Map();list.forEach(p=>m.set(p.slug,p));return m;};
const family=slug=>String(slug).toLowerCase().replace(/[- ]v?[0-9]+(\.[0-9]+)*$/,"");
const med=median;
const stats=(rows,key)=>{const v=rows.map(r=>abs(log(r[key]/r.actual)));return{vn:v.length,med:exp(med(v)),mean:v.reduce((a,b)=>a+b,0)/v.length,within:v.filter(x=>x<=HUBER).length};};
const library=snap=>{
const c=snap.protocols.filter(p=>(p.gecko_id!=null||p.symbol!=null)&&p.mcap_usd>0&&p.tvl_usd>0);
c.sort((a,b)=>b.tvl_usd-a.tvl_usd||(a.slug<b.slug?-1:1));
const g=new Set(),s=new Set(),out=[];
for(const p of c){
if(p.gecko_id){if(g.has(p.gecko_id))continue;g.add(p.gecko_id);}
if(p.symbol){if(s.has(p.symbol))continue;s.add(p.symbol);}
out.push(p);
}
return out.sort((a,b)=>(a.slug<b.slug?-1:a.slug>b.slug?1:0));
};
const row=(p,at)=>({slug:p.slug,category:p.category||"*",chains:p.chains.length,tvl:p.tvl_usd,mcap:p.mcap_usd,change:p.change_7d,age:age(p,at),listed:p.listed_at||null});
const trainable=(lib,at)=>lib.filter(p=>!EXCL.includes(p.category||"")).map(p=>row(p,at));
const solve=(A,b)=>{
const n=b.length,M=A.map((r,i)=>r.concat([b[i]]));
for(let c=0;c<n;c++){
let p=c;
for(let r=c+1;r<n;r++)if(abs(M[r][c])>abs(M[p][c]))p=r;
if(abs(M[p][c])<1e-12)continue;
const t=M[c];M[c]=M[p];M[p]=t;
for(let q=0;q<n;q++){
if(q===c)continue;
const f=M[q][c]/M[c][c];
if(f)for(let k=c;k<=n;k++)M[q][k]-=f*M[c][k];
}
}
return M.map((r,i)=>(abs(r[i])<1e-12?0:r[n]/r[i]));
};
const fit=rows=>{
const cats=[],seen=new Set();
rows.forEach(r=>{if(!seen.has(r.category)){seen.add(r.category);cats.push(r.category);}});
const mean=v=>v.reduce((a,b)=>a+b,0)/v.length;
const xs=rows.map(r=>log(r.tvl/1e8)),cs=rows.map(r=>log(1+r.chains)),ms=mean(xs),mc=mean(cs);
const sd=(v,m)=>Math.sqrt(v.reduce((a,x)=>a+(x-m)*(x-m),0)/v.length)||1,ss=sd(xs,ms),sc=sd(cs,mc);
const k=cats.length,p=3+k;
const X=rows.map((r,i)=>{
const v=new Array(p).fill(0);
v[0]=1;v[1]=(xs[i]-ms)/ss;v[2]=(cs[i]-mc)/sc;v[3+cats.indexOf(r.category)]=1;
return v;
});
const y=rows.map(r=>log(r.mcap/1e7)-log(Gf(r.change))-log(Mf(r.age)));
const pen=PEN.slice(0,3).concat(cats.map(()=>PEN[3])),n=y.length;
let b=new Array(p).fill(1);
for(let it=0;it<SOLVES;it++){
const w=[];
for(let i=0;i<n;i++){
let res=y[i];
for(let j=0;it&&j<p;j++)res-=X[i][j]*b[j];
w.push(it&&abs(res)>HUBER?HUBER/abs(res):1);
}
const A=[],rhs=new Array(p).fill(0);
for(let a=0;a<p;a++)A.push(new Array(p).fill(0));
for(let i=0;i<n;i++)for(let a=0;a<p;a++){
rhs[a]+=w[i]*X[i][a]*y[i];
for(let d=0;d<p;d++)A[a][d]+=w[i]*X[i][a]*X[i][d];
}
for(let a=0;a<p;a++)A[a][a]+=pen[a];
b=solve(A,rhs);
}
const byCat={};
for(let c=0;c<k;c++)byCat[cats[c]]=b[3+c];
return{ms,mc,ss,sc,b,cats:byCat};
};
const predict=(f,s)=>{
const ct=f.cats[s.category||"*"];
const base=f.b[0]+f.b[1]*(log(s.tvl/1e8)-f.ms)/f.ss+f.b[2]*(log(1+s.chains)-f.mc)/f.sc+(ct==null?0:ct);
return Math.round(1e7*exp(base)*Gf(s.change)*Mf(s.age));
};
const coverageCheck=(D,snap,push)=>{
const prot=snap.protocols,SUM=D.summary||{},rows=D.rows||[],ex=D.excluded||[];
const by=new Map();
let dupe=0;
prot.forEach(p=>{if(by.has(p.slug))dupe++;by.set(p.slug,p);});
if(dupe)push("snapshot: duplicate slug");
if(snap.as_of!==D.as_of)push("snapshot: as_of differs");
if(prot.length!==SUM.protocols)push("summary: protocols");
if(rows.length!==SUM.candidates)push("summary: candidates");
const seen=new Set();
let both=0;
rows.concat(ex).forEach(r=>{if(seen.has(r.slug))both++;seen.add(r.slug);});
if(both)push("report: slug in two places");
if(seen.size!==prot.length||seen.size!==rows.length+ex.length)push("coverage: rows+excluded vs protocols");
prot.forEach(p=>{if(!seen.has(p.slug)&&push("missing:"+p.slug)){}});
const wl=snap.watchlist||[];
if(new Set(wl).size!==wl.length)push("watchlist: duplicate");
if(SUM.watchlist!==wl.length)push("watchlist: count");
const wlSet=new Set(wl);
if(rows.filter(r=>r.on_watchlist).length!==SUM.watchlist_on_board)push("watchlist: on_board");
const tok=prot.filter(p=>p.gecko_id!=null||p.symbol!=null),hasTok=new Set(ex.filter(r=>r.kind==="has_token").map(r=>r.slug));
if(hasTok.size!==tok.length)push("tokens: count "+hasTok.size+" vs "+tok.length);
tok.forEach(p=>{if(!hasTok.has(p.slug))push("tokens:"+p.slug);});
rows.forEach(r=>{
const p=by.get(r.slug);
if(!p)return;
if(r.name!==p.name)push("name:"+r.slug);
if(JSON.stringify(r.chains)!==JSON.stringify(p.chains))push("chains:"+r.slug);
if((r.category||null)!==(p.category||null))push("category:"+r.slug);
if(wlSet.has(r.slug)!==!!r.on_watchlist)push("watchlist flag:"+r.slug);
const raw=r.raw||{};
for(const k of["tvl_usd","mcap_usd","change_7d","listed_at","gecko_id","symbol"]){
if((raw[k]==null?null:raw[k])!==(p[k]==null?null:p[k]))push("raw."+k+":"+r.slug);
}
const d=age(p,snap.as_of),st=d==null?"unknown":"known";
if(!r.age||r.age.status!==st||(st==="known"&&r.age.days!==d))push("age:"+r.slug);
});
const audit=((D.refit||{}).folds||{}).familyAudit||[],buckets=new Set();
audit.forEach(a=>{
const p=by.get(a.slug);
if(!p)return push("audit: missing "+a.slug);
if(a.name!==p.name)push("audit: name "+a.slug);
if((a.category||null)!==(p.category||null))push("audit: category "+a.slug);
if(!(a.bucket>=0&&a.bucket<=4))push("audit: bucket "+a.slug);
buckets.add(a.bucket);
});
for(let k=0;k<=4;k++)if(!buckets.has(k))push("audit: no bucket "+k);
};
function outside(D,snap,lib,test,at){
const audits=((D.refit||{}).folds||{}).familyAudit||[],bk=new Map();
audits.forEach(a=>bk.set(a.slug,a.bucket));
const strip=(r,noG,noM)=>({slug:r.slug,category:r.category,chains:r.chains,tvl:r.tvl,mcap:r.mcap,change:noG?null:r.change,age:noM?null:r.age,listed:r.listed});
const base=tr=>{const tv=tr.map(r=>r.mcap/r.tvl);return tv.length?med(tv):NaN;};
const MODES=[["full",0,0],["noG",1,0],["noM",0,1],["noGM",1,1]];
const variant=(tr,te,fold)=>{const q=base(tr);
const out=te.map(h=>({slug:h.slug,fold,train:tr.length,actual:h.mcap,TVL:Math.round((isFinite(q)&&q>0?q*h.tvl:NaN))}));
for(const[k,g,m]of MODES){const f=fit(tr.map(r=>strip(r,g,m)));
te.forEach((h,i)=>{out[i][k]=predict(f,strip(h,g,m));});}
return out;};
const KEYS=["full","noG","noM","noGM","TVL"];
const metrics=rows=>{
const out=Object.fromEntries(KEYS.map(k=>[k,stats(rows,k)]));
KEYS.forEach(k=>{out[k].wins=0;out[k].pairs=0;});
const byFold={};rows.forEach(r=>{(byFold[r.fold]=byFold[r.fold]||[]).push(r);});
Object.values(byFold).forEach(g=>{for(let i=0;i<g.length;i++)for(let j=i+1;j<g.length;j++){
if(g[i].actual===g[j].actual)continue;
const hi=g[i].actual>g[j].actual?g[i]:g[j],lo=hi===g[i]?g[j]:g[i];
KEYS.forEach(k=>{out[k].pairs++;const a=hi[k],b=lo[k];if(a==null||b==null||a===b)return;if(a>b)out[k].wins++;});}});
return out;};
const foldRows=(rows,table)=>{const out=[];
for(let k=0;k<=4;k++){const te=rows.filter(r=>table.get(r.slug)===k);
if(!te.length)continue;
const keys=new Set(te.map(r=>family(r.slug))),ban=new Set(lib.filter(p=>table.get(p.slug)===k||keys.has(family(p.slug))).map(p=>p.slug));
const tr=trainable(lib.filter(p=>!ban.has(p.slug)),at).filter(r=>rows.some(x=>x.slug===r.slug));
if(tr.length)out.push(...variant(tr,te,k));}
return out;};
const famRows=foldRows(test,bk);
const set=new Map();
famRows.forEach(r=>{const k=family(r.slug);if(set.has(k)&&set.get(k)!==r.fold)set.set(k,-1);else if(!set.has(k))set.set(k,r.fold);});
const split=[...set.values()].filter(v=>v<0).length;
const band=rows=>{const v=rows.map(r=>abs(log(r.full/r.actual))).sort((a,b)=>a-b);return v.length?exp(v[Math.ceil(.8*(v.length+1))-1]):NaN;};
const factor=band(famRows);
const dated=test.filter(r=>r.listed).sort((a,b)=>(a.listed<b.listed?-1:a.listed>b.listed?1:0));
const cuts=[dated[Math.floor(dated.length*.5)]?.listed,dated[Math.floor(dated.length*2/3)]?.listed,dated[Math.floor(dated.length*5/6)]?.listed];
const fwd=[],periods=[];
for(let i=0;i<3;i++){
const lo=cuts[i],hi=i<2?cuts[i+1]:null;
const blk=dated.filter(r=>(hi==null?r.listed>=lo:r.listed>=lo&&r.listed<hi));
if(!blk.length)continue;
const keys=new Set(blk.map(r=>family(r.slug)));
const tr=test.filter(r=>r.listed&&r.listed<lo&&!keys.has(family(r.slug)));
if(tr.length<8)continue;
const rows=variant(tr,blk,i);fwd.push(...rows);
const F=band(foldRows(tr,bk)),lim=log(F);
periods.push({train:tr.length,start:lo,end:hi,test:rows.length,factor:F,hit:rows.filter(r=>abs(log(r.full/r.actual))<=lim).length});}
return{family:{rows:famRows,metrics:metrics(famRows)},forward:{rows:fwd,metrics:metrics(fwd),periods},factor,split};
}
const SEED=20261114,REPS=120;
const lcg=seed=>{let x=seed>>>0;return()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};};
// the P10-P90 bands, rebuilt here from the same seed and the same sort rule
const bands=(train,subjects)=>{
const rand=lcg(SEED),ranks=subjects.map(()=>[]),top=new Array(subjects.length).fill(0);
for(let b=0;b<REPS;b++){
const sample=train.map(()=>train[Math.floor(rand()*train.length)]);
const f=fit(sample),vals=subjects.map(s=>predict(f,rowTo(s)));
const order=subjects.map((s,i)=>({i,v:vals[i]})).sort((a,c)=>c.v-a.v||(subjects[a.i].slug<subjects[c.i].slug?-1:1));
order.forEach((o,r)=>{ranks[o.i].push(r+1);if(r<10)top[o.i]++;});}
const q=(xs,f)=>{const a=xs.slice().sort((p,z)=>p-z);return a[Math.min(a.length-1,Math.max(0,Math.round(f*(a.length-1))))];};
return subjects.map((s,i)=>({slug:s.slug,p10:q(ranks[i],.1),p90:q(ranks[i],.9),median:q(ranks[i],.5),top10:top[i]}));};
const rowTo=s=>({slug:s.slug,category:s.category,chains:s.chains,tvl:s.tvl,mcap:0,change:s.change,age:s.age});
const replayRadar=(D,opts)=>{
const errs=[],o=opts||{},snap=D&&(D.snapshot||o.snapshot),at=(D&&D.as_of)||(snap&&snap.as_of)||"";
const push=m=>{if(errs.length<12)errs.push(m);};
if(!snap||!snap.protocols)return{ok:false,errors:["no snapshot"]};
coverageCheck(D,snap,push);
const lib=library(snap),test=trainable(lib,at),drop=o.dropSlug||null,bs=bySlugMap(snap.protocols);
if(drop){
const kept=lib.filter(p=>p.slug!==drop);
if(kept.length===lib.length)push("drop: '"+drop+"' is not a priced training row");
const f=fit(trainable(kept,at)),vals={},pos={};
(D.rows||[]).forEach(r=>{const p=bs.get(r.slug);if(p)vals[r.slug]=predict(f,row(p,at));});
Object.keys(vals).sort((x,y)=>vals[y]-vals[x]).forEach((s,i)=>{pos[s]=i+1;});
return{ok:!errs.length,errors:errs,dropped:drop,as_of:at,values:vals,ranks:pos,coverage:[snap.protocols.length,kept.length,test.length-(lib.length-kept.length),Object.keys(vals).length]};
}
const f=fit(test),values={},ranks={};
(D.rows||[]).forEach(r=>{const p=bs.get(r.slug);if(p)values[r.slug]=predict(f,row(p,at));});
Object.keys(values).sort((a,b)=>values[b]-values[a]).forEach((s,i)=>{ranks[s]=i+1;});
(D.rows||[]).forEach(r=>{
if(values[r.slug]!==r.implied_value_usd)push("value:"+r.slug);
if(ranks[r.slug]!==r.rank)push("rank:"+r.slug);
});
const wl=(snap.watchlist||[]).map(x=>[x,ranks[x]||null]);
if(wl.some(x=>!x[1]))push("watchlist: not ranked");
const bk=new Map(),audit=((D.refit||{}).folds||{}).familyAudit||[],hold=[],e=[],dup=new Set();
audit.forEach(a=>{if(dup.has(a.slug))push("audit: duplicate "+a.slug);dup.add(a.slug);bk.set(a.slug,a.bucket);if(!(a.actual>0))push("audit: actual "+a.slug);});
if(audit.length!==test.length)push("audit: rows "+audit.length+" vs "+test.length);
for(let k=0;k<=4;k++){
const fold=test.filter(r=>bk.get(r.slug)===k);
if(!fold.length)continue;
const out=new Set(lib.filter(p=>bk.get(p.slug)===k).map(p=>p.slug));
const g=fit(trainable(lib.filter(p=>!out.has(p.slug)),at));
fold.forEach(h=>{
const v=predict(g,h),a=audit.find(x=>x.slug===h.slug);
hold.push([h.slug,k,v,h.mcap]);
e.push(abs(log(v/h.mcap)));
if(!a)push("holdout: not audited "+h.slug);
else if(a.pred!==v)push("holdout:pred "+h.slug);
else if(a.actual!==h.mcap)push("holdout:actual "+h.slug);
});
}
const tok=snap.protocols.filter(p=>p.gecko_id!=null||p.symbol!=null).length;
const booted=bands(test,Object.keys(values).map(s=>({slug:s,category:(bs.get(s)||{}).category||null,chains:((bs.get(s)||{}).chains||[]).length,tvl:(bs.get(s)||{}).tvl_usd,change:(bs.get(s)||{}).change_7d,age:age(bs.get(s)||{},at)})));
const res={ok:!errs.length,errors:errs,as_of:at,dropped:null,boot:booted,reps:REPS,seed:SEED,coverage:[snap.protocols.length,lib.length,test.length,Object.keys(values).length,tok],
values,ranks,watchlist:wl,holdouts:hold,score:[hold.length,e.length?exp(median(e)):NaN,e.filter(x=>x<=HUBER).length],tests:outside(D,snap,lib,test,at)};
if(res.tests.split)push("tests: family across folds");
const byBand=new Map(booted.map(b=>[b.slug,b]));
D.rows.forEach(r=>{const b=byBand.get(r.slug),k=r.refit&&r.refit.rank_band;
if(!b||!k)return push("band missing: "+r.slug);
if(b.p10!==k.p10||b.p90!==k.p90||b.median!==k.median||b.top10!==k.top10)push("band differs: "+r.slug);
if(k.reps!=null&&k.reps!==REPS)push("band reps: "+r.slug);});
const meta=((D.refit||{}).bootstrap)||{};
if(meta.seed!=null&&meta.seed!==SEED)push("bootstrap seed "+meta.seed+" vs "+SEED);
if(meta.reps!=null&&meta.reps!==REPS)push("bootstrap reps "+meta.reps+" vs "+REPS);
res.ok=!errs.length;
return res;
};
G.replayRadar=replayRadar;
})(typeof window!=="undefined"?window:globalThis);
