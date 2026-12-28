import {dailyRows} from './pos-sheets';
import {SheetsButton} from "./SheetsButton";
import ReportPresets from './ReportPresets';
import {ReportOperations} from './ReportOperations';
import LoadingIndicator from './LoadingIndicator';
import {loadAdminDashboard} from './admin-dashboard';
import type {AdminDashboard} from './admin-dashboard';
import {useEffect,useMemo,useRef,useState} from 'react';
import PosIcon from './PosIcon';
import ReportClock from './ReportClock';
import SalesRetention from './SalesRetention';
import {formatMoney as money} from './format';
import {reportTimestamp,validReportPeriod,reportPeriodLabel} from './revenue-period';
import {aggregateSales,bandLabel,restoreReportBands,bounds,defaultBands,saleName,validBands,vnToday} from './dashboard-model';
import type {Sale,TimeBand} from './dashboard-model';
import {loadDashboardSales} from './dashboard-data';
import {TrendChart,SlotChart} from './DashboardCharts';
import './dashboard.css';
type Props={canSyncSheets?:boolean;serverReports?:boolean;active?:boolean;userId?:string;tables?:{id:number;name:string}[];online?:boolean;};
type Data={aggregate?:AdminDashboard;rules?:string;rows:Sale[];generatedAt:string;from:string;to:string};
const localStamp=(ms:number)=>new Date(ms+7*3600000).toISOString().slice(0,19);
const stamp=(date:string)=>new Date(date).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'});
export default function RevenuePanel({canSyncSheets=false,serverReports=false,active,userId='owner',tables=[],online=true}:Props){
 const [from,setFrom]=useState(vnToday),[to,setTo]=useState(vnToday),[fromTime,setFromTime]=useState('00:00:00'),[toTime,setToTime]=useState('23:59:59');
 const [data,setData]=useState<Data|null>(null),[busy,setBusy]=useState(false),[exporting,setExporting]=useState(false),[error,setError]=useState('');
 const [bands,setBands]=useState<TimeBand[]>(()=>{try{const saved=JSON.parse(localStorage.getItem(`pos:dashboard-bands:${userId}`)||'null');return restoreReportBands(saved);}catch{return defaultBands;}});
 const controller=useRef<AbortController|null>(null),lock=useRef(false),autoTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const exportController=useRef<AbortController|null>(null);
 // Reuse only validated invoice details for this exact Dashboard snapshot, in memory.
 const expiryTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 const [syncing,setSyncing]=useState(false);
 const recentExport=useRef<{source:Data;rows:Sale[];expires:number}|null>(null);
 useEffect(()=>{
  recentExport.current=null;
  exportController.current?.abort();
  setExporting(false);
  return ()=>clearTimeout(expiryTimer.current);
 },[data,active,userId,from,to,fromTime,toTime,bands]);
 const [retentionLoaded,setRetentionLoaded]=useState(false);
 const fromLocal=reportTimestamp(from,fromTime),toLocal=reportTimestamp(to,toTime),valid=validReportPeriod(fromLocal,toLocal),bandsValid=validBands(bands);
 useEffect(()=>{if(bandsValid)try{localStorage.setItem(`pos:dashboard-bands:${userId}`,JSON.stringify(bands));}catch{/* Vẫn dùng khung giờ trong phiên này. */}},[bands,bandsValid,userId]);
 useEffect(()=>()=>{controller.current?.abort();exportController.current?.abort();},[]);
 useEffect(()=>{if(autoTimer.current){clearTimeout(autoTimer.current);autoTimer.current=null;}},[fromLocal,toLocal]);
 async function load(){
  if(!valid||!bandsValid||!fromLocal||!toLocal||!online)return;if(autoTimer.current){clearTimeout(autoTimer.current);autoTimer.current=null;}controller.current?.abort();lock.current=true;setBusy(true);setError('');setData(null);
  const request=new AbortController();controller.current=request;
  try{if(serverReports){const aggregate=await loadAdminDashboard(fromLocal,toLocal,bands,'all','all',request.signal);if(!request.signal.aborted)setData({aggregate,rows:[],generatedAt:aggregate.current.generated_at,from:fromLocal,to:toLocal,rules:bands.map(bandLabel).join('|')});}else{const result=await loadDashboardSales(fromLocal,toLocal,request.signal);if(!request.signal.aborted)setData({...result,from:fromLocal,to:toLocal});}}
  catch(e){if(!request.signal.aborted)setError(e instanceof Error?e.message:'Không tải được Báo cáo.');}
  finally{if(controller.current===request){lock.current=false;if(!request.signal.aborted)setBusy(false);}}
 }
 useEffect(()=>{let current=true;queueMicrotask(()=>{if(current&&active!==false&&!data)void load();});return()=>{current=false;};},[active]);
 const rules=bands.map(bandLabel).join('|');
 useEffect(()=>{if(!controller.current||!serverReports||active===false)return;
  if(data?.aggregate&&data.rules===rules)return;
  const timer=setTimeout(()=>{autoTimer.current=null;void load();},350);autoTimer.current=timer;return()=>{clearTimeout(timer);if(autoTimer.current===timer)autoTimer.current=null;};
 },[rules,active,serverReports]);
 const stale=!!data&&(data.from!==fromLocal||data.to!==toLocal||!!data.aggregate&&(data.rules!==rules));
 const options=useMemo(()=>{const map=new Map(tables.map(t=>[t.id,t.name]));for(const choice of data?.aggregate?.table_options??[])map.set(choice.table_id,choice.has_label===false?(map.get(choice.table_id)??choice.name):choice.name);for(const sale of data?.rows??[])map.set(sale.table_no,sale.service_label?.trim()||map.get(sale.table_no)||saleName(sale));return [...map].sort((a,b)=>a[1].localeCompare(b[1],'vi',{numeric:true}));},[tables,data]);
 const filterLabel='Tất cả hình thức · Tất cả bàn';
 const reports=useMemo(()=>{
  if(!data||stale||!bandsValid)return null;
  if(data.aggregate)return {current:{...data.aggregate.current,filter_label:filterLabel},previous:{...data.aggregate.previous,filter_label:filterLabel}};
  const filtered=data.rows,range=bounds(data.from,data.to);
  return {current:aggregateSales(filtered,data.from,data.to,bands,filterLabel,data.generatedAt),previous:aggregateSales(filtered,localStamp(range.previous),localStamp(range.start-1000),bands,filterLabel,data.generatedAt)};
 },[data,stale,bandsValid,bands,filterLabel]);
 const report=reports?.current,previous=reports?.previous;
 const ops=data?.aggregate?.operations;
 const losses=ops?.missing===0?ops.kitchen_losses:undefined;
 async function details(signal:AbortSignal){
   if(!report||!data)throw Error('Hãy xem báo cáo trước.');
   const cached=recentExport.current;
   const reuse=cached && cached.source===data && performance.now()<cached.expires;
   const rows=reuse?cached.rows:data?.aggregate
    ?loadDashboardSales(report.from,report.to,signal,false,report.generated_at).then(result=>result.rows)
    :data?.rows;
   const sales=await rows;
   if(signal.aborted||!sales)throw Error('Đã dừng tải hóa đơn.');
   if(data?.aggregate && !reuse && sales && sales.length<=5000){
    clearTimeout(expiryTimer.current);
    expiryTimer.current=setTimeout(()=>{recentExport.current=null;},60000);
    recentExport.current={source:data,rows:sales,expires:performance.now()+60000};
   }
   return sales;
 }
 async function exportExcel(){
  if(!report||busy||exporting)return;const request=new AbortController();exportController.current=request;setExporting(true);
  try{
   const [{downloadRevenueWorkbook},{loadExcelMenu}]=await Promise.all([import('./revenue-workbook'),import('./revenue-export-menu')]);
   if(request.signal.aborted)return;
   const [menu,sales]=await Promise.all([loadExcelMenu(request.signal),details(request.signal)]);
   if(request.signal.aborted)return;
   await downloadRevenueWorkbook(report,sales,{menu,bands,exportedAt:new Date().toISOString()});setError('');

  }catch{if(!request.signal.aborted)setError('Không xuất được Excel. Kiểm tra dữ liệu rồi thử lại.');}
  finally{if(!request.signal.aborted)setExporting(false);}
 }

 const slots=report?[...new Set(report.slots.map(s=>s.slot_index))].map(index=>{const rows=report.slots.filter(s=>s.slot_index===index);return {name:rows[0].slot,invoices:rows.reduce((n,s)=>n+s.invoices,0),mainQty:rows.reduce((n,s)=>n+s.main_qty,0),total:rows.reduce((n,s)=>n+s.total,0)};}):[];

 const top=report?.products.slice(0,6)??[];
 return <section className="dashboard" aria-label="Báo cáo kinh doanh">
 <header className="dash-intro"><div><p className="dash-eyebrow">BÚN RIÊU GÓC PHỐ · BUSINESS OVERVIEW</p><h2>Tổng quan kinh doanh</h2><p>Hiểu doanh thu, theo dõi từng bàn và nắm nhịp bán hàng.</p></div><span className={`dash-connection${online?'':' is-offline'}`}><i/>{online?'Kết nối trực tuyến':'Đang ngoại tuyến'}</span></header>
 <form className="dash-filters" onSubmit={e=>{e.preventDefault();void load();}}>
 <ReportPresets busy={busy} onSelect={(start,end)=>{setFrom(start);setTo(end);setFromTime('00:00:00');setToTime('23:59:59');}}/>
 <div className="dash-period-inputs"><label>Từ ngày<input type="date" required disabled={busy} value={from} onChange={e=>setFrom(e.target.value)}/></label><ReportClock label="Từ giờ" value={fromTime} disabled={busy} onChange={setFromTime}/><label>Đến ngày<input type="date" required disabled={busy} value={to} onChange={e=>setTo(e.target.value)}/></label><ReportClock label="Đến giờ" value={toTime} disabled={busy} onChange={setToTime}/></div>
 <button className="primary" disabled={busy||!valid||!bandsValid||!online} type="submit">{'Xem báo cáo'}</button>
 </form>
 <p className="dash-help">Giờ Việt Nam · Tính theo thời điểm thanh toán, gồm hết giây kết thúc đã chọn · Tối đa 366 ngày.</p>
 {!valid&&<p className="dash-alert" role="alert">Ngày giờ chưa hợp lệ hoặc khoảng chọn dài hơn 366 ngày.</p>}{error&&<p className="dash-alert" role="alert">{error}</p>}{stale&&<p className="dash-alert" role="status">Khoảng thời gian đã đổi. Bấm Xem báo cáo để cập nhật.</p>}
 <details className="dash-band-settings"><summary>Tùy chỉnh khung giờ · {bands.length} khung</summary><p>Mốc cuối không tính vào khung trước: 06–09 gồm 06:00:00 đến 08:59:59; 09:00:00 thuộc khung kế tiếp. Các khung phải theo thứ tự và không chồng nhau.</p><div className="dash-band-inputs">{bands.map((b,i)=><div key={i}><label>Từ<input aria-label={`Khung ${i+1} từ`} value={b.start} placeholder="06:00" maxLength={5} onChange={e=>setBands(bands.map((v,n)=>n===i?{...v,start:e.target.value}:v))}/></label><span>→</span><label>Đến<input aria-label={`Khung ${i+1} đến`} value={b.end} placeholder="09:00" maxLength={5} onChange={e=>setBands(bands.map((v,n)=>n===i?{...v,end:e.target.value}:v))}/></label><button type="button" aria-label={`Xóa khung ${i+1}`} disabled={bands.length===1} onClick={()=>setBands(bands.filter((_,n)=>n!==i))}>×</button></div>)}</div><div className="dash-band-actions"><button disabled={bands.length>=12} onClick={()=>setBands([...bands,{start:bands.at(-1)?.end??'06:00',end:'24:00'}])}>+ Thêm khung giờ</button><button onClick={()=>setBands(defaultBands)}>Khôi phục 7 khung ban đầu</button></div><small>Nhập HH:mm, có thể dùng 24:00 cho mốc cuối. Giờ nằm ngoài các khung vẫn được tính trong “Ngoài khung”.</small>{!bandsValid&&<p role="alert" className="dash-alert">Kiểm tra lại giờ bắt đầu/kết thúc. Tối đa 12 khung, không trùng hoặc chồng nhau.</p>}</details>
 {busy&&<LoadingIndicator label="Đang tổng hợp hóa đơn và đối chiếu số liệu"/>}
 {report&&previous&&<>
 <div className="dash-result-heading"><p>{reportPeriodLabel(report.from)} — {reportPeriodLabel(report.to)}</p><div><button className="primary" disabled={busy||exporting||syncing} onClick={()=>void exportExcel()}><PosIcon name="download"/>{'Xuất Excel · tất cả khung'}</button>{canSyncSheets&&active!==false&&!busy&&<SheetsButton key={report.generated_at+report.from+report.to} report={report} disabled={exporting} onBusy={setSyncing} losses={losses} prepare={async signal=>dailyRows(report,report.invoices?await details(signal):[],ops?.kitchen_losses)}/>}</div></div>
 <dl className="dash-kpis">{[
 ['Thực thu',money(report.total),previous.total?`${((report.total-previous.total)/previous.total*100).toFixed(1)}% so với kỳ trước`:'Kỳ trước chưa có doanh thu để so sánh','report'],
 ['Số hóa đơn',String(report.invoices),`${previous.invoices} hóa đơn ở kỳ trước`,'invoice'],
 ['Tiền mặt',money(report.cash),'','invoice'],
 ['Chuyển khoản',money(report.transfer),'','transfer']
 ].map(([label,value,hint,icon])=><div key={label}><dt>{label}<PosIcon name={icon as 'report'|'invoice'|'transfer'}/></dt><dd>{value}</dd>{hint&&<small>{hint}</small>}</div>)}</dl>
 {!report.invoices&&<p className="dash-empty">Chưa có hóa đơn đã thanh toán khớp bộ lọc này.</p>}
 <div className="dash-charts-grid"><article className="dash-card"><div className="dash-card-heading"><div><h3>Doanh thu theo ngày</h3></div><strong>{money(report.total)}</strong></div><TrendChart key={`${report.from}:${report.to}:${filterLabel}`} days={report.days} previous={report.from.endsWith('T00:00:00')&&report.to.endsWith('T23:59:59')?previous.days:[]}/><details><summary>Xem số liệu theo ngày</summary><div className="dash-table"><table><thead><tr><th>Ngày</th><th>Hóa đơn</th><th>Thực thu</th><th>Tiền mặt</th><th>Chuyển khoản</th></tr></thead><tbody>{report.days.map(d=><tr key={d.day}><td>{d.day.split('-').reverse().join('/')}</td><td>{d.invoices}</td><td>{money(d.total)}</td><td>{money(d.cash)}</td><td>{money(d.transfer)}</td></tr>)}</tbody></table></div></details></article></div>
 <div className="dash-two-columns"><SlotChart slots={slots}/>
 <article className="dash-card"><div className="dash-card-heading"><div><p className="dash-eyebrow">THỰC ĐƠN</p><h3>Món bán chạy</h3></div><span className="dash-tag">Top 6 · Theo tiền món</span></div>{top.length?<ol className="dash-products">{top.map((p,i)=><li key={p.name}><span className="dash-rank">{String(i+1).padStart(2,'0')}</span><div><div><span>{p.name}</span><b>{money(p.gross)}</b></div><div className="dash-bar"><i style={{width:`${p.gross/Math.max(top[0].gross,1)*100}%`}}/></div><small>{p.qty} phần bán ra</small></div></li>)}</ol>:<p className="dash-empty">Chưa có món bán ra.</p>}<p className="dash-footnote">Tiền món trước giảm giá hóa đơn, chưa trừ chi phí.</p><details><summary>Xem toàn bộ món bán</summary><div className="dash-table"><table><thead><tr><th>Món</th><th>Số phần</th><th>Tiền món</th></tr></thead><tbody>{report.products.map(p=><tr key={p.name}><td>{p.name}</td><td>{p.qty}</td><td>{money(p.gross)}</td></tr>)}</tbody></table></div></details></article></div>
 <details className="dash-card dash-tables">
  <summary><strong>Bàn &amp; mang về</strong><span>{report.table_sales.length} điểm có bán</span></summary>
  <div className="dash-table"><table><thead><tr><th>Bàn / điểm bán</th><th>Lượt bán</th><th>Hóa đơn</th><th>Số phần</th><th>Thực thu</th><th>TB / lượt</th></tr></thead><tbody>{options.map(([id,name])=>{const t=report.table_sales.find(row=>row.table_id===id);return <tr key={id}><td><strong>{t?.name??name}</strong></td><td>{t?.visits??0}</td><td>{t?.invoices??0}</td><td>{t?.qty??0}</td><td>{money(t?.total??0)}</td><td>{money(t?.visits?Math.round(t.total/t.visits):0)}</td></tr>;})}</tbody><tfoot><tr><th>Tổng khớp bộ lọc</th><th>{report.visits}</th><th>{report.invoices}</th><th>{report.products.reduce((n,p)=>n+p.qty,0)}</th><th>{money(report.total)}</th><th>{money(report.visits?Math.round(report.total/report.visits):0)}</th></tr></tfoot></table></div><p className="dash-footnote">Tách nhiều bill trong cùng một phiên tại một bàn vẫn tính 1 lượt. Đây là lượt có thanh toán trong khoảng chọn, không phải số lần gửi bếp hoặc số khách.</p>
 </details>
 {ops&&<ReportOperations ops={ops} total={report.total} from={report.from}/>}
 <p className="dash-updated">Cập nhật {stamp(report.generated_at)} · Làm mới bằng nút Xem báo cáo</p></>}
 <details className="dash-retention" onToggle={e=>{if(e.currentTarget.open)setRetentionLoaded(true);}}><summary>Lịch dọn dữ liệu · giữ 30 ngày gần nhất</summary>{retentionLoaded&&<SalesRetention/>}</details>
 </section>;
}
