import {formatMoney as money} from './format';

export type Operations = {
 kitchen_losses?:{day:string;item:string;qty:number;prepared:boolean}[];
 staff:{name:string;placed:number;completed:number;cancellations:number;invoices:number;amount:number}[];
 items:{item:string|null;qty:number|null;amount:number|null}[];
 single:number;tables:number;missing:number;timed:number;seconds:number|null;slow:number;
 prior?:number;until?:string;
};

export function ReportOperations({ops,total,from}:{ops:Operations;total:number;from:string}){
 const value=ops.items.reduce((sum,line)=>sum+(line.amount??0),0);
 const delta=total-(ops.prior??0);
 const end=ops.until?new Date(Date.parse(ops.until)-1).toLocaleTimeString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour12:false}):'';
 return <section className="report-ops" aria-label="Phân tích toàn quán">
  {ops.prior!==undefined&&<article className="dash-card report-compare">
   <div><p className="dash-eyebrow">SO VỚI HÔM TRƯỚC</p><h3>Cùng giờ · {from.slice(11)} – {end}</h3></div>
   <div>Ngày đã chọn<strong>{money(total)}</strong></div><div>Hôm trước<strong>{money(ops.prior)}</strong></div>
   <div>Chênh lệch<strong>{delta>0?'+':''}{money(delta)}{ops.prior>0?' ('+(delta/ops.prior*100).toLocaleString('vi-VN',{maximumFractionDigits:1})+'%)':''}</strong></div>
  </article>}
   <article className="dash-card">
    <h3>Hủy món và hủy bàn</h3>
    <strong className="ops-value">{money(value)}</strong>
    <p>{ops.single} lượt hủy món · {ops.tables} lượt hủy cả bàn</p>
    {!!ops.missing&&<p>Nhật ký thiếu chi tiết. Tổng chỉ gồm các dòng đủ giá và số lượng.</p>}
    {!!ops.items.length&&<details><summary>Xem món đã hủy</summary><div className="dash-table"><table>
     <thead><tr><th>Món</th><th>Phần</th><th>Giá trị đã biết</th></tr></thead>
     <tbody>{ops.items.map((i,n)=><tr key={n}><td>{i.item||'Chưa rõ'}</td><td>{i.qty??'—'}</td><td>{i.amount===null?'—':money(i.amount)}</td></tr>)}</tbody>
    </table></div></details>}
   </article>
  <article className="dash-card"><h3>Hoạt động theo nhân viên</h3>
   <small>Tính theo người thực hiện từng thao tác. Thực thu ghi cho người thanh toán.</small>
   {ops.staff.length?<div className="dash-table"><table><thead><tr><th>Nhân viên</th><th>Gửi đơn</th><th>Xong bếp</th><th>Lượt hủy</th><th>Hóa đơn</th><th>Thực thu</th></tr></thead>
   <tbody>{ops.staff.map((s,i)=><tr key={i}><td>{s.name}</td><td>{s.placed}</td><td>{s.completed}</td><td>{s.cancellations}</td><td>{s.invoices}</td><td>{money(s.amount)}</td></tr>)}</tbody></table></div>:<p>Chưa có hoạt động trong kỳ.</p>}
  </article>
 </section>;
}
