import type {RevenueReport} from './revenue-export';

import {isTakeaway,saleName,type Sale} from './dashboard-model';
export const headers=["Ngày","Mã ngày","Thực thu POS","Hóa đơn","Món khác • gộp","Giảm giá","Quán · TT","Quán · ĐĐ","Quán · GP","Mang · TT","Mang · ĐĐ","Mang · GP","Tiền quán TT","Tiền quán ĐĐ","Tiền quán GP","Tiền mang TT","Tiền mang ĐĐ","Tiền mang GP","Kiểm tra","Riêu thêm • phần"];
const types=['truyền thống','đầy đủ','góc phố'];
export function salesRow(r:RevenueReport,sales:Sale[]){
 const day=r.from.slice(0,10);
 if(r.from!==day+'T00:00:00'||r.to!==day+'T23:59:59'||r.total!==r.cash+r.transfer)return null;
 const start=Date.parse(day+'T00:00:00+07:00');
 const qty=Array(6).fill(0),gross=Array(6).fill(0),ids=new Set<string>();
 let other=0,extra=0,discount=0,total=0;
 for(const sale of sales){
  const t=Date.parse(sale.paid_at);
  if(t<start||t>=start+86400000)continue;
  if(!Number.isFinite(t)||ids.has(sale.id))return null;
  ids.add(sale.id);
  total+=sale.total;
  discount+=sale.discount;
  for(const item of sale.bill_items){
   const name=item.name.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
   const index=types.findIndex(type=>name==='bún riêu '+type||name==='canh bún '+type);
   if(index<0){
    other+=item.price*item.qty;
    if(['riêu cua','riêu thêm'].includes(name))extra+=item.qty;
    continue;
   }
   const slot=index+((item.is_takeaway??isTakeaway(saleName(sale)))?3:0);
   qty[slot]+=item.qty;
   gross[slot]+=item.qty*item.price;
  }
 }
 if(ids.size!==r.invoices||total!==r.total||total+discount!==other+gross.reduce((a,b)=>a+b,0))return null;
 const row=[Number(day.replaceAll('-','')),total,ids.size,other,discount,...qty,...gross,extra];
 return row.every(n=>Number.isSafeInteger(n)&&n>=0)?row:null;
}

export async function sendRow(id:string,token:string,row:number[],signal:AbortSignal){
 const root='https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(id)+'/values/';
 const auth={Authorization:'Bearer '+token};
 const check=await fetch(root+'POS!A3:T368?valueRenderOption=UNFORMATTED_VALUE',{headers:auth,signal});
 if(!check.ok)throw Error('Không đọc được trang POS. Kiểm tra quyền Google.');
 const [head,...days]=(await check.json()).values as unknown[][];
 if(!head||headers.some((v,i)=>head[i]!==v))throw Error('Các cột POS không đúng mẫu.');
 const s=String(row[0]),serial=Date.parse(s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6)+'T00:00:00Z')/86400000+25569;
 const matches=days.filter(d=>d[0]===serial);
 if(matches.length!==1)throw Error('Ngày không có trong sổ hoặc bị trùng.');
 const current=matches[0],line=days.indexOf(current)+4;
 if(current[1]!=null&&current[1]!==''&&current[1]!==row[0])throw Error('Mã ngày sai. Đã dừng đồng bộ.');
 const stored=[...current.slice(1,18),current[19]];
 if(stored.length===18&&row.every((v,i)=>stored[i]===v))return 'Dữ liệu đã khớp.';
 if(stored.some(v=>v!=null&&v!=='')&&!window.confirm('Thay số liệu POS đã có tại dòng '+line+' cho ngày '+s.slice(6)+'/'+s.slice(4,6)+'/'+s.slice(0,4)+'?'))return 'Đã hủy.';
 const data=[{range:'POS!B'+line+':R'+line,values:[row.slice(0,17)]},{range:'POS!T'+line,values:[[row[17]]]}];
 const result=await fetch(root.slice(0,-1)+':batchUpdate',{
  method:'POST',headers:{...auth,'Content-Type':'application/json'},signal,
  body:JSON.stringify({data,valueInputOption:'RAW',includeValuesInResponse:true,responseValueRenderOption:'UNFORMATTED_VALUE'})
 });
 const responses=result.ok?(await result.json()).responses:null;
 if(data.some((part,i)=>JSON.stringify(responses?.[i]?.updatedData?.values)!==JSON.stringify(part.values)))throw Error('Chưa xác nhận được kết quả. Kiểm tra lại trang POS.');
 return 'Đã đồng bộ dòng '+line+'.';
}
