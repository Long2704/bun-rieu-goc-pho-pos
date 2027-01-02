import {useState} from 'react';
import {eligible,mark,plain,tagged} from '../combo';
import type {Product} from './types';
import {formatMoney} from './types';
import './combo.css';

export type ComboProps={
 products:Product[];qty:Record<string,number>;notes:Record<string,string>;disabled:boolean;
 onChange:(id:string,n:number)=>void;onNote:(id:string,n:string)=>void;
};
export function choices(p:ComboProps){
 const items=p.products.filter(x=>!x.is_out&&!x.autoSave);
 const bowls=items.filter(x=>eligible(x)==='bowl'),drinks=items.filter(x=>eligible(x)==='drink');
 const spare=(x:Product)=>(p.qty[x.id]||0)>tagged(p.notes[x.id]);
 return {bowls,drinks,b:bowls.find(spare),d:drinks.find(spare)};
}
export function applyPair(p:ComboProps,b:Product,d:Product,q:number,add:boolean){
 if(p.disabled)return;
 for(const x of [b,d]){
  const current=p.qty[x.id]||0;
  if(add)p.onChange(x.id,q);
  p.onNote(x.id,mark(p.notes[x.id]||'',Math.min(current,tagged(p.notes[x.id]))+q));
 }
}
export function Suggest({p}:{p:ComboProps}){
 const {b,d}=choices(p);
 const [skip,setSkip]=useState('');
 if(!b||!d||p.disabled)return null;
 const key=JSON.stringify([b.id,d.id,p.qty[b.id],p.qty[d.id],p.notes[b.id],p.notes[d.id]]);
 if(key===skip)return null;
 return <div className="gp-offer"><b>{b.name} + {d.name} · giảm 4.000đ?</b>
 <div><button type="button" onClick={()=>applyPair(p,b,d,1,false)}>Chuyển combo</button>
 <button type="button" onClick={()=>setSkip(key)}>Giữ giá lẻ</button></div></div>
}
export function ComboPicker({p,done}:{p:ComboProps;done:()=>void}){
 const {bowls,drinks}=choices(p);
 const [food,setFood]=useState(bowls[0]?.id),[water,setWater]=useState(''),[q,setQ]=useState(1);
 const [edits,setEdits]=useState<Record<string,string>>({});
 const b=bowls.find(x=>x.id===food),d=drinks.find(x=>x.id===water);
 const over=[b,d].some(x=>x&&(p.qty[x.id]||0)+q>99);
 function group(items:Product[],value:string,set:(id:string)=>void){
  return <div className={items===bowls?"gp-bowls":"gp-drinks"}>{items.map(x=><button key={x.id} type="button" disabled={p.disabled} aria-pressed={value===x.id} onClick={()=>set(x.id)}>{x.name}</button>)}</div>
 }
 return <div className="gp-picker">
 <header className="gp-hero"><div><h3>Combo Truyền thống</h3><small>1 tô + 1 thức uống</small></div><div><strong>69.000đ</strong><small>Giảm 4.000đ</small></div></header>
 <h4>Chọn tô</h4>
 {group(bowls,food,setFood)}
 <h4>Chọn nước</h4>{group(drinks,water,setWater)}
 <div className="gp-notes">
 {[b,d].map((x,i)=>x&&<label key={x.id}>{i?'Ghi chú nước':'Ghi chú tô'}
 <textarea rows={2} aria-label={`Ghi chú chung cho ${x.name}`} placeholder={i?'Ít đá, ly riêng…':'Ít bún, không hành…'} maxLength={350} disabled={p.disabled} value={edits[x.id]??plain(p.notes[x.id])} onChange={e=>setEdits({...edits,[x.id]:e.target.value})}/></label>)}
 </div>
 <div className="gp-combo-qty"><button aria-label="Bớt combo" disabled={q<=1} onClick={()=>setQ(Math.max(1,q-1))}>−</button><b>{q} phần</b><button aria-label="Thêm một combo" disabled={q>=99} onClick={()=>setQ(Math.min(99,q+1))}>+</button></div>
 <button className="primary" disabled={p.disabled||!b||!d||over} onClick={()=>{if(b&&d){applyPair({...p,onNote:(id,n)=>p.onNote(id,mark(edits[id]??n,tagged(n)))},b,d,q,true);done()}}}>{over?'Tối đa 99 mỗi món':'Thêm combo · '+formatMoney(69000*q)}</button>
 </div>
}
