import type {Order} from './order-model';
import useVisibleClock from './useVisibleClock';
import './table-progress.css';

import {waitMinutes} from './wait-limits';
function WaitFlag({deadline}:{deadline:number}){
 const late=useVisibleClock(now=>Number(now>=deadline));
 return late?<span className="wait-flag">Chờ lâu</span>:null;
}
function Station({label,pending}:{label:string;pending:boolean}){
 return <span className={pending?'preparing':'served'} aria-label={label+(pending?' đang làm':' đã xong')}>
  <span aria-hidden="true">{pending?'●':'✓'}</span> {label}
 </span>;
}
export function TableProgress({orders,other,drinkCount}:{orders:Order[];other:ReadonlySet<string>;drinkCount?:number}){
 let food=false,water=false,kitchenPending=false,waterPending=false,deadline=Infinity;
 for(const order of orders){
  if(order.is_draft)continue;
  for(const item of order.order_items){
   if(item.paid||item.cancelled_at)continue;
   let pending=false;
   if(item.category==='do_uong'){
    if(item.menu_item_id&&other.has(item.menu_item_id))continue;
    water=true;
    pending=drinkCount!==0&&(item.drink_done_qty??0)<item.qty;
    waterPending ||= pending;
   }else{
    food=true;
    pending=order.kitchen_relevant&&order.status==='cooking';
    kitchenPending ||= pending;
   }
   if(pending){
    const created=Date.parse(order.created_at);
    const minutes=item.category==='do_uong'?waitMinutes.drinks:waitMinutes.kitchen;
    if(Number.isFinite(created))deadline=Math.min(deadline,created+minutes*60_000);
   }
  }
 }
 if(!food&&!water)return null;
 return <>
  <span className="station-row">
   {food&&<Station label="Bếp" pending={kitchenPending}/>}
   {water&&<Station label="Nước" pending={waterPending}/>}
  </span>
  {Number.isFinite(deadline)&&<WaitFlag deadline={deadline}/>}
 </>;
}
