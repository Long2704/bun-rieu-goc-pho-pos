import {formatMoney} from './types';
import {combo,editable,keepCombo} from '../combo';
import {choices,ComboPicker,Suggest} from './ComboPicker';
import useScrollMemory from '../useScrollMemory';
import PosIcon from '../PosIcon';
import useCartMotion from './useCartMotion';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Order } from '../order-model';
import ConfirmDialog from '../ConfirmDialog';
import POSIcon from './POSIcon';
import POSHeader from './POSHeader';
import CategoryTabs from './CategoryTabs';
import SearchBar from './SearchBar';
import ProductList from './ProductList';
import OrderDetail from './OrderDetail';
import CustomerInfoChips from './CustomerInfoChips';
import FloatingAddButton from './FloatingAddButton';
import OrderBottomBar from './OrderBottomBar';
import { categories as defaultCategories, draftAmount, searchProducts } from './types';
import type { Product, TableContext } from './types';
type Props = {
    restrictServedCancellation?:boolean;
    saveSelections?:boolean;
    selectionPending?:boolean;
    onSaveSelection?:(note:string,mode?:'menu'|'order')=>void;
    linkedTableNames?:string[];
    groups?: {id:string;name:string}[];
    userId: string;
    takeaway: Record<string,boolean>;
    onTakeaway:(id:string,value:boolean)=>void;
    table: {
        service_type?:string;
        id: number;
        name: string;
    };
    sessionId: string | null;
    mode: 'menu' | 'order';
    onMode: (mode: 'menu' | 'order') => void;
    products: Product[];
    qty: Record<string, number>;
    notes: Record<string, string>;
    orders: Order[];
    orderNeedsNotice: (order:Order) => boolean;
    savedTotal: number;
    disabled: boolean;
    sendDisabled: boolean;
    sending: boolean;
    retry: boolean;
    requestId?: string;
    pendingPaymentAmount?: number | null;
    canCancel: boolean;
    preventSavedReduction?: boolean;
    paymentReady: boolean;
    canPay: boolean;
    paymentPending: boolean;
    tableActionsVisible: boolean;
    feedback: ReactNode;
    onClose: (note:string) => void;
    onChange: (id: string, delta: number) => void;
    onNote: (id: string, note: string) => void;
    onClear: () => void;
    onSend: (note: string) => void;
    onPay: () => void;
    onPayBill: (billNo:number) => void;
    onTransferBill?: (billNo:number)=>void;
    onBusy: (value: boolean) => void;
    onSavedChanged: () => Promise<void>;
};
const emptyContext: TableContext = { guests: 1, customer: '', note: '' };
export default function ServiceWorkspace(p: Props) {
    const cartTarget=useRef<HTMLButtonElement>(null);
    const {fly,clear:clearMotion}=useCartMotion(cartTarget,`${p.table.id}:${p.mode}`);
    const categories=p.groups?[{id:'all',name:'Tất cả'},...p.groups]:defaultCategories.slice();
    const options=useMemo(()=>choices(p),[p.products,p.qty,p.notes]);
    if(options.bowls.length&&options.drinks.length)categories.splice(1,0,{id:'combo-69',name:'Combo 69K'});
    const [category, setCategory] = useState('all'), [query, setQuery] = useState(''), [search, setSearch] = useState(false), [removing, setRemoving] = useState<string | null>(null), [clearing, setClearing] = useState(false), [more, setMore] = useState(false);
    useScrollMemory('.pos-menu-pane',p.mode==='menu',category,query);
    const key = `goc-pho-table-info:${p.userId}:${p.table.id}`;
    const [info, setInfo] = useState<TableContext>(() => { try {
        const saved = JSON.parse(localStorage.getItem(key) || 'null');
        if (saved && (!saved.session_id || saved.session_id === p.sessionId) && saved.value && Number.isInteger(saved.value.guests) && saved.value.guests >= 1 && saved.value.guests <= 30 && typeof saved.value.customer === 'string' && typeof saved.value.note === 'string')
            return saved.value;
    }
    catch { /* Giữ giá trị mặc định. */ } return { ...emptyContext }; });
    const [infoError, setInfoError] = useState('');
    const [exiting,setExiting]=useState(false);
    const previousSession = useRef(p.sessionId);
    useEffect(() => { if (previousSession.current && !p.sessionId && !Object.values(p.qty).some(n => n > 0))
        setInfo({ ...emptyContext }); previousSession.current = p.sessionId; }, [p.sessionId]);
    useEffect(() => { try {
        localStorage.setItem(key, JSON.stringify({ session_id: p.sessionId, value: info }));
        setInfoError('');
    }
    catch {
        setInfoError('Chưa lưu được thông tin bàn trên thiết bị.');
    } }, [key, info, p.sessionId]);
    const tableTakeaway=p.table.service_type==='takeaway'||/^mang\s+v[eề](?:\s|$)/i.test(p.table.name);
    const lines = p.products.filter(product => (p.qty[product.id] ?? 0) > 0).map(product => ({ product, takeaway:p.takeaway[product.id]??tableTakeaway, qty: p.qty[product.id], note: p.notes[product.id] ?? '' }));
    const needsNotice=p.orders.some(p.orderNeedsNotice)||lines.some(line=>!line.product.autoSave);
    const count = Object.values(p.qty).reduce((sum, n) => sum + n, 0), draftTotal = draftAmount(lines);
    const knownRequest = !!p.requestId && p.orders.some(order => order.request_id === p.requestId);
    const savedCount = p.orders.flatMap(order => order.order_items).filter(line => !line.cancelled_at && !line.paid).reduce((sum, line) => sum + line.qty, 0);
    const displayCount = savedCount + (knownRequest ? 0 : count);
    useEffect(()=>{if(!displayCount)clearMotion();},[displayCount,clearMotion]);
    const draftCombo=combo(lines.map(l=>({...l.product,qty:l.qty,note:l.note})));
    const sentCombo=combo(p.orders.flatMap(o=>o.order_items));
    const comboCount=sentCombo.pairs+(knownRequest?0:draftCombo.pairs);
    const total = p.pendingPaymentAmount ?? (p.savedTotal + (knownRequest ? 0 : draftTotal-draftCombo.discount));
    useEffect(()=>{if(!categories.some(g=>g.id===category))setCategory('all');},[p.groups,p.products,category]);
    const visible = useMemo(()=>searchProducts(p.products, category, query),[p.products,category,query]);
    const removeName = p.products.find(product => product.id === removing)?.name ?? '';
    const qtyRef=useRef(p.qty);qtyRef.current=p.qty;
    const change=useCallback((id: string, delta: number) => { if (p.disabled)
        return; if(delta<0)clearMotion(); if (delta < 0 && qtyRef.current[id] === 1) {
        setRemoving(id);
        return;
    } p.onChange(id, delta); },[p.disabled,p.onChange,clearMotion]);
    function toOrder() { if(p.disabled)return;setMore(false);if(p.saveSelections&&count>0){p.onMode('order');p.onSaveSelection?.(info.note);return;}p.onMode('order'); }
    function addMore(){if(p.disabled)return;setCategory('all');setQuery('');if(p.saveSelections&&count>0){p.onSaveSelection?.(info.note,'menu');return;}p.onMode('menu');}
    function closeOrder(){
        if(p.disabled||p.retry)return;
        if(needsNotice&&!knownRequest){setMore(false);setExiting(true);}
        else p.onClose(info.note);
    }
    return <div style={{viewTransitionName:'pos-table-panel'}} className={`pos-order-workspace pos-mode-${p.mode}`}>
  <POSHeader title={p.table.name.toLocaleUpperCase('vi-VN')} subtitle={p.linkedTableNames?.length?<><PosIcon name="link"/><span title={`Gộp với ${p.linkedTableNames.join(', ')}`}>Gộp với {p.linkedTableNames.join(', ')}</span></>:undefined} back={p.mode === 'order'} onBack={() => p.mode === 'menu' && (count ? needsNotice : p.orders.length > 0) ? toOrder() : closeOrder()} actions={p.mode === 'menu' ? <><button className="pos-icon-button" aria-label="Tìm kiếm món" aria-expanded={search} onClick={() => setSearch(v => !v)}><POSIcon name="search"/></button><button className="pos-icon-button" aria-label="Xem đơn hàng" onClick={toOrder}><POSIcon name="receipt"/></button>{p.tableActionsVisible && <span className="pos-header-external-actions"/>}</> : p.tableActionsVisible ? <span className="pos-header-external-actions"/> : <button className="pos-icon-button" aria-label="Thao tác đơn" aria-expanded={more} onClick={() => setMore(v => !v)}><POSIcon name="more"/></button>}/>
  <div className="pos-workspace-feedback">{p.selectionPending&&!p.sending&&<p role="status">Chưa xác nhận lưu đơn.</p>}{p.feedback}{infoError && <p role="alert">{infoError}</p>}</div>
  {more && <div className="pos-draft-menu"><button disabled={!count || p.disabled} onClick={() => { setMore(false); setClearing(true); }}>Xóa món chưa gửi</button></div>}
  {p.mode === 'menu' ? <><div className="pos-menu-controls">{search && <SearchBar value={query} onChange={setQuery}/>}<CategoryTabs categories={categories} value={category} onChange={setCategory}/><Suggest p={p}/></div><div className="pos-pane pos-menu-pane">{category==='combo-69'?<ComboPicker p={p} done={()=>{setCategory('all');setQuery('');}}/>:<ProductList onAdded={fly} key={category} products={visible} qty={p.qty} notes={Object.fromEntries(Object.entries(p.notes).map(([id,text])=>[id,editable(text)]))} onApply={(id,next,note)=>{if(!p.disabled){if(next<(p.qty[id]??0))clearMotion();p.onChange(id,next-(p.qty[id]??0));p.onNote(id,keepCombo(p.notes[id],note,next));}}} disabled={p.disabled} onChange={change}/>}</div>{(displayCount > 0 || p.orders.length > 0) && <footer className="pos-menu-bottom"><button disabled={!count || p.disabled} onClick={() => setClearing(true)}>Chọn lại</button><button ref={cartTarget} className="primary pos-menu-view-order" aria-busy={p.sending} disabled={p.sending||(!p.retry&&p.disabled)} onClick={()=>p.retry?p.onSend(''):toOrder()}>{p.retry&&!p.sending?'Thử lưu lại':'Xem đơn'}{displayCount>0&&<> <span className="pos-order-count">{displayCount}</span></>}</button></footer>}</> : <><CustomerInfoChips disabled={p.disabled||p.retry} value={info} takeaway={tableTakeaway} onSave={setInfo}/><div className="pos-pane pos-order-pane"><Suggest p={p}/>{comboCount>0&&<div className="gp-summary"><div><strong>Combo Truyền thống</strong><small>{comboCount} phần × 69.000đ</small></div><div><strong>{formatMoney(comboCount*69000)}</strong><small>Giảm {formatMoney(comboCount*4000)}</small></div></div>}<OrderDetail onTakeaway={p.onTakeaway} preventSavedReduction={p.preventSavedReduction} restrictServedCancellation={p.restrictServedCancellation} separateSelections={p.saveSelections} onTransferBill={p.onTransferBill} onPayBill={p.canPay?p.onPayBill:undefined} paymentReady={p.paymentReady} lines={knownRequest ? [] : lines} orders={p.orders} products={p.products} onQuickChange={p.onChange} disabled={p.disabled} awaiting={p.sending||p.retry} canCancel={p.canCancel} onChange={change} onNote={p.onNote} onRemove={setRemoving} onBusy={p.onBusy} onSavedChanged={p.onSavedChanged}/></div><FloatingAddButton disabled={p.disabled||p.retry} onClick={addMore}/><OrderBottomBar total={total} count={displayCount}>{needsNotice || p.retry ? <><button disabled={p.disabled || !count} onClick={() => setClearing(true)}>Chọn lại</button><button className="primary" aria-busy={p.sending} disabled={p.sendDisabled} onClick={() => p.retry||needsNotice?p.onSend(info.note):p.onClose(info.note)}>{!p.sending&&p.retry?(p.selectionPending?'Thử lưu lại':'Thử thông báo lại'):needsNotice?'Thông báo':'Lưu món'}</button></> : p.canPay ? <button className="primary" disabled={!p.paymentReady} onClick={p.onPay}>{p.paymentPending ? 'Kiểm tra thanh toán' : 'Thanh toán'}</button> : <button className="primary" onClick={addMore}>Thêm món</button>}</OrderBottomBar></>}
  <ConfirmDialog className="pos-exit-order-dialog" open={exiting} title="Thoát đơn hàng" busy={p.sending} danger={false} confirmLabel="Thông báo" cancelLabel="Không" confirmDisabled={p.sendDisabled} onClose={()=>{setExiting(false);p.onClose(info.note);}} onConfirm={()=>{if(!p.sendDisabled){setExiting(false);p.onSend(info.note);}}}><p>Đơn hàng có món chưa thông báo. Bạn có muốn gửi đến Bếp và Nước trước khi thoát?</p></ConfirmDialog>
  <ConfirmDialog open={!!removing} title="Xóa món khỏi đơn?" busy={false} confirmLabel="Xóa món" onClose={() => setRemoving(null)} onConfirm={() => { if (removing && !p.disabled)
        p.onChange(removing, -(p.qty[removing] ?? 0)); setRemoving(null); }}><p>Xóa <strong>{removeName}</strong> khỏi các món chưa gửi?</p></ConfirmDialog>
  <ConfirmDialog open={clearing} title="Chọn lại món?" busy={false} confirmLabel="Xóa món chưa gửi" onClose={() => setClearing(false)} onConfirm={() => { if (!p.disabled)
        p.onClear(); setClearing(false); }}><p>Các món đã gửi bếp vẫn được giữ nguyên.</p></ConfirmDialog>
 </div>;
}
