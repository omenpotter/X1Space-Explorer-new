import {rpc} from './rpc.mjs';
import fs from 'fs';
globalThis.window=globalThis;globalThis.self=globalThis;globalThis.top=globalThis;globalThis.localStorage={getItem(){return null},setItem(){}};
const {getProgramInfo, formatXnt}=await import('/home/user/X1Space-Explorer-new/src/components/transactions/ProgramDecoder.jsx');
const P={sys:'11111111111111111111111111111111',tok:'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',t22:'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',stake:'Stake11111111111111111111111111111111111111',vote:'Vote111111111111111111111111111111111111111',bpfu:'BPFLoaderUpgradeab1e11111111111111111111111'};
const pga=JSON.parse(fs.readFileSync('/tmp/claude-0/s/319482703506/scratchpad/audit/pga.json'));
const info=(a)=>rpc('getAccountInfo',[a,{encoding:'jsonParsed',commitment:'finalized'}]);
// independent classification from owner/executable/parsed type
function truth(v){
  if(!v) return 'nonexistent';
  const o=v.owner, t=v.data?.parsed?.type;
  if(v.executable) return o===P.bpfu?'program(upgradeable)':'program(other loader)';
  if(o===P.sys) return (v.data?.length||v.data?.[0]==='')?(v.data?.parsed?.type==='initialized'?'nonce':'wallet/system'):'wallet/system';
  if(o===P.tok||o===P.t22) return (o===P.tok?'spl-':'t22-')+(t||'unparsed');
  if(o===P.stake) return 'stake:'+t; if(o===P.vote) return 'vote:'+t;
  if(o===P.bpfu) return 'loader-owned:'+(t||'?');
  return 'unknown-program-owned';
}
// what the explorer's address page can show (AddressLookup logic): owner name, executable flag, size, XNT
function explorerView(v,bal){return {ownerLabel:v?(getProgramInfo(v.owner).name||'(unnamed—owner address only)'):null, executablePill:!!v?.executable, kindShown:'none (no account-type classification)', balance:formatXnt(bal)}}
const rows=[];
async function add(group,addr,note=''){
  let v,bal,err=null;
  try{const r=await info(addr);v=r.value;bal=(await rpc('getBalance',[addr,{commitment:'finalized'}])).value;}catch(e){err=e.message}
  const tr=err?'RPC-error':truth(v);
  rows.push({group,addr,note,truth:tr,rpcOwner:v?.owner,exec:v?.executable,lamports:v?.lamports,balance:bal,parsedType:v?.data?.parsed?.type,space:v?.space,err,explorer:err?null:explorerView(v,bal)});
}
// wallets: fee payers in a recent finalized block
const slot=(await rpc('getSlot',[{commitment:'finalized'}]));
const blk=await rpc('getBlock',[slot-5,{encoding:'json',maxSupportedTransactionVersion:0,transactionDetails:'full',rewards:false,commitment:'finalized'}]).catch(async()=>rpc('getBlock',[slot-8,{encoding:'json',maxSupportedTransactionVersion:0,transactionDetails:'full',rewards:false}]));
const keys=new Set();const progs=new Set();
for(const t of blk.transactions){const k=t.transaction.message.accountKeys;if(t.meta?.err===null&&!k.includes(P.vote)&&k.length<12)keys.add(k[0]);for(const ins of t.transaction.message.instructions)progs.add(k[ins.programIdIndex]);}
const nonVoteBlockSlot=slot-5;
// scan a few more blocks for non-vote txs
async function nonvote(){const out=[];for(let s=slot-60;s<slot-20&&out.length<30;s+=1){try{const b=await rpc('getBlock',[s,{encoding:'json',maxSupportedTransactionVersion:0,transactionDetails:'full',rewards:false,commitment:'finalized'}]);for(const t of b.transactions){const k=t.transaction.message.accountKeys;if(!k.includes(P.vote)){out.push({s,sig:t.transaction.signatures[0],fee:t.meta.fee,err:t.meta.err,ver:t.version,k0:k[0],progs:[...new Set(t.transaction.message.instructions.map(i=>k[i.programIdIndex]))]});}}}catch(e){}}return out}
const nv=await nonvote();
const wallets=[...new Set(nv.map(x=>x.k0))].slice(0,10);
const [vs]=await Promise.all([rpc('getVoteAccounts',[{commitment:'finalized'}])]);
const progSet=new Set();nv.forEach(x=>x.progs.forEach(p=>progSet.add(p)));
const progList=[...progSet].filter(p=>![P.sys,P.tok,P.t22,P.vote,P.stake].includes(p));
for(const w of wallets)await add('wallet',w);
for(const m of pga.splMints.sample.slice(0,10))await add('spl-mint',m);
for(const m of pga.t22mints.sample.slice(0,10))await add('t22-mint',m);
// token accounts: largest accounts of first mints
const ta=[];for(const m of pga.splMints.sample.slice(0,6)){try{const l=await rpc('getTokenLargestAccounts',[m,{commitment:'finalized'}]);for(const x of l.value.slice(0,2))ta.push(x.address)}catch{}}
for(const a of ta.slice(0,10))await add('token-account',a);
for(const p of [P.sys,P.tok,P.t22,'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL',P.stake,P.vote,'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr','ComputeBudget111111111111111111111111111111',P.bpfu,...progList].slice(0,14))await add('program',p);
// program data
const pd=[];for(const r of rows.filter(r=>r.group==='program'&&r.truth==='program(upgradeable)')){const v=(await info(r.addr)).value;const pdA=v.data?.parsed?.info?.programData;if(pdA)pd.push([r.addr,pdA]);}
for(const [p,d] of pd.slice(0,6))await add('program-data',d,'of '+p);
for(const s of pga.stake.sample.slice(0,5))await add('stake',s);
for(const v of vs.current.slice(0,5))await add('vote',v.votePubkey,'commission '+v.commission+' stake '+v.activatedStake);
// invalid / nonexistent
await add('nonexistent','4Nd1mYQJb1Zq3b1YfMkoVbFkw5WxM5s9s3w6s9GdHdZE','deterministic random');
await add('nonexistent','11111111111111111111111111111112');
fs.writeFileSync('/tmp/claude-0/s/319482703506/scratchpad/audit/matrix.json',JSON.stringify({slot,rows,txs:nv.slice(0,25),pd,vs:vs.current.length},(k,v)=>typeof v==='bigint'?v.toString():v,1));
const sum={};rows.forEach(r=>{const k=r.group+' -> '+r.truth;sum[k]=(sum[k]||0)+1});console.log(sum,'txs',nv.length,'progs',progList);
