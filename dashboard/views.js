(function () {
function tour(root){
const cards=[
['Axis','1:1 proxy and double TVL','Turn on the 1:1 TVL basis for this row and set TVL to twice its snapshotted value.',()=>{ T.s.notional= true; const r= T.rows.find(x=> x.slug=== 'axis'); if(r) T.s.tvl['axis']= r.t* 2; },()=> T.go('detail','axis')],
['Manta CeDeFi','5% pool and proxy on','Five percent changes the paper money; the proxy basis is switched on too. The identity flag on the row is not lifted by either.',()=>{ T.s.pool= 5; T.s.notional= true; },()=> T.go('detail','manta-cedefi')],
['Mezo Earn','No vote count, identity clash','This row has no recorded vote count and an identity conflict; the paper trial stays paused until both are settled.',()=>{ T.s.pool= 5; },()=> T.go('detail','mezo-earn')],
['Binaryx Platform','RWA filter at 5%','Filter the board to real-world-asset rows with a five percent pool and open the row.',()=>{ T.s.pool= 5; T.v.cat= 'RWA'; T.slug= 'binaryx-platform'; const q= document.querySelector('#cat'); if(q) q.value= 'RWA'; },()=> T.go('detail','binaryx-platform')],
];
root.innerHTML='<div class=vdetr><div class=vbar><button data-back=1>← Back to radar</button></div><header class=vhead><div><p class=vex>Scenarios</p><h1>Four what-if runs</h1><p class=vex>Running a card clears the filters, resets the assumptions and then applies this card only.</p></div></header><div class=vcols>'+
cards.map((c,i)=>'<section class=vcard><h2>'+esc(c[0])+'</h2><p class=vnote>'+esc(c[2])+'</p><p class=vrow><button data-open2='+i+'>Run scenario</button></p></section>').join('')+'</div></div>';
root.querySelectorAll('[data-open2]').forEach(b=> b.onclick=()=>{
const cl= document.querySelector('#clear'); if(cl) cl.click();
T.resetS();
cards[+b.dataset.open2][3]();
T.render();
cards[+b.dataset.open2][4]();
});
}
const T= window.T;
const usd=(v)=> T.usd(v), cash=(v)=> T.cash(v), esc=(v)=> T.esc(v);
const name=(r)=> esc(r.name) + (r.on_watchlist?' <span class=star title=Watchlist>★</span>':"") + (r.scenario&& r.scenario.guard?' <span class=flag title="Review flag">!</span>':"");
const bandOf=(b)=>(b?"#" + b.p10 +"–#" + b.p90:"—");
const impact=(r)=>{ const b= T.rp&& T.rp.by&& T.rp.by[r.slug]; return b&& b.impact? b.impact: null; };
const peers=(r)=>(r.refit&& r.refit.comparables)||[];
function pct(v){ return v== null|| !isFinite(v)?"—":(v * 100).toFixed(2) +"%"; }
const txt=(r)=>{ const s= r.scenario||{}; return(s.decision_reason||"") + (s.guard?" · " + s.guard:""); };
function bar(r){
const i= T.list.findIndex((x)=> x.slug=== r.slug);
const prev= i > 0? T.list[i - 1]: null, next= i>= 0&& i < T.list.length - 1? T.list[i + 1]: null;
return'<div class=vbar><button data-back=1>← Back to radar</button><span class=vgrow></span>' +
'<button data-open=' + esc(prev? prev.slug:"") + (prev?"":" disabled") +'>↑ Previous</button>' +
'<button data-open=' + esc(next? next.slug:"") + (next?"":" disabled") +'>Next ↓</button>' +
'<span class=vhint>Esc returns</span></div>';
}
function head(r){
const sc= r.scenario||{}, days= r.age&& r.age.status==="known"? Math.round(r.age.days):"not recorded";
const chg= r.raw.change_7d== null?"not recorded":(r.raw.change_7d > 0?"+":"") + r.raw.change_7d.toFixed(2) +"%";
return'<header class=vhead><div><p class=vex>' + esc(r.category||"no category") +" · " + esc((r.chains||[]).join(", ")||"unrecorded") +"</p>" +
"<h1>" + name(r) +"</h1><p class=vex>" + esc(r.slug) +" · snapshot rank #" + r.rank +"</p></div>" +
'<div class=vbig><span>Conditional value</span><b>' + usd(r.value) +"</b><i>rank #" + r.pos +" of " + T.rows.length +"</i></div>" +
'<div class=vstats><p><span>TVL</span><b>' + usd(r.t) +"</b></p><p><span>7-day</span><b>" + chg +"</b></p><p><span>Tracked</span><b>" + (typeof days==="number"? days +" days": days) +"</b></p></div>" +
'<div class=vact>' + T.tag(r) +"<p>" + esc(txt(r)) +"</p></div></header>";
}
function model(r){
const i= impact(r), b= T.rp&& T.rp.by&& T.rp.by[r.slug];
const pe= peers(r).slice(0, 3).map((c)=>"<tr><td>" + esc(c.name) +"<td class=r>" + usd(c.tvl_usd) +"<td class=r>" + usd(c.mcap_usd) +"<td class=r>" + (c.tvl_usd > 0?(c.mcap_usd / c.tvl_usd).toFixed(3):"—") +"</tr>").join("");
return'<section class=vcard><h2>What sets the value</h2><p class=vlink>Model checks: <button data-page=model>tests and folds</button></p>' +
'<p class=vform>' + usd(r.base) +" × <b>G</b> " + Number(r.g).toFixed(4) +" × <b>M</b> " + Number(r.m).toFixed(4) +" ≈ <strong>" + usd(r.value) +"</strong></p>" +
"<p class=vnote>G is the clipped 7-day factor, M the tracked-age factor; both were chosen on this snapshot and are exploratory, not fitted.</p>" +
'<p>' + (r.refit.category_peers|| 0) +" same-category comparable rows" + (pe?"":"; none carry a market cap, so no peer product is shown") +"</p>" +
(pe?'<table class=vmini><tr><th>Comparable<th class=r>TVL<th class=r>Cap<th class=r>Cap/TVL</th>' + pe +"</table>":"") +
'<p class=vnote>Removing <b>' + esc(i? i.slug:"—") +"</b> from the training set gives " + usd(i? i.value: null) +" at " + (i?"#" + i.rank:"—") +"; rank band " + bandOf(b) +", top 10 in " + (b? b.top10:"—") +"/120 refits. That is model spread, not a probability.</p></section>";
}
function steps(r){
const list=(r.farm_steps||[]).map((st, i)=>{
const ops= st.paper_ops?" · " + st.paper_ops + (st.paper_ops=== 1?" paper op · ":" paper ops · ") + cash(st.paper_fee_usd):"";
return"<li><span class=vnum>" + (i + 1) +'</span><div class=vstep><p><b>' + esc(st.brief) +"</b></p><p class=vstop>Stop: " + esc(st.stopBrief) +"</p>" +
'<details><summary>Full step</summary><p>' + esc(st.text) +"</p><p class=vnote>" + esc(st.stop) +"</p></details></div>" +
'<div class=vmeta><span>' + esc(st.day|| st.phase) +"</span><span>" + st.minutes +" min" + ops +"</span></div></li>";
}).join("");
const mins=(r.farm_steps||[]).reduce((a, x)=> a + x.minutes, 0);
 return'<section class=vcard vplan><h2>Seven-step research plan <span class=vtag>Snapshot plan · defaults</span></h2><p class=vnote>' + mins + " min · $0 paid. Stop at the first failed check.</p><ol class=vsteps>" + list + "</ol></section>";
}
function field(id, label, v, step){
return'<label><span>' + label +'</span><input id="' + id +'" type=number step="' + step +'" value="' + esc(v== null?"": v) +'"></label>';
}
function scenario(r){
const s= T.s, own= s.tvl&& s.tvl[r.slug]!= null? s.tvl[r.slug]: r.t;
const basis=(r.scenario&& r.scenario.trial&& r.scenario.trial.basis)||"unit";
return'<section class=vcard><h2>Linked scenario</h2><p class=vnote>Edits apply to the whole board and come back with you. TVL applies to this protocol only.</p>' +
'<div class=vgrid>' + field("v-tvl","TVL $ (this row)", own, 1) + field("v-pool","Pool %", s.pool, 0.1) + field("v-elig","Eligible % TVL", s.eligible, 1) +
field("v-cap","Capital $", s.capital, 50) + field("v-hour","Study $/h", s.hour, 5) + field("v-apr","Carry %/yr", s.apr, 0.5) + field("v-fee","Fees $", s.fee, 1) +'</div>' +
'<p class=vrow><button data-preset=orig>Original TVL</button><button data-preset=double>Double TVL</button><button data-preset=zero>Zero pool</button><button data-preset=five>5% pool</button><button data-preset=reset>Reset all</button></p>' +
(basis==="proxy"?'<p class=vrow><label class=vchk><input id=v-notional type=checkbox' + (s.notional?" checked":"") +'> Treat ' + esc(r.scenario.trial.unit) +' as a 1:1 TVL basis (assumption, off by default)</label></p>':"") +
'</section>';
}
function trial(r){
const b= r.bill||{}, sc= r.scenario||{}, tr= sc.trial||{};
const cell=(k, v)=>'<div class=vt><span>' + k +'</span><b>' + v +'</b></div>';
const head2='<h2>Paper trial</h2><p class=vnote>Unit ' + esc(tr.unit||"—") +'. Pool ' + Number(T.s.pool).toFixed(1) +'% of value, eligible ' + T.s.eligible +'% of TVL. Nothing is paid and no reward is known.</p>';
if(b.blocked) return'<section class=vcard>' + head2 +'<div class=vgrid2>' + cell("Time and cost", cash(b.cost)) +'</div><p class=vbad>' + esc(b.blocked) +'</p><p class=vnote>Only the study time and its cost are reported; without a denominator there is no share, gross or net.</p></section>';
const as= sc.assumptions||{};
const mins=(r.farm_steps||[]).reduce((a, x)=> a + x.minutes, 0);
const study = Math.round(mins * T.s.hour / 60 * 100) / 100, carry = Math.round(T.s.capital * 30 * T.s.apr / 36500 * 100) / 100;
return'<section class=vcard>' + head2 +'<div class=vgrid4>' + cell("Study", cash(study)) + cell("Carry + fees", cash(carry + T.s.fee)) + cell("Total cost", cash(b.cost)) + cell("Gross", cash(b.gross)) +
cell("Net",'<span class="' + (b.net>= 0?"pos":"neg") +'">' + cash(b.net) +'</span>') + cell("Break-even pool", Number(b.need.toPrecision(4)) +'%') + cell("Share", Number((b.share * 100).toPrecision(4)) +'%') + cell("Refits covering", b.cover +'/120') +'</div>' +
'<details><summary>How the bill is built</summary><p class=vnote>' + mins +' min at ' + cash(T.s.hour) +'/h + ' + cash(T.s.capital) +' for 30 days at ' + T.s.apr +'%/yr + fees ' + cash(T.s.fee) +'. Share = capital / (capital + TVL × eligible%).</p></details></section>';
}
function detail(root){
const r= T.rows.find((x)=> x.slug=== T.slug)|| T.list.find((x)=> x.slug=== T.slug)|| null;
if(!r){ root.innerHTML='<p class=vbad>That protocol is not on the board. <button data-back=1>Back to radar</button></p>'; return; }
root.innerHTML='<div class=vdetr>' + bar(r) + head(r) +'<div class=vcols><div class=vcol>' + model(r) + scenario(r) +"</div><div class=vcol>" + trial(r) + steps(r) +"</div></div></div>";
bind(root, r);
}
const RANGE={ pool:[0, 10], eligible:[0.01, 100], capital:[1, 1e9], hour:[0, 1000], apr:[0, 100], fee:[0, 1e6] };
function readInput(input, key){
const raw= input.value.trim();
if(raw==="") return null;
const v= Number(raw);
if(!isFinite(v)) return null;
const r= RANGE[key];
return v>= r[0]&& v<= r[1]? v: null;
}
function repaint(root, focusId, caret){
T.render();
T.view("detail", root);
const el= focusId&& document.getElementById(focusId);
if(!el) return;
el.focus();
if(caret!= null) el.setSelectionRange(caret, caret);
}
function bind(root, r){
const apply=(id, key)=>{
const el= document.getElementById(id);
if(!el) return;
el.oninput=()=>{
const v= readInput(el, key);
if(v== null) return;
T.s[key]= v;
repaint(root, id, el.selectionStart);
};
el.onblur= ()=>{ if (readInput(el, key)== null){ el.value= T.s[key]; } };
};
apply("v-pool","pool"); apply("v-elig","eligible"); apply("v-cap","capital");
apply("v-hour","hour"); apply("v-apr","apr"); apply("v-fee","fee");
const tvl= document.getElementById("v-tvl");
if(tvl){
tvl.oninput=()=>{
const raw= tvl.value.trim();
if(raw===""){ delete T.s.tvl[r.slug]; return; }
const v= Number(raw);
if(!isFinite(v)|| v < 1|| v > 1e14) return;
T.s.tvl[r.slug]= v;
};
tvl.onblur=()=>{
const raw= tvl.value.trim(), v= Number(raw);
const ok= raw===""? true: isFinite(v)&& v>= 1&& v<= 1e14;
if(!ok){ tvl.value= r.t; delete T.s.tvl[r.slug]; }
repaint(root,"v-tvl", null);
};
}
const presets= root.querySelectorAll("[data-preset]");
presets.forEach((b)=>{
b.onclick=()=>{
const k= b.dataset.preset;
if(k==="orig") delete T.s.tvl[r.slug];
if(k==="double") T.s.tvl[r.slug]= r.t * 2;
if(k==="zero") T.s.pool= 0;
if(k==="five") T.s.pool= 5;
if(k==="reset") T.resetS();
repaint(root, null, null);
};
});
const nt= document.getElementById("v-notional");
if(nt) nt.onchange=()=>{ T.s.notional= nt.checked; repaint(root,"v-notional", null); };
}
function auditPage(root){
const c=(T.D.refit||{}).contrast||{};
const f=c.family||{}, d=c.dated||{};
const rows=[['Family',f.v7,f.v8,f.v8&&f.v8.targets],['Newer',d.v7,d.v8,d.v8&&d.v8.targets]];
const cell=(v,k)=> v== null ? '—' : (k==='median_exp' ? v.median_exp.toFixed(3)+'×' : k==='p80' ? v.p80_exp.toFixed(2)+'×' : k==='within_3x' ? v.within_3x : k==='pairs' ? v.order_hits+'/'+v.pairs : '');
const tbl='<table class=vmini><tr><th>Group<th class=r>Rows<th class=r>V7 median<th class=r>V8 median<th class=r>V7 P80<th class=r>V8 P80<th class=r>V8 within 3×<th class=r>V8 order hits</th>'+
rows.map(r=>'<tr><td>'+r[0]+'<td class=r>'+r[3]+'<td class=r>'+cell(r[1],'median_exp')+'<td class=r>'+cell(r[2],'median_exp')+'<td class=r>'+cell(r[1],'p80')+'<td class=r>'+cell(r[2],'p80')+'<td class=r>'+cell(r[2],'within_3x')+'<td class=r>'+cell(r[2],'pairs')+'</tr>').join('')+'</table>';
const fold=(n,x)=> x&&x.rows ? '<details><summary>'+n+' · '+x.rows.length+' held-out predictions</summary><table class=vmini><tr><th>Protocol<th class=r>Fold<th class=r>Actual<th class=r>V7<th class=r>V8</th>'+x.rows.map(r=>'<tr><td>'+esc(r.slug)+'<td class=r>'+r.fold+'<td class=r>'+usd(r.actual)+'<td class=r>'+usd(r.v7)+'<td class=r>'+usd(r.v8)+'</tr>').join('')+'</table></details>' : '';
const s=T.D.summary||{};
root.innerHTML='<div class=vdetr><div class=vbar><button data-back=1>← Back to radar</button></div><header class=vhead><div><p class=vex>Model checks</p><h1>Where the value comes from</h1><p class=vex>'+esc(s.as_of||'')+' · '+T.rows.length+' ranked, '+(T.rp.train||[]).length+' training rows, '+(T.rp.reps||120)+' refits</p></div></header>'+
'<div class=vcols><div class=vcol><section class=vcard><h2>V7 and V8 on the same held-out rows</h2>'+tbl+'<p class=vnote>Error is exp(median |ln(predicted / actual)|): the typical multiple by which a prediction misses; lower is better, 1× would be exact. P80 reports the tail: a high P80 means a few records can be far off even when the median looks good. Order hits count held-out pairs, inside one fold only, whose actual caps differ and whose prediction keeps their order.</p>'+
'<p class=vnote>Family folds keep every naming family on one side; the newer blocks are cut on tracking dates only, so prices come from the same snapshot, and a block is trained on earlier dated records of other families. These are same-snapshot groupings, not a backtest, and they do not forecast a launch.</p></section>'+fold('Family',f)+fold('Newer',d)+'</div>'+
'<div class=vcol><section class=vcard><h2>From 758 records to 86 training rows</h2><p class=vnote>'+((T.D.snapshot&&T.D.snapshot.protocols.length)||'')+' records split into '+T.rows.length+' ranked, marked and set-aside groups; the watchlist stays whole.'+'</p><p class=vnote>The priced library keeps records with a token marker, a positive cap and TVL; seven classes are removed first (Bridge, Canonical Bridge, Cross Chain Bridge, Liquid Staking, Liquid Restaking, Restaked BTC, CEX) and then a record whose symbol repeats a larger-TVL record is dropped from training only. That leaves '+((T.rp.train||[]).length)+' rows.</p>'+
'<p class=vnote>The fit is a Huber ridge on a standardised size term, ln(TVL/1e8) − 0.5 ln(1 + TVL/5e7), plus the deduplicated chain count and a category column, with the category penalty 10; G and M multiply the result back and are exploratory choices on this snapshot. The same-category comparable count says how much evidence sits behind a row, nothing about how reliable it is. G = sqrt(1 + clipped [-50, 50] 7d / 100) and M = clip(((180 + days) / 545)^0.2, .8, 1.2); a missing factor is 1. Rank bands come from '+(T.rp.reps||120)+' resamples, and the most sensitive peer comes from 86 leave-one-out refits.</p></section></div></div></div>';
}
T.view=(name, root)=> page(name, root|| document.querySelector("#other"));
document.addEventListener("keydown",(e)=>{ if(e.key==="Escape"&& T.page!=="board") T.go("board"); });
document.addEventListener("click",(e)=>{
const b= e.target.closest&& e.target.closest("[data-back]");
if(b) T.go("board");
});
function records(root){
const ex=(T.D.excluded||[]);
const marked=ex.filter(x=>x.kind=== 'has_token'), aside=ex.filter(x=>x.kind!== 'has_token');
let kind= 'marked';
const draw=()=>{
const rows=kind=== 'marked' ? marked : aside;
root.innerHTML='<div class=vdetr><div class=vbar><button data-back=1>← Back to radar</button></div><header class=vhead><div><p class=vex>Records</p><h1>Not on the radar</h1><p class=vex>A marker is what the snapshot records; a missing marker does not prove a protocol has no token.</p></div></header>'+
'<div class=vbgrow><button data-kind=marked aria-pressed='+(kind=== 'marked')+'>Marked · '+marked.length+'</button><button data-kind=aside aria-pressed='+(kind=== 'aside')+'>Set aside · '+aside.length+'</button><input id=recq type=search placeholder="Name, slug, kind or reason" aria-label="Search records"></div>'+
'<table class=vmini><tr><th>Protocol<th>Reason<th>Category<th class=r>Cap / TVL<tbody id=recb></tbody></table></div>';
const body=root.querySelector('#recb'), q=root.querySelector('#recq');
const rows2=()=>rows.filter(x=>!q.value|| (x.name+' '+x.slug+' '+x.kind+' '+(x.reason||'')).toLowerCase().includes(q.value.toLowerCase()));
const paint=()=>{ body.innerHTML=rows2().map(x=>'<tr><td>'+esc(x.name)+'<td>'+esc(x.kind)+' · '+esc(x.reason||'')+'<td>'+esc(x.category||'—')+'<td class=r>'+usd(x.mcap_usd)+' / '+usd(x.tvl_usd)+'</tr>').join(''); };
q.oninput=paint; paint();
root.querySelectorAll('[data-kind]').forEach(b=> b.onclick=()=>{ kind= b.dataset.kind; draw(); });
};
draw();
}
function page(name, root){
if(name=== 'detail') return detail(root);
if(name=== 'model') return auditPage(root);
if(name=== 'records') return records(root);
if(name=== 'tour') return tour(root);
root.innerHTML='<p class=vnote>'+ esc(name)+' arrives next.</p>';
}

})();

