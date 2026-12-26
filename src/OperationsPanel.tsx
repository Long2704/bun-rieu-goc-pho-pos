import CancelReason from './CancelReason';
import './cancel-quantity.css';
import {useRef,useState} from 'react';
import ConfirmDialog from './ConfirmDialog';
import {supabase} from './supabase';
import type {OrderLine} from './order-model';
export function CancelItem({blockedReason,item,disabled,onChanged,compact=false,onBusy}:{blockedReason?:string;compact?:boolean;item:OrderLine;disabled:boolean;onChanged:()=>Promise<void>;onBusy?:(busy:boolean)=>void}){
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [qty,setQty]=useState(1),[expected,setExpected]=useState(item.qty),[reason,setReason]=useState('');
 const stale=expected!==item.qty;
 const lock=useRef(false);
 async function cancel(){
  if(!supabase||lock.current||disabled||blockedReason||stale||qty<1||qty>expected)return;
  lock.current=true;setBusy(true);onBusy?.(true);setError('');
  try{const args={p_item_id:item.id,p_reason:reason.trim()};
   const r=expected===1?await supabase.rpc('cancel_order_item',args)
    :await supabase.rpc('cancel_order_quantity',{...args,p_expected_qty:expected,p_qty:qty});
   if(r.error){if(r.error.code==='P0001'&&['Nước đã hoàn thành. Chỉ Admin mới có thể hủy món này.','Bếp đã ra món. Chỉ Admin mới có thể hủy món này.','Bếp đã ra món. Phục vụ không thể hủy món này.'].includes(r.error.message)){await onChanged();setError(r.error.message);return;}throw new Error(r.error.message);}await onChanged();setOpen(false);}
  catch(e){setError(`Chưa xác nhận hủy: ${e instanceof Error?e.message:'Lỗi kết nối'}. Thử lại cùng món; hệ thống chỉ hủy một lần.`);}
  finally{lock.current=false;setBusy(false);onBusy?.(false);}
 }
 if(item.cancelled_at)return <p className="item-note">Đã hủy{item.cancel_reason?` · ${item.cancel_reason}`:''}</p>;
 if(item.paid)return <small> · Đã thanh toán</small>;
 return <><button className="cancel-line-button" aria-label={`Hủy ${item.name}`} title={blockedReason} disabled={disabled||busy||!!blockedReason} onClick={()=>{setQty(1);setExpected(item.qty);setReason('');setError('');setOpen(true);}}>{compact?'Hủy':`Hủy ${item.name}`}</button><ConfirmDialog open={open} title={`Xác nhận hủy ${item.name}`} busy={busy} className="cancel-quantity" error={stale?'Số lượng đã thay đổi. Đóng và chọn lại.':error} confirmDisabled={disabled||!!blockedReason||stale} confirmLabel="Xác nhận hủy món" onConfirm={()=>void cancel()} onClose={()=>setOpen(false)}>
  <p>Số lượng hiện tại: <b>{expected}</b></p>
  <div className="cancel-step" role="group" aria-label="Số lượng cần hủy">
   <span>Số lượng cần hủy</span>
   <button aria-label="Giảm số lượng hủy" disabled={busy||qty<=1} onClick={()=>setQty(q=>Math.max(1,q-1))}>−</button>
   <strong aria-live="polite">{qty}</strong>
   <button aria-label="Tăng số lượng hủy" disabled={busy||qty>=expected} onClick={()=>setQty(q=>Math.min(expected,q+1))}>+</button>
  </div>
  <div className="cancel-summary"><span>Còn lại: <b>{expected-qty}</b></span><span>Tiền hủy: <b>{(item.price*qty).toLocaleString('vi-VN')}đ</b></span></div>
  <CancelReason value={reason} onChange={setReason} disabled={busy}/>
  <p>Báo bếp nếu món đã được chuẩn bị.</p>
 </ConfirmDialog></>;
}
