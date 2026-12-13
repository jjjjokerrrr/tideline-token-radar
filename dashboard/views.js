(function(){
const T=window.T;
const usd=(v)=>T.usd(v),cash=(v)=>T.cash(v),esc=(v)=>T.esc(v);
const name=(r)=>esc(r.name)+(r.on_watchlist?' <span class=star title=Watchlist>★</span>':"")+(r.scenario&&r.scenario.guard?' <span class=flag title="Review flag">!</span>':"");
const peers=(r)=>(r.refit&&r.refit.comparables)||[];
const txt=(r)=>{const s=r.scenario||{};return(s.decision_reason||"")+(s.guard?" · "+s.guard:"");};
function bar(r){
const i=T.list.findIndex((x)=>x.slug===r.slug);
const prev=i>0?T.list[i - 1]:null,next=i>=0&&i<T.list.length - 1?T.list[i+1]:null;
return'<div class=vbar><button data-back=1>← Back to radar</button><span class=vgrow></span>'+
'<button data-open='+esc(prev?prev.slug:"")+(prev?"":" disabled")+'>↑ Previous</button>'+
'<button data-open='+esc(next?next.slug:"")+(next?"":" disabled")+'>Next ↓</button>'+
'<span class=vhint>Esc returns</span></div>';
}
function head(r){
const sc=r.scenario||{},days=r.age&&r.age.status==="known"?Math.round(r.age.days):"not recorded";
const chg=r.raw.change_7d==null?"not recorded":(r.raw.change_7d>0?"+":"")+r.raw.change_7d.toFixed(2)+"%";
return'<header class=vhead><div><p class=vex>'+esc(r.category||"no category")+" · "+esc((r.chains||[]).join(", ")||"unrecorded")+"</p>"+
"<h1>"+name(r)+"</h1><p class=vex>"+esc(r.slug)+" · snapshot rank #"+r.rank+"</p></div>"+
'<div class=vbig><span>Conditional value</span><b>'+usd(r.value)+"</b><i>rank #"+r.pos+" of "+T.rows.length+"</i></div>"+
'<div class=vstats><p><span>TVL</span><b>'+usd(r.t)+"</b></p><p><span>7-day</span><b>"+chg+"</b></p><p><span>Tracked</span><b>"+(typeof days==="number"?days+" days":days)+"</b></p></div>"+
'<div class=vact>'+T.tag(r)+"<p>"+esc(txt(r))+"</p></div></header>";
}
const tone=(r)=>{
const im=T.rp.by[r.slug]&&T.rp.by[r.slug].impact;
return'<p class=vnote tone>'+(im?'Snapshot without '+esc(im.slug)+' → '+usd(im.value)+' · rank #'+im.rank:'Cross-sector fit only')+'</p>'+
'<p>Band '+r.p10+'–'+r.p90+' · top 10 in '+r.top10+'/120</p></section>';
};
function model(r){
const pe= peers(r).slice(0,3).map((c)=>'<tr><td>'+ esc(c.name) +'<td class=r>'+ usd(c.tvl_usd) +'<td class=r>'+ usd(c.mcap_usd) +'<td class=r>'+ (c.tvl_usd > 0?(c.mcap_usd / c.tvl_usd).toFixed(3):'—') +'</tr>').join('');
const pn=r.peers===0?'no same-sector record':(r.peers+' refs'+(r.gap!=null?', nearest at ×'+Number(r.gap).toFixed(2):''));
return'<section class=vcard><h2>What sets the value</h2><p class=vlink>Model checks: <button data-page=model>tests and folds</button></p>'+
'<p class=vform>'+usd(r.base)+' × <b>G</b> '+Number(r.g).toFixed(4)+' × <b>M</b> '+Number(r.m).toFixed(4)+' ≈ <strong>'+usd(r.value)+'</strong></p>'+
'<p class=vnote>G is the clipped 7-day factor and M the tracked-age factor; both are exploratory choices on this snapshot.</p>'+
'<p>Snapshot peers: '+esc(pn)+'</p>'+(pe?'<table class=vmini><tr><th>Comparable<th class=r>TVL<th class=r>Cap<th class=r>Cap/TVL</th>'+pe+'</table>':'')+
tone(r);
}
function steps(r){
const live=window.paperSteps(r,T.s),raw=r.farm_steps||[];
const list=raw.map((st,i)=>{
const L=live[i],ops=st.paper_ops?' · '+st.paper_ops+(st.paper_ops===1?' op · ':' ops · ')+cash(L.fee):'';
return'<li><span class=vnum>'+(i+1)+'</span><div class=vstep><p><b>'+esc(L.brief)+'</b></p><p class=vstop>Stop: '+esc(L.stop)+'</p><details><summary>Snapshot notes</summary><p>'+esc(st.text)+'</p><p class=vnote>'+esc(st.stop)+'</p></details></div><div class=vmeta><span>'+esc(st.day||st.phase)+'</span><span>'+st.minutes+' min'+ops+'</span></div></li>';
}).join('');
return'<section class=vcard vplan><h2>7-step paper plan</h2><p class=vnote>'+raw.reduce((acc,x)=>acc+x.minutes,0)+' min, $0 paid · stop at the first failed check.</p><ol class=vsteps>'+list+'</ol></section>';
}
function field(id,label,v,step){
return'<label><span>'+label+'</span><input id="'+id+'" type=number step="'+step+'" value="'+esc(v==null?"":v)+'"></label>';
}
function scenario(r){
const s=T.s,own=s.tvl&&s.tvl[r.slug]!=null?s.tvl[r.slug]:r.t;
const basis=(r.scenario&&r.scenario.trial&&r.scenario.trial.basis)||"unit";
return'<section class=vcard><h2>Linked scenario</h2><p class=vnote>Edits apply to the whole board and come back with you. TVL applies to this protocol only.</p>'+
'<div class=vgrid>'+field("v-tvl","TVL $ (this row)",own,1)+field("v-pool","Pool %",s.pool,0.1)+field("v-elig","Eligible % TVL",s.eligible,1)+
field("v-cap","Capital $",s.capital,50)+field("v-hour","Study $/h",s.hour,5)+field("v-apr","Carry %/yr",s.apr,0.5)+field("v-fee","Fees $",s.fee,1)+'</div>'+
'<p class=vrow><button data-preset=orig>Original TVL</button><button data-preset=double>Double TVL</button><button data-preset=zero>Zero pool</button><button data-preset=five>5% pool</button><button data-preset=reset>Reset all</button></p>'+
(basis==="proxy"?'<p class=vrow><label class=vchk><input id=v-notional type=checkbox'+(s.notional?" checked":"")+'> Treat '+esc(r.scenario.trial.unit)+' as a 1:1 TVL basis (assumption, off by default)</label></p>':"")+
'</section>';
}
function trial(r){
const b=r.bill||{},tr=(r.scenario||{}).trial||{};
const cell=(k,v)=>'<div class=vt><span>'+k+'</span><b>'+v+'</b></div>';
const head2='<h2>Paper trial</h2><p class=vnote>Unit '+esc(tr.unit||'—')+'. Pool '+Number(T.s.pool).toFixed(1)+'% and eligible '+T.s.eligible+'% of TVL are assumptions. Nothing is paid and no reward is known.</p>';
if(b.blocked)return'<section class=vcard>'+head2+'<div class=vgrid2>'+cell('Full paper cost',cash(b.cost))+'</div><p class=vbad>'+esc(b.blocked)+'</p><p class=vnote>Time, capital and fees; no share or net until settled.</p></section>';
const mins=(r.farm_steps||[]).reduce((a,x)=>a+x.minutes,0);
const study=Math.round(mins * T.s.hour / 60 * 100) / 100,carry=Math.round(T.s.capital * 30 * T.s.apr / 36500 * 100) / 100;
return'<section class=vcard>'+head2+'<div class=vgrid4>'+cell('Study',cash(study))+cell('Carry + fees',cash(carry+T.s.fee))+cell('Total cost',cash(b.cost))+cell('Gross',cash(b.gross))+
cell('Net','<span class="'+(b.net>=0?'pos':'neg')+'">'+cash(b.net)+'</span>')+cell('Break-even pool',Number(b.need.toPrecision(4))+'%')+cell('Share',Number((b.share*100).toPrecision(4))+'%')+cell('Refits covering',b.cover+'/120')+'</div>'+
'<p class=vnote>Half pool '+cash(b.stress)+' · net/h '+cash(b.netHour)+' · 0 reward '+cash(b.noReward)+'</p>'+
'<p class=vnote>Gross = value × pool × share. Share = capital / (capital + eligible TVL).</p></section>';
}
function detail(root){
const r=T.rows.find((x)=>x.slug===T.slug)||T.list.find((x)=>x.slug===T.slug)||null;
if(!r){root.innerHTML='<p class=vbad>That protocol is not on the board. <button data-back=1>Back to radar</button></p>';return;}
root.innerHTML='<div class=vdetr>'+bar(r)+head(r)+'<div class=vcols><div class=vcol>'+model(r)+scenario(r)+"</div><div class=vcol>"+trial(r)+steps(r)+"</div></div></div>";
bind(root,r);
}
const RANGE={pool:[0,10],eligible:[0.01,100],capital:[1,1e9],hour:[0,1000],apr:[0,100],fee:[0,1e6]};
function readInput(input,key){
const raw=input.value.trim();
if(raw==="")return null;
const v=Number(raw);
if(!isFinite(v))return null;
const r=RANGE[key];
return v>=r[0]&&v<=r[1]?v:null;
}
function repaint(root,focusId,caret){
T.render();
T.view("detail",root);
const el=focusId&&document.getElementById(focusId);
if(!el)return;
el.focus();
if(caret!=null)el.setSelectionRange(caret,caret);
}
function bind(root,r){
const apply=(id,key)=>{
const el=document.getElementById(id);
if(!el)return;
el.oninput=()=>{
const v=readInput(el,key);
if(v==null)return;
T.s[key]=v;
repaint(root,id,el.selectionStart);
};
el.onblur=()=>{if(readInput(el,key)==null){el.value=T.s[key];}};
};
apply("v-pool","pool");apply("v-elig","eligible");apply("v-cap","capital");
apply("v-hour","hour");apply("v-apr","apr");apply("v-fee","fee");
const tvl=document.getElementById("v-tvl");
if(tvl){
tvl.oninput=()=>{
const raw=tvl.value.trim();
if(raw==="")return;
const v=Number(raw);
if(!isFinite(v)||v<1||v>1e14)return;
T.s.tvl[r.slug]=v;
repaint(root,"v-tvl",null);
};
tvl.onblur=()=>{
const v=Number(tvl.value.trim());
if(!(isFinite(v)&&v>=1&&v<=1e14))tvl.value=r.t;
};
}
const presets=root.querySelectorAll("[data-preset]");
presets.forEach((b)=>{
b.onclick=()=>{
const k=b.dataset.preset;
if(k==="orig")delete T.s.tvl[r.slug];
if(k==="double")T.s.tvl[r.slug]=r.raw.tvl_usd*2;
if(k==="zero")T.s.pool=0;
if(k==="five")T.s.pool=5;
if(k==="reset")T.resetS();
repaint(root,null,null);
};
});
const nt=document.getElementById("v-notional");
if(nt)nt.onchange=()=>{T.s.notional=nt.checked;repaint(root,"v-notional",null);};
}
function auditPage(root){
const t=T.rp.tests||{},nTr=(T.rp.train||[]).length,rows=(t.category&&t.category.rows)||[];
const specs=[["tvl","TVL only"],["noG","No G"],["noM","No M"],["bare","Neither"],["full","Radar"]];
const sets=[["Sector held out","category"],["5 hash buckets","family"],["Later listings","dated"]];
const miss=(r)=>Math.abs(Math.log(Math.max(1,r.full)/Math.max(1,r.actual)));
const med=(g,k)=>{const x=t[g]&&t[g][k];return x&&x.n?Number(x.median.toFixed(3)):null;};
const th=(s)=>`<th class=r>${s}</th>`;
const head=`<tr><th>Held out<th class=r>n${specs.map((s)=>th(s[1])).join("")}${th("P80")}${th("3×")}${th("Order")}`;
const body=sets.map(([lab,g])=>{
const f=t[g]&&t[g].full||{},least=Math.min(...specs.map((s)=>med(g,s[0])).filter((v)=>v!=null));
const cells=specs.map(([k])=>{const v=med(g,k);return v==null?"<td class=r>—</td>":`<td class="r${v===least?" win":""}">${v.toFixed(3)}×</td>`;}).join("");
return`<tr><td>${lab}<td class=r>${f.n||0}${cells}<td class=r>${f.p80?f.p80.toFixed(2)+"×":"—"}<td class=r>${f.within3x??"—"}<td class=r>${f.pairs?f.hits+"/"+f.pairs:"—"}</tr>`;
}).join("");
const tbl=(list)=>`<div class=tblwrap><table class=vmini><tr><th>Protocol<th class=r>Fold<th class=r>n<th class=r>Actual<th class=r>TVL only<th class=r>Radar<th class=r>Miss</th>${list.map((r)=>`<tr><td>${esc(r.slug)}<td class=r>${r.fold}<td class=r>${r.nTrain}<td class=r>${T.usd(r.actual)}<td class=r>${T.usd(r.tvl)}<td class=r>${T.usd(r.full)}<td class=r>${Math.exp(miss(r)).toFixed(2)}×</tr>`).join("")}</table></div>`;
const fold=(lab,g)=>`<details><summary>${lab} · ${(t[g]&&t[g].rows||[]).length} predictions</summary>${tbl(t[g]&&t[g].rows||[])}</details>`;
const worst=rows.slice().sort((x,y)=>miss(y)-miss(x)).slice(0,5);
const behind=sets.filter(([lab,g])=>med(g,"full")>med(g,"tvl")).map(([lab])=>lab);
const loss=behind.length?`Radar misses more than plain log TVL on ${behind.join(" and ")}.`:"Radar beats plain log TVL everywhere.";
root.innerHTML=`<div class=vdetr><div class=vbar><button data-back=1>← Back to radar</button></div>
<header class=vhead><div><p class=vex>Model checks</p><h1>Held-out checks</h1><p class=vex>Same-snapshot validation on marked protocols. No launch forecast.</p></div>
<div class=vstats><p><span>Splits × models</span><b>${sets.length} × ${specs.length}</b></p><p><span>Sectors out</span><b>${new Set(rows.map((r)=>r.category)).size}</b></p><p><span>Full fit</span><b>${nTr}</b></p></div></header>
<section class=vcard><p class=vnote>Median miss · lower wins</p><div class=tblwrap><table class=vmini>${head}${body}</table></div>
<p class=vnote>Error is exp(median |log(pred/actual)|); 3× counts rows within three times; Order counts same-fold pairs kept in order; later listings train on earlier dates. ${loss}</p></section>
<div class=vcols><div class=vcol><section class=vcard><h2>Inside the estimate</h2>
<p>USD ≈ $10m × exp(fit) × G × M</p><p class=vnote>fit is a Huber ridge on curved log TVL, log(1+chains) and sector, 20 solves.</p>
<p class=vnote>G = √(1+clip(7d, ±50)/100); M = clip(((180+days)/545)^0.2, 0.8, 1.2); a missing input is 1. Both are exploratory on this snapshot.</p></section></div>
<div class=vcol><section class=vcard><h2>Sector holdout · largest misses</h2>${tbl(worst)}</section></div></div>
<section class=vcard><h2>Every held-out prediction</h2>${fold("Sector held out","category")}${fold("5 hash buckets","family")}${fold("Later listings","dated")}</section></div>`;
}
T.view=(name,root)=>page(name,root||document.querySelector("#other"));
document.addEventListener("keydown",(e)=>{if(e.key==="Escape"&&T.page!=="board")T.go("board");});
document.addEventListener("click",(e)=>{
const b=e.target.closest&&e.target.closest("[data-back]");
if(b)T.go("board");
});
function records(root){
const ex=(T.D.excluded||[]);
const marked=ex.filter(x=>x.kind==='has_token'),aside=ex.filter(x=>x.kind!=='has_token');
let kind='marked';
const draw=()=>{
const rows=kind==='marked'?marked:aside;
root.innerHTML='<div class=vdetr><div class=vbar><button data-back=1>← Back to radar</button></div><header class=vhead><div><p class=vex>Records</p><h1>Not on the radar</h1><p class=vex>A marker is what the snapshot records; a missing marker does not prove a protocol has no token.</p></div></header>'+
'<div class=vbgrow><button data-kind=marked aria-pressed='+(kind==='marked')+'>Marked · '+marked.length+'</button><button data-kind=aside aria-pressed='+(kind==='aside')+'>Set aside · '+aside.length+'</button><input id=recq type=search placeholder="Name, slug, kind or reason" aria-label="Search records"></div>'+
'<table class=vmini><tr><th>Protocol<th>Reason<th>Category<th class=r>Cap / TVL<tbody id=recb></tbody></table></div>';
const body=root.querySelector('#recb'),q=root.querySelector('#recq');
const rows2=()=>rows.filter(x=>!q.value||(x.name+' '+x.slug+' '+x.kind+' '+(x.reason||'')).toLowerCase().includes(q.value.toLowerCase()));
const paint=()=>{ body.innerHTML=rows2().map(x=>'<tr><td>'+esc(x.name)+'<td>'+esc(x.kind)+' · '+esc(x.reason || '')+'<td>'+esc(x.category || '—')+'<td class=r>'+usd(x.mcap_usd)+' / '+usd(x.tvl_usd)+'</tr>').join('');};
q.oninput=paint;paint();
root.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>{kind=b.dataset.kind;draw();});
};
draw();
}
function page(name,root){
if(name==='detail')return detail(root);
if(name==='model')return auditPage(root);
if(name==='records')return records(root);

root.innerHTML='<p class=vnote>'+esc(name)+' arrives next.</p>';
}

})();

