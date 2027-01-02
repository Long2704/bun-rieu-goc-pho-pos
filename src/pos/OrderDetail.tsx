import ComboBadge, {comboQty} from '../ComboBadge';
import {editable} from '../combo';
import {combo} from '../combo';
import {TakeawayBadge} from '../ItemTakeaway';
import type {Order} from '../order-model';
import type {DraftLine,Product} from './types';
import {formatMoney} from './types';
import POSIcon from './POSIcon';
import OrderItem from './OrderItem';
import SavedSelectionItem from './SavedSelectionItem';
import SavedOrderItem from './SavedOrderItem';
import {groupSavedOrders} from './saved-order-groups';
export default function OrderDetail({preventSavedReduction=false,restrictServedCancellation=false,separateSelections=false,lines,orders,products,disabled,awaiting,canCancel,onChange,onQuickChange,onTakeaway,onNote,onRemove,onBusy,onSavedChanged,onPayBill,onTransferBill,paymentReady=false}:{
 preventSavedReduction?:boolean;restrictServedCancellation?:boolean;separateSelections?:boolean;onTakeaway:(id:string,value:boolean)=>void;lines:(DraftLine & {takeaway:boolean})[];orders:Order[];products:Product[];disabled:boolean;awaiting:boolean;canCancel:boolean;
 onChange:(id:string,delta:number)=>void;onQuickChange:(id:string,delta:number)=>void;onNote:(id:string,note:string)=>void;
 onTransferBill?:(billNo:number)=>void;onPayBill?:(billNo:number)=>void;paymentReady?:boolean;
 onRemove:(id:string)=>void;onBusy:(value:boolean)=>void;onSavedChanged:()=>Promise<void>;
}){
 const {groups,history}=groupSavedOrders(orders,separateSelections),byProduct=new Map(products.map(product=>[product.id,product])),drafts=new Map(lines.map(line=>[line.product.id,line]));
 const billNumbers=[...new Set(groups.map(group=>group.billNo))],draftBillNo=billNumbers[0]??1;
 const draftCount=lines.reduce((sum,line)=>sum+line.qty,0),draftTotal=-combo(lines.map(l=>({...l.product,note:l.note,qty:l.qty}))).discount+lines.reduce((sum,line)=>sum+line.qty*line.product.price,0);
 const separated=billNumbers.length>1||draftBillNo!==1;
 const merged=new Set(groups.filter(group=>!separateSelections&&group.billNo===draftBillNo).map(group=>group.productId).filter((id):id is string=>!!id));
 const draftCarrier=new Map<string,string>();for(const group of groups)if(group.productId&&group.billNo===draftBillNo&&!draftCarrier.has(group.productId))draftCarrier.set(group.productId,group.key);
 const remaining=lines.filter(line=>!merged.has(line.product.id));
 return <div className="pos-order-lines">
  {groups.length>0&&<><h2 className="pos-lines-label">Món đã gọi</h2>{billNumbers.map(billNo=><section key={billNo} className={separated?'pos-bill-group':'pos-bill-single'} data-bill-no={billNo} aria-label={`Bill ${billNo}`}>{separated&&<header className="pos-bill-heading"><div><h2>Bill {billNo}</h2><span>{groups.filter(g=>g.billNo===billNo).reduce((sum,g)=>sum+g.qty,0)+(billNo===draftBillNo?draftCount:0)} món · Chưa thanh toán</span></div><strong>{formatMoney(-combo(orders.flatMap(o=>o.order_items).filter(i=>(i.bill_no??1)===billNo)).discount+groups.filter(g=>g.billNo===billNo).reduce((sum,g)=>sum+g.amount,0)+(billNo===draftBillNo?draftTotal:0))}</strong>{onPayBill&&<button type="button" disabled={disabled||!paymentReady} onClick={()=>onPayBill(billNo)}>Thanh toán Bill {billNo}</button>}{onTransferBill&&<button type="button" disabled={disabled||!paymentReady} onClick={()=>onTransferBill(billNo)}>Chuyển Bill {billNo} sang bàn khác</button>}</header>}{groups.filter(group=>group.billNo===billNo).map(group=>group.pending?<SavedSelectionItem preventReduction={preventSavedReduction} key={group.key} autoSaved={group.category==='do_uong'&&!!(group.productId&&byProduct.get(group.productId)?.autoSave)} group={group} canCancel={canCancel} disabled={disabled} onBusy={onBusy} onChanged={onSavedChanged}/>:<SavedOrderItem restrictServedCancellation={restrictServedCancellation} key={`saved:${group.key}`} group={group} product={group.productId?byProduct.get(group.productId):undefined} draftBillNo={draftBillNo} draft={!separateSelections&&group.productId&&group.key===draftCarrier.get(group.productId)?drafts.get(group.productId):undefined} disabled={disabled} awaiting={awaiting} canCancel={canCancel} onChange={delta=>{if(group.productId)onQuickChange(group.productId,delta);}} onNote={note=>{if(group.productId)onNote(group.productId,note);}} onBusy={onBusy} onSavedChanged={onSavedChanged}/>)}</section>)}</>}
  {remaining.length>0&&<><h2 className="pos-lines-label">Chưa gửi{separated?` · Bill ${draftBillNo}`:''} · {remaining.reduce((sum,line)=>sum+line.qty,0)} món</h2>{remaining.map(line=><OrderItem onTakeaway={()=>onTakeaway(line.product.id,!line.takeaway)} key={`draft:${line.product.id}`} line={line} disabled={disabled} onChange={delta=>onChange(line.product.id,delta)} onNote={note=>onNote(line.product.id,note)} onRemove={()=>onRemove(line.product.id)}/>)}</>}
  {history.filter(({line})=>!line.cancelled_at).map(({line})=><article key={`history:${line.id}`} className={`pos-saved-line${line.cancelled_at?' is-cancelled':''}`}><span className="pos-order-art"><POSIcon name={line.category==='do_uong'?'cup':'plate'}/></span><div className="pos-order-item-body"><div className="pos-order-item-heading"><h3>{line.name} <TakeawayBadge takeaway={line.is_takeaway}/></h3><small>Đã thanh toán · Bill {line.bill_no??1}</small></div><div className="pos-order-item-bottom"><strong>{formatMoney(line.price*line.qty)}</strong><span className="pos-saved-qty">{line.qty} × {formatMoney(line.price)}</span></div><ComboBadge count={comboQty(line)} qty={line.qty}/>{editable(line.note)&&<p className="pos-saved-note">{editable(line.note)}</p>}</div></article>)}
  {!orders.length&&!lines.length&&<div className="pos-empty"><h2>Chưa có món</h2><p>Bấm dấu + để chọn món.</p></div>}
 </div>;
}
