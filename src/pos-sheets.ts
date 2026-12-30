import type {RevenueReport} from './revenue-export';

import {isTakeaway,saleName,type Sale} from './dashboard-model';
const drinks=["Trà đá","Sữa đậu nành","Pepsi","Nước sâm","Trà xanh 0 độ","Sting","Nước suối","7Up","Ô long","Trà C2","Khăn lạnh","Nước ngọt"];
// Quantities end with towels then soda. Revenue columns AX/AY use the opposite order.
const revenueOrder=[...drinks.slice(0,-2),'Nước ngọt','Khăn lạnh'].map(name=>drinks.indexOf(name));
const drinkNames=drinks.map(n=>n.toLowerCase());
export const headers=["Ngày","Mã ngày","Thực thu POS","Hóa đơn","Món khác • gộp","Giảm giá","Quán · TT","Quán · ĐĐ","Quán · GP","Mang · TT","Mang · ĐĐ","Mang · GP","Tiền quán TT","Tiền quán ĐĐ","Tiền quán GP","Tiền mang TT","Tiền mang ĐĐ","Tiền mang GP","Kiểm tra","Riêu thêm • phần","Huyết non","Đậu hũ","Chả cá","Chả ốc","Chả ốc tặng","Giò khoanh","Kiểm tra món thêm",...drinks,...revenueOrder.map(i=>"Tiền "+drinks[i]),"Bún thêm","Cà chua thêm"];
const types=['truyền thống','đầy đủ','góc phố'];
const extras=[['riêu cua','riêu thêm','riêu cua thêm'],['huyết non','huyết thêm'],['đậu hủ','đậu hũ','đậu thêm','đậu hũ thêm','đậu hủ thêm'],['chả cá','chả cá thêm'],['chả ốc','chả ốc thêm'],['chả ốc (tặng)','chả ốc tặng'],['giò khoanh','giò heo','giò thêm'],
 ['bún thêm','canh bún thêm','bún thêm (tô)','bún lớn thêm','bún nhỏ thêm'],
 ['cà chua thêm','cà thêm']];
function menuIndex(label:string){
 const name=label.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
 const bowl=types.findIndex(type=>name==='bún riêu '+type||name==='canh bún '+type);
 if(bowl>=0)return bowl;
 const extra=extras.findIndex(names=>names.includes(name));
 return extra<0?-1:extra+3;
}
export function salesRow(r:RevenueReport,sales:Sale[]){
 const day=r.from.slice(0,10);
 if(r.from!==day+'T00:00:00'||r.to!==day+'T23:59:59'||r.total!==r.cash+r.transfer)return null;
 const start=Date.parse(day+'T00:00:00+07:00');
 const qty=Array(6).fill(0),gross=Array(6).fill(0),ids=new Set<string>();
 const units=drinks.map(()=>0), amounts=drinks.map(()=>0);
 const extra:number[]=Array(extras.length).fill(0);
 let other=0,discount=0,total=0;
 for(const sale of sales){
  const t=Date.parse(sale.paid_at);
  if(t<start||t>=start+86400000)continue;
  if(!Number.isFinite(t)||ids.has(sale.id))return null;
  ids.add(sale.id);
  total+=sale.total;
  discount+=sale.discount;
  for(const item of sale.bill_items){
   const drink=drinkNames.indexOf(item.name.normalize('NFC').trim().toLowerCase());
   if(drink>=0){
    units[drink]+=item.qty;
    amounts[drink]+=item.qty*item.price;
   }
   const index=menuIndex(item.name);
   if(index<0||index>=3){
    other+=item.price*item.qty;
    if(index>=3)extra[index-3]+=item.qty;
    continue;
   }
   const slot=index+((item.is_takeaway??isTakeaway(saleName(sale)))?3:0);
   qty[slot]+=item.qty;
   gross[slot]+=item.qty*item.price;
  }
 }
 if(ids.size!==r.invoices||total!==r.total||total+discount!==other+gross.reduce((a,b)=>a+b,0))return null;
 const row=[Number(day.replaceAll('-','')),total,ids.size,other,discount,...qty,...gross,...extra.slice(0,7),...units,...revenueOrder.map(i=>amounts[i]),...extra.slice(7)];
 return row.every(n=>Number.isSafeInteger(n)&&n>=0)?row:null;
}

export function dailyRows(report:RevenueReport,sales:Sale[]){
 if(!report.from.endsWith('T00:00:00')||!report.to.endsWith('T23:59:59'))throw Error('Chọn trọn ngày từ 00:00:00 đến 23:59:59.');
 const byDay=new Map<string,Sale[]>();
 const ids=new Set<string>();
 for(const sale of sales){
  const day=new Date(Date.parse(sale.paid_at)+7*3600000).toISOString().slice(0,10);
  if(day<report.from.slice(0,10)||day>report.to.slice(0,10))continue;
  if(ids.has(sale.id))throw Error('Trùng hóa đơn. Hãy tải lại báo cáo.');
  ids.add(sale.id);
  if(!byDay.has(day))byDay.set(day,[]);
  byDay.get(day)!.push(sale);
 }
 if(ids.size!==report.invoices)throw Error('Số hóa đơn đã thay đổi. Hãy tải lại báo cáo.');
 const rows:number[][]=[];
 for(const d of report.days){
  const list=byDay.get(d.day)??[];
  const row=salesRow({...report,...d,from:d.day+'T00:00:00',to:d.day+'T23:59:59'},list);
  if(!row||row[4]!==d.discount||list.reduce((n,b)=>n+(b.method==='cash'?b.total:0),0)!==d.cash)
   throw Error('Lệch số liệu ngày '+d.day+'. Hãy tải lại báo cáo.');
  if(d.invoices>0)rows.push(row);
 }
 if(rows.reduce((n,r)=>n+r[2],0)!==report.invoices||rows.reduce((n,r)=>n+r[1],0)!==report.total)throw Error('Tổng kỳ không khớp.');
 return rows;
}

export async function sendRows(id:string,token:string,rows:number[][],signal:AbortSignal){
 if(!rows.length)return 'Không có hóa đơn. Đã giữ nguyên sổ.';
 if(new Set(rows.map(r=>r[0])).size!==rows.length)throw Error('Ngày bị trùng.');

 const root='https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(id)+'/values/';
 const auth={Authorization:'Bearer '+token};
 const check=await fetch(root+'POS!A3:BA368?valueRenderOption=UNFORMATTED_VALUE',{headers:auth,signal});
 if(!check.ok)throw Error('Không đọc được trang POS. Kiểm tra quyền Google.');
 const [head,...days]=(await check.json()).values as unknown[][];
 if(!head||headers.some((v,i)=>head[i]!==v))throw Error('Các cột POS không đúng mẫu.');
 const data:{range:string;values:number[][]}[]=[];
 const changed:string[]=[];
 let updates=0;
 for(const row of rows){
 const s=String(row[0]),serial=Date.parse(s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6)+'T00:00:00Z')/86400000+25569;
 const matches=days.filter(d=>d[0]===serial);
 if(matches.length!==1)throw Error('Ngày '+s+' không có trong sổ hoặc bị trùng. Chưa ghi dữ liệu.');
 const current=matches[0],line=days.indexOf(current)+4;
 if(current[1]!=null&&current[1]!==''&&current[1]!==row[0])throw Error('Mã ngày sai. Đã dừng đồng bộ.');
 if(row.length!==headers.length-3||!row[2])throw Error('Sai cấu trúc dữ liệu đồng bộ.');
 const stored=[...current.slice(1,18),...current.slice(19,26),...current.slice(27,headers.length)];
 if(stored.length===row.length&&row.every((v,i)=>stored[i]===v))continue;
 if(stored.some(v=>v!=null&&v!==''))changed.push(s.slice(6)+'/'+s.slice(4,6)+'/'+s.slice(0,4));
 data.push({range:'POS!B'+line+':R'+line,values:[row.slice(0,17)]});
 data.push({range:'POS!T'+line+':Z'+line,values:[row.slice(17,24)]});
 data.push({range:'POS!AB'+line+':BA'+line,values:[row.slice(24)]});
 updates++;
 }
 if(!data.length)return 'Đã khớp '+rows.length+' ngày. Không cần ghi lại.';
 if(changed.length&&!window.confirm('Thay số liệu đã có của '+changed.length+' ngày ('+changed.slice(0,10).join(', ')+(changed.length>10?'…':'')+')? Hủy sẽ giữ nguyên cả đợt.'))return 'Đã hủy. Chưa ghi ngày nào.';
 const result=await fetch(root.slice(0,-1)+':batchUpdate',{
  method:'POST',headers:{...auth,'Content-Type':'application/json'},signal,
  body:JSON.stringify({data,valueInputOption:'RAW',includeValuesInResponse:true,responseValueRenderOption:'UNFORMATTED_VALUE'})
 });
 const responses=result.ok?(await result.json()).responses:null;
 if(data.some((part,i)=>JSON.stringify(responses?.[i]?.updatedData?.values)!==JSON.stringify(part.values)))throw Error('Chưa xác nhận được kết quả. Kiểm tra lại trang POS.');
 return 'Đã cập nhật '+updates+' ngày · '+(rows.length-updates)+' ngày đã khớp.';
}
