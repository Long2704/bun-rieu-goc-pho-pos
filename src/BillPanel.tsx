import ComboBadge,{comboQty} from './ComboBadge';
import {editable} from './combo';
import {combo,tagged} from './combo';
import Toast from './Toast';
import {placeLabel} from './order-model';
import PosIcon from './PosIcon';
import {useEffect,useRef,useState} from 'react';
import {supabase} from './supabase';
import type {OrderLine,TableSession} from './order-model';
type Attempt={tableName?:string;requestId:string;sessionId:string;tableId:number;from:number;to:number;itemIds:string[];lines?:{id:string;qty:number;expected_qty:number}[];reason:string};
type Draft={tableName?:string;sessionId:string;tableId:number;from:number;items:OrderLine[]};
const money=(n:number)=>n.toLocaleString('vi-VN')+'đ';
export default function BillPanel({userId,table,sessions,disabled,onPending,onChanged}:{userId:string;table:{id:number;name:string}|null;sessions:TableSession[];disabled:boolean;onPending:(v:boolean)=>void;onChanged:(tableId?:number)=>Promise<void>}){
 const key=`goc-pho-bill-move-v1:${userId}`;
 const [pending,setPending]=useState<Attempt|null>(null),[storageError,setStorageError]=useState(false),[busy,setBusy]=useState(false);
 const [draft,setDraft]=useState<Draft|null>(null),[ids,setIds]=useState<string[]>([]),[to,setTo]=useState('0'),[error,setError]=useState(''),[message,setMessage]=useState('');
 const lock=useRef(false),alive=useRef(true);
 useEffect(()=>{alive.current=true;try{const raw=localStorage.getItem(key);if(raw){const p=JSON.parse(raw);if(!p.requestId||!p.sessionId||!Number.isInteger(p.tableId)||!Number.isInteger(p.from)||!Number.isInteger(p.to)||!Array.isArray(p.itemIds)||!p.itemIds.length||typeof p.reason!=='string')throw new Error();setPending(p);}}catch{setStorageError(true);}return()=>{alive.current=false;};},[key]);
 useEffect(()=>{onPending(!!pending||storageError||busy);},[pending,storageError,busy,onPending]);
 const current=table?sessions.find(s=>s.table_id===table.id):undefined;
 const unpaid=current?.orders.flatMap(o=>o.order_items).filter(i=>!i.paid&&!i.cancelled_at)??[];
 const bills=[...new Set(unpaid.map(i=>i.bill_no??1))].sort((a,b)=>a-b);
 const billTotal=(bill:number)=>-combo(unpaid.filter(i=>(i.bill_no??1)===bill)).discount+unpaid.filter(i=>(i.bill_no??1)===bill).reduce((sum,i)=>sum+i.price*i.qty,0);
 const billQty=(bill:number)=>unpaid.filter(i=>(i.bill_no??1)===bill).reduce((sum,i)=>sum+i.qty,0);
 const selectedItems=draft?.items.filter(i=>ids.includes(i.id))??[];
 const [amounts,setAmounts]=useState<Record<string,number>>({});
 const quantity=(i:OrderLine)=>amounts[i.id]??i.qty;

 const net=(items:OrderLine[])=>items.reduce((sum,i)=>sum+i.price*i.qty,0)-combo(items).discount;
 const sourceTotal=net(draft?.items??[]);
 const left=(draft?.items??[]).map(i=>({...i,qty:i.qty-(ids.includes(i.id)?quantity(i):0)}));
 const moved=selectedItems.map(i=>({...i,qty:quantity(i),bill_no:Number(to)}));
 const destination=[...unpaid.filter(i=>(i.bill_no??1)===Number(to)),...moved];
 const mixedSplit=selectedItems.some(i=>tagged(i.note)>0&&tagged(i.note)<i.qty&&quantity(i)<i.qty);
 const targets=bills.filter(b=>b!==draft?.from);
 function start(from=bills[0]){if(!current||!table||!from)return;setAmounts({});setDraft({sessionId:current.id,tableId:table.id,tableName:table.name,from,items:unpaid.filter(i=>(i.bill_no??1)===from).map(i=>({...i}))});setIds([]);setTo('0');setError('');setMessage('');}
 async function move(){
  if(!supabase||lock.current||storageError)return;
  let attempt=pending;
  if(!attempt){if(mixedSplit||disabled||!draft||!ids.length||ids.length>500||(to!=='0'&&!targets.includes(Number(to))))return;
   attempt={requestId:crypto.randomUUID(),sessionId:draft.sessionId,tableId:draft.tableId,tableName:draft.tableName,from:draft.from,to:Number(to),itemIds:ids,lines:selectedItems.map(i=>({id:i.id,qty:quantity(i),expected_qty:i.qty})),reason:''};
   try{localStorage.setItem(key,JSON.stringify(attempt));}catch{setError('Không lưu được mã tách/gộp bill. Chưa gửi yêu cầu.');return;}setPending(attempt);
  }
  lock.current=true;setBusy(true);setError('');setMessage('');
  try{
   const rpc=attempt.lines?'move_bill_quantities':'move_bill_items';
   const r=await supabase.rpc(rpc,{p_session_id:attempt.sessionId,p_request_id:attempt.requestId,p_from_bill:attempt.from,p_to_bill:attempt.to,...(attempt.lines?{p_lines:attempt.lines}:{p_item_ids:attempt.itemIds}),p_reason:attempt.reason});
   if(r.error){
    if(r.error.code==='P0001'&&r.error.message!=='Mã tách/gộp bill đã được sử dụng.'){
     localStorage.removeItem(key);if(alive.current){setPending(null);setDraft(null);setIds([]);}await onChanged(attempt.tableId);throw new Error(r.error.message);
    }
    throw new Error(['PGRST202','42883'].includes(r.error.code)?'Cần chạy migration cho chức năng tách bill rồi Thử lại cùng mã tách/gộp.':`Chưa xác nhận tách/gộp: ${r.error.message}. Thử lại cùng mã tách/gộp.`);
   }
   await onChanged(attempt.tableId);localStorage.removeItem(key);
   if(alive.current){setPending(null);setDraft(null);setIds([]);setMessage(`Đã chuyển ${attempt.itemIds.length} dòng món từ Bill ${attempt.from} sang Bill ${r.data} của ${attempt.tableName??placeLabel(attempt.tableId)}. Chưa thu tiền.`);}
  }catch(e){if(alive.current)setError(e instanceof Error?e.message:'Chưa xác nhận tách/gộp. Thử lại cùng mã tách/gộp.');}
  finally{lock.current=false;if(alive.current)setBusy(false);}
 }
 return <section className="bill-panel" aria-label="Tách gộp bill">
 {table&&!!unpaid.length&&!pending&&<button disabled={disabled||busy||storageError} onClick={()=>start()}><PosIcon name="split"/><span>Tách/gộp bill {table.name}</span></button>}
 {storageError&&<p role="alert">Không đọc được yêu cầu tách/gộp bill chờ. Không xóa dữ liệu trình duyệt; liên hệ hỗ trợ.</p>}
 {pending&&!busy&&<aside role="status"><strong>Tách/gộp bill chờ xác nhận · {pending.tableName??placeLabel(pending.tableId)} · Bill {pending.from}</strong><p>{pending.itemIds.length} dòng món → {pending.to===0?'Bill mới':`Bill ${pending.to}`}</p><button disabled={busy} onClick={()=>void move()}>{'Thử lại cùng mã tách/gộp'}</button></aside>}
 {draft&&current?.id===draft.sessionId&&!pending&&<form className="bill-move-form" onSubmit={e=>{e.preventDefault();void move();}}><h3>Chọn món chuyển sang bill khác</h3>
 <fieldset disabled={disabled||busy||storageError}><label htmlFor="bill-source">Bill nguồn</label><select id="bill-source" value={draft.from} onChange={e=>start(Number(e.target.value))}>{!bills.includes(draft.from)&&<option value={draft.from}>Bill {draft.from} đã thay đổi — chọn bill khác</option>}{bills.map(b=><option key={b} value={b}>Bill {b} · {billQty(b)} món · {money(billTotal(b))}</option>)}</select>
 <p className="bill-source-summary">Bill {draft.from} · {draft.items.reduce((sum,i)=>sum+i.qty,0)} món · <strong>{money(sourceTotal)}</strong></p>
 <div className="bill-select-actions"><button type="button" onClick={()=>{setAmounts({});setIds(draft.items.map(i=>i.id));}}>Chọn tất cả dòng</button><button type="button" onClick={()=>setIds([])}>Bỏ chọn dòng</button></div>
 {!draft.items.length&&<p role="status">Bill này không còn món chưa thanh toán. Chọn bill nguồn khác.</p>}
 {draft.items.map(i=><div key={i.id}><label className="checkbox-label"><input type="checkbox" checked={ids.includes(i.id)} onChange={e=>setIds(v=>e.target.checked?[...v,i.id]:v.filter(id=>id!==i.id))}/><span>{i.qty} × {i.name} — {money(i.price*i.qty)}<ComboBadge count={comboQty(i)} qty={i.qty}/>{editable(i.note??"")&&<small> · {editable(i.note??"")}</small>}</span></label>
 {ids.includes(i.id)&&i.qty>1&&<label>Số lượng chuyển · {i.name}
 <select value={quantity(i)} onChange={e=>setAmounts(prev=>({...prev,[i.id]:Number(e.target.value)}))}>
 {Array.from({length:i.qty},(_,n)=><option key={n+1} value={n+1}>{n+1} / {i.qty}</option>)}
 </select></label>}</div>)}
 <p className="bill-selected-summary">Đã chọn {ids.length} dòng · {selectedItems.reduce((sum,i)=>sum+quantity(i),0)} món · <strong>{money(net(moved))}</strong></p>
 <label htmlFor="bill-target">Chuyển sang</label><select id="bill-target" value={to} onChange={e=>setTo(e.target.value)}><option value="0">Bill mới</option>{targets.map(b=><option key={b} value={b}>Bill {b} · {billQty(b)} món · {money(billTotal(b))}</option>)}</select>
 {mixedSplit?<p role="alert">Dòng có cả món lẻ và combo. Chuyển cả dòng để giữ đúng giảm giá.</p>:(combo(left).unpaired+combo(destination).unpaired)>0?<p>Chuyển cả tô và nước cùng bill để giữ giá combo.</p>:null}
 <div className="bill-move-preview" aria-label="Dự kiến sau tách gộp"><p>Bill {draft.from} còn lại <strong>{money(net(left))}</strong></p><p>{to==='0'?'Bill mới':`Bill ${to}`} sau chuyển <strong>{money(net(destination))}</strong></p></div>
 <button type="submit" className="primary" disabled={mixedSplit||!bills.includes(draft.from)||!ids.length||ids.length>500||(to!=='0'&&!targets.includes(Number(to)))}>Xác nhận tách/gộp bill</button></fieldset><button type="button" disabled={busy} onClick={()=>setDraft(null)}>Đóng tách/gộp bill</button></form>}
 {error&&<p role="alert">{error}</p>}{message&&<Toast message={message}/>}
 </section>;
}
