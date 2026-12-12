globalThis.window=globalThis;globalThis.self=globalThis;globalThis.top=globalThis;globalThis.localStorage={getItem(){return null},setItem(){}};
import {rpc} from './rpc.mjs'; import fs from 'fs';
const {normalizeTransaction,decodeInstruction}=await import('/home/user/X1Space-Explorer-new/src/components/transactions/ProgramDecoder.jsx');
const m=JSON.parse(fs.readFileSync('/tmp/claude-0/s/319482703506/scratchpad/audit/matrix.json'));
const res=[];
// choose: 15 non-vote ok from matrix + find failed + token + versioned from recent blocks
let sigs=m.txs.map(t=>t.sig).slice(0,14);
const slot=await rpc('getSlot',[{commitment:'finalized'}]);
let failed=[],v0=[],tokenTx=[];
for(let s=slot-400;s<slot-100&&(failed.length<3||v0.length<2||tokenTx.length<3);s+=2){try{const b=await rpc('getBlock',[s,{encoding:'json',maxSupportedTransactionVersion:0,transactionDetails:'full',rewards:false,commitment:'finalized'}]);
 for(const t of b.transactions){const k=t.transaction.message.accountKeys;if(k.includes('Vote111111111111111111111111111111111111111'))continue;const sg=t.transaction.signatures[0];
  if(t.meta.err&&failed.length<3)failed.push(sg);if(t.version===0&&v0.length<2)v0.push(sg);if(t.meta.preTokenBalances?.length&&tokenTx.length<3)tokenTx.push(sg);}}catch{}}
sigs=[...new Set([...sigs,...failed,...v0,...tokenTx])].slice(0,24);
for(const sg of sigs){
 const raw=await rpc('getTransaction',[sg,{encoding:'json',maxSupportedTransactionVersion:0,commitment:'finalized'}]);
 const n=normalizeTransaction(raw);
 const checks=[];
 checks.push(['status',n.success===(raw.meta.err===null)]);
 checks.push(['fee',n.feeLamports===raw.meta.fee]);
 checks.push(['feePayer',n.feePayer===raw.transaction.message.accountKeys[0]]);
 // balance conservation: sum of deltas == -fee? (rent/ burn aside) lamport delta sum should be 0 (fee burned partly -> reward)
 const sumD=n.balanceChanges.reduce((a,b)=>a+b.delta,0);
 checks.push(['accountsCount',n.accounts.length===raw.transaction.message.accountKeys.length+(raw.meta.loadedAddresses?.writable?.length||0)+(raw.meta.loadedAddresses?.readonly?.length||0)]);
 // token change cross-check vs jsonParsed
 let tokOk=true;try{const pp=await rpc('getTransaction',[sg,{encoding:'jsonParsed',maxSupportedTransactionVersion:0,commitment:'finalized'}]);
   const fee=pp.meta.fee; tokOk=fee===n.feeLamports && pp.meta.err===raw.meta.err||JSON.stringify(pp.meta.err)===JSON.stringify(raw.meta.err);
   // compare instruction program IDs
   const ppProgs=[...new Set(pp.transaction.message.instructions.map(i=>i.programId))];
   checks.push(['programs',JSON.stringify(ppProgs.sort())===JSON.stringify([...n.programIds].sort())]);
   // inner
   const ppInner=(pp.meta.innerInstructions||[]).reduce((a,g)=>a+g.instructions.length,0);const nInner=n.instructions.reduce((a,i)=>a+i.inner.length,0);checks.push(['inner',ppInner===nInner]);
   // system transfer cross-check
   const tr=pp.transaction.message.instructions.filter(i=>i.parsed?.type==='transfer'&&i.programId==='11111111111111111111111111111111');
   const dec=n.instructions.filter(i=>i.programId==='11111111111111111111111111111111').map(i=>decodeInstruction(i.programId,i.data));
   checks.push(['sysTransferCount',tr.length===dec.filter(d=>d.name==='Transfer').length||'diff '+tr.length+'/'+dec.map(d=>d.name)]);
 }catch(e){checks.push(['parsedCompare','ERR '+e.message])}
 res.push({sig:sg,ver:raw.version,slot:raw.slot,err:raw.meta.err?JSON.stringify(raw.meta.err):null,type:n.type,fee:n.feeLamports,sumDelta:sumD,tokenChanges:n.tokenChanges.length,checks});
}
fs.writeFileSync('/tmp/claude-0/s/319482703506/scratchpad/audit/tx.json',JSON.stringify(res,(k,v)=>typeof v==='bigint'?v.toString():v,1));
for(const r of res)console.log(r.sig.slice(0,8),r.ver,r.err?'FAILED':'ok',r.type,'fee',r.fee,'sumΔ',r.sumDelta,'tok',r.tokenChanges,r.checks.filter(c=>c[1]!==true).map(c=>c.join('=')).join(';')||'all-match');
