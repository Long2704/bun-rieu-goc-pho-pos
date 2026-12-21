import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {startRealtimeSync} from '../src/realtime-sync.ts';

mock.timers.enable({apis:['setTimeout','Date'],now:100000});
const channels=[];
const client={
 channel(){
  const channel={
   on(){return this;},
   subscribe(send){this.send=send;return this;}
  };
  channels.push(channel);
  return channel;
 },
 async removeChannel(){}
};
const calls=[];
let success=false;
globalThis.window=new EventTarget();
const stop=startRealtimeSync(client,false,{
 status(){},
 async invalidate(){calls.push(Date.now());return success;}
});
async function tick(ms){
 mock.timers.tick(ms);
 await Promise.resolve();
 await Promise.resolve();
}
channels[0].send('SUBSCRIBED');
await tick(180);
for(let second=1;second<=300;second++)await tick(1000);
assert.deepEqual(calls.map(at=>(at-100180)/1000),[0,5,15,35,65,125,185,245]);
console.log('5-minute failing Realtime batch: 8 attempts, including initial read');
success=true;
window.dispatchEvent(new Event('online'));
await tick(180);
assert.equal(calls.length,8,"reconnect respects outstanding cooldown");
await tick(4819);
assert.equal(calls.length,8);
await tick(1);
assert.equal(calls.length,9);
await tick(60000);
assert.equal(calls.length,9);
stop();
mock.timers.reset();
