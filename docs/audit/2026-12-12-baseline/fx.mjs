globalThis.window=globalThis;globalThis.self=globalThis;globalThis.top=globalThis;globalThis.localStorage={getItem(){return null},setItem(){}};
const {formatXnt}=await import('/home/user/X1Space-Explorer-new/src/components/transactions/ProgramDecoder.jsx');
const r=await fetch('https://rpc.mainnet.x1.xyz',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'getBalance',params:['X1SPrgrATc3rCHCEDUPnAsFzhTaB6TTCesou6K4Q2kg',{commitment:'finalized'}]})});
const txt=await r.text();const raw=txt.match(/"value":(\d+)/)[1];const parsed=JSON.parse(txt).result.value;
const exact=BigInt(raw);const s=exact.toString().padStart(10,'0');
console.log('raw lamports',raw,'exact XNT',s.slice(0,-9)+'.'+s.slice(-9),'| explorer shows',formatXnt(parsed));
for (const bad of ['zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz','11111111111111111111111111111111111111']){
 const j=await (await fetch('https://rpc.mainnet.x1.xyz',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'getBalance',params:[bad]})})).json();console.log(bad.length,JSON.stringify(j.error||j.result));}
