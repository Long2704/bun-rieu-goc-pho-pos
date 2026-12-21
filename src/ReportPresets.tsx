import {shiftDay,vnToday} from './dashboard-model';

const periods = [
 ['Hôm qua', -1, -1],
 ['Hôm nay', 0, 0],
 ['7 ngày', -6, 0],
] as const;

export default function ReportPresets({busy,onSelect}:{busy:boolean;onSelect:(from:string,to:string)=>void}){
 return <div className="dash-presets">{periods.map(([label,start,end])=>
  <button key={label} type="button" disabled={busy} onClick={()=>{
   const today=vnToday();
   onSelect(shiftDay(today,start),shiftDay(today,end));
  }}>{label}</button>
 )}</div>;
}
