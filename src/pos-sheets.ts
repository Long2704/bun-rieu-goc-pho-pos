import type {RevenueReport} from './revenue-export';

import {isTakeaway,saleName,type Sale} from './dashboard-model';
import {comboDrinks,eligible,tagged,savings} from './combo';

export const comboHeaders=['Ngày','Bún riêu','Canh bún',...comboDrinks,'Mang về','Giảm khác','Tô TT POS'];
export function comboRow(sales:Sale[],traditional:number){
 const counts=Array<number>(2+comboDrinks.length).fill(0);
 let takeaway=0,other=0;
 for(const sale of sales){
  let bowls=0,drinks=0;
  for(const item of sale.bill_items){
   const qty=Math.min(item.qty,tagged(item.note??''));
   if(!qty)continue;
   const kind=eligible(item);
   const name=item.name.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
   if(kind==='bowl'){
    counts[name.startsWith('bún')?0:1]+=qty;
    bowls+=qty;
    if(item.is_takeaway??isTakeaway(saleName(sale)))takeaway+=qty;
   }else if(kind==='drink'){
    counts[2+comboDrinks.findIndex(d=>d.toLowerCase()===name)]+=qty;
    drinks+=qty;
   }
  }
  const promotion=savings*bowls;
  if(bowls!==drinks||promotion>sale.discount)
   throw Error('Combo 69K lệch số tô, nước hoặc giảm giá trên hóa đơn '+sale.id+'. Kiểm tra trước khi đồng bộ.');
  other+=sale.discount-promotion;
 }
 return [...counts,takeaway,other,traditional];
}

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

export function dailyRows(report:RevenueReport,sales:Sale[],withCombo=false){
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
  if(d.invoices>0)rows.push(withCombo?[...row,...comboRow(list,row[5]+row[8])]:row);
 }
 if(rows.reduce((n,r)=>n+r[2],0)!==report.invoices||rows.reduce((n,r)=>n+r[1],0)!==report.total)throw Error('Tổng kỳ không khớp.');
 return rows;
}

export async function sendRows(id:string,token:string,rows:number[][],signal:AbortSignal){
 if(!rows.length)return 'Không có hóa đơn. Đã giữ nguyên sổ.';
 if(new Set(rows.map(r=>r[0])).size!==rows.length)throw Error('Ngày bị trùng.');

 const root='https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(id)+'/values/';
 const auth={Authorization:'Bearer '+token};
 const width=headers.length-3;
 const withCombo=rows[0].length===width+comboHeaders.length-1;
 const endpoint=withCombo?root.slice(0,-1)+":batchGet?ranges=POS!A3:BA368&ranges="+encodeURIComponent("'Combo 69K'!K19:X355")+"&":root+"POS!A3:BA368?";
 const check=await fetch(endpoint+'valueRenderOption=UNFORMATTED_VALUE',{headers:auth,signal});
 if(!check.ok)throw Error('Không đọc được trang POS. Kiểm tra quyền Google.');
 const payload=await check.json();
 const [pos,combo]=withCombo?payload.valueRanges:[payload];
 const [head,...days]=pos.values as unknown[][];
 const [labels,...history]=(combo?.values??[]) as unknown[][];
 if(withCombo&&comboHeaders.some((v,i)=>labels?.[i]!==v))throw Error('Kiểm tra tiêu đề Combo 69K ở K19:X19.');
 const groupedHeaders=[...headers.slice(0,26),...headers.slice(-2),...headers.slice(26,-2)];
 const grouped=head&&groupedHeaders.every((v,i)=>head[i]===v);
 if(!head||!grouped&&headers.some((v,i)=>head[i]!==v))throw Error('Các cột POS không đúng mẫu.');
 const data:{range:string;values:number[][]}[]=[];
 const changed:string[]=[];
 let updates=0;
 for(const full of rows){
 if(full.length!==rows[0].length||(!withCombo&&full.length!==width))throw Error('Thiếu dữ liệu combo.');
 const source=full.slice(0,width);
 const row=grouped?[...source.slice(0,24),...source.slice(-2),...source.slice(24,-2)]:source;
 const s=String(row[0]),serial=Date.parse(s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6)+'T00:00:00Z')/86400000+25569;
 const matches=days.filter(d=>d[0]===serial);
 if(matches.length!==1)throw Error('Ngày '+s+' không có trong sổ hoặc bị trùng. Chưa ghi dữ liệu.');
 const current=matches[0],line=days.indexOf(current)+4;
 if(current[1]!=null&&current[1]!==''&&current[1]!==row[0])throw Error('Mã ngày sai. Đã dừng đồng bộ.');
 if(row.length!==headers.length-3||!row[2])throw Error('Sai cấu trúc dữ liệu đồng bộ.');
 const stored=[...current.slice(1,18),...current.slice(19,grouped?28:26),...current.slice(grouped?29:27,headers.length)];
 const posSame=stored.length===row.length&&row.every((v,i)=>stored[i]===v);
 let comboChanged=false;
 if(withCombo){
  const existing=history.filter(d=>d[0]===serial);
  if(existing.length!==1)throw Error('Ngày '+s+' thiếu hoặc trùng trên Combo 69K.');
  const values=full.slice(width),target=existing[0],n=history.indexOf(target)+20;
  if(values.some((v,i)=>v!==target[i+1])){
   comboChanged=target.slice(1).some(v=>v!=null&&v!=='');
   data.push({range:"'Combo 69K'!L"+n+":X"+n,values:[values]});
  }else if(posSame)continue;
 }else if(posSame)continue;
 if(comboChanged||!posSame&&stored.some(v=>v!=null&&v!==''))changed.push(s.slice(6)+'/'+s.slice(4,6)+'/'+s.slice(0,4));
 if(posSame){updates++;continue;}
 data.push({range:'POS!B'+line+':R'+line,values:[row.slice(0,17)]});
 data.push({range:'POS!T'+line+(grouped?':AB':':Z')+line,values:[row.slice(17,grouped?26:24)]});
 data.push({range:(grouped?'POS!AD':'POS!AB')+line+':BA'+line,values:[row.slice(grouped?26:24)]});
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
