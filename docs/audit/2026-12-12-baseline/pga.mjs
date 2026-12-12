import {rpc} from './rpc.mjs';
import fs from 'fs';
const out={};
async function t(k,prog,filters,n=12){
  try{const r=await rpc('getProgramAccounts',[prog,{encoding:'base64',dataSlice:{offset:0,length:0},filters,commitment:'finalized'}]);
    out[k]={count:r.length,sample:r.slice(0,n).map(x=>x.pubkey)};}catch(e){out[k]='ERR '+e.message}}
await t('splMints','TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',[{dataSize:82}]);
await t('splTokAcct','TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',[{dataSize:165}],0);
await t('stake','Stake11111111111111111111111111111111111111',[{dataSize:200}]);
await t('t22mints','TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',[{memcmp:{offset:165,bytes:'2'}}]);
fs.writeFileSync('pga.json',JSON.stringify(out,null,1));console.log(JSON.stringify(out,null,1));
