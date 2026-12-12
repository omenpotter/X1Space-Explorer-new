import {rpc} from './rpc.mjs';
const slot=await rpc('getSlot',[{commitment:'finalized'}]);
const list=await rpc('getBlocks',[slot-60,slot-1,{commitment:'finalized'}]);
const have=new Set(list);const skipped=[];for(let s=slot-60;s<slot;s++)if(!have.has(s))skipped.push(s);
console.log('finalized slot',slot,'produced',list.length,'of 60; skipped',skipped.slice(0,8));
const sched=await rpc('getSlotLeaders',[slot-60,60]);
for(const s of [...list.slice(-6),...skipped.slice(0,3)]){
 try{const b=await rpc('getBlock',[s,{encoding:'json',transactionDetails:'signatures',rewards:true,maxSupportedTransactionVersion:0,commitment:'finalized'}]);
  const leader=sched[s-(slot-60)];const rw=(b.rewards||[]).find(r=>r.rewardType==='Fee');
  console.log(s,'h',b.blockHeight,'t',b.blockTime,'sigs',b.signatures.length,'parent',b.parentSlot,'leader',leader.slice(0,6),'feeRewardTo',rw&&rw.pubkey.slice(0,6),leader===rw?.pubkey?'leader=feeRecipient':'');}
 catch(e){console.log(s,'ERR',e.code,e.message)}}
