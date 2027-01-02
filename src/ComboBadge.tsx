import {tagged} from './combo';
import './combo-badge.css';

export function comboQty(item:{note?:string|null;qty:number}) {
 return Math.min(item.qty,tagged(item.note??''));
}

export default function ComboBadge({count,qty}:{count:number;qty:number}) {
 if(!count)return null;
 return <span className="combo-line-badge">Combo 69K × {count}{qty>count&&<span>Gọi lẻ × {qty-count}</span>}</span>;
}
