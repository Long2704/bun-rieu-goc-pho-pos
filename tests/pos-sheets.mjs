import assert from 'node:assert/strict';
import {build} from 'esbuild';
const bundle=await build({entryPoints:['src/pos-sheets.ts'],bundle:true,write:false,format:'esm'});
const {comboHeaders,comboRow,headers,salesRow,sendRows,dailyRows}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const report={from:'2026-12-15T00:00:00',to:'2026-12-15T23:59:59',cash:100000,transfer:40000,total:140000,invoices:2,products_complete:true,products:[{name:'Bún riêu truyền thống',qty:2},{name:'Riêu cua',qty:1}]};
const sale={id:'1',table_no:1,paid_at:'2026-12-14T17:00:00Z',total:115000,discount:1000,bill_items:[{name:'Bún riêu truyền thống',qty:1,price:58000},{name:'Canh bún truyền thống',qty:1,price:58000,is_takeaway:true}]};
const sales=[sale,{...sale,id:'2',total:25000,discount:0,bill_items:[{name:'Riêu cua',qty:1,price:25000}]},{...sale,paid_at:'2026-12-14T16:59:59Z'}];
const row=salesRow(report,sales);
assert.deepEqual(row.slice(0,24),[20261215,140000,2,25000,1000,1,0,0,1,0,0,58000,0,0,58000,0,0,1,0,0,0,0,0,0]);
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
 assert.deepEqual(data.map(d=>d.range),['POS!B18:R18','POS!T18:Z18','POS!AB18:BA18']);
 writes++;days[14]=[46371,...data[0].values[0],'OK',...data[1].values[0],'OK',...data[2].values[0]];
 return Response.json({responses:data.map(updatedData=>({updatedData}))});
};
const send=()=>sendRows('demo','mock',[row],new AbortController().signal);
await send();await send();assert.equal(writes,1);
{
 const original=globalThis.fetch;
 const grouped=[...headers.slice(0,26),...headers.slice(-2),...headers.slice(26,-2)];
 let saved=[46371],count=0;
 globalThis.fetch=async(url,options)=>{
  if(!options.method)return Response.json({values:[grouped,saved]});
  const {data}=JSON.parse(options.body);
  assert.deepEqual(data.map(d=>d.range),['POS!B4:R4','POS!T4:AB4','POS!AD4:BA4']);
  assert.deepEqual(data[1].values[0].slice(-2),[20,2]);
  assert.deepEqual(data[2].values[0],row.slice(24,-2));
  saved=[46371,...data[0].values[0],'OK',...data[1].values[0],'OK',...data[2].values[0]];
  count++;
  return Response.json({responses:data.map(updatedData=>({updatedData}))});
 };
 for(let i=0;i<2;i++)await sendRows('demo','mock',[[...row.slice(0,-2),20,2]],new AbortController().signal);
 assert.equal(count,1);
 globalThis.fetch=original;
}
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
 assert.deepEqual(data.map(d=>d.range),['POS!B18:R18','POS!T18:Z18','POS!AB18:BA18','POS!B20:R20','POS!T20:Z20','POS!AB20:BA20']);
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
const withExtras=dailyRows(batch,[{...bills[0],bill_items:[...bills[0].bill_items,...extraItems]},...bills.slice(1)]);
assert.deepEqual(withExtras[0].slice(17,24),[1,1,2,3,4,5,6]);
assert.equal(headers.length,53);
assert.equal(withExtras.length,2);
let count=0;

globalThis.fetch=async(url,options)=>{
 if(!options.method)return Response.json({values:[headers,...days]});
 const {data}=JSON.parse(options.body);
 assert.deepEqual(data.map(d=>d.range),['POS!B18:R18','POS!T18:Z18','POS!AB18:BA18','POS!B20:R20','POS!T20:Z20','POS!AB20:BA20']);
 count++;
 for(const part of data){
  const [,col,line]=part.range.match(/!([A-Z]+)(\d+)/);
  const cells=days[Number(line)-4];
  part.values[0].forEach((n,i)=>cells[{B:1,T:19,AB:27}[col]+i]=n);
 }
 return Response.json({responses:data.map(updatedData=>({updatedData}))});
};
for(let i=0;i<2;i++)await sendRows('demo','mock',withExtras,new AbortController().signal);
assert.equal(count,1);
console.log('PASS sold and gifted portions, preserve S and AA, retry');

const beverages=['Trà đá','Sữa đậu nành','Pepsi','Nước sâm','Trà xanh 0 độ','Sting','Nước suối','7Up','Ô long','Trà C2','Khăn lạnh','Nước ngọt'];
const prices=[3000,15000,15000,15000,15000,15000,12000,15000,15000,15000,3000,15000];
const items=beverages.map((name,i)=>({name,qty:i+1,price:prices[i]}));
const amounts=items.map(i=>i.qty*i.price);
const total=amounts.reduce((a,b)=>a+b);
const result=salesRow({...report,cash:total,transfer:0,total,invoices:1},[{...sale,total,discount:0,bill_items:items}]);
assert.deepEqual(result.slice(24,48),[...items.map(i=>i.qty),...amounts.slice(0,10),amounts[11],amounts[10]]);
assert.deepEqual(headers.slice(37,39),['Khăn lạnh','Nước ngọt']);
assert.deepEqual(headers.slice(49,51),['Tiền Nước ngọt','Tiền Khăn lạnh']);
assert.deepEqual(result.slice(46,48),[180000,33000]);
assert.equal(result[3],total);
console.log('PASS drinks, towels, historic soda and gross');

assert.deepEqual(headers.slice(51),['Bún thêm','Cà chua thêm']);
assert.deepEqual(result.slice(48),[0,0]);
const sides=['Bún thêm','Canh bún thêm','Bún thêm (tô)',' CÀ  CHUA THÊM ','Cà thêm'].map((name,i)=>({name,price:10000,qty:i+1}));
const mixed=salesRow({...report,total:total+150000,cash:total+150000,transfer:0,invoices:1},[{...sale,total:total+150000,discount:0,bill_items:[...items,...sides]}]);
assert.deepEqual(mixed.slice(48),[6,9]);
assert.equal(mixed[3],total+150000);
assert.deepEqual(mixed.slice(24,48),result.slice(24,48));
assert.deepEqual(mixed.slice(5,17),result.slice(5,17));
console.log('PASS AZ/BA aliases and unchanged revenue allocation');
const taggedBill={...sale,method:'cash',discount:9000,total:122000,bill_items:[
 {...sale.bill_items[0],note:'Ít bún\n[Combo 69K x1]',is_takeaway:true},
 {name:'Nước sâm',price:15000,qty:1,note:'[Combo 69K x1]'},sale.bill_items[1]]};
const breakdown=comboRow([taggedBill],2);
assert.deepEqual(breakdown,[1,0,0,0,0,0,0,0,1,0,1,5000,2]);
assert.equal(comboRow([{...taggedBill,bill_items:taggedBill.bill_items.map(i=>({...i,note:null}))}],2)[11],9000);
assert.throws(()=>comboRow([{...taggedBill,discount:0}],2),/Combo/);
const synced=dailyRows({...report,total:122000,invoices:1,days:[{day:'2026-12-15',invoices:1,total:122000,cash:122000,transfer:0,discount:9000}]},[taggedBill],true);
assert.deepEqual(synced[0].slice(50),breakdown);
let posDay=[46371],comboDay=[46371],batches=0;
globalThis.fetch=async(url,options)=>{
 if(!options.method){
  assert.deepEqual(new URL(url).searchParams.getAll('ranges'),['POS!A3:BA368',"'Combo 69K'!K19:X355"]);
  return Response.json({valueRanges:[{values:[headers,posDay]},{values:[comboHeaders,comboDay]}]});
 }
 const {data}=JSON.parse(options.body);
 assert.equal(data.length,batches===0?4:1);
 assert.equal(data[0].range,"'Combo 69K'!L20:X20");
 comboDay=[46371,...data[0].values[0]];
 if(!batches)posDay=[46371,...data[1].values[0],'OK',...data[2].values[0],'OK',...data[3].values[0]];
 batches++;
 return Response.json({responses:data.map(updatedData=>({updatedData}))});
};
const syncBoth=()=>sendRows('demo','mock',synced,new AbortController().signal);
await syncBoth();await syncBoth();assert.equal(batches,1);
comboDay=[46371];await syncBoth();assert.equal(batches,2);
console.log('PASS combo pairing, discounts, single batch, retry and combo-only backfill');
