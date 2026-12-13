globalThis.screenRadar=({snapshot:{protocols:P,watchlist,floor_usd:floor},rows,excluded})=>{
const W=new Set(watchlist),R=new Map(rows.map(r=>[r.slug,r])),X=new Map(excluded.map(r=>[r.slug,r.kind])),errors=[];
const tag=p=>p.gecko_id!=null||p.symbol!=null;
const shape=({name:n,category:c})=>/(^|[^a-z])(wrapped|staked|staking)([^a-z]|$)/i.test(n)?"wrapped":/^(Liquid Staking|Liquid Restaking|Restaked BTC|CEX)$/.test(c??"")?"derivative":/^((Canonical |Cross Chain )?Bridge)$/.test(c??"")?"bridge":/^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i.test(String(n).trim())?"exchange":/staked|wrapped|restaked/i.test(c??"")?"wrapped":"";
const ver=/\s(v\d+(\.\d+)?|\d+\.\d+)$/i;
const family=p=>p.name.replace(ver,"").toLowerCase().replace(/[^a-z0-9]/g,"");
const version=p=>Number(ver.exec(p.name)?.[1].replace(/^v/i,""))||1;
const prefix=p=>p.slug.split("-")[0].toLowerCase();
const note=p=>!W.has(p.slug)&&p.tvl_usd>=floor, tail=p=>ver.test(p.name);
const free=P.filter(p=>!tag(p)&&!shape(p)).sort((a,b)=>W.has(b.slug)-W.has(a.slug)||version(b)-version(a)||b.tvl_usd-a.tvl_usd||(a.slug<b.slug?-1:1));
const kept=new Map();
for(const p of free)if(!kept.has(family(p)))kept.set(family(p),p);
for(const p of P){
const z=p.slug,r=R.get(z),k=W.has(z)?"":tag(p)?"has_token":shape(p)||(kept.get(family(p))===p?"":"version");
const guard=note(p)||tail(p)||/(^|\s)chain$|stable|usd|staking pool|restaking|anchor btc|decentralized btc/i.test(p.category??"")||/wrapper|btc/i.test(p.name)||(prefix(p).length>=3&&P.some(q=>q.slug!==z&&prefix(q)===prefix(p)&&tag(q)));
if(k?X.get(z)!==k||r:!(r&&!tag(p)&&!X.has(z)&&!!r.scenario.guard===guard))errors.push("screen "+z);
if(r&&r.floor_usd!==floor)errors.push("floor "+z);
if(r&&(guard!==(r.scenario?.trial?.basis==="identity")))errors.push("basis "+z);
}
return {ok:!errors.length,errors};
};
