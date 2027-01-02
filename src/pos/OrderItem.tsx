import ComboBadge, {comboQty} from '../ComboBadge';
import {editable,keepCombo} from '../combo';
import QuickNotes from './QuickNotes';
import POSIcon from './POSIcon';
import QuantityControl from './QuantityControl';
import type { DraftLine } from './types';
import { formatMoney } from './types';
export default function OrderItem({ line, onTakeaway, disabled, onChange, onNote, onRemove }: {
    line: DraftLine & {takeaway:boolean};
    onTakeaway: () => void;
    disabled: boolean;
    onChange: (delta: number) => void;
    onNote: (note: string) => void;
    onRemove: () => void;
}) {
    const {product,qty,takeaway}=line;
    const note=editable(line.note);
    const changeNote=(value:string)=>onNote(keepCombo(line.note,value));
    return <article className="pos-draft-row">
      <span className="pos-order-art"><POSIcon name={product.category==='do_uong'?'cup':'plate'}/></span>
      <div className="pos-order-item-body">
        <div className="pos-order-item-heading"><h2>{product.name}</h2></div>
        <ComboBadge count={comboQty(line)} qty={line.qty}/>
        <div className="pos-order-item-bottom">
          <strong>{formatMoney(product.price*qty)}</strong>
          <QuantityControl name={product.name} qty={qty} disabled={disabled} increaseDisabled={product.is_out} onIncrease={()=>onChange(1)} onDecrease={()=>onChange(-1)}/>
        </div>
        <div className="pos-saved-actions">
          <button type="button" className={'item-takeaway-button'+(takeaway?' is-selected':'')} disabled={disabled}
            aria-pressed={takeaway} aria-label={'Mang về '+product.name+' chưa gửi'} onClick={onTakeaway}>
            <POSIcon name="bag"/>Mang về{takeaway&&<POSIcon name="check"/>}
          </button>
          <button type="button" className="pos-text-danger" disabled={disabled} onClick={onRemove}>Xóa món</button>
        </div>
        <label className="pos-line-note">Ghi chú món
          <textarea rows={2} maxLength={500} disabled={disabled} placeholder={product.category==='do_uong'?'Ít đá, ít đường…':'Ít bún, không hành…'}
            value={note} onChange={e=>changeNote(e.target.value)}/>
        </label>
        <details className="draft-presets"><summary>Ghi chú nhanh</summary><QuickNotes category={product.category} note={note} disabled={disabled} onChange={changeNote}/></details>
      </div>
    </article>;
}
