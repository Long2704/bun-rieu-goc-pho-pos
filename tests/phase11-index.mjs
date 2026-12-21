import {indexTableSessions,savedTotal,tableStatus} from '../src/order-model.ts';
import assert from 'node:assert/strict';
const sessions=Array.from({length:80},(_,i)=>({
 id:String(i),table_id:i+1,orders:[{id:String(i),status:i%2?'done':'cooking',kitchen_relevant:true,is_draft:i%9===0,
 order_items:[{qty:i+1,price:58000,paid:i%7===0},{qty:1,price:15000,cancelled_at:'2026-01-01'}]}]
}));
sessions.push({...sessions[0],table_id:81},{...sessions[3],table_id:2});
const ids=Array.from({length:100},(_,i)=>i+1);
function read(index){
 return ids.map(id=>{
  const rows=index?index.get(id)??[]:sessions;
  return [rows.find(s=>s.table_id===id)?.id,savedTotal(rows,id),tableStatus(rows,id)];
 });
}
const index=indexTableSessions(sessions);
assert.deepEqual(read(index),read(null));
function measure(data){
 let n=0;
 const start=performance.now();
 for(let i=0;i<500;i++)n+=read(data)[1][1];
 assert.ok(n>0);
 return (performance.now()-start)/500;
}
for(const set of [null,index])measure(set);
for(const set of [null,index]){
 const samples=Array.from({length:5},()=>measure(set)).sort((a,b)=>a-b);
 console.log(set?'indexed':'baseline',samples[2].toFixed(3),'ms per 100 tables, lookup/total/status only');
}
