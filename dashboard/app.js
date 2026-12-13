(()=>{
"use strict";
const $=s=>document.querySelector(s);
const esc=v=>String(v??"").replace(/[&<>"]/g,c=>`&#${c.charCodeAt(0)};`);
const int=new Intl.NumberFormat("en-US",{maximumFractionDigits:0});
const cashf=new Intl.NumberFormat("en-US",{currency:"USD",minimumFractionDigits:2,style:"currency"});
const usd=n=>Number.isFinite(n)?"$"+int.format(n):"—";
const cash=n=>Number.isFinite(n)?cashf.format(n):"—";
const SI=[[1e9,"B"],[1e6,"M"],[1e3,"K"]];
const short=n=>{
if(!Number.isFinite(n))return "—";
const u=SI.find(([v])=>Math.abs(n)>=v);
return u?(n/u[0]).toFixed(2)+u[1]:String(Math.round(n));
};
const LABEL={Short:"Below cost",Fragile:"Base only",Holds:"Half covers","Verify ID":"Verify ID","No unit":"No unit","Proxy off":"Proxy off"};
const ACTIONS={near:"3+ peers, one ≤3×",young:"Tracked ≤90 days",missing:"Missing 7d or date",...LABEL};
const CLS={Short:"short",Fragile:"fragile",Holds:"holds","Verify ID":"verify","No unit":"unit","Proxy off":"proxy"};
const tag=r=>{
const k=r.bill?.tag;
return k?`<span class="act ${CLS[k]??""}">${esc(LABEL[k]??k)}</span>`:"";
};
const DEF=()=>({pool:1,eligible:25,capital:1500,hour:60,apr:5,fee:10,notional:false,tvl:{}});
const T=(window.T={esc,usd,cash,short,tag,D:window.TIDELINE,rp:null,econ:false,page:"board",slug:null,rows:[],list:[],s:DEF()});
const FILTER={q:"",cat:"",chain:"",action:"",watch:false};
const BILL={need:1,baseNet:1,stress:1,netHour:1,net:1};
const EX={name:r=>r.name.toLowerCase(),t:r=>r.t,tvl:r=>r.t,chg:r=>r.raw.change_7d,days:r=>r.age.status==="known"?r.age.days:null,top10:r=>r.top10,tag:r=>r.bill?.tag??null};
let key="pos",dir=1;
const field=(r,k)=>EX[k]?EX[k](r):BILL[k]?(r.bill&&!r.bill.blocked?r.bill[k]:null):r[k];
const near=r=>r.peers>=3&&r.gap<=3;
const young=r=>r.age.status==="known"&&r.age.days<=90;
const missing=r=>r.raw.change_7d==null||r.age.status!=="known";
const TESTS={near,young,missing};
const match=r=>{
const hay=(r.name+" "+r.slug+" "+(r.category??"")+" "+(r.chains??[]).join(" ")).toLowerCase();
const a=FILTER.action;
return(!FILTER.q||hay.includes(FILTER.q.trim().toLowerCase()))&&
(!FILTER.cat||(r.category??"(none)")===FILTER.cat)&&
(!FILTER.chain||r.chains?.includes(FILTER.chain))&&
(!FILTER.watch||!!r.on_watchlist)&&
(!a||(TESTS[a]?TESTS[a](r):r.bill?.tag===a));
};
const cmp=(a,b)=>{
const x=field(a,key),y=field(b,key);
if(x==null||y==null)return x==null&&y==null?a.pos-b.pos:x==null?1:-1;
return x===y?a.pos-b.pos:(x<y?-dir:dir);
};
const resetTop=()=>{
const box=$(".tablecol");
if(box)box.scrollTop=0;
};
function render(keepScroll){
T.rows=T.rp.run(T.s);
for(const r of T.rows){
const e=(r.fit=T.rp.by[r.slug]);
if(!e)continue;
for(const k of"peers gap near p10 p90 top10 lo hi prior prev".split(" "))r[k]=e[k];
r.lowNet=r.bill&&!r.bill.blocked&&e.value>0?r.bill.gross*(e.lo/e.value)-r.bill.cost:null;
}
T.list=T.rows.filter(match).sort(cmp);
if(T.page==="board"&&!T.list.some(r=>r.slug===T.slug))T.slug=T.list[0]?.slug??null;
draw();
if(!keepScroll)resetTop();
}
Object.assign(T,{render});
function firstDraw(){
if(T.banner)return;
const sn=T.D.snapshot,proto=sn.protocols,rows=T.rows,rp=T.rp,om=rp.omit;
const marked=proto.filter(p=>p.gecko_id!=null||p.symbol!=null).length,usable=proto.filter(p=>p.mcap_usd>0).length;
const aside=proto.length-rows.length-marked,wl=rows.filter(r=>r.on_watchlist).length,idn=rows.filter(r=>r.scenario.guard).length;
const kinds={};for(const x of T.D.excluded)kinds[x.kind]=(kinds[x.kind]||0)+1;
const order=["derivative","bridge","wrapped","version"],detail=order.filter(k=>kinds[k]).map(k=>kinds[k]+" "+k).join(" · ");
const off=rows.filter(r=>!r.on_watchlist&&r.raw.tvl_usd>=r.floor_usd).length,floor="$"+short(sn.floor_usd).replace(".00","");
const pct=n=>` style="width:${(100*n/proto.length).toFixed(2)}%"`;
const names={category:"Sector",family:"Family",dated:"Earlier only",first:"First chain"};
const proof=Object.keys(names).map(k=>{const s=rp.tests[k],tv=s.tvl.median,rf=s.full.median;
return `<tr><td>${names[k]}<td>${tv.toFixed(2)}×<td class="${rf<=tv?"pos":"neg"}">${rf.toFixed(2)}×<td>${s.full.within3x}/${s.full.n}</tr>`;}).join("");
const exits={};for(const k of Object.keys(om))exits[k]=rows.filter(r=>r.fit.rank<=10&&om[k][r.slug].rank>10).length;
const list=Object.keys(exits).sort((x,y)=>exits[y]-exits[x]||(x<y?-1:1));
T.drop=T.drop??list[0];
const opts=list.map(d=>`<option value="${esc(d)}">${esc(d)} · ${exits[d]} exit${exits[d]===1?"":"s"}</option>`).join("");
$("#banner").innerHTML=`<div class=headline><h1>Token launch radar</h1><p>Market cap if issued · A missing marker can hide a live token.</p></div>
<div class=rail><section class=coverage><h3>${proto.length} records <button class=link data-page=records>All records →</button></h3>
<div class=stack><i class=ranked${pct(rows.length)}></i><i class=marked${pct(marked)}></i><i class=aside${pct(aside)}></i></div>
<p class=small>${rows.length} ranked · <b id=b-watch>${wl}/${sn.watchlist.length}</b> watchlist + ${rows.length-wl} more<br>
${marked} marked by symbol / Gecko ID · ${usable} priced<br>${aside} set aside · ${detail}${off?`<br>${off} off-list at ≥ ${floor} TVL`:""}</p>
<button class=link id=holds>${idn} need an identity check →</button></section>
<section><h3>Median miss · held out <button class=link data-page=model>Model lab →</button></h3><table class=proof><tr><th>Held out<th>TVL<th>Radar<th>≤3×</tr>${proof}</table></section>
<section><h3>Remove one training peer</h3><select id=drop aria-label="Peer to remove">${opts}</select><div id=movers></div><p class="small" id=steady></p></section></div>`;
$("#drop").value=T.drop;
$("#drop").onchange=e=>{T.drop=e.target.value;movers();paintSide();};
$("#holds").onclick=()=>{const s=$("#action");s.value="Verify ID";s.dispatchEvent(new Event("input"));};
T.banner=1;movers();
}
function movers(){
const om=T.rp.omit,exp=om[T.drop];
const all=T.rows.map(({name,slug:z,fit:f})=>({name,z,a:f.rank,b:exp[z].rank})).filter(m=>m.a!==m.b).sort((x,y)=>Math.abs(y.a-y.b)-Math.abs(x.a-x.b));
const cross=all.filter((m)=>(m.a<=10)!==(m.b<=10));
const rows=cross.length?cross.slice(0,4):all.slice(0,2);
$("#movers").innerHTML=rows.length?rows.map((m)=>{const tag=m.b<=10&&m.a>10?["pos","In"]:m.a<=10&&m.b>10?["neg","Out"]:["","Move"];
return `<div class="mover"><span class="${tag[0]}">${tag[1]}</span><button class=link data-open="${esc(m.z)}">${esc(m.name)}</button><b>#${m.a} → #${m.b}</b></div>`;}).join(""):"<p class=small>No rank changes.</p>";
const n=Object.keys(om).length,keep=T.rows.filter(r=>r.fit.holds===n).length;
$("#steady").textContent=`${keep} stay in the top 10 across all ${n} removals · snapshot`;
}
const srt=(k,label)=>'<th'+(k===key?' aria-sort="'+(dir>0?"ascending":"descending")+'"':"")+"><button data-sort="+k+">"+label+"</button></th>";
function draw(){
const {econ,rows:trows,list,slug,s}=T;
firstDraw();
const max=Math.max(1,...trows.map(r=>r.value||0));

const money=(v,off)=>'<td class="r num '+(off?"":v>=0?"pos":"neg")+'">'+(off?"—":cash(v))+"</td>";
const amt=v=>'<td class="r amt" title="'+esc(usd(v))+'">$'+short(v)+'<i style="width:'+Math.min(100,Math.round((v||0)/max*100))+'%"></i></td>';
const tvl=v=>'<td class="r" title="'+esc(usd(v))+'">$'+short(v)+"</td>";
const rest=econ?[["need","Break-even %"],["stress","Half pool"],["lowNet","Low cap"],["netHour","Net/h"],["net","Net $"],["tag","Result"]]:[["t","TVL"],["chg","7D"],["days","Days"],["value","Implied cap"],["peers","Peers"],["top10","Top 10 / "+T.rp.reps+""]];
$("#head").innerHTML="<tr>"+[srt("pos","#"),srt("name","Protocol"),...rest.map(([k,l])=>srt(k,l))].join("")+"</tr>";
const name=r=>{
const chains=r.chains??[],ch=chains.length>1?chains[0]+" +"+(chains.length-1):chains[0]||"—";
return '<td class=p><button class=name data-open="'+esc(r.slug)+'">'+esc(r.name)+"</button><small>"+(r.on_watchlist?'<span class=star title="Watchlist">★</span>':"")+
(r.scenario&&r.scenario.guard?'<span class=flag title="Identity review">Check ID</span>':"")+esc((r.category||"—")+" · "+ch)+"</small></td>";
};
const rate=c=>c==null?"—":(c>0?"+":"")+c.toFixed(2)+"%";
$("#body").innerHTML=list.map(r=>{
const b=r.bill??{},off=econ&&!!b.blocked,c=r.raw.change_7d;
const cells=econ
?'<td class="r num">'+(off?"—":b.need.toFixed(2)+"%")+"</td>"+money(b.stress,off)+money(r.lowNet,off)+money(b.netHour,off)+money(b.net,off)+"<td class=r>"+tag(r)+"</td>"
:tvl(r.t)+'<td class="r num '+(c==null?"":c>=0?"pos":"neg")+'">'+rate(c)+"</td>"+'<td class="r">'+(r.age.status==="known"?Math.round(r.age.days)+"d":"—")+"</td>"+amt(r.value)+
'<td class="r'+(r.peers<3?" thin":"")+'">'+r.peers+'</td><td class="r" title="'+esc(r.p10+" – "+r.p90)+'">'+(r.top10||0)+"/"+T.rp.reps+"</td>";
return '<tr data-slug="'+esc(r.slug)+'"'+(r.slug===slug?' class="sel"':"")+'><td class=n>'+r.pos+"</td>"+name(r)+cells+"</tr>";
}).join("");
$("#values").setAttribute("aria-pressed",String(!econ));
$("#mode").setAttribute("aria-pressed",String(econ));
$("#pool").value=String(s.pool);
$("#poolv").textContent=s.pool+"%";
$("#count").textContent="Showing "+list.length+" of "+trows.length;
if(econ){
const ok=list.filter(r=>r.bill&&!r.bill.blocked),n=f=>ok.filter(f).length;
$("#stats").innerHTML=[["cover",r=>r.bill.net>=0],["Half pool",r=>r.bill.stress>=0],["Low cap",r=>r.lowNet>=0]].map(([l,f])=>"<span><b>"+n(f)+"</b> "+l+"</span>").join("")+"<span><b>"+(list.length-ok.length)+"</b> Paused</span>";
}else $("#stats").innerHTML="7D TVL change · Days tracked · ★ Watchlist · Top 10 in refits";
$("#empty").hidden=list.length>0;
$("#up").hidden=false;
paintSide();
}
function paintSide(){
const box=$("#side");
if(!T.list.length){box.innerHTML="";return;}
if(T.econ)return farmSide(box);
const r=T.list.find(x=>x.slug===T.slug)||T.list[0],f=r.fit||{},om=T.rp?.omit?.[T.drop]?.[r.slug]??{};
const tests=[["Snapshot",f.value,f.rank],["Drop "+T.drop,om.value,om.rank],["No first chain",f.prior,f.prev],["Reverse chains",f.revValue,f.revRank]];
const top=Math.max(1,...tests.map(t=>t[1]||0)),head="<tr><th>Snapshot tests<th>Cap<th>Rank</tr>";
const rows=tests.map(([n,v,k])=>`<tr><th>${esc(n)}<td>${v?"$"+short(v):"—"}<i style="width:${(100*(v||0)/top).toFixed(1)}%"></i><td>${k?"#"+k:"—"}</tr>`).join("");
const risk=r.scenario?.guard?`<p class=risk>Check ID · ${esc(r.scenario.guard)} Farm test paused.</p>`:"",
peer=f.peers?`${f.peers} sector peer${f.peers===1?"":"s"} · nearest ${Number(f.gap).toFixed(1)}× TVL${f.peers<3||f.gap>3?" · Thin support":""}`:"No sector peer";
box.innerHTML=`<div class="panel"><p class=eyebrow>SELECTED · #${r.pos} · ${r.on_watchlist?"Watchlist":"Extended"}</p><h2>${esc(r.name)}</h2><p class="big">$${short(r.value)}<small>Market cap if issued</small></p>`+
`<table class="compare stress">${head}${rows}</table><p class=small>Snapshot values only.</p>`+
`<dl><dt>Rank across removals</dt><dd>${f.minRank||f.rank}–${f.maxRank||f.rank} · holds ${f.holds??0}/${Object.keys(T.rp?.omit??{}).length} top 10</dd>`+
`<dt>Peer error · middle 50%</dt><dd>$${short(f.lo)} – $${short(f.hi)}</dd><dt>Rank · middle 80% of refits</dt><dd>${f.p10} – ${f.p90}</dd></dl>`+
`<p class=small>${esc(peer)}</p>${risk}<button class=cta data-open="${esc(r.slug)}">7-step plan · ${r.scenario.assumptions.study_minutes} min →</button></div>`;
}
function farmSide(box){
const ok=T.list.filter(x=>x.bill&&!x.bill.blocked);
const pick=f=>ok.reduce((a,x)=>(!a||f(x)>f(a)||(f(x)===f(a)&&x.pos<a.pos)?x:a),null);
const big=pick(x=>x.value),fast=pick(x=>x.bill.netHour);
const rows=!big?[]:big===fast?[big]:[big,fast];
const role=x=>(rows.length===1?"Both":x===big?"Top active cap":"Best net/h");
const money=v=>(v==null||!Number.isFinite(v)?"—":'<span class="'+(v>=0?"pos":"neg")+'">'+cash(v)+"</span>");
const lines=[["Implied cap",x=>"$"+short(x.value)],["Minutes",x=>x.scenario.assumptions.study_minutes],["Cost",x=>cash(x.bill.cost)],
["Net at pool",x=>money(x.bill.net)],["Half pool",x=>money(x.bill.stress)],["Low cap",x=>money(x.lowNet)],["Zero reward",x=>money(x.bill.noReward)],
["Net / h",x=>money(x.bill.netHour)],["Refits covering",x=>x.bill.cover+"/"+T.rp.reps]];
box.innerHTML='<div class="panel"><p class="eyebrow">PAPER TEST · 30 DAYS</p><h2>'+(rows.length?"Value vs time":"All paused")+"</h2>"+
(rows.length?'<table class="compare"><tr><th>'+rows.map(x=>'<th><button data-open="'+esc(x.slug)+'">'+esc(x.name)+'</button><small>#'+x.pos+" · "+role(x)+"</small></th>").join("")+"</tr>"+
lines.map(l=>"<tr><th>"+l[0]+"</th>"+rows.map(x=>"<td>"+l[1](x)+"</td>").join("")+"</tr>").join("")+"</table>"
:'<p class="small">Change the filters to find a costable route.</p>')+
'<p class="small">Cost = hours × '+cash(T.s.hour)+" + 30 days at "+T.s.apr+"% APR + "+cash(T.s.fee)+' fees.</p><p class="small">Low cap scales by the snapshot Q1 / cap ratio.</p>'+
'<p class="small">Assumed pool '+T.s.pool+"% of value · capital $"+short(T.s.capital)+" · eligible "+T.s.eligible+"% · $0 paid. Simulation only.</p></div>";
}
function go(page,slug){
T.page=page;
if(slug!==undefined)T.slug=slug;
document.querySelectorAll(".tab").forEach(b=>(b.dataset.page===page?b.setAttribute("aria-current","page"):b.removeAttribute("aria-current")));
$("#board").hidden=page!=="board";
$("#other").hidden=page==="board";
if(page==="board")render(true);
else T.view(page,$("#other"));
if(window.scrollTo)window.scrollTo(0,0);
}
T.go=go;
T.resetS=()=>{T.s=DEF();$("#pool").value="1";render();};
const fail=why=>{
const el=$("#checks");
el.className="checks bad";
el.textContent="Checks failed: "+why.join("; ");
};
const assert=(ok,what)=>{
if(!ok)throw new Error(what);
};
const audit=()=>{
const {snapshot:sn,summary,rows}=T.D,excluded=T.D.excluded??[];
assert(T.rp?.ok,(T.rp?.errors??["replay did not run"]).slice(0,3).join("; "));
const mk=window.screenRadar(T.D);
assert(mk.ok,mk.errors.slice(0,3).join("; "));
const watch=new Set(sn.watchlist??[]),all=T.rows.concat(excluded),bySlug=new Map(sn.protocols.map(p=>[p.slug,p]));
assert(new Set(all.map(r=>r.slug)).size===all.length,"duplicate slug across groups");
assert(all.length===sn.protocols.length,`group total ${all.length} of ${sn.protocols.length}`);
assert(summary.protocols===sn.protocols.length,"summary.protocols drifted");
assert(summary.candidates===rows.length,"summary.candidates drifted");
assert(watch.size===sn.watchlist.length&&watch.size===rows.filter(r=>r.on_watchlist).length,"incomplete watchlist");
assert(T.rows.every(r=>watch.has(r.slug)===r.on_watchlist),"watchlist flag drift");
let steps=0;
for(const r of rows){
const p=bySlug.get(r.slug);
assert(p,`row not in snapshot: ${r.slug}`);
assert(Object.entries(r.raw??{}).every(([k,v])=>v===p[k]),`raw field drift: ${r.slug}`);
assert(r.name===p.name&&(r.category??"*")===(p.category??"*")&&JSON.stringify(r.chains)===JSON.stringify(p.chains),`name, category or chains drift: ${r.slug}`);
assert(r.refit?.implied_value_usd===r.implied_value_usd&&r.refit?.rank===r.rank,`refit value or rank drift: ${r.slug}`);
assert(r.raw.gecko_id==null&&r.raw.symbol==null,`marker on board: ${r.slug}`);
const st=r.farm_steps??[],sc=r.scenario??{},sum=k=>st.reduce((n,x)=>n+x[k],0);
steps+=st.length;
assert(st.length===7&&sum("minutes")===sc.assumptions.study_minutes&&sum("paper_ops")===sc.trial.tx&&Math.abs(sum("paper_fee_usd")-sc.assumptions.extra_fee_usd)<=1e-6&&st.every(x=>x.cost_usd===0),`step totals ${r.slug}`);
}
return steps;
};
const status=()=>{
const steps=audit(),el=$("#checks");
el.className="checks";
el.innerHTML=`<b>OK</b><span>${steps.toLocaleString("en-US")} steps · $0 paid</span><span>${T.rows.length} repriced</span><span>${T.rp.train.length} training rows</span><span>${T.rp.reps} refits</span>`+
'<button class="link validation" data-page="model">Robust ridge · TVL, 7D change, days tracked, sector &amp; first chain →</button>';
};
T.exportRows=()=>T.list.map(r=>{
const {slug,name,pos,prev,rank,value,prior,fit,bill,lowNet}=r;
const paper=window.paperSteps(r,T.s);
return {slug,name,pos,prev,rank,value,prior,fit,bill,lowNet,removed:T.drop,without:T.rp.omit?.[T.drop]?.[slug],steps:(r.farm_steps??[]).map(({day,minutes,paper_ops},i)=>({day,minutes,ops:paper_ops,...paper[i]}))};
});
const download=()=>{
const data={as_of:T.D.summary?.as_of??"",assumptions:T.s,econ:T.econ,filters:FILTER,sort:{key,dir},rows:T.exportRows()};
const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
Object.assign(document.createElement("a"),{href:url,download:"tideline.json"}).click();
URL.revokeObjectURL(url);
};
const fill=()=>{
const options=(id,title,items)=>{
const sel=$("#"+id);
if(sel.options.length>1)return;
sel.length=0;
sel.add(new Option(title,""));
for(const [v,t] of items)sel.add(new Option(t,v));
};
const uniq=xs=>Array.from(new Set(xs)).sort().map(v=>[v,v]);
options("cat","All sectors",uniq(T.rows.map(r=>r.category??"(none)")));
options("chain","All chains",uniq(T.rows.flatMap(r=>r.chains??[])));
options("action","Any signal",Object.entries(ACTIONS));
};
const wire=()=>{
for(const id of["q","cat","chain","action"])$("#"+id).addEventListener("input",e=>{FILTER[id]=e.target.value;render();});
const on=(id,fn)=>($("#"+id).onclick=fn);
on("watch",()=>{FILTER.watch=!FILTER.watch;$("#watch").setAttribute("aria-pressed",String(FILTER.watch));render();});
on("clear",()=>{Object.assign(FILTER,{q:"",cat:"",chain:"",action:"",watch:false});for(const id of["q","cat","chain","action"])$("#"+id).value="";$("#watch").setAttribute("aria-pressed","false");render();});
on("export",download);
on("reset",()=>T.resetS());
on("values",()=>{T.econ=false;key="pos";dir=1;render();});
on("mode",()=>{T.econ=true;key="netHour";dir=-1;render();});
on("up",()=>window.scrollTo?.(0,0));
$("#pool").oninput=e=>{T.s.pool=Number(e.target.value);render();};
document.onclick=e=>{
const a=e.target.closest("button,[data-slug],[data-open]")?.dataset;
if(!a)return;
if(a.sort){dir=a.sort===key?-dir:a.sort==="pos"||a.sort==="name"||a.sort==="tag"?1:-1;key=a.sort;return render();}
if(a.back!=null)return go("board");
if(a.open)return go("detail",a.open);
if(a.page)return go(a.page);
if(a.slug){T.slug=a.slug;render(true);}
};
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&T.page!=="board")go("board");});
};
try{
assert(T.D,"data.js did not load");
assert(typeof window.replayRadar==="function","replay.js did not load");
assert(typeof window.screenRadar==="function","marker.js did not load");
T.rp=window.replayRadar(T.D);
assert(typeof T.rp.run==="function","replay returned no run()");
$("#asof").textContent=T.D.summary?.as_of??T.D.as_of??"";
wire();
render();
fill();
status();
}catch(e){fail([e.message]);}
})();
