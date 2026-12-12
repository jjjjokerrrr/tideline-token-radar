(G=>{
"use strict";
const EXCL=new Set(["Bridge","Canonical Bridge","Cross Chain Bridge","CEX","Liquid Staking","Liquid Restaking","Restaked BTC"]);
const NAME=/\b(wrapped|staked|staking|restaked)\b/i;
const sig=z=>1/(1+Math.exp(-z));
const family=slug=>String(slug).toLowerCase().replace(/[- ]v?[0-9]+(\.[0-9]+)*$/,"");
const mean=v=>v.reduce((a,b)=>a+b,0)/v.length;
const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h ^=s.charCodeAt(i);h=Math.imul(h,16777619)>>>0;}return h>>>0;};
const keep=p=>!EXCL.has(p.category||"")&&!NAME.test(p.name||"")&&typeof p.tvl_usd==="number"&&p.tvl_usd>0;
function rowsOf(snap){
const at=Date.parse(snap.as_of+"T00:00:00Z");
return snap.protocols.filter(keep).map(p=>{
const d=p.listed_at?(at-Date.parse(p.listed_at+"T00:00:00Z"))/864e5:NaN;
const c=typeof p.change_7d==="number"&&isFinite(p.change_7d)?Math.max(-50,Math.min(50,p.change_7d)):null;
return{slug:p.slug,cat:p.category||"*",y:p.gecko_id!=null||p.symbol!=null?1:0,date:p.listed_at||null,
x:[Math.log(p.tvl_usd),Math.log1p(new Set(p.chains||[]).size),c,isFinite(d)&&d>=0?d:null]};
});
}
function train(rows){
const mu=[],sd=[];
for(let j=0;j<4;j++){const v=rows.map(r=>r.x[j]).filter(v=>v!=null),m=v.length?mean(v):0;mu.push(m);sd.push(v.length?Math.sqrt(mean(v.map(x=>(x-m)*(x-m))))||1:1);}
const cats=[...new Set(rows.map(r=>r.cat))].sort();
return{mu,sd,cat:new Map(cats.map((c,i)=>[c,i])),rows:rows.map(r=>({r,z:[1].concat(r.x.map((v,j)=>(v==null?0:(v-mu[j])/sd[j]))) })) };
}
function predict(m,r){
const z=[1].concat(r.x.map((v,j)=>(v==null?0:(v-m.mu[j])/m.sd[j]))), k= m.cat.get(r.cat);
return{z,k:k==null?-1:k};
}
function fit(m,lam){
const n=m.rows.length,p=5+m.cat.size,b=new Array(p).fill(0),g=new Array(p).fill(0);
const lr=1/(1.5*n+lam);
for(let it=0;it<4500;it++){
g.fill(0);
for(const{r,z}of m.rows){
const pk=m.cat.get(r.cat);
let dot=z[0]*b[0]+z[1]*b[1]+z[2]*b[2]+z[3]*b[3]+z[4]*b[4];
if(pk!=null)dot+=b[5+pk];
const e=r.y-sig(dot);
for(let j=0;j<5;j++)g[j]+=e*z[j];
if(pk!=null)g[5+pk]+=e;
}
let big=0;
for(let j=0;j<p;j++){const gj=j?g[j]-lam*b[j]:g[j];if(gj){b[j]+=lr*gj;if(Math.abs(gj)>big)big=Math.abs(gj);}}
if(big<1e-6)break;
}
return b;
}
const dot=(z,k,b)=>z[0]*b[0]+z[1]*b[1]+z[2]*b[2]+z[3]*b[3]+z[4]*b[4]+(k<0?0:b[5+k]);
const brier=(rows,key)=>mean(rows.map(r=>(r[key]-r.y)**2));
const auc=rows=>{
const P=rows.filter(r=>r.y===1),N=rows.filter(r=>r.y===0);
if(!P.length||!N.length)return NaN;
let s=0;
for(const a of P)for(const b of N)s+=a.p>b.p?1:a.p===b.p?0.5:0;
return s/(P.length*N.length);
};
const bins=rows=>{const o=[];for(let k=0;k<5;k++){const v=rows.filter(r=>Math.floor(r.p*5)===k);o.push({bin:k,n:v.length,meanP:v.length?mean(v.map(r=>r.p)):null,rate:v.length?mean(v.map(r=>r.y)):null});}return o;};
function summarise(m,fold,test,lam){
const b=fit(m,lam),base=mean(m.rows.map(q=>q.r.y));
const rows=test.map(r=>{const{z,k}=predict(m,r);return{slug:r.slug,fold,group:r.slug,y:r.y,p:sig(dot(z,k,b)),base};});
return{n:rows.length,pos:rows.filter(r=>r.y===1).length,brier:brier(rows,"p"),baseBrier:brier(rows,"base"),auc:auc(rows),bins:bins(rows),rows};
}
function markerStudy(snap){
if(!snap||!Array.isArray(snap.protocols))return{ok:false,errors:["no protocols"]};
const rows=rowsOf(snap),pos=rows.filter(r=>r.y===1).length;
if(rows.length<40||pos<10||rows.length-pos<10)return{ok:false,errors:["too few rows or markers"]};
const lam=5;
const par=new Map(rows.map(r=>[r.slug,r.slug]));
const root=x=>{while(par.get(x)!==x){par.set(x,par.get(par.get(x)));x=par.get(x);}return x;};
const join=(a,b)=>{const x=root(a),y=root(b);if(x!==y){if(x<y)par.set(y,x);else par.set(x,y);}};
const seen=new Map();
for(const p of snap.protocols.filter(keep)){
for(const k of["s:"+family(p.slug),p.symbol&&"y:"+p.symbol,p.gecko_id&&"g:"+p.gecko_id]){
if(!k)continue;
if(seen.has(k))join(seen.get(k),p.slug);else seen.set(k,p.slug);
}
}
const group=slug=>root(slug),fold=slug=>hash(root(slug))%5;
const cv=[];
for(let k=0;k<5;k++){
const tr=rows.filter(r=>fold(r.slug)!==k),te=rows.filter(r=>fold(r.slug)===k);
if(tr.length&&te.length)cv.push(...summarise(train(tr),k,te,lam).rows);
}
if(!cv.length)return{ok:false,errors:["no folds"]};
const cvS={n:cv.length,pos:cv.filter(r=>r.y===1).length,brier:brier(cv,"p"),baseBrier:brier(cv,"base"),auc:auc(cv),bins:bins(cv),rows:cv};
const dated=rows.filter(r=>r.date).sort((a,b)=>(a.date<b.date?-1:a.date>b.date?1:0));
const cut=dated.length?dated[Math.floor(dated.length*0.7)].date:null;
const after=dated.filter(r=>r.date>=cut),g=new Set(after.map(r=>group(r.slug)));
const before=dated.filter(r=>r.date<cut&&!g.has(group(r.slug)));
let time={n:0,error:"not enough dated rows"};
if(before.length>=40&&after.length>=20){
const m=train(before),b=fit(m,lam),base=mean(before.map(r=>r.y));
const rp=after.map(r=>{const{z,k}=predict(m,r);return{slug:r.slug,fold:null,group:group(r.slug),y:r.y,p:sig(dot(z,k,b)),base};});
time={n:rp.length,pos:rp.filter(r=>r.y===1).length,trainN:before.length,cut,brier:brier(rp,"p"),baseBrier:brier(rp,"base"),auc:auc(rp),bins:bins(rp),rows:rp};
}
for(const r of cvS.rows.concat(time.rows||[]))r.group=group(r.slug);
return{ok:true,errors:[],asOf:snap.as_of,n:rows.length,pos,neg:rows.length-pos,cv:cvS,time};
}
G.markerStudy=markerStudy;
})(typeof window!=="undefined"?window:globalThis);
