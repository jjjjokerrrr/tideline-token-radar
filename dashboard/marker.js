((G)=>{
"use strict";
const BRIDGE=new Set(["Bridge","Canonical Bridge","Cross Chain Bridge"]);
const DERIV=new Set(["Liquid Staking","Liquid Restaking","Restaked BTC","CEX"]);
const EXCH = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;
const VER=/\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const word=(w)=>new RegExp("(^|[^a-z])"+ w +"([^a-z]|$)","i");
const tokened=(p)=>p.gecko_id!=null || p.symbol!=null;
const shape=(p)=>{
const cat=p.category??"",name=p.name.trim();
if(word("wrapped").test(name)||word("staked").test(name)||word("staking").test(name))return"wrapped";
if(DERIV.has(cat))return"derivative";
if(BRIDGE.has(cat))return"bridge";
if(EXCH.test(name))return"exchange";
if(/staked|wrapped|restaked/i.test(cat))return"wrapped";
return"";
};
const rank=(p)=>{ const v=VER.exec(p.name);return v?Number(v[1].replace(/[vV]/,""))||1:1;};
const keyOf=(p)=>p.name.replace(VER,"").toLowerCase().replace(/[^a-z0-9]/g,"");
const guardOf=(p)=>{
const cat=(p.category??"").toLowerCase(),name=(p.name??"").toLowerCase();
return /^chain$|(^|\s)chain$/.test(cat)||/stable|usd/.test(cat)||/wrapper/.test(name)||
/staking pool|restaking/.test(cat)||/anchor btc|decentralized btc/.test(cat)||/btc/.test(name)||
(/lending|cdp/.test(cat)&&tokened(p));
};
const siblingOf=(p,all)=>{
const w=String(p.slug).split("-")[0].toLowerCase();
return w.length>=3&&all.some((q)=>q.slug!==p.slug&&String(q.slug).split("-")[0].toLowerCase()===w&&tokened(q));
};
const screen=(snap)=>snap.protocols.map((p,_,all)=>{
const watch=(snap.watchlist||[]).indexOf(p.slug)>=0;
let kind="";
if(watch)kind="subject";
else if(tokened(p))kind="has_token";
else if(shape(p))kind=shape(p);
else{
const fam=all.filter((q)=>keyOf(q)===keyOf(p));
const free=fam.filter((q)=>!tokened(q)&&!shape(q));
const seen=free.filter((q)=>(snap.watchlist||[]).indexOf(q.slug)>=0),pool=seen.length?seen:free;
const keep=pool.slice().sort((a,b)=>rank(b)-rank(a)||b.tvl_usd-a.tvl_usd||(a.slug<b.slug?-1:1))[0]||null;
kind=keep===p?"subject":"version";
}
return { slug:p.slug,kind,listed:kind==="subject",clash:watch&&tokened(p),guard:guardOf(p),sibling:siblingOf(p,all) };
});
function screenRadar(D){
const errs=[],push=(m)=>{ if(errs.length<12)errs.push(m);};
const snap=D&&D.snapshot;
if(!snap||!Array.isArray(snap.protocols))return { ok:false,errors:["no snapshot"]};
const rows=new Map((D.rows||[]).map((r)=>[r.slug,r])),ex=new Map((D.excluded||[]).map((r)=>[r.slug,r]));
screen(snap).forEach((m)=>{
if(m.clash)push("watchlist row carries a marker: "+m.slug);
if(m.listed){
const r=rows.get(m.slug);
if(!r)return push("ranked but missing: "+m.slug);
if(!!(m.guard||m.sibling)!==!!(r.scenario&&r.scenario.guard))push("guard "+m.slug+": "+!!(r.scenario&&r.scenario.guard)+" vs "+!!(m.guard||m.sibling));
}else{
const r=ex.get(m.slug);
if(!r)return push("set aside but missing: "+m.slug);
if(r.kind!==m.kind)push("kind "+m.slug+": "+r.kind+" vs "+m.kind);
}
});
return { ok:!errs.length,errors:errs };
}
G.screenRadar=screenRadar;
})(typeof window!=="undefined"?window:globalThis);
