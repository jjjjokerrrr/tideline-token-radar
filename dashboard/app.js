(()=>{
"use strict";
const $=(s,r)=>(r||document).querySelector(s);
const esc=(v)=>String(v==null?"":v).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '\"':'&quot;'}[c]));
const int=new Intl.NumberFormat("en-US",{maximumFractionDigits:0});
const cashf=new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",minimumFractionDigits:2,maximumFractionDigits:2});
const T=(window.T={});
T.esc=esc;
T.usd=(n)=>(n==null||!isFinite(n)?"—":"$"+int.format(n));
T.cash=(n)=>(n==null||!isFinite(n)?"—":cashf.format(n));
T.short=(n)=>(n==null || !isFinite(n)?"—":n>=1e9?(n / 1e9).toFixed(1)+"B":n>=1e6?(n / 1e6).toFixed(1)+"M":n>=1e3?(n / 1e3).toFixed(1)+"K":String(Math.round(n)));
const LABEL={"Short":"Below cost","Fragile":"Fragile","Holds":"Holds","Verify ID":"Verify ID","No unit":"No unit","Proxy off":"Proxy off"};
const CLS={"Short":"short","Fragile":"fragile","Holds":"holds","Verify ID":"verify","No unit":"unit","Proxy off":"proxy"};
T.tag=(row)=>tagOf(row);
T.D;T.rp=null;T.rows=[];T.list=[];T.page="board";T.slug=null;T.top=0;
T.v={q:"",cat:"",chain:"",action:"",watch:false};
T.econ=false;
const DEF=()=>({pool:1,eligible:25,capital:1500,hour:60,apr:5,fee:10,notional:false,tvl:{}});
T.s=DEF();
let sortKey="pos",sortDir=1;
const VALUES=[["pos","#","n"],["name","Protocol","p"],["tvl","TVL $","r"],["chg","7D","r"],["days","Days","r"],["value","Implied $","r"],["peers","Peers","r"],["top","Band · Top 10","r"]];
const PAPER=[["pos","#","n"],["name","Protocol","p"],["need","Need %","r"],["baseNet","Net @1%","r"],["stress","Half pool","r"],["netHour","Net / h","r"],["net","Net $","r"],["act","Test","t"]];
const chg=(r)=>(r.raw&&r.raw.change_7d!=null?r.raw.change_7d:null);
const days=(r)=>(r.age&&r.age.status==="known"?Math.round(r.age.days):null);
const bill=(r)=>(r.bill&&!r.bill.blocked?r.bill:null);
const RAW={pos:r=>r.pos,name:r=>r.name.toLowerCase(),tvl:r=>r.t,chg:r=>chg(r),days:r=>days(r),value:r=>r.value,peers:r=>r.peers,top:r=>r.top10,act:r=>r.bill?r.bill.tag:null};
const val=(r,k)=>RAW[k]?RAW[k](r):(k==="need"||k==="baseNet"||k==="stress"||k==="netHour"||k==="net"?(bill(r)?r.bill[k]:null):null);
function filtered(){
const q=T.v.q.trim().toLowerCase();
return T.rows.filter((r)=>{
if(q&&!(r.name+" "+r.slug+" "+(r.category||"")+" "+(r.chains||[]).join(" ")).toLowerCase().includes(q))return false;
if(T.v.cat&&(r.category||"(none)")!==T.v.cat)return false;
if(T.v.chain&&!(r.chains||[]).includes(T.v.chain))return false;
if(T.v.action&&(!r.bill||r.bill.tag!==T.v.action))return false;
if(T.v.watch&&!r.on_watchlist)return false;
return true;
});
}
function sorted(list){
return list.slice().sort((a,b)=>{
const x=val(a,sortKey),y=val(b,sortKey);
if(x==null&&y==null)return 0;
if(x==null)return 1;
if(y==null)return -1;
if(x<y)return -sortDir;
if(x>y)return sortDir;
return a.pos - b.pos;
});
}
function head(){
$("#head").innerHTML="<tr>"+(T.econ?PAPER:VALUES).map((c)=>{
const on=sortKey===c[0];
const sort=on?" aria-sort="+(sortDir>0?"ascending":"descending"):"";
return"<th"+(c[2]?" class="+c[2]:"")+(on?" data-on=1":"")+sort+"><button data-sort="+c[0]+">"+c[1]+(on?(sortDir>0?" ↑":" ↓"):"")+"</button></th>";
}).join("")+"</tr>";
}
const signed=(v)=>{if(v==null)return'<span class=dash>\u2014</span>';return'<span class='+(v>=0?'pos':'neg')+'>'+esc(T.cash(v))+'</span>';};
const tagOf=(r)=>{if(!r.bill)return'<span class=dash>\u2014</span>';return'<span class="act '+CLS[r.bill.tag]+'">'+LABEL[r.bill.tag]+'</span>';};
const who=(r)=>{
const star=r.on_watchlist?'<i class=star title=Watchlist>★</i> ':'';
const flag=r.scenario&&r.scenario.guard?'<i class=flag title="Review flag">!</i> ':'';
const sub=esc(r.category||'no category')+' · '+esc((r.chains||[]).slice(0,2).join(', ')||'unrecorded');
return'<button class=name data-open='+T.esc(r.slug)+'>'+esc(r.name)+'</button><span>'+star+flag+sub+'</span>';
};
const dashRow=(r,cell)=>'<tr data-slug='+T.esc(r.slug)+(r.slug===T.slug?' class=sel':'')+'>'+'<td class=n>'+r.pos+'</td><td class=p>'+who(r)+'</td>'+cell+'</tr>';
function bodyRow(r){
if(T.econ){
const b=bill(r);
const d='<span class=dash>\u2014</span>';
const need=b?Number(b.need).toPrecision(4)+'%':d;
const cell='<td class=r>'+need+'</td><td class=r>'+signed(b?b.baseNet:null)+'</td><td class=r>'+signed(b?b.stress:null)+'</td><td class=r>'+signed(b?b.netHour:null)+'</td><td class=r>'+signed(b?b.net:null)+'</td><td>'+tagOf(r)+'</td>';
return dashRow(r,cell);
}
const c=chg(r),bar=T.top?Math.max(3,Math.round((r.value/T.top)*100)):50;
const d='<span class=dash>\u2014</span>';
const delta=c==null?d:'<span class='+(c>0?'pos':c<0?'neg':'')+'>'+(c>0?'+':'')+c.toFixed(1)+'%</span>';
const rank=r.top10==null?d:(r.p10+'\u2013'+r.p90+' · '+r.top10+'/120');
const peers=r.peers>1?r.peers:'<span class=thin>'+(r.peers==null?'\u2014':r.peers)+' thin</span>';
return dashRow(r,'<td class=r>'+T.short(r.t)+'</td><td class=r>'+delta+'</td><td class=r>'+(days(r)==null?'\u2014':days(r))+'</td>'+'<td class=r><span class=val>'+T.usd(r.value)+'<i><b style="width:'+bar+'%"></b></i></span></td>'+'<td class=r>'+peers+'</td><td class=r>'+rank+'</td>');
}
function stats(){
const open=T.list.filter((r)=>bill(r));
const cover=open.filter((r)=>r.bill.net>=0).length,hold=open.filter((r)=>r.bill.stress>=0).length;
const paused=T.list.length - open.length;
$("#stats").innerHTML="<span>"+open.length+"/"+T.list.length+" costable</span><span>"+cover+" cover</span><span>"+hold+" hold under a half pool</span><span>"+paused+" paused</span><span>"+esc(T.cash(T.s.capital))+" at "+T.s.eligible+"% of TVL</span>";
}
function chart(sel){
const pts=T.list.filter((r)=>r.t>0&&r.value>0);
if(!pts.length)return"<p>Nothing to plot.</p>";
const W=300,H=200,L=34,R=8,T0=8,B=22;
const lg=(v)=>Math.log10(Math.max(1,v));
const xs=pts.map((r)=>lg(r.t)),ys=pts.map((r)=>lg(r.value));
const x0=Math.floor(Math.min(...xs)),x1=Math.ceil(Math.max(...xs)),y0=Math.floor(Math.min(...ys)),y1=Math.ceil(Math.max(...ys));
const px=(v)=>L+((v - x0)/(x1 - x0||1))*(W - L - R - 12),py=(v)=>H - B -((v - y0)/(y1 - y0||1))*(H - T0 - B);
let s="";
for(let k=Math.ceil(x0);k<=Math.floor(x1);k++){
s+='<line class=gl x1='+px(k).toFixed(1)+' y1='+T0+' x2='+px(k).toFixed(1)+' y2='+(H - B)+' />';
s+='<text class=tk x='+px(k).toFixed(1)+' y='+(H - B+12)+" text-anchor=middle>"+T.short(Math.pow(10,k))+"</text>";
}
for(let k=Math.ceil(y0);k<=Math.floor(y1);k++){
s+='<line class=gl x1='+L+' y1='+py(k).toFixed(1)+' x2='+(W - R)+' y2='+py(k).toFixed(1)+' />';
s+='<text class=tk x=1 y='+py(k).toFixed(1)+'>'+T.short(Math.pow(10,k))+"</text>";
}
const e0=Math.max(Math.min(...ys),x0,y0),e1=Math.min(Math.max(...xs),Math.max(...ys),x1,y1);
s+='<line class=eq x1='+px(e0).toFixed(1)+' y1='+py(e0).toFixed(1)+' x2='+px(e1).toFixed(1)+' y2='+py(e1).toFixed(1)+' />';
for(const r of pts){
const cls="pt"+(r.on_watchlist?" w":"")+(r.slug===sel?" on":"");
s+='<circle class="'+cls+'" data-point='+T.esc(r.slug)+' cx='+px(lg(r.t)).toFixed(1)+' cy='+py(lg(r.value)).toFixed(1)+' r='+(r.slug===sel?5:3)+'><title>'+esc(r.name+" · TVL "+T.short(r.t)+" · value "+T.usd(r.value))+"</title></circle>";
}
return'<svg class=chart viewBox="0 0 300 200" role=img aria-label="TVL against conditional value, both log">'+s+'</svg>';
}
function side(){
if(!T.list.length){$("#side").innerHTML='<p class=dim>No row matches these filters.</p>';return;}
const r=T.list.find((x)=>x.slug===T.slug)||null;
let h='';
if(T.econ)h=pairTable();
else{
h='<h2>TVL vs. cap · USD log</h2>'+chart(T.slug)+'<p class=legend><span><i style="background:#d98a1f"></i>Watchlist</span><span><i style="background:#4fc0a8"></i>Extended</span><span>dashed = parity</span></p>';
if(!r){$("#side").innerHTML=h+'<p class=dim>Select a row for its evidence.</p>';return;}
const im=T.rp.by[r.slug]&&T.rp.by[r.slug].impact,peers=r.peers||0;
const peer=peers===0?'<b>Cross-sector only</b>':(peers<=1?'<b class=warn>Thin support</b>':'<b>'+peers+'</b> peers')+' · nearest '+(r.near?esc(r.near):'—')+(r.gap?' at ×'+Number(r.gap).toFixed(2):'');
h+='<h2><span class=num>#'+r.pos+'</span> '+esc(r.name)+'</h2><p class=big>'+T.usd(r.value)+'</p>'+
'<p>'+T.usd(r.base)+' × G '+Number(r.g).toFixed(4)+' × M '+Number(r.m).toFixed(4)+'</p>'+
"<p class=tiny>G from 7d "+(r.raw.change_7d==null?'not recorded':(r.raw.change_7d>0?'+':'')+r.raw.change_7d.toFixed(1)+'%')+" · M from "+(r.age.status==='known'?Math.round(r.age.days)+' days tracked':'unknown')+'</p>'+
'<p>Fit rank P10–90: '+r.p10+'–'+r.p90+' · top 10 in '+r.top10+'/120</p>'+(T.s.tvl[r.slug]!=null?"<p class=tiny>Fit and removal are on the snapshot TVL, not your edit.</p>":"")+
'<p>Snapshot peers: '+peer+'</p>'+
"<p>Most sensitive to "+(im?esc(im.slug):'—')+(im?'. Without it, the row reads '+T.usd(im.value)+' at #'+im.rank:'')+'</p>'+
'<p class=tiny>Fit spread ≠ odds of a launch.</p>'+
'<p><button class=tog data-open='+T.esc(r.slug)+'>Open the 7 steps</button></p>';
}
$("#side").innerHTML=h;
}
function pairTable(){
const ok=T.list.filter((x)=>bill(x));
const top=ok.slice().sort((a,b)=>b.value - a.value||a.pos - b.pos)[0];
if(!top)return'<h2>Value vs time</h2><p class=dim>Every match here is paused; nothing can be costed.</p>';
const byHour=(a,b)=>b.bill.netHour - a.bill.netHour||a.pos - b.pos;
const fast=ok.slice().sort(byHour)[0],same=fast.slug===top.slug;
const cols=same?[top]:[top,fast];
const head='<tr><th>'+cols.map((x)=>'<th class=r><button class=name data-open='+T.esc(x.slug)+'>'+esc(x.name)+'</button><span class=tiny>#'+x.pos+(same?' · Both leaders':x===top?' · Top value':' · Best net/h')+'</span>').join('')+'</tr>';
const r=(k,f)=>'<tr><td>'+k+cols.map((x)=>'<td class=r>'+f(x)).join('')+'</tr>';
const m=(v)=>v==null?'\u2014':esc(T.cash(v));
const body=[head,r('Implied',(x)=>T.usd(x.value)),r('Minutes',(x)=>x.farm_steps.reduce((n,s)=>n + s.minutes,0)),r('Cost',(x)=>m(x.bill.cost)),r('Net @1%',(x)=>signed(x.bill.baseNet)),r('Net now',(x)=>signed(x.bill.net)),r('Half pool',(x)=>signed(x.bill.stress)),r('Net / h',(x)=>signed(x.bill.netHour)),r('0 reward',(x)=>signed(x.bill.noReward)),r('Refits cover',(x)=>x.bill.cover+'/120'),r('Test',(x)=>tagOf(x))].join('');
const off=T.list.length - ok.length;
return'<h2>Value vs time</h2><p class=tiny>Below cost misses now. Fragile fails at half pool. Holds covers both.</p><table class=vmini>'+body+'</table><p class=tiny>Pool '+T.s.pool+'% · eligible '+T.s.eligible+'% · cap '+esc(T.cash(T.s.capital))+(off?' · '+off+' paused':'')+'. Paper assumption, not an allocation.</p>';
}
function banner(){
const D=T.D,s=D.summary||{},t=T.rp.tests||{},ex=D.excluded||[];
const total=D.snapshot.protocols.length,marked=ex.filter((x)=>x.kind==="has_token").length,aside=ex.length-marked;
T.watch=s.watchlist_on_board||0;T.ext=(s.candidates||T.rows.length)-T.watch;
const cell=(v,best)=>`<td class=r>${best?"<b>"+v+"</b>":v}</td>`;
const test=(n,label)=>{const f=t[n].full,v=t[n].tvl,low=v.median<f.median;
return`<tr><td>${label} <span class=dim>n ${f.n}</span>${cell(v.median.toFixed(2)+"×",low)}${cell(f.median.toFixed(2)+"×",!low)}</tr>`;};
$("#banner").innerHTML=`<div><h1>Token launch radar</h1><p>Market cap if issued · no launch date or reward assumed.</p><p>Missing markers do not prove a token is absent.</p></div>
<div class=grp><div class=big3><span><b>${total}</b>Records</span><span><b>${T.rows.length}</b>Ranked</span><span><b>${marked}</b>Token marked</span><span><b>${aside}</b>Set aside</span></div>
<div class=share><i style="flex:${T.rows.length};background:#84edcf"></i><i style="flex:${marked};background:#4fc0a8"></i><i style="flex:${aside};background:#d98a1f"></i></div>
<p class=tiny>★ ${T.watch}/${s.watchlist||T.watch} watchlist · ${T.ext} more · <a data-page=records>Records →</a></p></div>
<div><table class=mini><tr><th>Held out · median miss ↓<th class=r>TVL only<th class=r>Radar</th>${test("category","Sector out")}${test("family","5 buckets")}${test("dated","Later listings")}</table>
<p class=tiny>Lower is better · Refit in browser · <a data-page=model>Model checks →</a></p></div>`;
}
function checks(){
const D=T.D,rp=T.rp,snap=D.snapshot.protocols,sum=D.summary,bad=[];
const fail=(m)=>bad.push(m),by=new Map(snap.map((p)=>[p.slug,p])),w=new Set(D.snapshot.watchlist||[]);
if(!rp||!rp.ok)fail(...((rp&&rp.errors)||["replay failed"]).slice(0,2));
const mk=window.screenRadar?window.screenRadar(D):{ok:false,errors:["marker.js missing"]};
if(!mk.ok)fail(...mk.errors.slice(0,2));
if(rp&&rp.train.length!==D.refit.training_rows)fail("train "+rp.train.length);
let steps=0;
for(const r of T.rows){
const p=by.get(r.slug);if(!p){fail("row "+r.slug);continue;}
if(p.tvl_usd!==r.raw.tvl_usd)fail("tvl "+r.slug);
if(w.has(r.slug)!==r.on_watchlist)fail("watch "+r.slug);
const st=r.farm_steps,as=r.scenario.assumptions;steps+=st.length;
if(st.length!==7||st.some((x)=>!(x.minutes>0)||x.minutes!==Math.round(x.minutes))||st.reduce((n,x)=>n+x.minutes,0)!==as.study_minutes)fail("minutes "+r.slug);
if(st.some((x)=>x.cost_usd!==0)||st.reduce((n,x)=>n+x.paper_ops,0)!==r.scenario.trial.tx)fail("ops "+r.slug);
if(Math.abs(st.reduce((n,x)=>n+x.paper_fee_usd,0)-as.extra_fee_usd)>1e-6)fail("fee "+r.slug);
}
const all=T.rows.concat(D.excluded);
if(sum.protocols!==snap.length||all.length!==snap.length||sum.candidates!==T.rows.length||sum.watchlist!==w.size||new Set(all.map((r)=>r.slug)).size!==all.length)fail("coverage");
$("#checks").className=bad.length?"checks bad":"checks";
$("#checks").innerHTML=bad.length?("<b>Checks failed.</b> "+esc(bad.slice(0,3).join("; "))):("<b>OK</b><span>"+T.rows.length+" repriced</span><span>"+rp.train.length+" training rows</span><span>"+rp.reps+" refits</span><span>"+steps.toLocaleString("en-US")+" steps · $0 paid</span><span>no marker ≠ tokenless</span>")}
function render(){
T.rows=T.rp.run(T.s);
for(const r of T.rows){const e=T.rp.by[r.slug];if(e){r.peers=e.peers;r.near=e.near;r.gap=e.gap;r.p10=e.p10;r.p90=e.p90;r.top10=e.top10;}}
T.top=T.rows.length?Math.max(...T.rows.map((r)=>r.value)):0;
T.list=sorted(filtered());
if(T.page==="board"&&!T.list.some((r)=>r.slug===T.slug))T.slug=T.list.length?T.list[0].slug:null;
syncPool();
const md=$("#mode");
if(md){md.textContent=T.econ?"Paper test → Values":"Values → Paper test";md.setAttribute("aria-pressed",String(T.econ));}
head();
$("#body").innerHTML=T.list.map(bodyRow).join("");
$("#empty").hidden=T.list.length>0;
$("#count").textContent=T.list.length+" of "+T.rows.length;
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
document.querySelectorAll(".tab").forEach((b)=>{if(b.dataset.page===page)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");});
const board=page==="board";
$("#board").hidden=!board;
$("#other").hidden=board;
if(board)render();
else if(typeof T.view==="function")T.view(page,$("#other"));
if(window.scrollTo)window.scrollTo(0,0);
}
T.render=render;
T.go=go;
T.resetS=()=>{T.s=DEF();syncPool();render();};
T.exportRows=()=>T.list.map((r)=>({slug:r.slug,name:r.name,snappos:r.rank,pos:r.pos,t:r.t,value:r.value,bill:r.bill,tag:r.bill&&r.bill.tag,peers:r.peers,near:r.near,gap:r.gap,steps:window.paperSteps(r,T.s)}));
function fillSelects(){
const cats=[...new Set(T.rows.map((r)=>r.category||"(none)"))].sort();
const chains=[...new Set(T.rows.flatMap((r)=>r.chains||[]))].sort();
$("#cat").innerHTML='<option value="">All categories</option>'+cats.map((c)=>'<option value="'+T.esc(c)+'">'+esc(c)+"</option>").join("");
$("#chain").innerHTML='<option value="">All chains</option>'+chains.map((c)=>'<option value="'+T.esc(c)+'">'+esc(c)+"</option>").join("");
$("#action").innerHTML='<option value="">Any paper state</option>'+["Short","Fragile","Holds","Verify ID","No unit","Proxy off"].map((c)=>'<option value="'+c+'">'+LABEL[c]+"</option>").join("");
}
function wire(){
$("#q").oninput=(e)=>{T.v.q=e.target.value;render();};
["cat","chain","action"].forEach((id)=>{$("#"+id).onchange=(e)=>{T.v[id]=e.target.value;render();};});
$("#watch").onclick=()=>{T.v.watch=!T.v.watch;$("#watch").setAttribute("aria-pressed",String(T.v.watch));render();};
$("#clear").onclick=()=>{T.v={q:"",cat:"",chain:"",action:"",watch:false};$("#q").value="";["cat","chain","action"].forEach((id)=>{$("#"+id).value="";});$("#watch").setAttribute("aria-pressed","false");render();};
$("#pool").oninput=(e)=>{T.s.pool=Number(e.target.value);syncPool();render();};
$("#mode").onclick=()=>{if(T.econ){sortKey="pos";sortDir=1;}else{sortKey="netHour";sortDir=-1;}T.econ=!T.econ;render();};
$("#reset").onclick=()=>T.resetS();
$("#up").onclick=()=>window.scrollTo(0,0);
$("#export").onclick=()=>{
const blob=new Blob([JSON.stringify({as_of:(T.D&&T.D.summary&&T.D.summary.as_of)||"",assumptions:T.s,rows:T.exportRows()},null,2)],{type:"application/json"});
const a=document.createElement("a");
a.href=URL.createObjectURL(blob);
a.download="tideline-board.json";
a.click();
URL.revokeObjectURL(a.href);
};
document.addEventListener("click",(e)=>{
const t=e.target;
const s=t.closest&&t.closest("[data-sort]");
if(s){const k=s.dataset.sort;if(sortKey===k)sortDir=-sortDir;else{sortKey=k;sortDir=k==="pos"||k==="name"||k==="act"?1:-1;}render();return;}
const o=t.closest&&t.closest("[data-open]");
if(o){go("detail",o.dataset.open);return;}
const p=t.closest&&t.closest("[data-point]");
if(p){T.slug=p.dataset.point;render();return;}
const pg=t.closest&&t.closest("[data-page]");
if(pg){go(pg.dataset.page);return;}
const tr=t.closest&&t.closest("tr[data-slug]");
if(tr){T.slug=tr.dataset.slug;render();}
});
document.addEventListener("keydown",(e)=>{
if(e.key!=="Enter"||!e.target.closest)return;
const tr=e.target.closest("tr[data-slug]");
if(tr){T.slug=tr.dataset.slug;go("detail",tr.dataset.slug);}
});
}
function boot(){
T.D=window.TIDELINE;
if(!T.D){$("#checks").className="checks bad";$("#checks").textContent="data.js did not load";return;}
$("#asof").textContent=(T.D.summary&&T.D.summary.as_of)||"";
if(!window.replayRadar){$("#checks").className="checks bad";$("#checks").textContent="replay.js did not load";return;}
T.rp=window.replayRadar(T.D);
if(typeof T.rp.run!=="function"){$("#checks").className="checks bad";$("#checks").textContent="replay.js returned no run(s)";return;}
T.slug=null;
try{render();}catch(e){$("#checks").className="checks bad";$("#checks").textContent="render failed: "+(e&&e.message);return;}
fillSelects();
syncPool();
banner();
checks();
wire();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot);else boot();

})();
