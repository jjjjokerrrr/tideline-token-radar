(()=>{
"use strict";
var D=window.TIDELINE;
var R=D.rows.slice(),RID=D.refit||{},SUM=D.summary||{},EX=D.excluded||[];
const el=(s,r)=>(r||document).querySelector(s);
const esc=(v)=>String(v==null?"":v).replace(/[&<>"]/g,(c)=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const F0=new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0});
const F2=new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",minimumFractionDigits:2,maximumFractionDigits:2});
const usd=(n)=>(n==null||!isFinite(n)?"—":F0.format(n));
const usd2=(n)=>(n==null||!isFinite(n)?"—":F2.format(n));
const short=(n)=>{
if(n==null||!isFinite(n))return"—";
const[d,suf]=n>=1e9?[1e9,"B"]:n>=1e6?[1e6,"M"]:n>=1e3?[1e3,"K"]:[1,""];
return"$" +(d===1?Math.round(n):(n/d).toFixed(d===1e9?2:d===1e6?1:0))+ suf;
};
const pct=(v)=>{
if(v==null||!isFinite(v))return"<span>—</span>";
const up=v>0.0001,dn=v<-0.0001;
return"<span class=" +'"' +(up?"pos":dn?"neg":"")+' n">' +(up?"+":dn?"−":"")+ Math.abs(v).toFixed(2)+"%</span>";
};
const decOf=(r)=>(r.scenario&&r.scenario.decision)||"STUDY";
const TOP=Math.max(...R.map((r)=>r.implied_value_usd));
const WATCH=R.filter((r)=>r.on_watchlist).length;
const PEERED=R.filter((r)=>r.refit.category_peers>=3).length;
const CATS=new Set(R.map((r)=>r.category||"(none)")).size;
const RECORDED=EX.filter((e)=>e.kind==="has_token").length,OTHER=EX.length - RECORDED;
const lib=((D.refit||{}).folds||{}).familyAudit||[];
el("#src-date").textContent=D.as_of||"—";
const rep=window.replayRadar||(typeof replayRadar==="function"?replayRadar:null);
const RP=rep?rep(D):{ok:false,errors:["replay.js is not loaded"]};
const RS=RP.values||{},RR=RP.ranks||{};
el("#facts").innerHTML=[
'<button class="fact on" data-go="board" data-preset=""><b>' + R.length +"</b>pre-token candidates <span>no token recorded</span></button>",
'<button class=fact data-go="board" data-preset="w"><b>' + SUM.watchlist_on_board +"/" + SUM.watchlist +"</b>watchlist</button>",
'<button class=fact data-go="board" data-preset="x"><b>+' +(R.length - SUM.watchlist_on_board)+"</b>extended</button>",
'<button class="fact rec" data-go="records"><b>' + RECORDED +"</b>recorded <span>≠ proven trading</span></button>",
'<button class="fact other" data-go="excluded"><b>' + OTHER +"</b>other exclusions</button>",
'<button class=fact data-go="model"><b>' + SUM.protocols +"</b>protocols in the snapshot</button>",
].join("");
var f3=[["Leave one out",(RID.folds||{}).loo],["Whole family",(RID.folds||{}).family],["Newer cohort",(RID.folds||{}).cohort]].filter((x)=>x[1]&&x[1].refit);
el("#heroside").innerHTML='<button class=hsum data-go="model"><div class=k>' +(RID.training_rows||0)+" of " +(SUM.library||0)+" priced · " +((RID.bootstrap||{}).reps||120)+" refits</div>" +
'<table class=mini><tr><th><th>Legacy<th>No G,M<th>Live</tr>' + f3.map((x)=>{
const f=x[1];
return"<tr><td>" + x[0]+'<td class=n>' + f.legacy.folded.toFixed(4)+'×<td class=n>' +(f.ablation?f.ablation.folded.toFixed(4)+"×":"—")+'<td class=n><b>' + f.refit.folded.toFixed(4)+"×</b></tr>";
}).join("")+'</table><div class=k>held-out error ↓ · Top 10 = hits in 120 refits</div>' +
(RP.score?'<div class=k>Family fold refit here: ' + RP.score[1].toFixed(4)+"× · within 3× " + RP.score[2]+" of " + RP.score[0]+"</div>":"")+"</button>";
var state={q:"",cat:"",chain:"",list:"",dec:"",peers:false,key:"rank",dir:1};
const opt=(v,t)=>'<option value="' + esc(v)+'">' + esc(t)+"</option>";
const cats=[...new Set(R.map((r)=>r.category||"(none)"))].sort();
const chains=[...new Set(R.flatMap((r)=>r.chains||[]))].sort();
el("#f-cat").innerHTML=opt("","All categories")+ cats.map((c)=>opt(c,c)).join("");
el("#f-chain").innerHTML=opt("","All chains")+ chains.map((c)=>opt(c,c)).join("");
function match(r){
if(state.q){
const q=state.q.toLowerCase();
if((r.name +" " + r.slug +" " +(r.category||"")+" " +(r.chains||[]).join(" ")).toLowerCase().indexOf(q)<0)return false;
}
if(state.cat&&(r.category||"(none)")!==state.cat)return false;
if(state.chain&&(r.chains||[]).indexOf(state.chain)<0)return false;
if(state.list==="w"&&!r.on_watchlist)return false;
if(state.list==="x"&&r.on_watchlist)return false;
if(state.dec&&decOf(r)!==state.dec)return false;
if(state.peers&&!(r.refit.category_peers>=3))return false;
return true;
}
const KP={
rank:(r)=>r.rank,name:(r)=>r.name.toLowerCase(),tvl:(r)=>r.raw.tvl_usd,
c7:(r)=>r.raw.change_7d,days:(r)=>(r.age.status==="known"?r.age.days:null),
val:(r)=>r.implied_value_usd,top10:(r)=>r.refit.rank_band.top10,dec:(r)=>decOf(r),
};
const COLS=[
{k:"rank",t:"#",c:""},{k:"name",t:"Protocol",c:""},{k:"tvl",t:"TVL",c:"r"},
{k:"c7",t:"7d",c:"r"},{k:"days",t:"Days",c:"r"},{k:"val",t:"Implied USD",c:"r"},
{k:"top10",t:"Top 10",c:"r"},{k:"dec",t:"Research",c:""},
];
const sorted=(list)=>list.slice().sort((a,b)=>{
const f=KP[state.key],x=f(a),y=f(b);
if(x==null&&y==null)return a.rank - b.rank;
if(x==null)return 1;
if(y==null)return -1;
return x<y?-state.dir:x>y?state.dir:a.rank - b.rank;
});
function head(){
el("#head").innerHTML=COLS.map((c)=>{
const on=state.key===c.k,aria=on?' aria-sort="' +(state.dir>0?"ascending":"descending")+'"':"";
return"<th" + aria +' class="' + c.c +'"><button data-sort="' + c.k +'">' + c.t +'<span class=ar>' +(on?(state.dir>0?"▲":"▼"):"↕")+"</span></button>";
}).join("");
}
var current=[],selectedSlug=null;
const median=(a)=>{const b=a.slice().sort((x,y)=>x - y),n=b.length;return n?(n%2?b[(n - 1)/2]:Math.round((b[n/2 - 1]+ b[n/2])/2)):null;};
function render(){
current=sorted(R.filter(match));
if(!current.some((r)=>r.slug===selectedSlug))selectedSlug=current.length?current[0].slug:null;
el("#body").innerHTML=current.map((r)=>{
const w=Math.max(3,Math.round((r.implied_value_usd/TOP)*34)),reps=r.refit.rank_band.reps||120;
return'<tr data-slug="' + esc(r.slug)+'" tabindex="0" class="' +(r.slug===selectedSlug?"sel":"")+'">' +
'<td class=n>' + r.rank +"" +
'<td class=pcell><b>' + esc(r.name)+(r.on_watchlist?' <span class=star>★</span>':"")+'</b><span>' + esc(r.category||"no category")+" · " + esc((r.chains||[])[0]||"—")+"</span>" +
'<td class="r n">' + short(r.raw.tvl_usd)+'<td class="r n">' + pct(r.raw.change_7d)+"" +
'<td class="r n">' +(r.age.status==="known"?Math.round(r.age.days)+"d":"—")+"" +
'<td class=r><div class=vcell><span class=bar2><i style="width:' + w +'px"></i></span><b class=n>' + usd(r.implied_value_usd)+"</b></div>" +
'<td class="r n"><span class=t10><i style="width:' + Math.round(r.refit.rank_band.top10/reps*26)+'px"></i><b>' + r.refit.rank_band.top10 +"</b>/" + reps +"</span>" +
'<td><span class="tag t-' + decOf(r)+'">' + decOf(r)+"</span></tr>";
}).join("");
el("#empty").hidden=current.length>0;
el("#empty").textContent="No row matches these filters; Reset clears them.";
el("#count").innerHTML="<b>" + current.length +"</b> of " + R.length +" shown";
const pb=el("#f-peers");
if(pb)pb.textContent="≥3 peers (" + PEERED +")";
const bar=el("#fbar"),filtered=(state.q||state.cat||state.chain||state.list||state.dec||state.peers);
if(!filtered){bar.hidden=true;bar.innerHTML="";}
else{
const med=median(current.map((r)=>r.implied_value_usd)),wl=current.filter((r)=>r.on_watchlist).length;
const cnt={TRACE:0,RECHECK:0,OBSERVE:0,STUDY:0};
current.forEach((r)=>{cnt[decOf(r)]++;});
const mins=current.reduce((a,r)=>a +((r.scenario&&r.scenario.assumptions.study_minutes)||0),0);
bar.hidden=false;
bar.innerHTML="<b>" + current.length +"</b> matching &middot; median " +(med==null?"—":usd(med))+" &middot; " + wl +" watchlist &middot; study " +(mins/60).toFixed(1)+" h" +
'<span class=cmp>TRACE ' + cnt.TRACE +" &middot; RECHECK " + cnt.RECHECK +" &middot; OBSERVE " + cnt.OBSERVE +" &middot; STUDY " + cnt.STUDY +"</span>";
}
const sel=current.filter((r)=>r.slug===selectedSlug)[0]||null;
if(!sel||sel.slug!==dropFor){dropPinned=false;dropFor=sel?sel.slug:"";}
if(!dropPick||!dropPinned)dropPick=defaultDrop(sel);
renderPanel();
renderSpot();
}
function reset(){
state.q="";state.cat="";state.chain="";state.list="";state.dec="";state.peers=false;state.key="rank";state.dir=1;
dropPinned=false;
const pb=el("#f-peers");
if(pb){pb.setAttribute("aria-pressed","false");pb.className="btn";}
["#q","#f-cat","#f-chain","#f-list","#f-dec"].forEach((id)=>{el(id).value="";});
head();
render();
}
var view="board",lastSlug=null,backScroll=0;
var CO=RID.coefficients||{intercept:0,size:0,chains:0,byCategory:{}};
var ME=RID.means||{size:0,chains:0},SD=RID.sd||{size:1,chains:1};
function baseOf(cat,tvl,chains){
const zs=(Math.log(tvl/1e8)- ME.size)/SD.size,zc=(Math.log(1 + chains)- ME.chains)/SD.chains;
const zcat=CO.byCategory&&CO.byCategory[cat]!=null?CO.byCategory[cat]:0;
return{base:CO.intercept + CO.size*zs + CO.chains*zc + zcat,parts:{intercept:CO.intercept,size:CO.size*zs,chains:CO.chains*zc,cat:zcat}};
}
const Gof=(c)=>(c==null||!isFinite(c)?1:Math.sqrt(1 + Math.max(-50,Math.min(50,c))/100));
const Mof=(d)=>(d==null||!isFinite(d)||d<0?1:Math.max(0.8,Math.min(1.2,Math.pow((180 + d)/545,0.2))));
const FITCACHE=new Map();
function dropFit(slug){
if(!FITCACHE.has(slug))FITCACHE.set(slug,RP.ok&&rep?rep(D,{dropSlug:slug}):{ok:false});
return FITCACHE.get(slug);
}
function biggestHit(slug){
const base=RS[slug],out={n:0,rankShifts:0};
if(base==null||!RP.ok)return null;
DROPS.forEach((s)=>{
const a=dropFit(s);
if(!a.ok||a.values[slug]==null)return;
out.n++;
if(a.ranks[slug]!==RR[slug])out.rankShifts++;
const d=Math.abs(Math.log(a.values[slug]/base));
if(!out.worst||d>out.worst.d)out.worst={slug:s,value:a.values[slug],rank:a.ranks[slug],d:d};
});
if(!out.worst)return null;
out.pct=(out.worst.value/base - 1)*100;
out.name=(lib.find((x)=>x.slug===out.worst.slug)||{}).name||out.worst.slug;
return out;
}
const exactState=(r)=>({tvl:r.raw.tvl_usd,change:r.raw.change_7d,days:r.age.status==="known"?r.age.days:null});
function valueOfState(r,s){
const b=baseOf(r.category||"*",s.tvl,(r.chains||[]).length);
const g=Gof(s.change),m=Mof(s.days);
return{base:b.base,parts:b.parts,g:g,m:m,value:Math.round(1e7*Math.exp(b.base)*g*m)};
}
const show=(name)=>{
["board","row","model","records","excluded"].forEach((p)=>{const n=el("#" + p);if(n)n.hidden=p!==name;});
view=name;
document.querySelectorAll(".tab").forEach((t)=>t.classList.toggle("on",t.getAttribute("data-go")===name||(name==="row"&&t.getAttribute("data-go")==="board")));
};
function go(name){
if(name==="board"){show("board");window.scrollTo(0,backScroll);return;}
if(name==="model")renderModel();
if(name==="records")renderRecords();
if(name==="excluded")renderOther();
show(name);
window.scrollTo(0,0);
}
const niceTicks=(lo,hi,n)=>{
const span=hi - lo;
if(!(span>0))return[lo];
const step=Math.pow(10,Math.floor(Math.log10(span/n)));
let m=step;
[1,2,5,10].forEach((k)=>{if(step*k<span/n*1.6)m=step*k;});
const out=[];
for(let v=Math.ceil(lo/m)*m;v<=hi + 1e-9;v +=m)out.push(v);
return out;
};
const fmtAxis=(v)=>(Math.abs(v)>=1e9?"$" +(v/1e9).toFixed(1)+"B":Math.abs(v)>=1e6?"$" +(v/1e6).toFixed(1)+"M":Math.abs(v)>=1e3?"$" + Math.round(v/1e3)+"K":"$" + Math.round(v));
function scatter(rows,sel){
const W=340,H=210,L0=44,R2=10,T=12,B=26,lg=(v)=>Math.log10(Math.max(1,v));
const xs=rows.map((r)=>lg(r.raw.tvl_usd)),ys=rows.map((r)=>lg(r.implied_value_usd));
const pad=(v)=>{const lo=Math.min(...v),hi=Math.max(...v),p=Math.max(0.15,(hi - lo)*0.08);return[lo - p,hi + p];};
const[x0,x1]=pad(xs),[y0,y1]=pad(ys);
const px=(v)=>L0 +((lg(v)- x0)/(x1 - x0))*(W - L0 - R2),py=(v)=>H - B -((lg(v)- y0)/(y1 - y0))*(H - T - B);
let s=`<svg viewBox="0 0 ${W} ${H}" role=img aria-label="TVL against implied value, log scales" class=chart>`;
for(const t of niceTicks(x0,x1,4)){
const x=L0 +((t - x0)/(x1 - x0))*(W - L0 - R2);
s +=`<line x1="${x.toFixed(1)}" y1="${T}" x2="${x.toFixed(1)}" y2="${H - B}" stroke="#e7e1d3"/><text x="${x.toFixed(1)}" y="${H - B + 12}" font-size="9" fill="#5c6b70" text-anchor="middle">${fmtAxis(10 ** t)}</text>`;
}
for(const t of niceTicks(y0,y1,4)){
const y=H - B -((t - y0)/(y1 - y0))*(H - T - B);
if(y<T + 6||y>H - B + 1)continue;
s +=`<line x1="${L0}" y1="${y.toFixed(1)}" x2="${W - R2}" y2="${y.toFixed(1)}" stroke="#e7e1d3"/><text x="${L0 - 5}" y="${(y + 3).toFixed(1)}" font-size="9" fill="#5c6b70" text-anchor="end">${fmtAxis(10 ** t)}</text>`;
}
s +=`<path d="M${L0} ${T}V${H - B}H${W - R2}" fill="none" stroke="#c9c1b0"/>`;
for(const r of rows){
const on=sel&&r.slug===sel.slug;
s +=`<circle cx="${px(r.raw.tvl_usd).toFixed(1)}" cy="${py(r.implied_value_usd).toFixed(1)}" r="${on ? 5.5 : 2.6}" fill="${r.on_watchlist ? "#b8820c" : "#0f7d6e"}" fill-opacity="${on ? 1 : 0.5}" stroke="${on ? "#08222f" : "none"}" stroke-width="1.6" data-point="${esc(r.slug)}"><title>${esc(r.name)}: TVL ${short(r.raw.tvl_usd)}, value ${short(r.implied_value_usd)}</title></circle>`;
}
return s + '</svg><div class=legend><span>x TVL · y value · log</span><span><i style="background:#0f7d6e"></i>extended</span><span><i style="background:#b8820c"></i>watchlist ★</span></div>';
}
function intervals(rows,sel){
const list=rows.slice(0,8),W=400,rowH=18,T=22,B=18,L0=116,R2=8;
const H=T + list.length*rowH + B,top=R.length + 1,pv=(v)=>L0 +(Math.max(0,Math.min(top,v))/top)*(W - L0 - R2);
let s=`<svg viewBox="0 0 ${W} ${H}" role=img aria-label="Rank intervals for the filtered group" class=chart>`;
for(const t of niceTicks(0,top,3).filter((v)=>v>=1)){
const x=pv(t);
s +=`<line x1="${x.toFixed(1)}" y1="${T - 6}" x2="${x.toFixed(1)}" y2="${H - B}" stroke="#e7e1d3"/><text x="${x.toFixed(1)}" y="${H - B + 12}" font-size="9" fill="#5c6b70" text-anchor="middle">#${Math.round(t)}</text>`;
}
s +=`<text x="${L0}" y="11" font-size="9" fill="#5c6b70">rank · 120 refits · lower is better</text>`;
list.forEach((r,i)=>{
const y=T + i*rowH + rowH/2,bd=r.refit.rank_band,on=sel&&r.slug===sel.slug,nm=r.name.length>19?r.name.slice(0,18)+ "…":r.name;
s +=`<text x="0" y="${y + 3}" font-size="10" fill="${on ? "#0b2a3a" : "#3b4a4e"}" font-weight="${on ? 700 : 500}">${esc(nm)}</text><line x1="${L0}" y1="${y}" x2="${W - R2}" y2="${y}" stroke="#f1ecdf"/><line x1="${pv(bd.p10).toFixed(1)}" y1="${y}" x2="${pv(bd.p90).toFixed(1)}" y2="${y}" stroke="${on ? "#0f7d6e" : "#7fb3aa"}" stroke-width="${on ? 4 : 3}" stroke-linecap="round"/><circle cx="${pv(r.rank).toFixed(1)}" cy="${y}" r="2.6" fill="#b8820c" stroke="#fff" stroke-width="1" data-point="${esc(r.slug)}"/>`;
});
if(rows.length>list.length)s +=`<text x="0" y="${H - 3}" font-size="9" fill="#5c6b70">first ${list.length} of ${rows.length}</text>`;
return s + '</svg><div class=legend><span><i style="background:#0f7d6e;width:12px;height:3px"></i>P10–P90</span><span><i style="background:#b8820c"></i>rank</span></div>';
}
const DROPS=lib.map((a)=>a.slug);
const TRAIN_CAT={};
lib.forEach((a)=>{TRAIN_CAT[a.slug]=a.category;});
var dropPick="",dropPinned=false,dropFor="";
function defaultDrop(sel){
if(!sel)return DROPS[0]||"";
const own=DROPS.filter((s)=>TRAIN_CAT[s]===sel.category),pool=own.length?own:DROPS,tvl={};
D.snapshot.protocols.forEach((p)=>{tvl[p.slug]=p.tvl_usd;});
let best=pool[0],gap=Infinity;
for(const s of pool){
if(!tvl[s])continue;
const d=Math.abs(Math.log(tvl[s]/sel.raw.tvl_usd));
if(d<gap){gap=d;best=s;}
}
return best;
}
function sensitivity(sel){
const alt=dropPick?dropFit(dropPick):{ok:false};
if(!alt.ok)return '<div class=note>The removal refit reported an error; no comparison shown.</div>';
const rest=current.filter((r)=>!sel||r.slug!==sel.slug).slice(0,2),list=(sel?[sel]:[]).concat(rest).slice(0,3);
if(!list.length)return '<div class=note>No rows to compare.</div>';
const rows=list.map((r)=>`<tr><td class=nm title="${esc(r.name)}">${esc(r.name)}<td class="r n">${usd(r.implied_value_usd)}<td class="r n">${usd(alt.values[r.slug])}<td class="r n">#${r.rank}→#${alt.ranks[r.slug]}</tr>`).join("");
const rule=dropPinned?"picked by hand":(sel&&TRAIN_CAT[dropPick]===sel.category?esc(sel.category)+ " training row, closest TVL":"closest TVL over all training rows");
const opts=DROPS.map((s)=>`<option value="${esc(s)}"${s === dropPick ? " selected" : ""}>${esc(s)}</option>`).join("");
return `<div class=note>Removing <b>${esc(dropPick)}</b> (${rule}); the board is unchanged.</div><table class="tbl stress"><tr><th>Row<th class=r>Now<th class=r>Without<th class=r>Rank</tr>${rows}</table><div class=note>Pick another: <select id="drop-pick">${opts}</select></div>`;
}
function renderPanel(){
const box=el("#panel"),filtered=Object.keys({q:1,cat:1,chain:1,list:1,dec:1,peers:1}).some((k)=>state[k]);
const sel=current.filter((r)=>r.slug===selectedSlug)[0]||null;
if(!current.length){
box.innerHTML='<h3>Evidence</h3><div class=ex>No row matches. <button class=btn id="panelReset">Reset</button></div>';
if(el("#panelReset"))el("#panelReset").onclick=reset;
return;
}
let h="";
if(!filtered)h+="<h3>TVL vs implied value</h3>"+scatter(current,sel);
else{
const lead=current.reduce((x,y)=>(y.rank<x.rank?y:x),current[0]);
h+="<h3>Group evidence · "+current.length+" rows</h3>"+intervals(current,sel)+`<div class=cmp2><span>Leader</span><b>${esc(lead.name)} · ${usd(lead.implied_value_usd)}</b></div>`;
}
if(sel){
const f=sel.refit.factors,sc=sel.scenario||{},n=sel.refit.category_peers,rb=sel.refit.rank_band;
h+=`<div class=pickbox><div class=pk><b>${esc(sel.name)}</b> ${usd(sel.implied_value_usd)} <span class="tag t-${decOf(sel)}">${decOf(sel)}</span> <button class=btn data-open="${esc(sel.slug)}">Open</button></div>`;
h+=`<div class=pr>P10–P90 #${rb.p10}–#${rb.p90} of ${rb.reps} · ${n} peer${n===1?"":"s"}${n<3?" · thin, TRACE first":""}</div>`;
h+=`<div class="pf n">${usd(f.base_value)} base × ${f.g.toFixed(4)} G × ${f.m.toFixed(4)} M ≈ ${usd(sel.implied_value_usd)}</div></div>`;
}
h+='<h3 style="margin-top:12px">If a comparable vanishes</h3>'+sensitivity(sel);
box.innerHTML=h;
const dp=el("#drop-pick");
if(dp)dp.onchange=(e)=>{dropPick=e.target.value;dropPinned=true;renderPanel();};
}
function renderSpot(){
const box=el("#spot");
const rows=current.slice().sort((a,b)=>a.rank - b.rank);
if(!rows.length){box.innerHTML='<div class="spotin empty-spot">No row matches these filters.</div>';box.hidden=false;return;}
const r=rows.find((x)=>decOf(x)==="STUDY")||rows[0];
const st=r.farm_steps||[],mins=st.reduce((t,s)=>t + s.minutes,0),sc=r.scenario||{};
const days=r.age.status==="known"?Math.round(r.age.days)+" d":"unknown";
box.hidden=false;
box.innerHTML='<button class=spotin data-open="' + esc(r.slug)+'"><div class=k>Highest ranked · ' + decOf(r)+'</div>' +
'<div class=sn>' + esc(r.name)+' <span class=rk>#' + r.rank +"</span></div>" +
'<div class=sd>' + esc(r.category||"no category")+" · " + days +" tracked · " + short(r.implied_value_usd)+"</div>" +
'<div class=sd>' + r.refit.category_peers +" peers · " + st.length +" steps · " + mins +" min · break-even " + usd2(sc.break_even_usd)+"</div>" +
'<div class=go>Open 7-step paper plan →</div></button>';
}
const O=(id,k)=>'<div class=o><div class=k>'+k+'</div><div class="v n" id="'+id+'">—</div></div>';
const N=(id,k,v)=>'<label for="'+id+'">'+k+'</label><input id="'+id+'" type=number step="any" value="'+(v==null?'':v)+'" aria-label="'+k+'"><span class=sv id="'+id+'-v"></span>';
function step(d){
if(!current.length)return;
const i=current.findIndex(x=>x.slug===lastSlug),j=Math.min(current.length-1,Math.max(0,(i<0?0:i)+d));
if(current[j]&&current[j].slug!==lastSlug)openRow(current[j].slug,true);
}
function openRow(slug,keep){
const r=R.find(x=>x.slug===slug);if(!r)return;
if(!keep)backScroll=window.scrollY||0;
lastSlug=selectedSlug=slug;
const{factors:f,rank_band:rb}=r.refit,sc=r.scenario||{},a=sc.assumptions||{},p=r.raw,dec=decOf(r);
const d7=p.change_7d,days=r.age.status==='known'?r.age.days:null,bd=baseOf(r.category||'*',p.tvl_usd,(r.chains||[]).length),hit=biggestHit(slug);
const n=r.refit.category_peers,carry=(a.simulated_capital_usd||0)*(a.annual_cost_pct||0)/100*(a.simulated_days||0)/365;
const stepTxt=(r.farm_steps||[]).map(s=>'<li><div class=tx>'+esc(s.text)+'<span class=ph>'+esc(s.phase)+'</span></div><div class=mt><span>'+s.minutes+' min</span><span>$0 read-only</span><span class=st>'+esc(s.stop)+'</span></div></li>').join('');
const comp=(r.refit.comparables||[]).map(c=>'<tr><td>'+esc(c.name)+'<td class=r>'+short(c.tvl_usd)+'<td class=r>'+short(c.mcap_usd)+'<td class="r n">'+(c.tvl_usd>0&&c.mcap_usd>0?(()=>{const q=c.mcap_usd/c.tvl_usd;return (q<0.01?q.toPrecision(3):q.toFixed(2))+'×';})():'—')+'</tr>').join('');
const bIn=[['b-cap','Capital',a.simulated_capital_usd,1500],['b-days','Days',a.simulated_days,30],['b-rate','Carry %/yr',a.annual_cost_pct,5],['b-fee','Fees',a.extra_fee_usd,10],['b-hours','Hourly $',a.hourly_rate_usd,60]]
.map(x=>'<span class=lb><span>'+x[1]+'</span><input id="'+x[0]+'" type=number min="0" step="any" value="'+(x[2]!=null?x[2]:x[3])+'" aria-label="'+x[1]+'"></span>').join('');
const hb=hit?'<div class=hitbox><div class=k>Largest single deletion</div><div class="hv n">'+usd(hit.worst.value)+'</div><div class=hd>Removing <b>'+esc(hit.name)+'</b> moves this value '+(hit.pct>=0?'+':'−')+Math.abs(hit.pct).toFixed(2)+'% to rank #'+hit.worst.rank+'; its rank shifts in '+hit.rankShifts+' of '+hit.n+' sweeps.</div><div class="hd dim">Sensitivity of the fit, not confidence; the board is unchanged.</div></div>':'';
el('#row').innerHTML=
'<div class=dh><button class=btn id="back">← Board</button><div><h1>'+esc(r.name)+(r.on_watchlist?' <span class=star>★</span>':'')+'</h1>'+
'<div class=sub>'+esc(r.category||'no category')+' · '+esc((r.chains||[]).join(', '))+' · '+(r.on_watchlist?'watchlist':'extended')+'</div></div>'+
'<div class=nav2><button class=btn id="prev">↑ Prev</button><button class=btn id="next">Next ↓</button></div></div>'+
'<div class=big><div><div class=k>Implied value</div><div class=v>'+usd(r.implied_value_usd)+'</div><div class=k>rank #'+r.rank+' · P10–P90 #'+rb.p10+'–#'+rb.p90+' of '+rb.reps+' refits</div></div>'+
'<div><div class=k>Decision</div><div class="v sm"><span class="tag t-'+dec+'">'+dec+'</span></div><div class=k>'+esc(sc.decision_reason||'')+'</div></div>'+
'<div><div class=k>TVL · 7d · days</div><div class="v sm">'+short(p.tvl_usd)+' · '+(d7==null?'—':d7.toFixed(2)+'%')+' · '+(days==null?'—':Math.round(days)+'d')+'</div></div></div>'+
'<div class=two><div><div class=card><h3>How the value is built</h3>'+
'<div class=fml>value = 10<sup>7</sup> × exp('+f.base_log.toFixed(6)+') × '+f.g.toFixed(6)+' × '+f.m.toFixed(6)+' ≈ <b>'+usd(r.implied_value_usd)+'</b></div>'+
'<div class=note><b>Log contributions</b> · intercept '+bd.parts.intercept.toFixed(4)+' · size '+bd.parts.size.toFixed(4)+' · chains '+bd.parts.chains.toFixed(4)+' · '+esc(r.category||'no category')+' '+bd.parts.cat.toFixed(4)+'<br>Multiplying factors: <b>G '+f.g.toFixed(4)+'</b> · <b>M '+f.m.toFixed(4)+'</b> · missing input takes 1.</div>'+hb+
'<h3 class=gaph>What-if sandbox</h3><div class=sim>'+N('w-tvl','TVL',p.tvl_usd)+N('w-7d','7-day %',d7)+N('w-days','Days',days)+'</div>'+
'<div class=out>'+O('w-val','Scenario')+O('w-rank','Sim. rank')+O('w-diff','vs board')+'</div>'+
'<div class=note id="w-fac"></div><div class=impact><div><span>Base</span><b id="impact-base">—</b></div><div><span>7d (G)</span><b id="impact-g">—</b></div><div><span>Days (M)</span><b id="impact-m">—</b></div></div><div class=note id="w-warn"></div>'+
'<button class=btn id="w-reset">Reset to snapshot</button><details class=audit><summary>Audit trail</summary><div id="w-audit"></div></details></div>'+
'<div class="card gapt"><h3>Comparables</h3><table class=tbl><tr><th>Peer<th class=r>TVL<th class=r>MCap<th class=r>M/T</tr>'+comp+'</table>'+
'<div class=note>'+(n===0?'No priced peer: the rank is structural.':n+' same-category peer'+(n===1?'':'s')+(r.refit.weak_evidence?'; under three, so TRACE first.':'.'))+'</div></div></div>'+
'<div><div class=card><h3>Plan · 7 read-only steps</h3><ol class=steps>'+stepTxt+'</ol>'+
'<div class=note>Study '+usd2(sc.study_cost_usd)+' · carry '+usd2(carry)+' · fees $10 · break-even '+usd2(sc.break_even_usd)+'. Time is an estimate; the paper budget never changes this plan.</div></div>'+
'<div class="card budget gapt"><h3>Paper budget · assumptions, nothing paid</h3><div class=sim>'+bIn+'</div>'+
'<div class=out>'+O('b-study','Study')+O('b-carry','Carry')+O('b-feev','Fees')+'</div>'+
'<div class=out>'+O('b-be','Break-even')+O('b-bps','of value')+'<div class=o><div class=k>Reward</div><div class=v>unknown</div></div></div>'+
'<div class=err id="b-err"></div><button class=btn id="b-reset">Reset budget</button></div></div>';
show('row');window.scrollTo(0,0);
el('#back').onclick=()=>{show('board');window.scrollTo(0,backScroll);};
el('#prev').onclick=()=>step(-1);
el('#next').onclick=()=>step(1);
const at=current.findIndex(x=>x.slug===slug);
el('#prev').disabled=at<=0;el('#next').disabled=at<0||at>=current.length-1;
bindSandbox(r);bindBudget(r);
}
function bindSandbox(r){
const t=el('#w-tvl'),c7=el('#w-7d'),dy=el('#w-days');if(!t)return;
let s=exactState(r),bad={tvl:false,change:false,days:false};
const num=v=>{const raw=String(v==null?'':v).trim();if(raw==='')return null;const x=Number(raw);return isFinite(x)?x:NaN;};
function calc(){
const res=valueOfState(r,s);
el('#w-val').textContent=usd(res.value);
const others=R.filter(x=>x.slug!==r.slug),rank=1+others.filter(x=>x.implied_value_usd>res.value).length;
el('#w-rank').textContent='#'+rank+' of '+R.length;
const diff=res.value-r.implied_value_usd;
el('#w-diff').textContent=diff===0?'same':(diff>0?'+':'−')+usd(Math.abs(diff));
el('#w-tvl-v').textContent=short(s.tvl);
el('#w-7d-v').textContent=s.change==null?'missing → 1':(s.change>0?'+':s.change<0?'−':'')+Math.abs(s.change).toFixed(4)+'%';
el('#w-days-v').textContent=s.days==null?'missing → 1':s.days+' d';
const cl=s.change==null?null:Math.max(-50,Math.min(50,s.change));
el('#w-fac').textContent='base '+res.base.toFixed(6)+' · G '+res.g.toFixed(6)+' · M '+res.m.toFixed(6);
const rawBase=1e7*Math.exp(res.base),impBase=Math.round(rawBase),impMid=Math.round(rawBase*res.g);
const sg=v=>(v>0?'+':v<0?'−':'')+usd(Math.abs(v)),cls=v=>v>0?'pos':v<0?'neg':'';
el('#impact-base').textContent=usd(impBase);
el('#impact-g').textContent=sg(impMid-impBase);el('#impact-g').className='iv n '+cls(impMid-impBase);
el('#impact-m').textContent=sg(res.value-impMid);el('#impact-m').className='iv n '+cls(res.value-impMid);
const warn=[];
if(bad.tvl||!(s.tvl>0))warn.push('TVL must be above zero; the last valid TVL is used.');
if(bad.change)warn.push('7-day % must be a number; G uses the last valid value.');
if(bad.days||(s.days!=null&&s.days<0))warn.push('Days must be zero or more; the last valid days are used.');
if(s.change!=null&&Math.abs(s.change)>50){const sq=v=>(v>0?'+':v<0?'−':'')+Math.abs(v).toFixed(2)+'%';warn.push('7-day '+sq(s.change)+' clipped to '+sq(cl)+' inside G.');}
if(s.days!=null&&(s.days<0||s.days>100000))warn.push('Days out of range; M is clipped at 0.8–1.2.');
if(s.tvl!=null&&s.tvl>1e11)warn.push('TVL far beyond the training range; comparison with peers weakens.');
el('#w-warn').textContent=warn.join(' ');
const cc=CO.byCategory[r.category];
const aud=[['Category',r.category||'(none)',''],['Chains',(r.chains||[]).length,(r.chains||[]).join(', ')],
['TVL',s.tvl,'contribution '+res.parts.size.toFixed(6)],['7-day',s.change==null?'missing':s.change+'%','G '+res.g.toFixed(6)],
['Days',s.days==null?'missing':s.days+' d','M '+res.m.toFixed(6)],['Intercept coef',CO.intercept.toFixed(9),'contribution '+res.parts.intercept.toFixed(6)],
['Category coef',cc!=null?cc.toFixed(9):'0 (unknown)',res.parts.cat.toFixed(6)],['Base log',res.base.toFixed(9),'value '+usd(res.value)],
['Rank band','P10–P90','#'+r.refit.rank_band.p10+'–#'+r.refit.rank_band.p90]];
el('#w-audit').innerHTML='<table class=tbl><tr><th>Input<th>Raw<th>Contribution</tr>'+aud.map(x=>'<tr><td>'+esc(x[0])+'<td class=n>'+esc(x[1])+'<td class=n>'+esc(x[2])+'</tr>').join('')+'</table>';
}
t.oninput=()=>{const v=num(t.value);bad.tvl=!(v>0);if(v!=null&&v>0){s.tvl=v;bad.tvl=false;}calc();};
c7.oninput=()=>{const v=num(c7.value);bad.change=v!=null&&!isFinite(v);if(isFinite(v)||v==null)s.change=v;calc();};
dy.oninput=()=>{const v=num(dy.value);bad.days=v!=null&&(v<0||!isFinite(v));if(v==null||(isFinite(v)&&v>=0))s.days=v;calc();};
el('#w-reset').onclick=()=>{s=exactState(r);bad.tvl=bad.change=bad.days=false;
t.value=String(r.raw.tvl_usd);c7.value=r.raw.change_7d==null?'':String(r.raw.change_7d);dy.value=r.age.status==='known'?String(r.age.days):'';
calc();};
calc();
}
function bindBudget(r){
const KEYS=['b-cap','b-days','b-rate','b-fee','b-hours'];if(!el('#b-cap'))return;
const as=(r.scenario&&r.scenario.assumptions)||{};
const dflt={'b-cap':as.simulated_capital_usd||1500,'b-days':as.simulated_days||30,'b-rate':as.annual_cost_pct||5,'b-fee':as.extra_fee_usd||10,'b-hours':as.hourly_rate_usd||60};
function calc(){
const v={},bad=[];
KEYS.forEach(k=>{const n=el('#'+k),raw=n?String(n.value).trim():'';const x=raw===''||!/^-?(\d+\.?\d*|\.\d+)(e-?\d+)?$/i.test(raw)?NaN:Number(raw);if(!isFinite(x)||x<0)bad.push(k);v[k]=x;});
const err=el('#b-err');
if(bad.length){err.textContent='Enter zero or a positive number for: '+bad.join(', ')+'.';['#b-study','#b-carry','#b-feev','#b-be','#b-bps'].forEach(id=>{el(id).textContent='—';});return;}
err.textContent='';
const w=(r.scenario&&r.scenario.assumptions.study_minutes)||0;
const study=(w/60)*v['b-hours'],carry=v['b-cap']*(v['b-rate']/100)*(v['b-days']/365),be=study+carry+v['b-fee'],value=r.refit.implied_value_usd;
el('#b-study').textContent=w+' min · '+usd2(study);
el('#b-carry').textContent=usd2(carry);
el('#b-feev').textContent=usd2(v['b-fee']);
el('#b-be').textContent=usd2(be);
el('#b-bps').textContent=value>0?(Math.round(be*100)/100/value*10000).toFixed(6)+' bps':'—';
}
KEYS.forEach(k=>{const n=el('#'+k);if(n)n.oninput=calc;});
const rst=el('#b-reset');if(rst)rst.onclick=()=>{KEYS.forEach(k=>{el('#'+k).value=String(dflt[k]);});calc();};
calc();
}
function renderModel(){
const box=el("#model");
if(box.dataset.done)return;
if(!RP.ok||!RP.score){box.innerHTML='<h2>Model</h2><p>The in-browser refit reported errors, so no model metrics are shown here. See the verification line on the board.</p>';box.dataset.done='1';return;}
const [n,expMed,within]=RP.score,rows=RP.holdouts;
const by=new Map();lib.forEach(x=>by.set(x.slug,x));
const rec=rows.map(([slug,bucket,pred,act])=>{const p=by.get(slug)||{};return{slug,bucket,pred,act,name:p.name||slug,base:p.baseline};});
const err=x=>Math.abs(Math.log(x.pred/x.act));
const beats=rec.filter(x=>x.base!=null&&err(x)<Math.abs(Math.log(x.base/x.act))).length;
const topBy=f=>rec.slice().sort((x,y)=>f(y)-f(x)).slice(0,10).map(x=>x.slug);
const overlap=topBy(x=>x.act).filter(s=>topBy(x=>x.pred).includes(s)).length;
rec.sort((x,y)=>err(y)-err(x));
const worst=rec[0];
const mini=el("#heroside .mini"),tb=mini?mini.outerHTML.split("mini").join("tbl"):"";
const body=rec.map(x=>`<tr${err(x)>Math.log(3)?' class=hot':''}><td>${esc(x.name)}<td class=r>b${x.bucket}<td class=r>${usd(x.act)}<td class=r>${usd(x.pred)}<td class=r>${x.base==null?'—':usd(x.base)}<td class=r>${Math.exp(err(x)).toFixed(2)}×`).join("");
const sum=`<div class=sumbox><div><span>exp(median |ln|)</span><b>${expMed.toFixed(4)}×</b></div><div><span>within 3×</span><b>${within} of ${n}</b></div><div><span>beats legacy</span><b>${beats} of ${n}</b></div><div><span>Top-10 overlap</span><b>${overlap} of 10</b></div></div>`;
const why=`<p>base = ridge on ln(mcap/1e7) − ln G − ln M: standardised ln(TVL/1e8), ln(1+chains) and one column per category. 20 Huber passes, first unweighted; a missing 7d or tracking start takes 1 and is flagged. days is listed-tracking age (known or unknown), not proof a token was absent. 128 deduplicated priced rows give 90 training rows; 120 resampled refits give the P10–P90 bands, stability rather than a launch probability.</p><p>The three folds hold one target, a whole protocol family, and newer listings. Leave-one-out and the cohort improve; whole family is close to the no-factor fit, which is slightly better there. Settings were compared on this snapshot, so the choice is exploratory, not a forecast.</p><p>Largest miss: ${esc(worst.name)}, actual ${usd(worst.act)} against ${usd(worst.pred)}.</p>`;
box.innerHTML="<h2>Model</h2>"+tb+"<div class=inner><h3>How the value is built</h3>"+el(".formula").outerHTML+why+sum+"</div>"+'<div class=scroll><table class="tbl audit-tbl"><tr><th>Protocol<th>Fold<th class=r>Actual<th class=r>Replayed<th class=r>Legacy<th class=r>Error</tr>'+body+"</table></div>";
box.dataset.done="1";
}
function exTable(kindFilter,qid,lid,cid){
var rows=EX.filter(kindFilter);
var q=el(qid),list=el(lid),cnt=el(cid);
function draw(){
var v=(q.value||"").toLowerCase();
var hits=rows.filter((e)=>{return!v||(e.slug +" " + e.name +" " +(e.category||"")+" " +(e.symbol||"")+" " +(e.gecko_id||"")+" " +(e.reason||"")).toLowerCase().indexOf(v)>=0;});
cnt.innerHTML="<b>" + hits.length +"</b> of " + rows.length;
list.innerHTML='<div class=scroll><table class=tbl><tr><th>Protocol<th class=r>TVL<th class=r>MCap<th>Symbol<th>Why excluded</tr>' + hits.map((e)=>{
return'<tr><td><b>' + esc(e.name)+'</b><br><span class=note>' + esc(e.slug)+' · ' + esc(e.category||'-')+(e.gecko_id?' · ' + esc(e.gecko_id):'')+'</span><td class=r>' + short(e.tvl_usd)+'<td class=r>' +(e.mcap_usd==null||!(e.mcap_usd>0)?'—':short(e.mcap_usd))+'<td>' + esc(e.symbol||'—')+'<td>' + esc(e.reason||'')+'</tr>';
}).join("")+"</table></div>";
}
q.oninput=draw;
draw();
}
const exView=(id,title,lede,keep,q,list,cnt)=>{
el("#" + id).innerHTML='<h2>' + title +'</h2><p class=lede>' + lede +'</p><div class=bar><label class=srch><input id="' + q.slice(1)+'" type=search placeholder="Search" aria-label="Search ' + title +'"></label><span class=cnt id="' + cnt.slice(1)+'"></span></div><div id="' + list.slice(1)+'"></div>';
exTable(keep,q,list,cnt);
};
const renderRecords=()=>exView("records","Token records","These record a gecko id or symbol, so they are not launch candidates; the snapshot does not show whether the token trades.",(e)=>e.kind==="has_token","#rq","#rlist","#rc");
const renderOther=()=>exView("excluded","Other exclusions","Bridges, wrapped and staked lines, exchanges and older version siblings, excluded by snapshot record.",(e)=>e.kind!=="has_token","#oq","#olist","#oc");
function audit(){
const bad=[];
let steps=0;
if(!RP.ok)bad.push(...(RP.errors||[]).slice(0,6));
if(!RS||!Object.keys(RS).length)bad.push("replay: no values");
R.forEach((r,i)=>{
if(RS[r.slug]!==r.implied_value_usd)bad.push("refit value " + r.slug);
if(RP.ranks&&RP.ranks[r.slug]!==r.rank)bad.push("refit rank " + r.slug);
if(valueOfState(r,exactState(r)).value!==r.implied_value_usd)bad.push("value " + r.slug);
if(r.rank!==i + 1)bad.push("rank " + r.slug);
if(i&&R[i - 1].implied_value_usd<r.implied_value_usd)bad.push("order " + r.slug);
const fs=r.farm_steps||[],sc=r.scenario||{},a=sc.assumptions||{};
steps +=fs.length;
if(fs.length!==7||fs.some((x)=>x.cost_usd!==0))bad.push("steps " + r.slug);
const mins=fs.reduce((t,x)=>t + x.minutes,0);
if(mins!==a.study_minutes)bad.push("minutes " + r.slug);
const be=Math.round((mins*a.hourly_rate_usd/60 + a.simulated_capital_usd*a.annual_cost_pct/100*a.simulated_days/365 + a.extra_fee_usd)*100)/100;
if(!isFinite(be)||Math.abs(be - sc.break_even_usd)>0.005)bad.push("cost " + r.slug);
});
(RP.watchlist||[]).forEach(([x,n])=>{const r=R.find((q)=>q.slug===x);if(!r||!r.on_watchlist||n!==r.rank)bad.push("refit watchlist " + x);});
const wl=R.filter((r)=>r.on_watchlist).length;
if(wl!==WATCH||wl!==SUM.watchlist_on_board||wl!==SUM.watchlist)bad.push("watchlist " + wl);
const all=R.concat(EX);
if(new Set(all.map((x)=>x.slug)).size!==all.length)bad.push("duplicate slug");
if(all.length!==SUM.protocols)bad.push("total " + all.length);
if(R.length!==SUM.candidates)bad.push("candidates " + R.length);
if(EX.length!==SUM.excluded)bad.push("excluded " + EX.length);
if(RECORDED + OTHER!==EX.length)bad.push("excluded split");
const ok=bad.length===0,box=el("#verify");
box.className="verify " +(ok?"ok":"bad");
box.textContent=ok
?R.length +"/" + R.length +" verified & repriced · " + steps.toLocaleString("en-US")+" steps · refit in browser " +(RP.score?RP.score[1].toFixed(4)+"×":"")+" · " + WATCH +" watchlist · " + CATS +" categories"
:"CHECK FAILED (" + bad.length +"): " + bad.slice(0,4).join(", ");
}
document.addEventListener("click",(ev)=>{
const t=ev.target,sort=t.closest("[data-sort]");
if(sort){const k=sort.getAttribute("data-sort");state.dir=state.key===k?-state.dir:1;state.key=k;head();render();return;}
const open=t.closest("[data-open]");
if(open)return openRow(open.getAttribute("data-open"));
const pt=t.closest("[data-point]");
if(pt){selectedSlug=pt.getAttribute("data-point");return render();}
const tr=t.closest("tr[data-slug]");
if(tr)return openRow(tr.getAttribute("data-slug"));
const nav=t.closest("[data-go]");
if(nav){
ev.preventDefault();
const preset=nav.getAttribute("data-preset");
if(preset==="")reset();
else if(preset){state.list=preset;el("#f-list").value=preset;render();}
go(nav.getAttribute("data-go"));
}
});
document.addEventListener("keydown",(ev)=>{
if(ev.key==="Escape"){if(view==="row"){show("board");window.scrollTo(0,backScroll);}else if(view!=="board")go("board");return;}
const slug=document.activeElement&&document.activeElement.getAttribute&&document.activeElement.getAttribute("data-slug");
if(ev.key==="Enter"&&slug){ev.preventDefault();openRow(slug);}
});
[["#q","q","input",true],["#f-cat","cat","change"],["#f-chain","chain","change"],["#f-list","list","change"],["#f-dec","dec","change"]].forEach(([id,key,ev,trim])=>
el(id).addEventListener(ev,(e)=>{state[key]=trim?e.target.value.trim():e.target.value;render();}));
const peersBtn=el("#f-peers");
peersBtn.addEventListener("click",()=>{
state.peers=!state.peers;
peersBtn.setAttribute("aria-pressed",String(state.peers));
peersBtn.className="btn" +(state.peers?" primary":"");
render();
});
el("#reset").addEventListener("click",reset);
audit();
head();
render();
show("board");
})();
