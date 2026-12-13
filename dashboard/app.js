(function(){
"use strict";
const D=window.TIDELINE,R=D.rows,SUM=D.summary||{},EX=D.excluded||[],RID=D.refit||{};
const $=(s,r)=>(r||document).querySelector(s),$$=(s,r)=>[...(r||document).querySelectorAll(s)];
const esc=v=>String(v==null?"":v).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const attr=v=>'"'+esc(v)+'"';
const CUR=d=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",minimumFractionDigits:d,maximumFractionDigits:d});
const F0=CUR(0),F2=CUR(2);
const usd=n=>(n==null||!isFinite(n)?"—":F0.format(n));
const usd2=n=>(n==null||!isFinite(n)?"—":F2.format(n));
const short=n=>{if(n==null||!isFinite(n))return"—";const d=n>=1e9?[1e9,"B"]:n>=1e6?[1e6,"M"]:n>=1e3?[1e3,"K"]:[1,""];return"$"+(n/ d[0]).toFixed(d[1] ? 1 : 0)+d[1]; };
const pct=v=>(v==null||!isFinite(v)?"—":(v>0?"+":v<0?"−":"")+Math.abs(v).toFixed(1)+"%");
const med=v=>{const s=v.slice().sort((a,b)=>a - b),n=s.length;return n?(n%2?s[(n - 1)/ 2] : (s[n / 2 - 1]+s[n / 2]) /2):NaN;};
const decOf=r=>(r.scenario?.decision)||"STUDY";
const guardOf=r=>(r.scenario?.guard)||"";
const TOP=Math.max(...R.map(r=>r.implied_value_usd));
const MARKED=EX.filter(x=>x.kind==="has_token"),ASIDE=EX.filter(x=>x.kind!=="has_token");
const N={ranked:R.length,marked:MARKED.length,aside:ASIDE.length};
const MK=window.screenRadar&&D.snapshot?window.screenRadar(Object.assign({snapshot:D.snapshot},D)):{ok:false,errors:["marker.js did not load"],counts:{}};
const MGUARD=new Set((R||[]).filter(r=>guardOf(r)).map(r=>r.slug));
N.total=N.ranked+N.marked+N.aside;
const RP=window.replayRadar?window.replayRadar(D):{ok:false,errors:["replay.js did not load"]};
$("#snap").textContent="Snapshot "+D.as_of+" · "+(D.snapshot?D.snapshot.protocols.length:N.total)+" protocols";
const PART=[[N.ranked,"candidates","board","#59dec0"],[N.marked,"marked","records","#92beed"],[N.aside,"set aside","aside","#ffac84"]];
$("#split").innerHTML=PART.map(([n,label,go,color])=>'<button class=stat style="--c:'+color+'" data-go='+attr(go)+"><b>"+n+"</b><span>"+label+"</span></button>").join("")+
"<div class=share aria-hidden=true>"+PART.map(([n,,,c])=>'<i style="flex:'+n+";background:"+c+'"></i>').join("")+"</div>";
const t=RP.tests,mk=MK.counts||{};
const THEAD='<table class=mini><tr><th>Tests<th class=r>Full ×<th class=r>TVL ×<th class=r>Order hits</tr>';
const rowM=(n,b)=>"<tr data-go=model><td>"+n+"<td class=r>"+b.full.med.toFixed(2)+"×<td class=r>"+b.TVL.med.toFixed(2)+"×<td class=r>"+b.full.wins+"/"+b.full.pairs;
const tb=(t&&t.family)?THEAD+rowM("Family "+t.family.rows.length,t.family.metrics)+rowM("Newer "+t.forward.rows.length,t.forward.metrics)+"</table>":"<p class=warn>Replay errors</p>";
const line2="<p class=dim>"+(RP.ok?"Repriced here":"Replay errors")+" · "+(RP.reps||120)+" refits · "+(mk.guarded||0)+" review (!) · identity "+(MK.ok?"checked":"not checked")+"</p>";
const priced=mk.markedCap;
const MODEL="1e7 × exp[Huber ridge on log TVL, chains, category] × G × M. G = √(1 + clip(7d, −50, 50)/100); M = clip(((180 + tracked days)/545)^0.2, 0.8, 1.2).";
$("#heroside").innerHTML=tb+line2+'<p class=formula>'+MODEL+" "+priced+' priced rows → '+(t?t.family.rows.length:"—")+' after deduplication and category exclusions · folds keep a family on one side; not a backtest</p>';
function verify(){
const bad=[];
if(!RP.ok||(RP.errors||[]).length)bad.push(...(RP.errors||["replay failed"]).slice(0,3).map(e=>"replay: "+e));
const nv=Object.keys(RP.values||{}).length;
if(nv!==N.ranked)bad.push("replay covers "+nv+" of "+N.ranked);
if(R.some(r=>{const s=r.farm_steps,t=r.scenario.trial;return s.reduce((a,v)=>a+v.paper_ops,0)!==t.tx||Math.abs(s.reduce((a,v)=>a+v.paper_fee_usd,0)-t.tx*t.feeEach)>1e-6}))bad.push("trial totals");
if(R.some(r=>(r.farm_steps||[]).length!==7))bad.push("a row without seven steps");
if(R.some(r=>(r.farm_steps||[]).some(s=>!(s.minutes>0)||s.minutes!==Math.round(s.minutes)||s.cost_usd!==0||!s.text||!s.stop)))bad.push("a plan step with bad minutes, cost or text");
const all=[...R,...EX];
if(all.length!==new Set(all.map(x=>x.slug)).size)bad.push("a slug appears twice");
if(N.total!==SUM.protocols)bad.push("the groups do not add up");
const wl=R.filter(r=>r.on_watchlist).length;
if(wl!==SUM.watchlist||wl!==SUM.watchlist_on_board)bad.push("watchlist "+wl+" of "+SUM.watchlist);
if(!MK.ok)bad.push(...(MK.errors||["marker failed"]).slice(0,2).map(e=>"marker: "+e));
const box=$("#verify");
box.className=bad.length?"verify bad":"verify";
box.innerHTML=bad.length?"<b>Checks failed.</b> "+esc(bad.slice(0,3).join("; "))
:N.ranked+" of "+N.ranked+" repriced here · "+R.reduce((a,r)=>a+r.farm_steps.length,0).toLocaleString("en-US")+" read-only steps · $0 · "+wl+"/"+SUM.watchlist+" ★ watchlist + "+(N.ranked - wl)+" extended";
return bad.length;
}
const SEL=[["#f-cat","cat"],["#f-chain","chain"],["#f-list","list"],["#f-dec","dec"]];
const CLEAR={q:"",cat:"",chain:"",list:"",dec:"",peers:false,guard:"",key:"rank",dir:1};
const state={...CLEAR};
const opt=(v,label)=>"<option value="+attr(v)+">"+esc(label||v)+"</option>";
const uniq=a=>[...new Set(a)].sort();
$("#f-cat").innerHTML=opt("","All categories")+uniq(R.map(r=>r.category||"(none)")).map(c=>opt(c)).join("");
$("#f-chain").innerHTML=opt("","All chains")+uniq(R.flatMap(r=>r.chains||[])).map(c=>opt(c)).join("");
const MATCH={
q:r=>(r.name+" "+r.slug+" "+(r.category||"")+" "+(r.chains||[]).join(" ")).toLowerCase().includes(state.q.toLowerCase()),
cat:r=>(r.category||"(none)")===state.cat,chain:r=>(r.chains||[]).includes(state.chain),
list:r=>!state.list||(state.list==="w"?r.on_watchlist:!r.on_watchlist),
dec:r=>decOf(r)===state.dec,peers:r=>r.refit.category_peers>=3,
};
const KEYS=Object.keys(MATCH);
const match=r=>KEYS.every(k=>!state[k]||MATCH[k](r))&&(!state.guard||(state.guard==="w"?MGUARD.has(r.slug):!MGUARD.has(r.slug)));
const isFiltered=()=>KEYS.some(k=>state[k])||!!state.guard;
const KP={rank:r=>r.rank,name:r=>r.name.toLowerCase(),tvl:r=>r.raw.tvl_usd,c7:r=>r.raw.change_7d,days:r=>(r.age.status==="known"?r.age.days:null),val:r=>r.implied_value_usd,peers:r=>r.refit.category_peers,p10:r=>r.refit.rank_band.p10,top10:r=>r.refit.rank_band.top10,dec:decOf};
const COLS=[["#","rank","n","Rank"],["Protocol","name","p","Protocol"],["TVL","tvl","r","TVL"],["7d","c7","r","7-day change"],["Days","days","r","Tracked days"],["Conditional cap","val","r","Conditional cap"],["Peers","peers","r","Comparable rows in the same category"],["Rank band","p10","r","Rank P10 to P90"],["Top 10","top10","r","Top-ten hits in 120 refits"],["Decision","dec","","Decision"]];
const sorted=l=>l.slice().sort((a,b)=>{const f=KP[state.key],x=f(a),y=f(b);if(x==null&&y==null)return a.rank - b.rank;if(x==null)return 1;if(y==null)return -1;return x<y?-state.dir:x>y?state.dir:a.rank - b.rank;});
const COLS_W=[4,21.75,8,8.25,6,14,8,10,9,11];
$("#grid").insertAdjacentHTML("afterbegin","<colgroup>"+COLS_W.map(w=>`<col style="width:${w}%">`).join("")+"</colgroup>");
function head(){
$("#head").innerHTML="<tr>"+COLS.map(([label,k,c,full])=>"<th class="+attr(c)+(state.key===k?' aria-sort="'+(state.dir>0?"ascending":"descending")+'"':"")+"><button data-sort="+attr(k)+" title="+attr(full)+">"+esc(label)+(state.key===k?(state.dir>0?" ▲":" ▼"):"")+"</button></th>").join("")+"</tr>";
}
function tags(r){const ch=r.chains||[];
return"<b>"+esc(r.name)+(r.on_watchlist?' <span class=star>★</span>':"")+(guardOf(r)?' <span class=recheck title='+attr(guardOf(r))+'>!</span>':"")+"</b><span>"+esc(r.category||"no category")+" · "+esc(ch[0]||"—")+(ch.length>1?"+"+(ch.length - 1):"")+"</span>";}
const rowHtml=r=>{
const b=r.refit.rank_band,w=Math.max(2,Math.round((r.implied_value_usd/TOP)*100));
return"<tr data-slug="+attr(r.slug)+" tabindex=0"+(r.slug===sel?' aria-selected="true" class="sel"':"")+">"+
`<td class=n>${r.rank}</td><td class=p title=${attr(r.name+" · "+(r.chains||[]).join(", "))}>`+tags(r)+"</td>"+
"<td class=r>"+short(r.raw.tvl_usd)+"</td><td class='r "+(r.raw.change_7d>0?"pos":r.raw.change_7d<0?"neg":"")+"'>"+pct(r.raw.change_7d)+"</td>"+
"<td class=r>"+(r.age.status==="known"?Math.round(r.age.days):"—")+"</td>"+
"<td class=r><span class=bar2><i style='width:"+w+"%'></i></span>"+usd(r.implied_value_usd)+"</td>"+
"<td class=\"r\"><span class=\"pc\" data-few=\""+(r.refit.category_peers<3)+"\">"+r.refit.category_peers+"</span></td>"+
"<td class=r>"+b.p10+"–"+b.p90+"</td><td class=r>"+b.top10+"/"+b.reps+"</td>"+
"<td><span class=\"tag t-"+esc(decOf(r))+"\">"+esc(decOf(r))+"</span></tr>";
};
var current=[],sel=null;
function stress(){
const box=$("#stress"),show=current.length>=1&&current.length<=10;
box.hidden=!show;
if(!show){box.innerHTML="";return;}
box.innerHTML='<h3 style="margin:0 0 4px;font-size:15px">Would a pool cover the work? <b id=pool-v>5</b>% of the conditional cap, an assumption · <b id=pool-n></b></h3><label>Pool <input id=pool type=range min=0 max=20 step=1 value=5 style="width:120px" aria-label="Pool share of the conditional cap, percent"> % of the cap</label><div id=pool-out style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px"></div><p class=dim style="margin:4px 0 0">Paper net = pool × capital / (capital + eligible TVL) − cost. Reward unknown.</p>';
const sw=$("#pool");
const draw=()=>{
const p=+sw.value;
const rows=current.map(r=>{const a=r.scenario.assumptions,t=r.scenario.trial,cap=a.simulated_capital_usd;return{r,net:r.implied_value_usd*p/100*cap/(cap+r.raw.tvl_usd*t.eligiblePct/100)-r.scenario.break_even_usd};});
$("#pool-v").textContent=p;
$("#pool-n").textContent=rows.filter(x=>x.net>=0).length+"/"+rows.length+" cover costs";
$("#pool-out").innerHTML=rows.map(({r,net})=>`<button class="btn ${net>=0?"pos":"neg"}" data-open=${attr(r.slug)} title=${attr(r.name+" · "+usd2(net))}>#${r.rank} ${net>=0?"+":"−"}${usd2(Math.abs(net))}</button>`).join("");
};
sw.oninput=draw;
draw();
}
function render(){
const focus=document.activeElement&&document.activeElement.closest("[data-slug]");
current=sorted(R.filter(match));
if(!current.some(r=>r.slug===sel))sel=current.length?current[0].slug:null;
$("#body").innerHTML=current.map(rowHtml).join("");
$("#empty").hidden=current.length>0;
$("#empty").textContent="No row matches. Reset clears the filters.";
stress();
$("#count").innerHTML="<b>"+current.length+"</b> of "+N.ranked+" shown";
const on=isFiltered(),bar=$("#fbar");
if(!on){bar.hidden=true;bar.innerHTML="";}
else{
const wl=current.filter(r=>r.on_watchlist).length,g=current.filter(r=>MGUARD.has(r.slug)).length,m=med(current.map(r=>r.implied_value_usd)),cnt={};
current.forEach(r=>{cnt[decOf(r)]=(cnt[decOf(r)]||0)+1;});
bar.hidden=false;
bar.innerHTML="<b>"+current.length+"</b> matching · median "+usd(m)+" · "+wl+" watchlist · "+g+" guarded<span class=cmp>"+Object.keys(cnt).sort().map(k=>k+" "+cnt[k]).join(" · ")+"</span>";
}
panel();
if(focus&&current.some(r=>r.slug===focus.dataset.slug)){const el2=$('[data-slug="'+focus.dataset.slug+'"]');if(el2)el2.focus();}
}
function reset(){
Object.assign(state,CLEAR);
$("#q").value="";SEL.forEach(([s])=>{$(s).value="";});
$("#f-peers").setAttribute("aria-pressed","false");$("#f-guard").value="";
dropPick="";dropPinned=false;sel=null;
head();render();$("#q").focus();
}
const svg=(w,h,body,label)=>`<svg viewBox="0 0 ${w} ${h}" class=chart role=img aria-label=${attr(label)}>${body}</svg>`;
function scatter(rows){
const ticks=(lo,hi)=>{const t=[];for(let k=Math.ceil(lo);k<=Math.floor(hi);k++)t.push(k);return t;};
const W=380,H=232,L0=46,Rr=18,T=22,B=30,pts=rows.filter(r=>r.raw.tvl_usd>0&&r.implied_value_usd>0);
if(!pts.length)return"<p class=dim>Nothing to plot.</p>";
const lg=v=>Math.log10(Math.max(1,v)),xs=pts.map(r=>lg(r.raw.tvl_usd)),ys=pts.map(r=>lg(r.implied_value_usd));
const x0=Math.floor(Math.min(...xs)),x1=Math.ceil(Math.max(...xs)),y0=Math.floor(Math.min(...ys)),y1=Math.ceil(Math.max(...ys));
const px=v=>L0+((v-x0)/(x1-x0||1))*(W-L0-Rr),py=v=>H-B-((v-y0)/(y1-y0||1))*(H-T-B);
const money=v=>'$'+(v>=9e8?(v/1e9).toFixed(0)+'B':v>=9e5?(v/1e6).toFixed(0)+'M':(v/1e3).toFixed(0)+'K');
let s="";
ticks(x0,x1).forEach(v=>{s+='<line class=gl x1='+px(v).toFixed(1)+' y1='+T+' x2='+px(v).toFixed(1)+' y2='+(H-B)+' />';s+='<text class=tk x='+px(v).toFixed(1)+' y='+(H-B+14)+' text-anchor=middle>'+money(Math.pow(10,v))+'</text>';});
ticks(y0,y1).forEach(v=>{s+='<line class=gl x1='+L0+' y1='+py(v).toFixed(1)+' x2='+(W-Rr)+' y2='+py(v).toFixed(1)+' />';s+='<text class=tk x=2 y='+py(v).toFixed(1)+'>'+money(Math.pow(10,v))+'</text>';});
const e0=Math.max(x0,y0),e1=Math.min(x1,y1);
s+='<line class=eq x1='+px(e0).toFixed(1)+' y1='+py(e0).toFixed(1)+' x2='+px(e1).toFixed(1)+' y2='+py(e1).toFixed(1)+' />';
pts.forEach(r=>{const on=r.slug===sel;
s+='<circle class="pt'+(on?' on':'')+'" data-point='+attr(r.slug)+' cx='+px(lg(r.raw.tvl_usd)).toFixed(1)+' cy='+py(lg(r.implied_value_usd)).toFixed(1)+' r='+(on?5:3)+'><title>'+esc(r.name+' · TVL '+short(r.raw.tvl_usd)+' · cap '+usd(r.implied_value_usd))+'</title></circle>';});
return svg(W,H,s,"TVL against conditional cap, both log scaled");}
function bands(rows){
const list=rows.slice(0,8),W=380,rowH=20,T=8,B=18,L0=118,Rr=26;
const H=T+list.length*rowH+B,top=N.ranked+1,px=v=>L0+(Math.max(0,Math.min(top,v))/ top) * (W - L0 - Rr);
let s="";
for(let i=1;i<=3;i++){
const v=Math.round((top*i)/4),x=px(v).toFixed(1);
s+=`<line x1="${x}" y1="${T}" x2="${x}" y2="${H - B}" stroke="#e7e1d3" /><text x="${x}" y="${H - B+12}" font-size=10 text-anchor=middle fill="#5c6b70">#${v}</text>`;
}
list.forEach((r,i)=>{
const y=T+i*rowH+rowH/2,b=r.refit.rank_band,on=r.slug===sel;
s+=`<text x=0 y="${y+3}" font-size=10 fill="${on ? "#0b2a3a" : "#3b4a4e"}">${esc(r.name.slice(0, 18))}</text><line x1="${px(b.p10).toFixed(1)}" y1="${y}" x2="${px(b.p90).toFixed(1)}" y2="${y}" stroke="#7fb3aa" stroke-width=3 stroke-linecap="round" /><circle cx="${px(r.rank).toFixed(1)}" cy="${y}" r="2.6" fill="#b8820c" data-point=${attr(r.slug)}><title>${esc(r.name)}: #${b.p10}–#${b.p90} of ${b.reps} refits</title></circle>`;
});
return svg(W,H,s,"Rank bands over resampled refits")+"<p class=legend>P10–P90 over "+(rows[0]?rows[0].refit.rank_band.reps:120)+" refits · the dot is the board rank</p>";
}
var FITC=new Map(),dropPick="",dropPinned=false;
const TRAIN=(RID.folds&&RID.folds.familyAudit)||[],DROPS=TRAIN.map(a=>a.slug),TCAT=new Map(TRAIN.map(a=>[a.slug,a.category]));
function dropFit(slug){
if(!FITC.has(slug))FITC.set(slug,RP.ok&&window.replayRadar?window.replayRadar(D,{dropSlug:slug}):{ok:false});
return FITC.get(slug);
}
function defaultDrop(r){
const own=DROPS.filter(s=>TCAT.get(s)===r.category),pool=own.length?own:DROPS;
let best=pool[0],gap=Infinity;
for(const s of pool){const p=D.snapshot.protocols.find(q=>q.slug===s);if(!p||!(p.tvl_usd>0))continue;const d=Math.abs(Math.log(p.tvl_usd/r.raw.tvl_usd));if(d<gap){gap=d;best=s;}}
return best||"";
}
function panel(){
const r=current.find(x=>x.slug===sel)||null,filtered=isFiltered();
let h="<h3>"+(filtered?"Rank bands · "+current.length+" rows":"TVL (x) vs cap (y) · log $ · dashed = parity")+"</h3>"+(current.length?(filtered?bands(current):scatter(current)):"<p class=dim>Nothing to plot.</p>");
if(r){
const sc=r.scenario||{},b=r.refit.rank_band,as=sc.assumptions||{};
dropPick=dropPinned?dropPick:defaultDrop(r);
h+=`<div class=pick><div class=pk><b>${esc(r.name)}</b><span class="tag t-${esc(decOf(r))}">${esc(decOf(r))}</span><button class=btn data-open=${attr(r.slug)}>Open</button></div>`;
const fx=r.refit.factors||{},cap=r.implied_value_usd;
h+="<p>#"+r.rank+" · Category peers "+r.refit.category_peers+" · Rank band (P10–90) #"+b.p10+"–"+b.p90+"</p>";
h+="<p>Base "+usd(fx.base_value)+" × G "+Number(fx.g).toFixed(4)+" × M "+Number(fx.m).toFixed(4)+" ≈ "+usd(cap)+"</p>";
h+="<p class=dim>Why: "+esc(sc.decision_reason||"—")+"</p>";
if(MGUARD.has(r.slug))h+="<p class=warn>"+esc(guardOf(r))+"</p>";
h+="<p class=dim>"+(r.farm_steps||[]).reduce((x,y)=>x+y.minutes,0)+" min of study · "+usd2(as.simulated_capital_usd||0)+" paper capital · "+usd2(sc.break_even_usd)+" break-even; nothing is paid.</p>";
const alt=dropPick?dropFit(dropPick):{ok:false};
if(alt.ok&&alt.values[r.slug]!=null){
h+="<p>Without <select id=drop-pick>"+DROPS.map(s=>"<option"+(s===dropPick?" selected":"")+">"+esc(s)+"</option>").join("")+"</select> → <b>"+usd(alt.values[r.slug])+"</b> · #"+(alt.ranks[r.slug]||"—")+"</p>";
}else h+="<p class=warn>The removal refit did not load.</p>";
h+="</div>";
}
$("#panel").innerHTML=h;
const dp=$("#drop-pick");
if(dp)dp.onchange=e=>{dropPick=e.target.value;dropPinned=true;panel();};
}
const table=(heads,rows,cls)=>'<div class=scroll><table class="tbl '+(cls||'')+'"><thead><tr>'+heads.map(h=>h[0]==='>'?'<th class=r>'+esc(h.slice(1)):'<th>'+esc(h)).join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map((v,j)=>heads[j]&&heads[j][0]==='>'?'<td class=r>'+v:'<td>'+v).join('')+'</tr>').join('')+'</tbody></table></div>';
const fold=(title,tb)=>"<details><summary>"+esc(title)+"</summary>"+tb+"</details>";
function renderModelPage(){
const t=RP.tests;
if(!t)return"<h2>Model tests</h2><p class=warn>The replay reported errors, so the model tests cannot run.</p>";
const mk=MK.counts||{},kinds=mk.kinds||{};
const MKX=[["Full","full"],["No G","noG"],["No M","noM"],["No G, no M","noGM"],["TVL only","TVL"]];
const CHEADS=['Model','>Family ×','>Family wins/pairs','>Newer ×','>Newer wins/pairs'];
const rows=MKX.map(([n,k])=>[esc(n),t.family.metrics[k].med.toFixed(2)+"×",t.family.metrics[k].wins+"/"+t.family.metrics[k].pairs,t.forward.metrics[k].med.toFixed(2)+"×",t.forward.metrics[k].wins+"/"+t.forward.metrics[k].pairs]);
const shape=ASIDE.slice(0,6).map(x=>x.slug+" ("+x.kind+")").join(", ");
const worst=t.family.rows.slice().sort((x,y)=>Math.abs(Math.log(y.full/y.actual))-Math.abs(Math.log(x.full/x.actual))).slice(0,3).map(x=>x.slug+" ×"+Math.exp(Math.abs(Math.log(x.full/x.actual))).toFixed(1)).join(", ");
const sib=(MK.triggers||[]).slice(0,6).join(", ");
const L1="<section class=card><h3>Cap model</h3><p>"+MODEL+"</p>"+table(CHEADS,rows)+"<p class=dim>Median error factor per row: lower is better. Family and Newer are same-snapshot groupings, not a backtest; wins are within-fold order hits over pairs with different caps. TVL only: row TVL times the training median cap per TVL.</p></section>";
const RHEADS=["Row","Fold","Train","Actual","Full","TVL"];
const RC=x=>[esc(x.slug),x.fold,x.train,usd(x.actual),usd(x.full),usd(x.TVL)];
const L2=fold("Family fold · "+t.family.rows.length,table(RHEADS,t.family.rows.map(RC),"tiny"))+fold("Newer blocks · "+t.forward.rows.length,table(RHEADS,t.forward.rows.map(RC),"tiny"));
const IDK=Object.keys(kinds).map(k=>k+" "+kinds[k]).join(" · ");
const RTXT=(D.snapshot?D.snapshot.protocols.length:0)+" protocols → "+R.length+" candidates, "+(mk.marked||0)+" marked ("+(mk.markedCap||0)+" with a positive cap, "+((mk.marked||0)-(mk.markedCap||0))+" without), "+(mk.aside||0)+" set aside; "+(mk.guarded||0)+" review, "+(mk.siblings||0)+" prefix matches.";
const TTR="Training: "+(mk.markedCap||0)+" marked rows with a positive cap and TVL, ranked by TVL and deduplicated by Gecko id or symbol, excluding bridges, Liquid Staking, Liquid Restaking, Restaked BTC and CEX → "+(t?t.family.rows.length:"—")+" held out in five family folds.";
const R1="<section class=card><h3>Identity screen</h3><p>"+RTXT+"</p><p class=dim>All groups by kind: "+IDK+"</p><p class=dim>Examples: "+esc(shape||"—")+"</p>"+"<p>"+TTR+"</p><p class=dim>Shared first word is a review lead only, never proof of one asset: "+esc(sib||"—")+"</p><p class=dim>Absence of a marker does not prove token status.</p></section>";
const R2="<section class=card><h3>Error examples</h3><p class=dim>Largest family errors: "+esc(worst||"—")+"</p><p class=dim>Band hits per newer block: "+t.forward.periods.map(p=>p.hit+"/"+p.test).join(" · ")+". Family band ×"+t.factor.toFixed(2)+": the 80th percentile of family error multiples, a spread, not a confidence interval.</p></section>";
return "<h2>Model tests</h2><div class=two><div>"+L1+L2+"</div><div>"+R1+R2+"</div></div>";
}
const REC_CELL=x=>[esc(x.name),esc(x.slug),esc(x.category||'—'),short(x.tvl_usd),esc(x.symbol||'—'),esc(x.gecko_id||'—'),x.mcap_usd>0?usd(x.mcap_usd):'—',esc(x.kind||'—'),esc(x.reason||'—')];
function renderRecords(id,title,rows,lede){
const box=$('#'+id),kinds=rows.reduce((m,x)=>{const k=x.kind||'other';m[k]=(m[k]||0)+1;return m;},{}),withCap=rows.filter(x=>x.mcap_usd>0).length;
box.innerHTML='<h2>'+esc(title)+'</h2><p class=lede>'+lede+'</p><p class=dim>'+Object.keys(kinds).sort().map(k=>kinds[k]+' '+esc(k)).join(' · ')+' · '+withCap+' with a reported cap</p>'+
'<div class=bar><label class=srch><input id="'+id+'-q" type=search placeholder="Name, slug, kind, symbol, reason" aria-label="Search these rows"></label><span class=cnt id="'+id+'-n"></span></div><div class=tablecol><table class="grid wide"><thead><tr><th>Name<th>slug<th>Category<th class=r>TVL<th>Symbol<th>Gecko id<th class=r>Cap<th>Kind<th>Reason</thead><tbody id="'+id+'-body"></tbody></table></div><p class=empty hidden id="'+id+'-empty">No row matches that search.</p>';
const body=$('#'+id+'-body'),inp=$('#'+id+'-q'),cnt=$('#'+id+'-n'),empty=$('#'+id+'-empty');
const draw=()=>{
const q=inp.value.trim().toLowerCase();
const list=q?rows.filter(x=>[x.kind,x.name,x.slug,x.category,x.symbol,x.gecko_id,x.reason].join(' ').toLowerCase().includes(q)):rows;
body.innerHTML=list.map(x=>'<tr><td>'+REC_CELL(x).join('<td>')).join('');
cnt.innerHTML='<b>'+list.length+'</b> of '+rows.length;
empty.hidden=list.length>0;
};
inp.oninput=draw;
inp.onkeydown=e=>{if(e.key==='Escape'){inp.value='';draw();}};
draw();
}
function show(name){
$("main").hidden=false;
$$(".view").forEach(v=>{v.hidden=v.id!==name;});
$$(".tab").forEach(x=>{if(x.dataset.view===name)x.setAttribute("aria-current","page");else x.removeAttribute("aria-current");});
$(".mast").hidden=name!=="board";
$("#detail").hidden=true;
if(name==="board")render();
else if(name==="model")$("#model").innerHTML=renderModelPage();
else if(name==="records")renderRecords("records","Token records",MARKED,"Rows the snapshot marks with a token; a marker is a record, not a mint.");
else if(name==="aside")renderRecords("aside","Set aside",ASIDE,"Rows set aside by shape: a version, bridge, derivative or wrapper line.");
window.scrollTo(0,0);
}
const CO=RID.coefficients||{},ME=RID.means||{},SD=RID.sd||{};
const clampNum=v=>Math.max(-50,Math.min(50,v));
const Gof=c=>(c==null||!isFinite(c)?1:Math.sqrt(1+clampNum(c)/ 100));
const Mof=d=>(d==null||!isFinite(d)||d<0?1:Math.max(0.8,Math.min(1.2,Math.pow((180+d)/545,0.2))));
function valueOf(r,s){
const cat=(CO.byCategory||{})[r.category],zs=(Math.log(s.tvl/ 1e8) - ME.size) /SD.size,zc=(Math.log(1+s.chains)- ME.chains)/SD.chains;
const base=CO.intercept+CO.size*zs+CO.chains*zc+(cat==null?0:cat);
const g=Gof(s.change),m=Mof(s.days),exact=1e7*Math.exp(base)*g*m;
return{value:Math.round(exact),exact,g,m};
}
function hitOf(r){
let out=null;
if(RP.ok)for(const s of DROPS){
const alt=dropFit(s),v=alt.ok?alt.values[r.slug]:null;
if(v==null)continue;
const d=Math.abs(Math.log(v/ r.implied_value_usd));
if(!out||d>out.d)out={slug:s,value:v,rank:alt.ranks[r.slug],d};
}
if(out)out.name=(D.snapshot.protocols.find(q=>q.slug===out.slug)||EX.find(q=>q.slug===out.slug)||{}).name||out.slug;
return out;
}
function openRow(slug){
const r=R.find(x=>x.slug===slug);
if($('#detail').hidden&&r)backY=window.scrollY||0;
if(!r)return;
const band=r.refit.rank_band,sc=r.scenario||{},as=sc.assumptions||{},tr=sc.trial||{};
const days0=r.age.status==='known'?r.age.days:null,hit=hitOf(r),peers=r.refit.category_peers;
const chainsAll=(r.chains||[]).join(', ')||'—',stepHtml=(r.farm_steps||[]).map(s=>'<li><p>'+esc(s.text)+'</p><div class=m><span>'+esc(s.day||s.phase||'Day 0')+'</span><span>'+(s.paper_ops||0)+' paper ops</span><span>'+usd2(s.paper_fee_usd||0)+' simulated</span><span>'+s.minutes+' min</span><span>$0 real</span></div><p class=st>'+esc(s.stop)+'</p></li>').join('');
const comp=(r.refit.comparables||[]).map(c=>'<tr><td>'+esc(c.name)+'<td class=r>'+short(c.tvl_usd)+'<td class=r>'+(c.mcap_usd>0?usd(c.mcap_usd):'—')+'</tr>').join('');
const box=(id,k)=>'<div class=o><span>'+k+'</span><b class=n id='+id+'>—</b></div>';
const inp=(id,k,v)=>'<label class=f><span>'+esc(k)+'</span><input id="'+esc(id)+'" type=number step=any value="'+esc(v==null?"":v)+'" aria-label="'+esc(k)+'"></label>';
$('#detail').innerHTML='<div id=row>'+
'<div class=dh><button class=btn id=back>← Board</button><div><h1>'+esc(r.name)+(r.on_watchlist?' ★':'')+'</h1>'+
'<p class=sub>#'+r.rank+' of '+N.ranked+' · '+esc(r.slug)+' · '+esc(r.category||'no category')+' · '+esc(chainsAll)+'</p></div>'+
'<div class=nav2><button class=btn id=prev>↑ Prev</button><button class=btn id=next>Next ↓</button></div></div>'+
'<div class=big><div><span>Conditional cap</span><b>'+usd(r.implied_value_usd)+'</b><i>market cap if a token existed, at this record</i></div>'+
'<div><span>TVL · 7d · Days</span><b>'+short(r.raw.tvl_usd)+' · '+pct(r.raw.change_7d)+' · '+(days0==null?'—':Math.round(days0)+'d')+'</b><i>snapshot '+esc(D.as_of)+'</i></div>'+
'<div><span>Rank band</span><b>#'+band.p10+'–#'+band.p90+'</b><i>P10–P90 of '+band.reps+' refits · top 10 '+band.top10+' times</i></div>'+
 '<div><span>Comparable rows</span><b>'+peers+'</b><i>same-category rows in the training set</i></div>'+
'<div><span>Decision</span><b class="tag t-'+esc(decOf(r))+'">'+esc(decOf(r))+'</b><i>'+esc(sc.decision_reason||'')+'</i></div></div>'+
(guardOf(r)?'<p class=warn>'+esc(guardOf(r))+'</p>':'')+
'<p class=dim>Identity: '+(r.on_watchlist?'on the watchlist':'pre-token candidate')+' · '+peers+' same-category rows · '+(MGUARD.has(r.slug)?'review flag: '+esc(guardOf(r)):'no shape flag')+'</p>'+
'<div class=two><div>'+
'<div class=card><h2>What-if · same model, edited inputs</h2><div class=sim>'+inp('w-tvl','TVL',r.raw.tvl_usd)+inp('w-7d','7-day %',r.raw.change_7d)+inp('w-days','Days',days0)+'</div>'+
'<div class="out three">'+box('w-val','Model value')+box('w-rank','Rank')+box('w-diff','vs board')+'</div>'+
'<p class=dim id=w-fac></p><p class=warn id=w-warn></p><button class=btn id=w-reset>Reset inputs</button>'+
(RP.tests?'<p class=dim>Empirical error band ×'+RP.tests.factor.toFixed(2)+': '+usd(r.implied_value_usd/RP.tests.factor)+' – '+usd(r.implied_value_usd*RP.tests.factor)+' (family-fold spread, not a confidence interval)</p>':'')+
(hit?'<p class=dim>Most sensitive peer: removing <b>'+esc(hit.name)+'</b> gives '+usd(hit.value)+' at #'+(hit.rank||'—')+' ('+(hit.d>0?'largest':'no')+' absolute log shift over '+DROPS.length+' deletions)</p>':'')+
'<details><summary>Formula and comparables</summary><p class=dim>value = 1e7 × exp(base) × G × M; base = intercept+size × '+CO.size.toFixed(4)+'+chains × '+CO.chains.toFixed(4)+'+category</p><table class=tbl><tr><th>Comparable<th class=r>TVL<th class=r>Cap</tr>'+comp+'</table></details></div>'+
'<div class=card><h2>Paper trial · nothing is paid</h2><div class="sim four">'+inp('b-cap','Capital $',as.simulated_capital_usd)+inp('b-apr','Cost %/yr',as.annual_cost_pct)+inp('b-days','Days',as.simulated_days)+inp('b-fee',(tr.tx||1)+' × Fee $',(tr.feeEach||0))+inp('b-hour','Hourly $',as.hourly_rate_usd)+inp('b-pool','Reward pool % of cap',tr.poolPct)+inp('b-eligible','Eligible % of TVL',tr.eligiblePct)+'</div>'+
'<div class="out four">'+box('b-time','Time')+box('b-carry','Capital cost')+box('b-fees','Fees')+box('b-be','Break-even')+box('b-gross','Gross at pool')+box('b-net','Net at pool')+box('b-zero','Zero-reward loss')+box('b-share','Share')+box('b-need','Pool % needed')+'</div>'+
`<p class=warn id=b-err></p><button class=btn id=b-reset>Reset trial</button><p class=dim>Cost = time + carry + fees. Gross = pool × capital / (capital + eligible TVL). Reward unknown. unit ${esc(tr.unit || "\u2014")} · check ${esc(tr.check || "\u2014")}</p></div>`+
'</div><div><div class=card><h2>Seven read-only steps · '+(r.farm_steps||[]).reduce((x,s)=>x+s.minutes,0)+' min · $0</h2><ol class=steps>'+stepHtml+'</ol></div></div></div>'+
'</div>';
$("main").hidden=true;
$('#detail').hidden=false;
bindDetail(r,as,tr,days0);
$('#back').onclick=()=>closeDetail();
const at=current.findIndex(x=>x.slug===slug);
$('#prev').disabled=at<=0;$('#next').disabled=at<0||at>=current.length - 1;
$('#prev').onclick=()=>{if(at>0)openRow(current[at - 1].slug);};
$('#next').onclick=()=>{if(at>=0&&at<current.length - 1)openRow(current[at+1].slug);};
window.scrollTo(0,0);
}
var backY=0;
function closeDetail(){$('#detail').hidden=true;$('#detail').innerHTML='';$('main').hidden=false;show('board');window.scrollTo(0,backY);}
const rd=id=>{const raw=String($(id).value).trim();if(!raw)return{blank:true};const v=+raw;return isFinite(v)?{v}:{bad:true};};
function bindDetail(r){
const B=['#b-cap','#b-apr','#b-days','#b-fee','#b-hour','#b-pool','#b-eligible'],BO=['#b-time','#b-carry','#b-fees','#b-be','#b-gross','#b-net','#b-zero','#b-share','#b-need'],W=['#w-val','#w-rank','#w-diff','#w-fac'];
const tx=(r.scenario.trial||{}).tx||1,mins=r.farm_steps.reduce((x,s)=>x+s.minutes,0),warn=$('#w-warn'),err=$('#b-err');
const set=(ids,v,why)=>{ids.forEach(id=>{$(id).textContent=v;});if(why)warn.textContent=why;};
const sign=x=>(x>=0?'+':'\u2212')+usd(Math.abs(x));
function calc(){
const t=rd('#w-tvl'),c=rd('#w-7d'),d=rd('#w-days');
const bad=!(t.v>0)||t.blank||t.bad||c.bad||d.bad||(d.v!=null&&d.v<0);
if(bad)return set(W,'—',!(t.v>0)||t.blank?'TVL must be a positive number.':'Enter a number, 7d and days may be blank.');
if(t.v>1e13)return set(W,'—','That TVL is far outside the record.');
warn.textContent='';
const o=valueOf(r,{tvl:t.v,change:c.blank?null:clampNum(c.v),days:d.blank?null:d.v,chains:r.chains.length});
const ahead=R.filter(x=>x.slug!==r.slug&&(x.implied_value_usd>o.value||(x.implied_value_usd===o.value&&x.slug<r.slug))).length;
const diff=o.value - r.implied_value_usd,base=o.g*o.m?o.exact/(o.g*o.m):NaN,g2=base*o.g;
$('#w-val').textContent=usd(o.value);
$('#w-rank').textContent='#'+(ahead+1)+'/'+N.ranked;
$('#w-diff').textContent=diff?sign(diff):'same';
$('#w-fac').textContent='Base '+usd(base)+' \u2192 G \u00d7'+o.g.toFixed(4)+' ('+sign(g2 - base)+') \u2192 M \u00d7'+o.m.toFixed(4)+' ('+sign(o.value - g2)+') \u2192 '+usd(o.value);
}
['#w-tvl','#w-7d','#w-days'].forEach(id=>{$(id).oninput=calc;});
$('#w-reset').onclick=()=>{['#w-tvl','#w-7d','#w-days'].forEach(id=>{$(id).value=$(id).defaultValue;});calc();};
calc();
function trial(){
const v=B.map(rd),why=v.some(x=>x.bad)?'Enter a number in every field.':v.some(x=>x.blank)?'Every field needs a value.':v.some(x=>x.v<0)?'Values cannot be negative.':!(v[0].v>0)?'Capital must be above zero.':v[0].v>1e12?'Capital is far outside this exercise.':v[5].v>100||v[6].v>100?'A share cannot exceed 100.':'';
if(why){set(BO,'—');err.textContent=why;return;}
err.textContent='';
const[cap,apr,days,fee,hour,pool,eligible]=v.map(x=>x.v);
const time=(mins*hour)/60,carry=(cap*days*apr)/36500,fees=tx*fee,bill=Math.round((time+carry+fees)*100)/100;
const size=cap+(r.raw.tvl_usd*eligible)/100,share=size>0?cap/ size : NaN, gross = ((r.implied_value_usd * pool) /100)*share;
const need=r.implied_value_usd>0&&share>0?bill/ share /r.implied_value_usd*100:NaN;
const put=(id,x)=>{$(id).textContent=x;};
put('#b-time',mins+' min \u00b7 '+usd2(time));
put('#b-carry',usd2(carry));
put('#b-fees',usd2(fees));
put('#b-be',usd2(bill));
put('#b-gross',usd2(gross));
put('#b-net',usd2(gross - bill));
put('#b-zero',usd2(-bill));
put('#b-share',isFinite(share)?(share*100).toFixed(4)+'%':'—');
put('#b-need',isFinite(need)?need.toFixed(3)+'%':'—');
}
B.forEach(id=>{$(id).oninput=trial;});
$('#b-reset').onclick=()=>{B.forEach(id=>{$(id).value=$(id).defaultValue;});trial();};
trial();
}
$("#q").oninput=e=>{state.q=e.target.value;render();};
SEL.forEach(([s,k])=>{$(s).onchange=e=>{state[k]=e.target.value;render();};});
$("#f-peers").onclick=()=>{state.peers=!state.peers;$("#f-peers").setAttribute("aria-pressed",String(state.peers));render();};
$("#f-guard").onchange=e=>{state.guard=e.target.value;render();};
$("#reset").onclick=reset;
$("#export").onclick=()=>{
const data={as_of:D.as_of,source:"data.js snapshot",groups:N,filters:state,rows:current.map(r=>({slug:r.slug,name:r.name,category:r.category,chains:r.chains,rank:r.rank,value_usd:r.implied_value_usd,decision:decOf(r),guard:guardOf(r),rank_band:r.refit.rank_band,peers:r.refit.category_peers,trial:(r.scenario||{}).trial||null,assumptions:(r.scenario||{}).assumptions||null,plan:r.farm_steps||[]}))};
const a=document.createElement("a");
a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,1)],{type:"application/json"}));
a.download="tideline-"+D.as_of+".json";
a.click();
};
document.addEventListener("click",ev=>{
const tg=ev.target,sort=tg.closest("[data-sort]");
if(sort){const k=sort.dataset.sort;state.dir=state.key===k?-state.dir:1;state.key=k;head();render();return;}
const pt=tg.closest("[data-point]");
if(pt){sel=pt.getAttribute("data-point");render();return;}
const op=tg.closest("[data-open]");
if(op){openRow(op.dataset.open);return;}
const tr=tg.closest("tr[data-slug]");
if(tr){sel=tr.dataset.slug;render();openRow(sel);return;}
const tab=tg.closest("[data-view]");
if(tab){show(tab.dataset.view);return;}
const go=tg.closest("[data-go]");
if(go){show(go.dataset.go);return;}
});
document.addEventListener("keydown",ev=>{
if(ev.key==="Escape"&&!$("#detail").hidden){closeDetail();return;}
if(ev.key!=="Enter")return;
const tr=document.activeElement&&document.activeElement.closest("tr[data-slug]");
if(tr){ev.preventDefault();openRow(tr.dataset.slug);}
});
verify();
head();
render();
window.tidelineViews={openRow,show,render,state};
})();
