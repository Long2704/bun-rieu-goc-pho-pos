import assert from 'node:assert/strict';
import {build} from 'esbuild';
const bundle=await build({entryPoints:['src/pos-sheets.ts'],bundle:true,write:false,format:'esm'});
const {headers,salesRow,sendRows,dailyRows}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const report={from:'2026-12-15T00:00:00',to:'2026-12-15T23:59:59',cash:100000,transfer:40000,total:140000,invoices:2,products_complete:true,products:[{name:'Bún riêu truyền thống',qty:2},{name:'Riêu cua',qty:1}]};
const sale={id:'1',table_no:1,paid_at:'2026-12-14T17:00:00Z',total:115000,discount:1000,bill_items:[{name:'Bún riêu truyền thống',qty:1,price:58000},{name:'Canh bún truyền thống',qty:1,price:58000,is_takeaway:true}]};
const sales=[sale,{...sale,id:'2',total:25000,discount:0,bill_items:[{name:'Riêu cua',qty:1,price:25000}]},{...sale,paid_at:'2026-12-14T16:59:59Z'}];
const row=salesRow(report,sales);
assert.deepEqual(row,[20261215,140000,2,25000,1000,1,0,0,1,0,0,58000,0,0,58000,0,0,1,0,0,0,0,0,0]);
assert.equal(salesRow({...report,to:'2026-12-16T23:59:59'},sales),null);
assert.equal(salesRow({...report,cash:0},sales),null);
assert.equal(salesRow(report,[sale,sale]),null);
const days=Array.from({length:31},(_,d)=>[46357+d]);
let writes=0;
globalThis.fetch=async (url,options)=>{
 assert.ok(url.startsWith('https://sheets.googleapis.com/'));
 if(!options.method)return Response.json({values:[headers,...days]});
 assert.match(url,/values:batchUpdate$/);
 const {data}=JSON.parse(options.body);
 assert.deepEqual(data.map(d=>d.range),['POS!B18:R18','POS!T18:Z18']);
 writes++;days[14]=[46371,...data[0].values[0],'OK',...data[1].values[0]];
 return Response.json({responses:data.map(updatedData=>({updatedData}))});
};
const send=()=>sendRows('demo','mock',[row],new AbortController().signal);
await send();await send();assert.equal(writes,1);
days[14][1]=20261216;await assert.rejects(send,/Mã ngày/);
days[14]=[46371,20261215,100];globalThis.window={confirm:()=>false};await send();assert.equal(writes,1);
days.push([46371]);await assert.rejects(send,/trùng/);
console.log('PASS sheet date, quantity, overwrite, duplicates and cancellation');
days.pop();
const d1={day:'2026-12-15',invoices:2,total:140000,cash:115000,transfer:25000,discount:1000};
const d2={day:'2026-12-16',invoices:0,total:0,cash:0,transfer:0,discount:0};
const d3={...d1,day:'2026-12-17',invoices:1,total:115000,transfer:0};
const batch={...report,to:'2026-12-17T23:59:59',days:[d1,d2,d3],invoices:3,total:255000};
const bills=[{...sale,method:'cash'},sales[1],sales[2],{...sale,method:'cash',id:'3',paid_at:'2026-12-17T16:59:59.999Z'}];
const rows=dailyRows(batch,bills);
assert.deepEqual(rows.map(r=>r[0]),[20261215,20261217]);
assert.throws(()=>dailyRows({...batch,to:'2026-12-17T23:59:58'},bills));
assert.throws(()=>dailyRows(batch,bills.slice(1)));
let calls=0;
globalThis.fetch=async(url,options)=>{
 if(!options.method)return Response.json({values:[headers,...days]});
 calls++;
 const {data}=JSON.parse(options.body);
 assert.deepEqual(data.map(d=>d.range),['POS!B18:R18','POS!T18:Z18','POS!B20:R20','POS!T20:Z20']);
 return Response.json({responses:data.map(updatedData=>({updatedData}))});
};
const run=()=>sendRows('demo','mock',rows,new AbortController().signal);
await run();assert.equal(calls,0);
globalThis.window.confirm=()=>true;
days.push([46373]);await assert.rejects(run,/trùng/);assert.equal(calls,0);days.pop();
await run();assert.equal(calls,1);
console.log('PASS multi-day batch, empty day, cancellation, late duplicate, VN midnight, partial range and reconciliation');
const extraItems=['Huyết non','Đậu hủ','Chả cá','Chả ốc','Chả ốc (Tặng)','Giò khoanh']
 .map((name,i)=>({name,price:0,qty:i+1}));
const withExtras=dailyRows(batch,[{...bills[0],bill_items:[...bills[0].bill_items,...extraItems]},...bills.slice(1)],[
 {day:d1.day,item:'Chả ốc (Tặng)',qty:5,prepared:true},
 {day:d1.day,item:'Chả ốc',qty:4,prepared:false},
 {day:d2.day,item:'Canh bún góc phố',qty:3,prepared:true}
]);
assert.deepEqual(withExtras[0].slice(17),[1,1,2,3,4,5,6,0,0,0,0,0,0,0,0,5,0,4]);
assert.equal(withExtras[1][2],0);
assert.equal(withExtras[1][26],3);
let count=0;
globalThis.fetch=async(url,options)=>{
 if(!options.method)return Response.json({values:[headers,...days]});
 const {data}=JSON.parse(options.body);
 assert.deepEqual(data.map(d=>d.range),['POS!B18:R18','POS!T18:AK18','POS!AA19:AK19','POS!B20:R20','POS!T20:AK20']);
 count++;
 for(const part of data){
  const [,col,line]=part.range.match(/!([A-Z]+)(\d+)/);
  const cells=days[Number(line)-4];
  part.values[0].forEach((n,i)=>cells[{B:1,T:19,AA:26}[col]+i]=n);
 }
 return Response.json({responses:data.map(updatedData=>({updatedData}))});
};
for(let i=0;i<2;i++)await sendRows('demo','mock',withExtras,new AbortController().signal);
assert.equal(count,1);
console.log('PASS sold and gifted portions, prepared cancellations, unconfirmed, cancellation-only day and retry');
