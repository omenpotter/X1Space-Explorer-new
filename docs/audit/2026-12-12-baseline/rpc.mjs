export async function rpc(method, params=[]) {
  const r = await fetch('https://rpc.mainnet.x1.xyz',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});
  const j = await r.json(); if (j.error) throw Object.assign(new Error(j.error.message),{code:j.error.code}); return j.result;
}
