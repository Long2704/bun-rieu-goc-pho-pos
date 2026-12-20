import assert from 'node:assert/strict';
import {startRealtimeSync} from '../src/realtime-sync.ts';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const channels=[],removed=[],batches=[],states=[],scopes=[];let release;
let block=false,allowed=true;
const client={channel(topic,options){const c={topic,options,on(_,filter,fn){this.receive=fn;assert.equal(filter.event,'invalidate');return this;},subscribe(fn){this.status=fn;return this;}};channels.push(c);return c;},async removeChannel(c){removed.push(c.topic);}};
const stop=startRealtimeSync(client,true,{status:s=>states.push(s),invalidate:async(kinds,ids)=>{scopes.push(ids);batches.push([...kinds].sort());if(block)await new Promise(r=>release=r);return allowed;}});
assert.equal(channels.length,3);assert.ok(channels.every(c=>c.options.config.private));
channels.forEach(c=>c.status('SUBSCRIBED'));await pause(230);assert.deepEqual(batches,[['catalog','images','orders']]);assert.deepEqual(states.at(-1),{orders:true,catalog:true,images:true});
for(let n=0;n<50;n++)channels[0].receive({payload:{anything:'ignored'}});await pause(230);assert.deepEqual(batches.at(-1),['orders']);assert.equal(batches.length,2);
block=true;channels[0].receive();await pause(230);channels[1].receive();release();block=false;await pause(230);assert.deepEqual(batches.at(-1),['catalog'],'events during a fetch must not disappear');
channels[0].status('CHANNEL_ERROR');assert.equal(states.at(-1).orders,false);channels[0].status('SUBSCRIBED');await pause(230);assert.deepEqual(batches.at(-1),['orders'],'rejoin closes disconnect gap');
const sid=n=>'00000000-0000-0000-0000-'+String(n).padStart(12,'0');
channels[0].receive({payload:{version:2,session_id:sid(1)}});channels[0].receive({payload:{version:2,session_id:sid(2)}});channels[0].receive({payload:{version:2,session_id:sid(1)}});await pause(230);assert.deepEqual(scopes.at(-1),[sid(1),sid(2)]);
channels[0].receive({payload:{version:2,session_id:sid(1)}});channels[0].receive({payload:{version:1}});await pause(230);assert.equal(scopes.at(-1),undefined,'full invalidation supersedes partial batch');
for(let n=1;n<=31;n++)channels[0].receive({payload:{version:2,session_id:sid(n)}});await pause(230);assert.equal(scopes.at(-1),undefined,'scope overflow uses a bounded full read');
channels[0].receive({payload:{version:2,session_id:'invalid'}});await pause(230);assert.equal(scopes.at(-1),undefined);
allowed='busy';channels[0].receive({payload:{version:2,session_id:sid(1)}});await pause(230);const busyCount=batches.length;allowed=true;await pause(230);assert.ok(batches.length>busyCount,'busy UI retries promptly without losing scope');assert.deepEqual(scopes.at(-1),[sid(1)]);
channels[0].receive();const before=batches.length;stop();await pause(230);assert.equal(batches.length,before);assert.equal(removed.length,3);channels[0].status('SUBSCRIBED');channels[0].receive();await pause(230);assert.equal(batches.length,before);
const noImages=[];const stop2=startRealtimeSync({...client,channel(...args){const c=client.channel(...args);noImages.push(c);return c;}},false,{status:()=>{},invalidate:async()=>true});assert.deepEqual(noImages.map(c=>c.topic),['pos:orders','pos:catalog']);stop2();
console.log('PASS Realtime coordinator: private role-scoped topics, burst batching, dirty-during-fetch follow-up, disconnect/rejoin recovery, identity cleanup and stale callbacks ignored.');

const documentEvents=new EventTarget();let visible=false;globalThis.document={get visibilityState(){return visible?'visible':'hidden';},addEventListener:(...args)=>documentEvents.addEventListener(...args),removeEventListener:(...args)=>documentEvents.removeEventListener(...args)};
const hiddenChannels=[],hiddenBatches=[];const stopHidden=startRealtimeSync({...client,channel(...args){const c=client.channel(...args);hiddenChannels.push(c);return c;}},false,{status:()=>{},invalidate:async(kinds,ids)=>{hiddenBatches.push({kinds:[...kinds],ids});return true;}});
hiddenChannels[0].status('SUBSCRIBED');for(let n=0;n<25;n++)hiddenChannels[0].receive({payload:{version:2,session_id:sid(1)}});await pause(250);assert.equal(hiddenBatches.length,0);
visible=true;documentEvents.dispatchEvent(new Event('visibilitychange'));await pause(230);assert.equal(hiddenBatches.length,1,'queued events reconcile on visibility return');stopHidden();delete globalThis.document;
console.log('PASS background Realtime: zero hidden HTTP batches, events preserved, one resume batch and listener cleanup');

const {readWaitMs}=await import('../src/realtime-sync.ts');
for(const [index,delay] of [5000,10000,20000,30000,60000,60000].entries()){
 const state={count:index+1,at:100};
 assert.equal(readWaitMs(state,150),delay-50);
 assert.equal(readWaitMs(state,100+delay),0);
 assert.equal(readWaitMs(state,99),0);
}
const network=new EventTarget(), retryChannels=[],calls=[];
globalThis.window=network;
let failed={count:0,at:0};
const stopRetry=startRealtimeSync({...client,channel(...args){const c=client.channel(...args);retryChannels.push(c);return c;}},false,{
 status:()=>{},readWait:()=>readWaitMs(failed),
 invalidate:async kinds=>{
  calls.push([...kinds].sort());
  if(calls.length===1){failed={count:1,at:Date.now()};return false;}
  return true;
 }
});
retryChannels[0].receive();await pause(250);
for(let n=0;n<50;n++){
 retryChannels[0].status('SUBSCRIBED');
 network.dispatchEvent(new Event('online'));
}
await pause(350);assert.equal(calls.length,1);
await pause(4900);assert.deepEqual(calls,[['orders'],['catalog','orders']]);
stopRetry();delete globalThis.window;
console.log('PASS 50 reconnects after failed read: one merged recovery, no early retry.');
