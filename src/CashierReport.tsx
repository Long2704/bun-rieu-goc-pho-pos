import ReportPresets from './ReportPresets';
import LoadingIndicator from './LoadingIndicator';
import {useEffect,useMemo,useRef,useState} from 'react';
import {supabase} from './supabase';
import PosIcon from './PosIcon';
import ReportClock from './ReportClock';
import {bandLabel,restoreReportBands,defaultBands,validBands,vnToday} from './dashboard-model';
import type {TimeBand} from './dashboard-model';
import {reportPeriodLabel,reportTimestamp,validReportPeriod} from './revenue-period';
import {validateCashierDashboard} from './cashier-dashboard';
import type {CashierDashboard} from './cashier-dashboard';
import './dashboard.css';
type Props={active:boolean;userId:string;tables?:{id:number;name:string}[];online?:boolean;};
export default function CashierReport({active,userId,tables=[],online=true}:Props){
 const [from,setFrom]=useState(vnToday),[to,setTo]=useState(vnToday),[fromTime,setFromTime]=useState('00:00:00'),[toTime,setToTime]=useState('23:59:59');
 const [data,setData]=useState<CashierDashboard|null>(null),[busy,setBusy]=useState(false),[exporting,setExporting]=useState(false),[error,setError]=useState('');
 const [bands,setBands]=useState<TimeBand[]>(()=>{try{const value=JSON.parse(localStorage.getItem(`pos:dashboard-bands:${userId}`)||'null');return restoreReportBands(value);}catch{return defaultBands;}});
 const controller=useRef<AbortController|null>(null),lock=useRef(false);
 const fromLocal=reportTimestamp(from,fromTime),toLocal=reportTimestamp(to,toTime),valid=validReportPeriod(fromLocal,toLocal),bandsValid=validBands(bands);
 useEffect(()=>{if(bandsValid)try{localStorage.setItem(`pos:dashboard-bands:${userId}`,JSON.stringify(bands));}catch{/* Preserve current session settings. */}},[bands,bandsValid,userId]);
 useEffect(()=>()=>controller.current?.abort(),[]);
 async function load(){if(!supabase||!valid||!bandsValid||!fromLocal||!toLocal||!online)return;controller.current?.abort();lock.current=true;setBusy(true);setError('');setData(null);const request=new AbortController();controller.current=request;
  try{const result=await supabase.rpc('cashier_dashboard_window_with_main',{p_from_local:fromLocal,p_to_local:toLocal,p_bands:bands,p_kind:'all',p_table:null}).abortSignal(request.signal);if(result.error)throw Error('Chưa tải được báo cáo vận hành. Kiểm tra kết nối và cập nhật SQL báo cáo local rồi thử lại.');const next=validateCashierDashboard(result.data,bands);if(next.from!==fromLocal||next.to!==toLocal||next.kind!=='all'||next.table_id!==null)throw Error('Báo cáo không khớp bộ lọc đã chọn. Vui lòng tải lại.');if(!request.signal.aborted)setData(next);}
  catch(e){if(!request.signal.aborted)setError(e instanceof Error?e.message:'Chưa tải được báo cáo vận hành.');}
  finally{if(controller.current===request){lock.current=false;if(!request.signal.aborted)setBusy(false);}}}
 useEffect(()=>{let current=true;queueMicrotask(()=>{if(current&&active&&!data)void load();});return()=>{current=false;};},[active]);
 const bandRules=bands.map(bandLabel).join('|');
 const stale=!!data&&(data.from!==fromLocal||data.to!==toLocal||data.kind!=='all'||data.table_id!==null||data.slots.slice(0,-1).map(s=>s.slot).join('|')!==bandRules);
 const report=data&&!stale?data:null;
 const options=useMemo(()=>{const map=new Map(tables.map(t=>[t.id,t.name]));for(const t of data?.table_options??[])map.set(t.table_id,t.name);return [...map].sort((a,b)=>a[1].localeCompare(b[1],'vi',{numeric:true}));},[tables,data]);
 const filterLabel='Tất cả hình thức · Tất cả bàn';
 async function exportFile(){if(!report||busy||exporting)return;setExporting(true);try{const {downloadCashierReport}=await import('./cashier-report-export');downloadCashierReport(report,filterLabel,'xlsx');setError('');}catch{setError('Không xuất được báo cáo số lượng. Vui lòng thử lại.');}finally{setExporting(false);}}
 const maxMainQty=Math.max(1,...(report?.slots.map(slot=>slot.main_qty)??[]));
 const top=report?.products.slice(0,6)??[],best=report?.days.reduce((a,b)=>b.qty>a.qty?b:a,report.days[0]),peak=report?.slots.reduce((a,b)=>b.main_qty>a.main_qty?b:a,report.slots[0]);
 return <section className="dashboard" aria-label="Báo cáo">
 <header className="dash-intro"><div><p className="dash-eyebrow">BÚN RIÊU GÓC PHỐ · BUSINESS OVERVIEW</p><h2>Tổng quan vận hành</h2><p>Theo dõi nhịp bán hàng, món bán chạy và hoạt động từng bàn.</p></div><span className={`dash-connection${online?'':' is-offline'}`}><i/>{online?'Kết nối trực tuyến':'Đang ngoại tuyến'}</span></header>
 <form className="dash-filters" onSubmit={e=>{e.preventDefault();void load();}}>
 <ReportPresets busy={busy} onSelect={(start,end)=>{setFrom(start);setTo(end);setFromTime('00:00:00');setToTime('23:59:59');}}/>
 <div className="dash-period-inputs"><label>Từ ngày<input type="date" required disabled={busy} value={from} onChange={e=>setFrom(e.target.value)}/></label><ReportClock label="Từ giờ" value={fromTime} disabled={busy} onChange={setFromTime}/><label>Đến ngày<input type="date" required disabled={busy} value={to} onChange={e=>setTo(e.target.value)}/></label><ReportClock label="Đến giờ" value={toTime} disabled={busy} onChange={setToTime}/></div>
 <button className="primary" disabled={busy||!valid||!bandsValid||!online} type="submit">{'Xem báo cáo'}</button>
 </form>
 <p className="dash-help">Giờ Việt Nam · Tính theo thời điểm thanh toán, gồm hết giây kết thúc đã chọn · Tối đa 366 ngày.</p>
 {!valid&&<p className="dash-alert" role="alert">Ngày giờ chưa hợp lệ hoặc khoảng chọn dài hơn 366 ngày.</p>}{error&&<p className="dash-alert" role="alert">{error}</p>}{stale&&<p className="dash-alert" role="status">Khoảng thời gian hoặc bộ lọc đã đổi. Bấm Xem báo cáo để cập nhật.</p>}
 <details className="dash-band-settings"><summary>Tùy chỉnh khung giờ · {bands.length} khung</summary><p>Mốc cuối không tính vào khung trước: 06–09 gồm 06:00:00 đến 08:59:59; 09:00:00 thuộc khung kế tiếp. Các khung phải theo thứ tự và không chồng nhau.</p><div className="dash-band-inputs">{bands.map((b,i)=><div key={i}><label>Từ<input aria-label={`Khung ${i+1} từ`} value={b.start} placeholder="06:00" maxLength={5} onChange={e=>setBands(bands.map((v,n)=>n===i?{...v,start:e.target.value}:v))}/></label><span>→</span><label>Đến<input aria-label={`Khung ${i+1} đến`} value={b.end} placeholder="09:00" maxLength={5} onChange={e=>setBands(bands.map((v,n)=>n===i?{...v,end:e.target.value}:v))}/></label><button type="button" aria-label={`Xóa khung ${i+1}`} disabled={bands.length===1} onClick={()=>setBands(bands.filter((_,n)=>n!==i))}>×</button></div>)}</div><div className="dash-band-actions"><button disabled={bands.length>=12} onClick={()=>setBands([...bands,{start:bands.at(-1)?.end??'06:00',end:'24:00'}])}>+ Thêm khung giờ</button><button onClick={()=>setBands(defaultBands)}>Khôi phục 7 khung ban đầu</button></div><small>Nhập HH:mm, có thể dùng 24:00 cho mốc cuối. Giờ nằm ngoài các khung vẫn được tính trong “Ngoài khung”.</small>{!bandsValid&&<p role="alert" className="dash-alert">Kiểm tra lại giờ bắt đầu/kết thúc. Tối đa 12 khung, không trùng hoặc chồng nhau.</p>}</details>
 {busy&&<LoadingIndicator label="Đang tổng hợp hóa đơn và đối chiếu số lượng"/>}
 {report&&<>
 <div className="dash-result-heading"><p>{reportPeriodLabel(report.from)} — {reportPeriodLabel(report.to)}</p><div><button className="primary" disabled={busy||exporting} onClick={()=>void exportFile()}><PosIcon name="download"/>{'Xuất Excel · tất cả khung'}</button></div></div>
 {!report.invoices&&<p className="dash-empty">Chưa có hóa đơn đã thanh toán khớp bộ lọc này.</p>}
 <div className="dash-two-columns"><article className="dash-card"><div className="dash-card-heading"><div><p className="dash-eyebrow">NHỊP BÁN HÀNG</p><h3>Bán hàng theo khung giờ</h3></div><span className="dash-tag">Mốc cuối không bao gồm</span></div><div className="dash-slot-bars">{report.slots.map(slot=><div key={slot.slot_index}><div><span>{slot.slot}</span><strong>{slot.main_qty} phần món chính</strong></div><div className="dash-bar"><i style={{width:`${slot.main_qty/maxMainQty*100}%`}}/></div><small>{slot.invoices} hóa đơn</small></div>)}</div></article>
 <article className="dash-card"><div className="dash-card-heading"><div><p className="dash-eyebrow">THỰC ĐƠN</p><h3>Món bán chạy</h3></div><span className="dash-tag">Top 6 · Theo số phần</span></div>{top.length?<ol className="dash-products">{top.map((p,i)=><li key={p.name}><span className="dash-rank">{String(i+1).padStart(2,'0')}</span><div><div><span>{p.name}</span></div><div className="dash-bar"><i style={{width:`${p.qty/Math.max(top[0].qty,1)*100}%`}}/></div><small>{p.qty} phần bán ra</small></div></li>)}</ol>:<p className="dash-empty">Chưa có món bán ra.</p>}<p className="dash-footnote">Xếp hạng theo số phần đã bán, gồm món chính, món phụ, nước và phần tặng.</p><details><summary>Xem toàn bộ món bán</summary><div className="dash-table"><table><thead><tr><th>Món</th><th>Số phần</th></tr></thead><tbody>{report.products.map(p=><tr key={p.name}><td>{p.name}</td><td>{p.qty}</td></tr>)}</tbody></table></div></details></article></div>
 <details className="dash-card dash-tables">
  <summary><strong>Bàn &amp; mang về</strong><span>{report.table_sales.length} điểm có bán</span></summary>
  <div className="dash-table"><table><thead><tr><th>Bàn / điểm bán</th><th>Lượt bán</th><th>Hóa đơn</th><th>Số phần</th></tr></thead><tbody>{options.map(([id,name])=>{const t=report.table_sales.find(row=>row.table_id===id);return <tr key={id}><td><strong>{t?.name??name}</strong></td><td>{t?.visits??0}</td><td>{t?.invoices??0}</td><td>{t?.qty??0}</td></tr>;})}</tbody><tfoot><tr><th>Tổng khớp bộ lọc</th><th>{report.visits}</th><th>{report.invoices}</th><th>{report.qty}</th></tr></tfoot></table></div><p className="dash-footnote">Tách nhiều bill trong cùng một phiên tại một bàn vẫn tính 1 lượt. Đây là lượt có thanh toán trong khoảng chọn, không phải số lần gửi bếp hoặc số khách.</p>
 </details>
 <div className="dash-insights"><article className="dash-card"><p className="dash-eyebrow">NGÀY NỔI BẬT</p><h3>Ngày bán tốt nhất</h3><strong>{best&&best.qty>0?best.day.split('-').reverse().join('/'):'Chưa có dữ liệu'}</strong><p>{best&&best.qty>0?`${best.qty} phần bán ra · ${best.invoices} hóa đơn`:'Chọn khoảng có món bán.'}</p></article><article className="dash-card"><p className="dash-eyebrow">GIỜ NỔI BẬT</p><h3>Khung giờ bán nhiều nhất</h3><strong>{peak&&peak.main_qty>0?peak.slot:'Chưa có dữ liệu'}</strong><p>{peak&&peak.main_qty>0?`${peak.main_qty} phần món chính · ${peak.invoices} hóa đơn`:'Chọn khoảng có món bán.'}</p></article><article className="dash-card"><p className="dash-eyebrow">CÁCH ĐỌC SỐ LIỆU</p><h3>Số phần đã bán</h3><p>Tính theo thời điểm thanh toán. Số phần theo khung giờ chỉ tính món chính. Xếp hạng món và số phần theo bàn tính tất cả món đã chốt hóa đơn. Món huỷ không tính vào phần bán ra. Dữ liệu đã dọn không còn trong thống kê.</p></article></div>
 <p className="dash-updated">Cập nhật {new Date(report.generated_at).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})} · Làm mới bằng nút Xem báo cáo</p></>}
 </section>;
}
