import {useState} from 'react';
import PosIcon from './PosIcon';
import './catalog-controls.css';

const normalize=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('đ','d').trim();

export function useCatalogFilter<T extends {name:string}>(rows:T[],state:(item:T)=>string,options:string[],placeholder:string,disabled:boolean){
 const [query,setQuery]=useState(''),[filter,setFilter]=useState('');
 const search=normalize(query);
 const filtered=!!(filter||search);
 const visible=filtered?rows.filter(row=>(!filter||state(row)===filter)&&normalize(row.name).includes(search)):rows;
 const controls=<div className="catalog-filter">
  <label><PosIcon name="search"/><input type="search" aria-label={placeholder} placeholder={placeholder} disabled={disabled} value={query} onChange={e=>setQuery(e.target.value)}/></label>
  <div role="group" aria-label="Lọc danh sách">
   {['',...options].map(value=><button key={value} type="button" disabled={disabled} aria-pressed={filter===value} onClick={()=>setFilter(value)}>
    {value||'Tất cả'} <span>{value?rows.filter(r=>state(r)===value).length:rows.length}</span>
   </button>)}
  </div>
  {filtered&&!visible.length&&<p>Không có kết quả. <button onClick={()=>{setFilter('');setQuery('')}}>Xóa bộ lọc</button></p>}
 </div>;
 return {visible,filtered,controls};
}

export function CatalogSwitch({label,checked,disabled,onChange,help}:{label:string;checked:boolean;disabled?:boolean;onChange:(v:boolean)=>void;help?:string}){
 return <label className="catalog-toggle">
  {help&&<span>{label}<small>{help}</small></span>}
  <input type="checkbox" role="switch" aria-label={label} checked={checked} disabled={disabled} onChange={e=>onChange(e.target.checked)}/>
 </label>;
}
export function DeleteIcon(){
 return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M9 6V3h6v3M5 6l1 14q0 1 2 1h8q2 0 2-1l1-14M10 10v7m4-7v7"/></svg>
}
