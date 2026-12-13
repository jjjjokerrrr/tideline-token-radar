(()=>{
"use strict";
const $=(s,r)=>(r || document).querySelector(s);
const esc=(v)=>String(v==null?"":v).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\\\"":"&quot;"}[c]));
const int=new Intl.NumberFormat("en-US",{ maximumFractionDigits:0 });
const cashf=new Intl.NumberFormat("en-US",{ style:"currency",currency:"USD",minimumFractionDigits:2,maximumFractionDigits:2 });
const T=(window.T={});
T.esc=esc;
T.usd=(n)=>(n==null || !isFinite(n)?"—":"$"+ int.format(n));
T.cash=(n)=>(n==null || !isFinite(n)?"—":cashf.format(n));
T.short=(n)=>(n==null || !isFinite(n)?"—":n>=1e9?(n / 1e9).toFixed(1)+"B":n>=1e6?(n / 1e6).toFixed(1)+"M":n>=1e3?(n / 1e3).toFixed(1)+"K":String(Math.round(n)));
const VERB={ VERIFY:"Verify ID",TRACE:"Find peers",RECHECK:"Recheck",OBSERVE:"Observe",STUDY:"Read terms"};
T.tag=(row)=>{ const d=(row.scenario && row.scenario.decision)||"STUDY";return'<span class="act '+ d.toLowerCase()+'">'+(VERB[d]|| d)+"</span>";};
T.D;T.rp=null;T.rows=[];T.list=[];T.page="board";T.slug=null;T.top=0;
T.v={ q:"",cat:"",chain:"",action:"",watch:false };
const DEF=()=>({ pool:1,eligible:25,capital:1500,hour:60,apr:5,fee:10,notional:false,tvl:{} });
T.s=DEF();
let sortKey="pos",sortDir=1;
const COLS=[["pos","#","n"],["name","Protocol","p"],["tvl","TVL $","r"],["chg","7D","r"],["days","Days","r"],["value","Implied $","r"],["peers","Peers","r"],["act","Next",""]];
const chg=(r)=>(r.raw && r.raw.change_7d!=null?r.raw.change_7d:null);
const days=(r)=>(r.age && r.age.status==="known"?Math.round(r.age.days):null);
const bandOf=(r)=>(r.refit && r.refit.rank_band?r.refit.rank_band:null);
const has=(p)=>p.gecko_id!=null || p.symbol!=null;
const val=(r,k)=>(k==="net"?(r.bill && !r.bill.blocked?r.bill.net:null):k==="cover"?(r.bill && !r.bill.blocked?r.bill.cover:null):k==="tvl"?r.t:k==="chg"?chg(r):k==="days"?days(r):k==="value"?r.value:k==="peers"?r.refit.category_peers:k==="act"?(r.scenario && r.scenario.decision)||"":k==="name"?r.name.toLowerCase():r.pos);
function filtered(){
const q=T.v.q.trim().toLowerCase();
return T.rows.filter((r)=>{
if(q && !(r.name +" "+ r.slug +" "+(r.category ||"")+" "+(r.chains ||[]).join(" ")).toLowerCase().includes(q))return false;
if(T.v.cat &&(r.category ||"(none)")!==T.v.cat)return false;
if(T.v.chain && !(r.chains ||[]).includes(T.v.chain))return false;
if(T.v.action &&((r.scenario && r.scenario.decision)||"")!==T.v.action)return false;
if(T.v.watch && !r.on_watchlist)return false;
return true;
});
}
function sorted(list){
return list.slice().sort((a,b)=>{
const x=val(a,sortKey),y=val(b,sortKey);
if(x==null && y==null)return 0;
if(x==null)return 1;
if(y==null)return -1;
if(x < y)return -sortDir;
if(x > y)return sortDir;
return a.pos - b.pos;
});
}
const isFiltered=()=>!!(T.v.q || T.v.cat || T.v.chain || T.v.action || T.v.watch);
function netCell(r){
if(r.bill.blocked || r.bill.net==null)return'<span class=dash>—</span>';
return'<span class='+(r.bill.net>=0?"pos":"neg")+">"+ esc(T.cash(r.bill.net))+"</span>";
}
function head(){
const extra=isFiltered()?'<th class=r><button data-sort=net>Net</button></th><th class=r><button data-sort=cover>Covers</button></th>':"";
$("#head").innerHTML="<tr>"+ COLS.map((c)=>{
const on=sortKey===c[0];
const sort=on?" aria-sort="+(sortDir > 0?"ascending":"descending"):"";
return"<th class="+ c[2]+ sort +"><button data-sort="+ c[0]+">"+ c[1]+(on?(sortDir > 0?" ↑":" ↓"):"")+"</button></th>";
}).join("")+ extra +"</tr>";
}
function bodyRow(r){
const c=chg(r),b=bandOf(r);
const flag=isFiltered();
const extra=flag?"<td class=r>"+ netCell(r)+"</td><td class=r>"+(r.bill.blocked?'<span class=dash>—</span>':r.bill.cover +"/120")+"</td>":"";
const bar=T.top?Math.max(3,Math.round((r.value / T.top)* 100)):50;
const who='<button class=name data-open='+ T.esc(r.slug)+">"+ esc(r.name)+"</button><span>"+
(r.on_watchlist?'<i class=star title=Watchlist>★</i> ':"")+(r.scenario && r.scenario.guard?'<i class=flag title="Review flag">!</i> ':"")+
esc(r.category ||"no category")+" · "+ esc((r.chains ||[]).slice(0,2).join(", ")||"unrecorded")+"</span>";
const delta=c==null?'<span class=dash>—</span>':'<span class='+(c > 0?"pos":c < 0?"neg":"")+">"+(c > 0?"+":"")+ c.toFixed(1)+"%</span>";
return'<tr data-slug='+ T.esc(r.slug)+(r.slug===T.slug?" class=sel":"")+'>'+
"<td class=n>"+ r.pos +"</td><td class=p>"+ who +"</td>"+
'<td class=r>'+ T.short(r.t)+"</td><td class=r>"+ delta +"</td>"+
'<td class=r>'+(days(r)==null?"—":days(r))+"</td>"+
'<td class=r><span class=val>'+ T.usd(r.value)+'<i><b style="width:'+ bar +'%"></b></i></span></td>'+
'<td class=r>'+ r.refit.category_peers +"</td><td>"+ T.tag(r)+"</td>"+ extra +"</tr>";
}
function stats(){
const flag=isFiltered();
const open=T.list.filter((r)=>!r.bill.blocked && r.bill.net!=null);
const cover=open.filter((r)=>r.bill.net>=0).length;
const nets=open.map((r)=>r.bill.net).sort((a,b)=>a - b);
const m=nets.length?(nets.length % 2?nets[(nets.length - 1)/ 2]:(nets[nets.length / 2 - 1]+ nets[nets.length / 2])/ 2):null;
$("#stats").innerHTML="<span>"+ open.length +"/"+ T.list.length +" costable</span>"+
"<span>median net "+ esc(T.cash(m))+"</span><span>"+ cover +" cover costs</span><span>"+(T.list.length - open.length)+" paused</span>"+
"<span>eligible "+ T.s.eligible +"% · capital "+ esc(T.cash(T.s.capital))+"</span>";
}
function chart(sel){
const pts=T.list.filter((r)=>r.t > 0 && r.value > 0);
if(!pts.length)return"<p>Nothing to plot.</p>";
const W=300,H=200,L=34,R=8,T0=8,B=22;
const lg=(v)=>Math.log10(Math.max(1,v));
const xs=pts.map((r)=>lg(r.t)),ys=pts.map((r)=>lg(r.value));
const x0=Math.floor(Math.min(...xs)),x1=Math.ceil(Math.max(...xs)),y0=Math.floor(Math.min(...ys)),y1=Math.ceil(Math.max(...ys));
const px=(v)=>L +((v - x0)/(x1 - x0 || 1))*(W - L - R - 12),py=(v)=>H - B -((v - y0)/(y1 - y0 || 1))*(H - T0 - B);
let s="";
for(let k=Math.ceil(x0);k<=Math.floor(x1);k++){
s +='<line class=gl x1='+ px(k).toFixed(1)+' y1='+ T0 +' x2='+ px(k).toFixed(1)+' y2='+(H - B)+' />';
s +='<text class=tk x='+ px(k).toFixed(1)+' y='+(H - B + 12)+" text-anchor=middle>"+ T.short(Math.pow(10,k))+"</text>";
}
for(let k=Math.ceil(y0);k<=Math.floor(y1);k++){
s +='<line class=gl x1='+ L +' y1='+ py(k).toFixed(1)+' x2='+(W - R)+' y2='+ py(k).toFixed(1)+' />';
s +='<text class=tk x=1 y='+ py(k).toFixed(1)+'>'+ T.short(Math.pow(10,k))+"</text>";
}
const e0=Math.max(Math.min(...ys),x0,y0),e1=Math.min(Math.max(...xs),Math.max(...ys),x1,y1);
s +='<line class=eq x1='+ px(e0).toFixed(1)+' y1='+ py(e0).toFixed(1)+' x2='+ px(e1).toFixed(1)+' y2='+ py(e1).toFixed(1)+' />';
for(const r of pts){
const cls="pt"+(r.on_watchlist?" w":"")+(r.slug===sel?" on":"");
s +='<circle class="'+ cls +'" data-point='+ T.esc(r.slug)+' cx='+ px(lg(r.t)).toFixed(1)+' cy='+ py(lg(r.value)).toFixed(1)+' r='+(r.slug===sel?5:3)+'><title>'+ esc(r.name +" · TVL "+ T.short(r.t)+" · value "+ T.usd(r.value))+"</title></circle>";
}
return'<svg class=chart viewBox="0 0 300 200" role=img aria-label="TVL against conditional value, both log">'+ s +'</svg>';
}
function side(){
const r=T.list.find((x)=>x.slug===T.slug)|| null;
let h="<h2>TVL vs. value · USD log</h2>"+ chart(T.slug)+'<p class=legend><span><i style="background:#d98a1f"></i>Watchlist</span><span><i style="background:#4fc0a8"></i>Extended</span><span>dashed = parity</span></p>';
if(r){
const f=r.refit.factors || {},b=bandOf(r);
h +="<h2>"+ esc(r.name)+"</h2><p>"+ T.usd(r.value)+" · #"+ r.pos +(b?" · band #"+ b.p10 +"–#"+ b.p90:"")+"</p>";
h +='<p>'+ esc(((r.scenario && r.scenario.decision_reason)||"")+(r.scenario && r.scenario.guard?" · flag: "+ r.scenario.guard:""))+'</p>';
h +="<p>base "+ T.usd(f.base_value)+" × G "+ Number(f.g || 1).toFixed(4)+" × M "+ Number(f.m || 1).toFixed(4)+"</p>";
h +="<p>"+ r.refit.category_peers +" same-category comparables</p>";
h +="<p>"+(r.bill.blocked?'<span class=vbad>'+ esc(r.bill.blocked)+"</span>":"net "+ esc(T.cash(r.bill.net))+" · covers "+ r.bill.cover +"/120")+"</p>";
h +='<p><button class=tog data-open='+ T.esc(r.slug)+'>Open detail</button></p>';
} else h +="<p class=dim>Select a row to read its factors.</p>";
$("#side").innerHTML=h;
}
function banner(){
const D=T.D,s=D.summary || {},c=(D.refit && D.refit.contrast)|| {};
const fam=c.family || {},dat=c.dated || {};
const total=D.snapshot?D.snapshot.protocols.length:0;
T.watch=s.watchlist_on_board || 0;
T.ext=(s.candidates || T.rows.length)- T.watch;
const row=(n,x)=>(x && x.v7 && x.v8?"<tr><td>"+ n +'<td class=r>×'+ x.v7.median_exp.toFixed(2)+" → ×"+ x.v8.median_exp.toFixed(2)+'<td class=r>'+ x.v8.order_hits +"/"+ x.v8.pairs +"</tr>":"");
const ex=D.excluded ||[],marked=ex.filter((x)=>x.kind==="has_token").length,aside=ex.length - marked;
const counts="<div class=big3><span><b>"+ total +"</b>records</span><span><b>"+ T.rows.length +"</b>ranked</span><span><b>"+ marked +"</b>marked</span><span><b>"+ aside +"</b>set aside</span></div>";
const bar='<div class=share><i style="flex:'+(T.rows.length || 1)+';background:#84edcf"></i><i style="flex:'+(marked || 1)+';background:#4fc0a8"></i><i style="flex:'+(aside || 1)+';background:#d98a1f"></i></div>';
const mid='<div class=grp>'+ counts + bar +'<p class=tiny>★ '+ T.watch +"/"+((D.summary && D.summary.watchlist)|| T.watch)+" watchlist · "+ T.ext +" extended</p></div>";
const right='<div><table class=mini><tr><th>Tests<th class=r>median error<th class=r>hits</th>'+ row("Family "+((fam.v8 && fam.v8.targets)||""),fam)+ row("Newer "+((dat.v8 && dat.v8.targets)||""),dat)+"</table><p style=\"font-size:11.5px;color:#9fd3c7;margin:6px 0 0\">V7 → V8, lower is better</p></div>";
$("#banner").innerHTML='<div><h1>Token launch radar</h1><p>Conditional value of a launch for protocols that record no token. Not a forecast of launch or reward.</p></div>'+ mid + right;
}
function checks(){
const D=T.D,rp=T.rp,bad=[];
const snap=(D.snapshot && D.snapshot.protocols)||[];
const bySlug=new Map(snap.map((p)=>[p.slug,p]));
const watch=new Set((D.snapshot && D.snapshot.watchlist)||[]);
const sum=D.summary || {};
if(!rp || !rp.ok)bad.push(...((rp && rp.errors)||["replay failed"]).slice(0,4));
const mk=window.screenRadar?window.screenRadar(D):{ ok:false,errors:["marker.js missing"]};
if(!mk.ok)bad.push(...(mk.errors ||[]).slice(0,3));
if(rp && rp.train && rp.train.length!==86)bad.push("training rows "+ rp.train.length);
if(T.rows.length!==sum.candidates)bad.push("rows "+ T.rows.length +" of "+ sum.candidates);
for(const r of T.rows){
const p=bySlug.get(r.slug);
if(!p){ bad.push("row not in the snapshot: "+ r.slug);break;}
if(p.tvl_usd!==r.raw.tvl_usd){ bad.push("TVL differs: "+ r.slug);break;}
if(watch.has(r.slug)!==r.on_watchlist){ bad.push("watchlist differs: "+ r.slug);break;}
const st=r.farm_steps ||[],sc=r.scenario || {},tr=sc.trial || {},as=sc.assumptions || {};
if(st.length!==7){ bad.push("steps "+ r.slug);break;}
const mins=st.reduce((x,y)=>x + y.minutes,0);
if(st.some((x)=>!(x.minutes > 0)|| x.minutes!==Math.round(x.minutes))|| mins!==as.study_minutes){ bad.push("minutes "+ r.slug);break;}
const ops=st.reduce((x,y)=>x + y.paper_ops,0),fee=st.reduce((x,y)=>x + y.paper_fee_usd,0);
if(ops!==tr.tx || Math.abs(fee - as.extra_fee_usd)> 1e-6 || st.some((x)=>x.cost_usd!==0)){ bad.push("paper cost "+ r.slug);break;}
}
const ex=D.excluded ||[],all=T.rows.concat(ex);
if(new Set(all.map((x)=>x.slug)).size!==all.length)bad.push("a slug appears twice");
if(all.length!==sum.protocols || snap.length!==sum.protocols)bad.push("groups do not add up");
if(watch.size!==sum.watchlist)bad.push("watchlist "+ watch.size +" of "+ sum.watchlist);
const steps=T.rows.reduce((x,r)=>x +(r.farm_steps ||[]).length,0);
$("#checks").className=bad.length?"checks bad":"checks";
$("#checks").innerHTML=bad.length?"<b>Checks failed.</b> "+ esc(bad.slice(0,3).join("; ")):
"<b>OK</b><span>"+ T.rows.length +" repriced</span><span>"+(rp.train ||[]).length +" training rows</span><span>"+ rp.reps +" refits</span><span>"+ steps.toLocaleString("en-US")+" steps · $0 paid</span><span>no marker ≠ tokenless</span>";
}

function render(){
T.rows=T.rp.run(T.s);
T.top=T.rows.length?Math.max(...T.rows.map((r)=>r.value)):0;
T.list=sorted(filtered());
if(T.page==="board" && !T.list.some((r)=>r.slug===T.slug))T.slug=T.list.length?T.list[0].slug:null;
syncPool();
head();
$("#body").innerHTML=T.list.map(bodyRow).join("");
$("#empty").hidden=T.list.length > 0;
$("#count").textContent=T.list.length +" of "+ T.rows.length;
stats();
side();
$("#up").hidden=false;
}
function syncPool(){
$("#pool").value=String(T.s.pool);
$("#poolv").textContent=Number(T.s.pool).toFixed(1).replace(/\.0$/,"")+"%";
}
function go(page,slug){
T.page=page;
if(slug)T.slug=slug;
document.querySelectorAll(".tab").forEach((b)=>{ if(b.dataset.page===page)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");});
const board=page==="board";
$("#board").hidden=!board;
$("#other").hidden=board;
if(board)render();
else if(typeof T.view==="function")T.view(page,$("#other"));
else $("#other").innerHTML="<h1>"+ esc(page)+"</h1><p>This page arrives with views.js.</p>";
window.scrollTo(0,0);
}
T.render=render;
T.go=go;
T.resetS=()=>{ T.s=DEF();syncPool();render();};
T.exportRows=()=>T.list.map((r)=>({ slug:r.slug,name:r.name,snappos:r.rank,pos:r.pos,t:r.t,value:r.value,base:r.base,g:r.g,m:r.m,bill:r.bill,steps:r.farm_steps }));
function fillSelects(){
const cats=[...new Set(T.rows.map((r)=>r.category ||"(none)"))].sort();
const chains=[...new Set(T.rows.flatMap((r)=>r.chains ||[]))].sort();
$("#cat").innerHTML='<option value="">All categories</option>'+ cats.map((c)=>'<option value="'+ T.esc(c)+'">'+ esc(c)+"</option>").join("");
$("#chain").innerHTML='<option value="">All chains</option>'+ chains.map((c)=>'<option value="'+ T.esc(c)+'">'+ esc(c)+"</option>").join("");
$("#action").innerHTML='<option value="">Any action</option>'+["VERIFY","TRACE","RECHECK","OBSERVE","STUDY"].map((c)=>'<option value="'+ c +'">'+ c +"</option>").join("");
}
function wire(){
$("#q").oninput=(e)=>{ T.v.q=e.target.value;render();};
["cat","chain","action"].forEach((id)=>{ $("#"+ id).onchange=(e)=>{ T.v[id]=e.target.value;render();};});
$("#watch").onclick=()=>{ T.v.watch=!T.v.watch;$("#watch").setAttribute("aria-pressed",String(T.v.watch));render();};
$("#clear").onclick=()=>{ T.v={ q:"",cat:"",chain:"",action:"",watch:false };$("#q").value="";["cat","chain","action"].forEach((id)=>{ $("#"+ id).value="";});$("#watch").setAttribute("aria-pressed","false");render();};
$("#pool").oninput=(e)=>{ T.s.pool=Number(e.target.value);syncPool();render();};
$("#reset").onclick=()=>T.resetS();
$("#up").onclick=()=>window.scrollTo(0,0);
$("#export").onclick=()=>{
const blob=new Blob([JSON.stringify({ as_of:(T.D && T.D.summary && T.D.summary.as_of)||"",assumptions:T.s,rows:T.exportRows()},null,2)],{ type:"application/json"});
const a=document.createElement("a");
a.href=URL.createObjectURL(blob);
a.download="tideline-board.json";
a.click();
URL.revokeObjectURL(a.href);
};
document.addEventListener("click",(e)=>{
const t=e.target;
const s=t.closest && t.closest("[data-sort]");
if(s){ const k=s.dataset.sort;if(sortKey===k)sortDir=-sortDir;else { sortKey=k;sortDir=k==="pos" || k==="name" || k==="act"?1:-1;} render();return;}
const o=t.closest && t.closest("[data-open]");
if(o){ go("detail",o.dataset.open);return;}
const p=t.closest && t.closest("[data-point]");
if(p){ T.slug=p.dataset.point;render();return;}
const pg=t.closest && t.closest("[data-page]");
if(pg){ go(pg.dataset.page);return;}
const tr=t.closest && t.closest("tr[data-slug]");
if(tr){ T.slug=tr.dataset.slug;render();}
});
document.addEventListener("keydown",(e)=>{
if(e.key!=="Enter" || !e.target.closest)return;
const tr=e.target.closest("tr[data-slug]");
if(tr){ T.slug=tr.dataset.slug;go("detail",tr.dataset.slug);}
});
}
function boot(){
T.D=window.TIDELINE;
if(!T.D){ $("#checks").className="checks bad";$("#checks").textContent="data.js did not load";return;}
$("#asof").textContent=(T.D.summary && T.D.summary.as_of)||"";
if(!window.replayRadar){ $("#checks").className="checks bad";$("#checks").textContent="replay.js did not load";return;}
T.rp=window.replayRadar(T.D);
if(typeof T.rp.run!=="function"){ $("#checks").className="checks bad";$("#checks").textContent="replay.js returned no run(s)";return;}
T.slug="onre";
render();
fillSelects();
syncPool();
banner();
checks();
wire();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot);else boot();

})();

