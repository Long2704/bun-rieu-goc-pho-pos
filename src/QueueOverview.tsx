import useVisibleClock from './useVisibleClock';
import {waitMinutes} from './wait-limits';
import './queue-overview.css';

type Line={name:string;qty:number;cancelled_at?:string|null};
export function QueueOverview({lines}:{lines:Line[]}){
 const counts=new Map<string,number>();
 let total=0;
 for(const line of lines){
  if(line.cancelled_at||line.qty<=0)continue;
  const name=line.name.trim();
  counts.set(name,(counts.get(name)??0)+line.qty);
  total+=line.qty;
 }
 if(!total)return null;
 return <details className="queue-overview">
  <summary>Tổng món đang chờ <b>{total} phần</b></summary>
  <ul>{[...counts].sort((a,b)=>b[1]-a[1]).map(([name,qty])=>
   <li key={name}><span>{name}</span><strong>{qty}</strong></li>)}</ul>
 </details>;
}

const localClock=new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit'});
export function TicketClock({at,station}:{at:string;station:keyof typeof waitMinutes}){
 const now=useVisibleClock();
 const start=Date.parse(at);
 if(!Number.isFinite(start))return null;
 const minutes=Math.max(0,Math.floor((now-start)/60000));
 const limit=waitMinutes[station];
 const state=minutes>=limit?'late':minutes>=limit/2?'soon':'new';
 return <time dateTime={at} className="ticket-clock" data-wait={state}>
  {localClock.format(start)}
  <b>{state==='late'?'Chờ lâu · ':''}{minutes} phút</b>
 </time>;
}

export function TicketTitle({title}:{title:string}){
 const suffix=' (Mang về)';
 return <h2 className="kitchen-table-path">{title.endsWith(suffix)?
  <>{title.slice(0,-suffix.length)} <span className="takeaway-mark">(Mang về)</span></>:
  /^mang về/i.test(title)?<span className="takeaway-mark">{title}</span>:title}</h2>;
}
