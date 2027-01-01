import {combo} from './combo';
export type OrderLine = {drink_done_qty?:number;cancelled_before_kitchen?:boolean;is_takeaway?:boolean|null;takeaway_version?:number;note_version?:number;note_edited_at?:string|null;id:string; menu_item_id?:string|null; name:string; price:number; qty:number; category:string; note:string; paid:boolean; bill_no:number; cancelled_at?:string|null; cancel_reason?:string|null; kitchen_position?:number};
export type Order = {ordered_by_name?:string|null;is_draft?:boolean;bill_transfer_origin?:string|null;service_label?:string;table_path?:number[];id:string; request_id:string; session_id:string; status:'cooking'|'done'; kitchen_relevant:boolean; created_at:string; done_at?:string|null; order_items:OrderLine[]};
export type TableSession = {opened_at?:string|null;canonical_table_id?:number;member_table_ids?:number[];id:string; table_id:number; table_path?:number[]; orders:Order[]};
export function savedTotal(sessions:TableSession[], tableId:number){
 return sessions.filter(s=>s.table_id===tableId).reduce((sum,s)=>sum-combo(s.orders.flatMap(o=>o.order_items)).discount+s.orders.reduce((n,o)=>n+o.order_items.filter(i=>!i.paid&&!i.cancelled_at).reduce((v,i)=>v+i.price*i.qty,0),0),0);
}
export function drinkWasServed(item:OrderLine){
 return item.category==='do_uong'&&(item.drink_done_qty??0)>0;
}
export function hasUnsentLines(order:Order,autoSaveItems?:ReadonlySet<string>){
 return !!order.is_draft&&order.order_items.some(item=>!item.paid&&!item.cancelled_at&&
  !(item.category==='do_uong'&&item.menu_item_id&&autoSaveItems?.has(item.menu_item_id)));
}
export function tableStatus(sessions:TableSession[],tableId:number,autoSaveItems?:ReadonlySet<string>){
 const orders=sessions.filter(s=>s.table_id===tableId).flatMap(s=>s.orders).filter(o=>o.order_items.some(i=>!i.cancelled_at));
 return orders.some(order=>hasUnsentLines(order,autoSaveItems))?'Chưa thông báo':!orders.length?(tableId<0?'Chưa gọi món':'Trống'):orders.some(o=>o.kitchen_relevant&&o.status==='cooking')?'Bếp đang làm':'Đã ra món';
}
export function kitchenLines(order:Order){
 // Stable sorting keeps the existing order within each group and leaves stored lines unchanged.
 return order.order_items.filter(i=>i.category!=='do_uong'&&!(i.cancelled_at&&i.cancelled_before_kitchen))
  .sort((a,b)=>Number(b.category==='bun')-Number(a.category==='bun')||(a.kitchen_position!==undefined&&b.kitchen_position!==undefined?a.kitchen_position-b.kitchen_position:0));
}
export function fifo<T extends Order>(orders:T[]){return [...orders].sort((a,b)=>a.created_at.localeCompare(b.created_at)||a.id.localeCompare(b.id));}

export const placeLabel=(id:number)=>id<0?`Mang về #${-id}`:`Bàn ${id}`;

// Completed tickets are ordered by completion, independent of their send time.
export function latestCompleted<T extends Order>(orders:T[]){return [...orders].sort((a,b)=>(b.done_at??b.created_at).localeCompare(a.done_at??a.created_at)||b.id.localeCompare(a.id));}

// Keep every projection (including linked tables) and preserve source order.
export function indexTableSessions(sessions:TableSession[]){
 const byTable=new Map<number,TableSession[]>();
 for(const session of sessions){
  const bucket=byTable.get(session.table_id);
  if(bucket)bucket.push(session);
  else byTable.set(session.table_id,[session]);
 }
 return byTable;
}
