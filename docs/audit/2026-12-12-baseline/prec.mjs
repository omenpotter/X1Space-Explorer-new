import {rpc} from './rpc.mjs';
const r=await fetch('https://rpc.mainnet.x1.xyz',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'getLargestAccounts',params:[{commitment:'finalized'}]})});
const txt=await r.text(); const m=[...txt.matchAll(/"address":"(\w+)","lamports":(\d+)/g)].slice(0,5);
for(const [,a,l] of m){const big=BigInt(l); console.log(a,l,'Number->',String(Number(l)), 'exact?', BigInt(Number(l))===big);}
