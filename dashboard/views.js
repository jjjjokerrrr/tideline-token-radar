(()=>{
"use strict";
const T=window.T,{usd,cash,esc,short,tag}=T;
const f4=v=>Number(v).toFixed(4),pct=v=>(v*100).toPrecision(5)+"%";

const row=(k,v,cls)=>'<div class="vrow"><span>'+k+"</span><b"+(cls?' class="'+cls+'"':"")+">"+v+"</b></div>";

const head=labels=>"<tr>"+labels.map(l=>"<th>"+esc(l)+"</th>").join("")+"</tr>";
const cells=values=>"<tr>"+values.map(c=>"<td>"+(c?.html??esc(c))+"</td>").join("")+"</tr>";
const card=(title,html)=>"<section class=vcard>"+(title?"<h2>"+esc(title)+"</h2>":"")+html+"</section>";
const intro=(title,caption,stats)=>"<div class=vbar><button class=tog data-back=1>← Radar</button><span class=grow></span></div>"+
"<header class=vhead><div><h1>"+esc(title)+"</h1><p>"+esc(caption)+"</p></div><div><p class=small>"+esc(stats)+"</p></div></header>";
const NAME={category:"Sector out",family:"Name buckets",dated:"Later listings",first:"First chain out"};
const MODS={tvl:"TVL only",prior:"No first",noG:"No 7D",noM:"No age",bare:"No 7D/age",full:"Radar"};
const MODE=Object.keys(MODS);
const err=x=>Math.max(x.full/x.actual,x.actual/x.full).toFixed(2)+"×";
const num=x=>Number.isFinite(x)?""+x:"—";
const lowOf=t=>Math.min(...MODE.map(k=>Number.isFinite(t[k]?.median)?t[k].median:Infinity));
const detail=(root,keep=false)=>{
const r=T.rows.find(x=>x.slug===T.slug)||T.list[0];
if(!r){root.innerHTML="<p>No protocol is selected.</p>";return;}
const f=r.fit||{},s=r.scenario||{},at=T.list.findIndex(x=>x.slug===r.slug);
const prev=at>0?T.list[at-1]:null,next=at>=0&&at<T.list.length-1?T.list[at+1]:null;
const moved=f.rank!==r.pos?" · was #"+f.rank+" in the snapshot":"";
const chg=r.raw.change_7d==null?"n/a":(r.raw.change_7d>0?"+":"")+r.raw.change_7d.toFixed(2)+"%";
const days=r.age.status==="known"?Math.round(r.age.days)+" days tracked":"n/a";
const base=usd(r.base/Math.exp(r.sc+r.fc)),first=r.first||(r.chains&&r.chains[0])||"";
const factor=(label,value)=>"<tr><th>"+label+"</th><td>"+value+"</td></tr>";
const cards=card("From TVL to cap",'<table class=mini>'+
factor("TVL and chain width",base)+factor("Sector","×"+f4(Math.exp(r.sc)))+
factor("First listed · "+esc(first||"none"),"×"+f4(Math.exp(r.fc)))+
factor("7D growth","×"+f4(r.g))+factor("Tracked days","×"+f4(r.m))+
'<tr class=tot><th>Market cap if issued</th><td>'+usd(r.value)+"</td></tr></table>"+
'<p class=small>Fitted factors are rounded. List order matters. Unseen labels use ×1.</p>')+
card("Evidence in the snapshot",row("Without the first chain",usd(f.prior)+" · #"+f.prev)+
row("Reverse chains",usd(f.revValue)+" · #"+f.revRank)+row("Rank band · middle 80% of 120 refits",f.p10+" – "+f.p90+" · top 10 "+f.top10+"/120")+
row("Drop one · rank span",f.minRank+" – "+f.maxRank+" · holds "+f.holds+"/"+Object.keys(T.rp.omit).length+" in top 10")+
row("Peer error replay · middle 50%",usd(f.lo)+" – "+usd(f.hi))+row("Sector peers",f.peers?f.peers+" · nearest "+Number(f.gap).toFixed(1)+"× TVL":"none",f.peers<3||f.gap>3?"warn":"")+
(f.impact?row("Largest shift if removed",esc(f.impact.slug)+" · "+usd(f.impact.value)+" #"+f.impact.rank):"")+peers(r)+'<button class=cta data-page=model>Model lab →</button>');
const b0=r.bill,u=T.s,sign=n=>n>=0?"pos":"neg";
const verdict=b0.blocked?"":b0.need>10?"Even a 10% pool falls short.":b0.net<0?"Below break-even.":b0.stress<0?"Fails at half pool.":r.lowNet<0?"Half covers, low cap fails.":"Both stress tests cover.";
const tiles=card("Farm economics",'<p class=small>Simulated in '+esc(s.trial.unit)+" · pool "+u.pool+"% · eligible "+u.eligible+"%. "+(verdict?"<b class="+sign(Math.min(b0.stress,r.lowNet))+">"+verdict+"</b>":"")+"</p>"+
(b0.blocked?row("Cost",cash(b0.cost))+row("Paused",esc(s.guard||b0.blocked),"warn")
:'<div class=vtiles>'+[["Share",pct(b0.share)],["Gross",cash(b0.gross)],["Net",cash(b0.net),sign(b0.net)],
["Break-even pool",b0.need.toFixed(2)+"%"],["Hours",b0.hours.toFixed(2)],["Time cost",cash(b0.hours*u.hour)],
["Carry",cash(u.capital*30*u.apr/36500)],["Fee",cash(u.fee)],["Cost",cash(b0.cost)],
["Zero reward",cash(b0.noReward),"neg"],["Half pool",cash(b0.stress),sign(b0.stress)],
["Low cap",cash(r.lowNet),sign(r.lowNet)]].map(t=>'<div class=vtile><small>'+t[0]+'</small><b class="'+(t[2]||"")+'">'+t[1]+"</b></div>").join("")+"</div>")+
'<p class=small>Share = capital / (capital + eligible TVL). Gross = cap × pool × share. 30-day carry. Paper only.</p>');
const plan=paperSteps(r,T.s),done=((T.done??={})[r.slug]??=[]);
const steps=card('', '<h2>7-step farm plan <span id=v-progress></span></h2><p class=small>'+r.farm_steps.reduce((n,x)=>n+x.minutes,0)+' minutes · $0 paid · steps 5 and 6 are simulated · any stop ends the route.</p><ol class=vsteps>'+
r.farm_steps.map((st,i)=>{const q=plan[i]||{},ops=st.paper_ops||0;
return '<li><input type=checkbox data-done='+i+(done[i]?" checked":"")+' aria-label="Step '+(i+1)+' checked on paper"><details><summary><span class=no>'+(i+1)+'</span><span class=task>'+esc(q.brief||st.brief||st.text)+'</span><span class=stop>Stop: '+esc(q.stop||st.stop)+'</span>'+
'<span class=when>'+esc(st.day)+" · "+st.minutes+" min"+(ops?" · "+ops+" sim · "+cash(q.fee):"")+"</span></summary>"+
'<p class=small>Snapshot notes: '+esc(st.text)+"</p></details></li>";}).join("")+"</ol>");

const shell=()=>'<div id=v-top></div><div class=vcols><div class=vcol><div class=vcol id=v-facts></div>'+scenario(r)+'</div><div id=v-out class=vcol></div></div>';
if(!keep||!root.querySelector("#v-facts"))root.innerHTML=shell();
const back=esc(prev?prev.slug:r.slug),ahead=esc(next?next.slug:r.slug),dis=on=>on?"":" disabled";
root.querySelector("#v-top").innerHTML=`<div class="vbar"><button class=tog data-back=1>← Radar</button><span class=grow></span>
<button class="tog" data-open="${back}"${dis(prev)}>← Previous</button>
<button class="tog" data-open="${ahead}"${dis(next)}>Next →</button></div>
<header class=vhead><div><p class=eyebrow>${esc((r.category||"—")+" · "+(first||"—"))}</p><h1>${esc(r.name)}${r.on_watchlist?" ★":""}</h1></div>
<div><p class=rank>Rank #${r.pos} of ${T.rows.length}${moved}</p><p class=big>${usd(r.value)} <small>Market cap if issued</small></p></div>
<div><p class=small>TVL ${usd(r.t)} · 7D ${chg} · ${days}</p></div></header>`;
root.querySelector("#v-facts").innerHTML=cards;
root.querySelector("#v-out").innerHTML=tiles+steps;
progress(root,r);
bind(root,r);
};
const peers=r=>{
const list=(r.refit?.comparables)??[];
if(r.fit&&!r.fit.peers)return '<p class=small>No marked training peer in this sector.</p>';
if(!list.length)return "";
return "<table class=mini>"+head(["Comparable","TVL","Cap","Cap ÷ TVL"])+list.slice(0,3).map(c=>cells([c.name,short(c.tvl_usd),short(c.mcap_usd),(c.mcap_usd/c.tvl_usd).toFixed(2)])).join("")+"</table>";
};
T.view=(page,root)=>(page==="detail"?detail(root):page==="model"?lab(root):records(root));
const FIELDS=[["v-tvl","TVL $","tvl",1,1e14],["v-pool","Pool %","pool",0,10],["v-elig","Eligible %","eligible",0.01,100],
["v-cap","Capital $","capital",1,1e9],["v-hour","Time $/h","hour",0,1000],["v-apr","Carry %/yr","apr",0,100],["v-fee","Fees $","fee",0,1e6]];
const PRESETS=[["orig","Original TVL"],["double","2× TVL"],["zero","0% pool"],["five","5% pool"],["reset","Reset all"]];
const now=(r,f)=>f[2]==="tvl"?(T.s.tvl[r.slug]??r.t):T.s[f[2]];
const scenario=r=>{
const proxy=r.scenario?.trial?.basis==="proxy";
const field=f=>'<label for="'+f[0]+'">'+f[1]+'<input id="'+f[0]+'" type="number" step="any" min="'+f[3]+'" max="'+f[4]+'" value="'+now(r,f)+'"></label>';
return '<section class=vcard><h2>Test assumptions</h2><p class=small>TVL affects this row. All other inputs apply across the board.</p>'+
'<div class=vgrid>'+FIELDS.map(field).join("")+'</div>'+
(proxy?'<label class=vnot><input id=v-notional type=checkbox'+(T.s.notional?" checked":"")+"> Count hedged notional as the balance, opt-in only</label>":"")+
'<div class=vbtn>'+PRESETS.map(p=>'<button class=tog data-preset='+p[0]+">"+p[1]+"</button>").join("")+'</div>'+
'<p class="small vmsg" role=status></p></section>';
};
const progress=(root,r)=>{
const done=T.done[r.slug]??[],left=r.farm_steps.reduce((n,st,i)=>n+(done[i]?0:st.minutes),0);
const el=root.querySelector("#v-progress");
if(el)el.textContent="· "+done.filter(Boolean).length+"/7 checked · "+left+" min left";
};
const bind=(root,r)=>{
const box=root.querySelector(".vcols");
if(!box)return;
box.onchange=e=>{
const t=e.target,msg=root.querySelector(".vmsg");
if(t.id==="v-notional"){T.s.notional=t.checked;T.render();detail(root,true);return;}
if(t.dataset.done!=null){T.done[r.slug][Number(t.dataset.done)]=t.checked;progress(root,r);return;}
const f=FIELDS.find(x=>x[0]===t.id);
if(!f)return;
const n=Number(t.value);
if(t.value===""||!Number.isFinite(n)||n<f[3]||n>f[4]){
t.value=now(r,f);
if(msg)msg.textContent=f[1]+" must be between "+f[3]+" and "+f[4]+".";
return;
}
if(f[2]==="tvl")T.s.tvl[r.slug]=n;else T.s[f[2]]=n;
if(msg)msg.textContent="";
T.render();
detail(root,true);
};
box.onclick=e=>{
const b=e.target.closest("[data-preset]");
if(!b)return;
const k=b.dataset.preset;
if(k==="reset")T.resetS();
else{
if(k==="orig")delete T.s.tvl[r.slug];
if(k==="double")T.s.tvl[r.slug]=r.raw.tvl_usd*2;
if(k==="zero")T.s.pool=0;
if(k==="five")T.s.pool=5;
T.render();
}
detail(root);
};
};

function lab(root){
const rp=T.rp??{},tests=rp.tests??{},groups=Object.keys(NAME).filter(k=>(tests[k]?.rows??[]).length);
if(!groups.length){root.innerHTML="<p>No held-out checks are loaded.</p>";return;}
const pick=groups.includes(root.dataset.lab)?root.dataset.lab:"category";
const g=tests[pick],rows=g.rows??[];
const preds=groups.reduce((n,k)=>n+tests[k].rows.length,0)*MODE.length;
const table=groups.map(k=>{
const t=tests[k],lo=lowOf(t),miss=m=>Number.isFinite(t[m]?.median)?t[m].median.toFixed(3)+"×":"—";
return "<tr"+(k===pick?" class=pick":"")+"><th><button data-lab="+k+">"+esc(NAME[k])+"</button></th>"+
MODE.map(m=>`<td class="${Number.isFinite(t[m]?.median)&&t[m].median===lo?"good ":""}${m==="full"?"hold":""}">${miss(m)}</td>`).join("")+
"<td>"+(Number.isFinite(t.full?.p80)?t.full.p80.toFixed(2)+"×":"—")+"</td><td>"+num(t.full?.within3x)+"/"+num(t.full?.n)+"</td><td>"+num(t.full?.hits)+"/"+num(t.full?.pairs)+"</td></tr>";
}).join("");
const worst=rows.slice().sort((a,b)=>Math.abs(Math.log(b.full/b.actual))-Math.abs(Math.log(a.full/a.actual))).slice(0,5);
const stats=(rp.train?.length??"—")+" training · "+rows.length+" targets · "+new Set(rows.map(x=>x.fold)).size+" folds · "+preds.toLocaleString("en-US")+" predictions overall";
root.innerHTML=intro("Held-out checks","Known caps from one snapshot. Exploratory, no launch forecast.",stats)+
card("Typical miss · lower is better",'<div class=scroll><table class="mini lab"><tr><th>Group</th>'+MODE.map(m=>"<th>"+MODS[m]+"</th>").join("")+"<th>P80</th><th>≤3×</th><th>Order</th></tr>"+table+"</table></div>"+
'<p class=small>Green marks the lowest median miss = exp(median |ln(pred/actual)|). P80, ≤3× count and same-fold pairs in order refer to Radar. Select a group to inspect it. TVL alone beats Radar on later listings and unseen first chains.</p>')+
'<div class=vcols>'+card("Inside the fit",'<p class=small>cap ≈ 10M × exp(fit) × G × M</p><ul class=vlist>'+
"<li>Huber ridge · 20 passes. Features include ln(TVL/1e8) − 0.5 ln(1 + TVL/5e7), ln(1 + chains), sector and first listed chain.</li>"+
"<li>First chain needs two training slugs. Its effect depends on list order.</li>"+
"<li>G = √(1 + clip(7D, ±50)/100). M = clip(((180 + days)/545)^0.2, 0.8, 1.2). Days track time listed. Missing inputs use 1.</li>"+
"<li>For each omitted peer, scale the refit by its actual / predicted cap. Q1–Q3 show spread without guarantees. Ranks use 120 resamples.</li></ul>")+
card(NAME[pick]+" · largest misses",'<table class=mini>'+head(["Protocol","Actual","Radar","Miss"])+worst.map(x=>cells([x.slug,usd(x.actual),usd(x.full),err(x)])).join("")+"</table>")+"</div>"+
card(NAME[pick]+" · all "+rows.length+" targets",'<div class=scroll><table class=mini>'+head(["Protocol","Fold","Train","Actual",...MODE.map(m=>MODS[m]),"Miss"])+
rows.map(x=>cells([x.slug,num(x.fold),num(x.nTrain),usd(x.actual),...MODE.map(m=>usd(x[m])),err(x)])).join("")+"</table></div>");
root.querySelectorAll("[data-lab]").forEach(b=>(b.onclick=()=>{root.dataset.lab=b.dataset.lab;lab(root);}));
}
function records(root){
const $=q=>root.querySelector(q),prot=T.D.snapshot.protocols??[],data=new Map(T.D.rows.map(r=>[r.slug,r])),ex=new Map(T.D.excluded.map(x=>[x.slug,x.kind]));
const KIND=["All","Ranked","Marked","Set aside","Verify ID","Watchlist"];
const cap=v=>v==null?"n/a":v<0?"invalid":v===0?"0":usd(v);
const pos=prot.filter(p=>p.mcap_usd>0).length,loose=prot.filter(p=>!data.has(p.slug)&&ex.get(p.slug)==="has_token"&&!(p.mcap_usd>0)).length;
const screen=p=>{
const r=data.get(p.slug);
if(r)return '<button class=tog data-open="'+esc(p.slug)+'">#'+r.rank+(r.on_watchlist?" ★":"")+(r.scenario?.guard?" · Verify ID":"")+"</button>";
return ex.get(p.slug)==="has_token"?"Marked":esc(ex.get(p.slug)??"set aside");
};
const draw=()=>{
const q=$("#find").value.trim().toLowerCase(),i=$("#kind").selectedIndex;
const out=prot.filter(p=>{const r=data.get(p.slug),kind=ex.get(p.slug);
if(![true,!!r,kind==="has_token",!r&&kind!=="has_token",r?.scenario.guard,r?.on_watchlist][i])return false;
return !q||[p.name,p.slug,p.category,p.symbol,p.gecko_id,(p.chains??[]).join(" ")].some(v=>v!=null&&String(v).toLowerCase().includes(q));
});
$("#found").textContent=out.length+" of "+prot.length;
$("#rlist").innerHTML=out.map(p=>cells([
{html:esc(p.name)+"<small>"+esc(p.slug)+"</small>"},{html:screen(p)},p.category??"—",p.tvl_usd>0?short(p.tvl_usd):"n/a",p.symbol??"—",p.gecko_id??"—",cap(p.mcap_usd)])).join("");
};
root.innerHTML=intro("All records","Symbol or Gecko ID → marked. A marker alone cannot confirm active trading.",prot.length+" records · "+pos+" with a positive cap · "+loose+" marked without positive cap")+
card("",'<div class=vbtn><input id=find type=search placeholder="Search name, slug, symbol, chain" aria-label="Search records"><select id=kind aria-label="Record kind">'+
KIND.map((t,i)=>"<option value="+i+">"+t+"</option>").join("")+'</select><span id=found></span></div>'+
'<div class=scroll><table class=mini>'+head(["Protocol","Screen","Sector","TVL","Symbol","Gecko ID","Cap"])+'<tbody id=rlist></tbody></table></div>'+
'<p class=small>Only ranked rows open a detail page. Every other row keeps its recorded name and figures, with no rank or plan.</p>');
$("#find").oninput=draw;
$("#kind").oninput=draw;
draw();
}
})();
