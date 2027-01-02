import NavigationIcon from './NavigationIcon';
import ComboBadge,{comboQty} from './ComboBadge';
import {editable} from './combo';
import {combo,tagged,mark} from './combo';
import {TicketClock,TicketTitle} from './QueueOverview';
import QuickNoteSettings,{PresetContext,defaults,type Presets} from './pos/QuickNoteSettings';
import useScrollMemory from './useScrollMemory';
import LoadingIndicator from './LoadingIndicator';
import {isGroupCatalog} from './menu-groups';
import {createManualSync} from './manual-sync';
import {liveEnvelope,validateLiveSnapshot,missingLiveRpc} from './pos-live-snapshot';
import type {PosLiveSnapshot} from './pos-live-snapshot';
import {createImageTicketStore} from './kitchen-images/ticket-store';
import {imageTicketFields} from './kitchen-images/types';
import type {ImageTicket} from './kitchen-images/types';
import {mergeSavedSelection} from './save-selection';
import {KitchenPushControl,KitchenPushLifecycle} from './push/KitchenPush';
import {detachKitchenPush} from './push/kitchen-push';
import KitchenOrderLines from './KitchenOrderLines';
import {hasUnsentLines} from './order-model';
import DrinksPanel from './DrinksPanel';
import {readDrinkCounts,totalDrinkCounts} from './drink-counts';
import POSIcon from './pos/POSIcon';
import TableOpenedTime from './TableOpenedTime';
import TableAnnouncement from './TableAnnouncement';
import './table-opened-time.css';
import {kitchenFulfillmentTitle} from './item-fulfillment';
import {catalogDue,liveReadDue,LIVE_SYNC_MS} from './sync-policy';
import {mergeRealtimeDelta} from './realtime-delta';
import type {LiveSnapshot} from './realtime-delta';
import {readWaitMs,emptyRealtimeStatus,startRealtimeSync,isSessionId} from './realtime-sync';
import type {SyncKind} from './realtime-sync';
import TableLinkPanel from './TableLinkPanel';
import {projectLinkedSessions,uniqueSessions} from './linked-tables';
import BillTransferPanel from './BillTransferPanel';
import type {BillTransferHandle} from './BillTransferPanel';
import {tableMotion} from './pos/table-motion';
import Toast from './Toast';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import DeferredPanel from './DeferredPanel';
import type {Session} from '@supabase/supabase-js';
import {supabase} from './supabase';
import PasswordRecovery,{recoveryCallback,recoveryUser,rememberRecovery} from './PasswordRecovery';
import {indexTableSessions,latestCompleted,fifo, savedTotal, tableStatus, placeLabel} from './order-model';
import type {Order, TableSession} from './order-model';
import './style.css';
import './pos/pos.css';
import './ui-motion.css';
import './warm-orange-theme.css';
import './restaurant-reference-v2.css';
import './mobile-layout-hotfix.css';
import './saigon-art-theme.css';
import './saigon-exact-image.css';
import './reference-layout.css';
import './kitchen-compact.css';
import PWAControls, {OfflineNotice,useOnline} from './pwa/PWAControls';
import PaymentModal from './pos/PaymentModal';
import type {PaymentHandle} from './pos/PaymentModal';
import ServiceWorkspace from './pos/ServiceWorkspace';
const CashierReport=React.lazy(()=>import('./CashierReport'));
const RevenuePanel=React.lazy(()=>import('./RevenuePanel'));
import TransferPanel from './TransferPanel';
import TableManagement from './TableManagement';
import MenuPanel from './MenuPanel';
import BillPanel from './BillPanel';
import KitchenTools from './KitchenTools';
import KitchenImageArea from './kitchen-images/KitchenImageArea';
import {syncDataEpoch} from './data-epoch';
const InvoiceHistory=React.lazy(()=>import('./InvoiceHistory'));
const AdminPasswordChange=React.lazy(()=>import('./AdminPasswordChange'));
const EmployeeManagement=React.lazy(()=>import('./EmployeeManagement'));
const InitialPasswordSetup=React.lazy(()=>import('./InitialPasswordSetup'));
import PosIcon from './PosIcon';
import CancelTablePanel from './CancelTablePanel';
import TableActions from './TableActions';
import SwipeOrderCard from './SwipeOrderCard';
const AuditPanel=React.lazy(()=>import('./AuditPanel'));
const roles:Record<string,string>={admin:'Admin',admin_phu:'Admin phụ',chu:'Admin',phuc_vu:'Phục vụ',bep:'Bếp',thu_ngan:'Cashier - Thu ngân'};
import {formatMoney as money} from './format';
import './cream-pos-theme.css';
import './viewport';
import useMenuGroups from './useMenuGroups';
import './menu-groups.css';
import './station-navigation.css';
import {TableProgress} from './TableProgress';
type View='employees'|'tables'|'service'|'kitchen'|'drinks'|'menu'|'revenue'|'audit'|'invoices';
type Item={id:string;name:string;price:number;category:string;is_out:boolean};
type DiningTable={id:number;name:string;service_type?:string};
type Profile={quick_notes?:Presets;table_announcement?:unknown;dashboard_aggregates?:boolean;catalog_versions?:boolean;live_snapshot?:boolean;saved_menu_selections?:boolean;linked_tables?:boolean;actual_role?:string;name:string;role:string;is_active:boolean;permissions:string[];must_change_password?:boolean;session_invalid?:boolean;data_epoch?:number};
const permitted=(profile:Profile|null,permission:string)=>!!profile?.is_active&&profile.permissions.includes(permission);
function checkedAccess(data:unknown):Profile{
 const p=data as Partial<Profile>|null;
 if(!p||typeof p.name!=='string'||typeof p.role!=='string'||!roles[p.role]||!Array.isArray(p.permissions)||p.permissions.some(v=>typeof v!=='string'))throw new Error('Tài khoản chưa được cấp vai trò hợp lệ.');
 for(const flag of ['dashboard_aggregates','catalog_versions'] as const)if(p[flag]!==undefined&&typeof p[flag]!=='boolean')throw new Error('Không xác nhận được phiên bản ứng dụng.');
 if(p.linked_tables!==undefined&&typeof p.linked_tables!=='boolean')throw new Error('Không xác nhận được chức năng gộp bàn.');
 if(p.must_change_password!==undefined&&typeof p.must_change_password!=='boolean')throw new Error('Không xác nhận được trạng thái tài khoản.');
 if(p.session_invalid===true)throw new Error('Phiên đăng nhập đã hết hiệu lực. Vui lòng đăng xuất và đăng nhập lại.');
 if(p.is_active!==true)throw new Error('Tài khoản đã bị khóa. Liên hệ Bún Riêu Góc Phố để được hỗ trợ.');
 const actualRole=p.actual_role??p.role;
 if(typeof actualRole!=='string'||!roles[actualRole])throw new Error('Vai trò tài khoản chưa hợp lệ.');
 return {...p,role:actualRole==='chu'?'admin':actualRole} as Profile;
}
type Pending={autoOther?:boolean;notifyService?:boolean;selectionMode?:'menu'|'order';selection?:boolean;notifyOrders?:string[];expectedSession?:string;saveOnly?:boolean;checkout?:boolean;requestId:string;tableId:number;items:{menu_item_id:string;qty:number;note:string;is_takeaway?:boolean;expected_price?:number;expected_session_id?:string|null}[]};
type KitchenOrder=Order&{table_sessions:{table_id:number;closed_at:string|null;table_path?:number[]}};
const orderFields='*,order_items(*)';
const storageKey=(user:string)=>`goc-pho-pending-v1:${user}`;
function App(){
 const online=useOnline();
 const [recovering,setRecovering]=useState(()=>recoveryCallback||!!recoveryUser());
 const [session,setSession]=useState<Session|null>(null),[loading,setLoading]=useState(true);
 const [profile,setProfile]=useState<Profile|null>(null),[menu,setMenu]=useState<Item[]>([]),[tables,setTables]=useState<DiningTable[]>([]);
 const [changingPassword,setChangingPassword]=useState(false);
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false);
 const kitchenCompletionLock=useRef(false);
 const [error,setError]=useState(''),[message,setMessage]=useState(''),[reload,setReload]=useState(0);
 useEffect(()=>{
  if(!message.startsWith('Đã lưu đơn '))return;
  const current=message,timer=setTimeout(()=>setMessage(value=>value===current?'':value),1000);
  return()=>clearTimeout(timer);
 },[message]);
 const wasOnline=useRef(online);
 useEffect(()=>{const reconnected=!wasOnline.current&&online;wasOnline.current=online;if(reconnected&&session&&!profile&&!loading)setReload(n=>n+1);},[online,session,profile,loading]);
 const [view,setView]=useState<View>('service'),[history,setHistory]=useState(false);
 const [drinkRevision,setDrinkRevision]=useState(0);
 const [drinkManualRevision,setDrinkManualRevision]=useState(0);
 const [sharedDrinkBadge,setSharedDrinkBadge]=useState<{userId:string;count:number}>();
 const sharedDrinkCount=sharedDrinkBadge?.userId===session?.user.id?sharedDrinkBadge?.count:undefined;
 const publishDrinkCounts=useCallback((userId:string,snapshot:LiveSnapshot)=>{
  const count=totalDrinkCounts(snapshot.drinkCounts);
  setSharedDrinkBadge(old=>count===undefined?undefined:old?.userId===userId&&old.count===count?old:{userId,count});
 },[]);
 const [drinkCount,setDrinkCount]=useState<{userId:string;count:number}>();
 const updateDrinkCount=useCallback((count:number)=>{
  if(session?.user.id)setDrinkCount({userId:session.user.id,count});
 },[session?.user.id]);
 const canServeDrinks=permitted(profile,'orders.read');
 const [gridSize,setGridSize]=useState(()=>{try{return localStorage.getItem('pos-grid-size')||'auto';}catch{return 'auto';}});
 const [tableSearch,setTableSearch]=useState(''),[tableFilter,setTableFilter]=useState<'all'|'empty'|'busy'>('all');
 const [receiptRequest,setReceiptRequest]=useState<{id:string;key:number}|null>(null);
 const managementNav=useRef<HTMLDetailsElement>(null);
 const [loadedViews,setLoadedViews]=useState<Partial<Record<View,true>>>({});
 function navigate(next:View){
  if(next==='invoices'&&profile?.role==='bep')return;
  if(next==='drinks'&&!canServeDrinks)return;
  const permission:Record<View,string>={service:'orders.read',kitchen:'orders.read',drinks:'orders.read',tables:'tables.manage',menu:'menu.manage',revenue:profile?.role==='thu_ngan'?'reports.operations':'reports.read',audit:'audit.read',invoices:'receipts.read_own',employees:'employees.manage'};
  if(!permitted(profile,permission[next]))return;
  setLoadedViews(current=>current[next]?current:{...current,[next]:true});setView(next);managementNav.current?.removeAttribute('open');
 }
 const [posScreen,setPosScreen]=useState<'menu'|'order'>('menu');
 const paymentController=useRef<PaymentHandle>(null);
 const billTransferController=useRef<BillTransferHandle>(null);
 const [paymentReady,setPaymentReady]=useState(false);
 const [checkoutIntent,setCheckoutIntent]=useState<{user:string;tableId:number;requestId:string}|null>(null);
 const [pendingPaymentAmount,setPendingPaymentAmount]=useState<{total:number;tableId:number}|null>(null);
 const [selected,setSelected]=useState<DiningTable|null>(null);
 const [draftTakeaway,setDraftTakeaway]=useState<Record<number,Record<string,boolean>>>({});
 const [drafts,setDrafts]=useState<Record<number,Record<string,number>>>({}),[notes,setNotes]=useState<Record<number,Record<string,string>>>({});
 const [tablePending,setTablePending]=useState(false);
 const [settling,setSettling]=useState<string|null>(null);
 const [paymentPending,setPaymentPending]=useState(false),[transferPending,setTransferPending]=useState(false),[menuPending,setMenuPending]=useState(false),[billMovePending,setBillPending]=useState(false),[billTablePending,setBillTablePending]=useState(false),[cancelTablePending,setCancelTablePending]=useState(false),[itemCancelBusy,setItemCancelBusy]=useState(false);
 const [linkPending,setLinkPending]=useState(false);
 const billPending=billMovePending||billTablePending||linkPending;
 const [pending,setPending]=useState<Pending|null>(null),[sending,setSending]=useState(false);
 const [sessions,setSessions]=useState<TableSession[]>([]),[cooking,setCooking]=useState<KitchenOrder[]>([]);
 const [syncError,setSyncError]=useState(''),[lastSync,setLastSync]=useState(''),[completing,setCompleting]=useState<string|null>(null);
 const {catalog:groupCatalog,error:groupError,refresh:refreshGroups,accept:acceptGroups,resumeAuto:resumeGroupAuto}=useMenuGroups(profile?.is_active&&!profile.must_change_password?session?.user.id:undefined,lastSync);
 const autoSaveItems=useMemo(()=>{
  const otherGroups=new Set(groupCatalog?.groups.filter(group=>group.category==='do_uong'&&group.name.trim().toLocaleLowerCase('vi-VN')==='khác').map(group=>group.id));
  return new Set(Object.entries(groupCatalog?.assignments??{}).filter(([,groupId])=>otherGroups.has(groupId)).map(([itemId])=>itemId));
 },[groupCatalog]);
 const groupedMenu=useMemo(()=>menu.map(item=>({
  ...item,group_id:groupCatalog?.assignments[item.id],autoSave:item.category==='do_uong'&&autoSaveItems.has(item.id)
 })),[menu,groupCatalog,autoSaveItems]);
 const orderNeedsNotice=(order:Order)=>hasUnsentLines(order,autoSaveItems);
 const refreshDone=useRef<Promise<void>>(Promise.resolve()),lastRefreshOk=useRef(false);
 const sendLock=useRef(false),refreshLock=useRef(false),identity=useRef<string|null>(null);
 useEffect(()=>{const warn=(event:BeforeUnloadEvent)=>{if(Object.values(drafts).some(table=>Object.values(table).some(qty=>qty>0))||pending||sending){event.preventDefault();event.returnValue='';}};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[drafts,pending,sending]);
 const failedRead=useRef({count:0,at:0});
 const catalogSync=useRef({user:'',at:0}),liveSync=useRef(0),liveSnapshot=useRef<LiveSnapshot|null>(null);
 const [realtimeStatus,setRealtimeStatus]=useState(emptyRealtimeStatus),[authGeneration,setAuthGeneration]=useState(0);
 const bundledUnsupported=useRef(false),revisionUnsupported=useRef(false),catalogVersion=useRef<string|null>(null),catalogBundled=useRef(false);
 const [manualSync]=useState(createManualSync);
 const imageScope=profile?.is_active&&!profile.must_change_password&&!recovering&&permitted(profile,'kitchen_images.read')&&session?`${session.user.id}:${authGeneration}:${reload}:${profile.data_epoch??0}:${profile.permissions.join(',')}`:'';
 const imageStore=useMemo(()=>imageScope?createImageTicketStore({load:async limit=>{
  const r=await supabase!.from('kitchen_image_tickets').select(imageTicketFields).eq('status','cooking').order('created_at').order('id').range(0,limit);
  if(r.error)throw r.error;return (r.data??[]) as ImageTicket[];
 }}):null,[imageScope]);
 useEffect(()=>imageStore?.retain(),[imageStore]);
 const realtimeReady=useRef(realtimeStatus);realtimeReady.current=realtimeStatus;
 const menuRef=useRef(menu),tablesRef=useRef(tables),groupsRef=useRef(groupCatalog),draftRef=useRef(drafts);menuRef.current=menu;tablesRef.current=tables;groupsRef.current=groupCatalog;draftRef.current=drafts;
 identity.current=session?.user.id??null;
 useEffect(()=>{
  if(!supabase){setError('Chưa cấu hình kết nối Supabase.');setLoading(false);return;}
  let active=true,changed=false;
  const {data:{subscription}}=supabase.auth.onAuthStateChange((event,s)=>{changed=true;if(active){if(event==='PASSWORD_RECOVERY'&&s){rememberRecovery(s.user.id);setRecovering(true);}else if(event==='SIGNED_OUT'){rememberRecovery(null);setAuthGeneration(n=>n+1);}else if(s&&recoveryUser()&&recoveryUser()!==s.user.id&&!recoveryCallback){rememberRecovery(null);setRecovering(false);}setSession(s);setLoading(false);}});
  supabase.auth.getSession().then(({data,error})=>{if(active&&!changed){setSession(data.session);if(error)setError('Không thể khôi phục phiên đăng nhập.');setLoading(false);}}).catch(()=>{if(active){setError('Không thể kết nối. Vui lòng tải lại trang.');setLoading(false);}});
  return()=>{active=false;subscription.unsubscribe();};
 },[]);
 useEffect(()=>{
  failedRead.current={count:0,at:0};catalogSync.current={user:'',at:0};liveSync.current=0;liveSnapshot.current=null;setSharedDrinkBadge(undefined);setDrinkCount(undefined);bundledUnsupported.current=false;revisionUnsupported.current=false;catalogVersion.current=null;catalogBundled.current=false;
  setSettling(null);setChangingPassword(false);setLoadedViews({});setTableSearch('');setTableFilter('all');setReceiptRequest(null);setProfile(null);setMenu([]);setTables([]);setDrafts({});setNotes({});setDraftTakeaway({});setSelected(null);setPosScreen('order');setSessions([]);setCooking([]);setPending(null);setError('');setMessage('');setLastSync('');setSyncError('');
  if(recovering){setLoading(false);return;}
  if(!session||!supabase)return;
  const user=session.user.id;let active=true;setLoading(true);
  try{
   const raw=localStorage.getItem(storageKey(user));
   if(raw){const p:Pending=JSON.parse(raw);if(!p.requestId||!Number.isInteger(p.tableId)||!Array.isArray(p.items)||(!p.items.length&&!p.notifyOrders?.length))throw new Error();setPending(p);setDraftTakeaway({[p.tableId]:Object.fromEntries(p.items.filter(i=>typeof i.is_takeaway==='boolean').map(i=>[i.menu_item_id,i.is_takeaway!]))});setDrafts({[p.tableId]:Object.fromEntries(p.items.map(i=>[i.menu_item_id,i.qty]))});setNotes({[p.tableId]:Object.fromEntries(p.items.map(i=>[i.menu_item_id,i.note]))});}
  }catch{setError('Không đọc được đơn chờ gửi trên thiết bị. Không xóa dữ liệu trình duyệt; liên hệ hỗ trợ trước khi gửi lại đơn.');}
  async function load(){
   try{
    const p=await supabase!.rpc('get_my_access');
    if(p.error)throw new Error('Không đọc được quyền nhân viên. Kiểm tra migration 023 và kết nối.');
    const access=checkedAccess(p.data);
    if(syncDataEpoch(user,access.data_epoch)){setError('');setPending(null);setDrafts({});setNotes({});setDraftTakeaway({});}
    if(access.must_change_password){if(active){setProfile(access);setView('service');}return;}
    const [m,t]=await Promise.all([supabase!.from('menu_items').select('id,name,price,category,is_out').eq('is_active',true).order('sort').order('id'),supabase!.from('restaurant_tables').select('id,name,service_type').eq('is_active',true).order('display_order').order('id')]);
    if(m.error||t.error)throw new Error('Không tải được thực đơn hoặc danh sách bàn.');
    if(active){catalogSync.current={user,at:Date.now()};setProfile(access);setMenu(m.data??[]);setTables(t.data??[]);setView(access.role==='bep'?'kitchen':'service');}
   }catch(e){if(active)setError(e instanceof Error?e.message:'Không thể tải dữ liệu.');}finally{if(active)setLoading(false);}
  }
  void load();return()=>{active=false;};
 },[session?.user.id,reload,recovering]);
 const refresh=useCallback(async(force=false,forceCatalog=false,accessOnly=false,catalogOnly=false,forceContent=false)=>{
  if((kitchenCompletionLock.current||sendLock.current)&&!force)return;
  if(!supabase||!profile||profile.must_change_password||!session){if(force)lastRefreshOk.current=false;return;}
  const user=session.user.id;
  while(refreshLock.current){if(!force)return;await refreshDone.current;if(identity.current!==user){lastRefreshOk.current=false;return;}}
  let finish=()=>{};refreshDone.current=new Promise<void>(resolve=>{finish=resolve;});
  const onlyCatalog=catalogOnly&&lastRefreshOk.current;
  refreshLock.current=true;lastRefreshOk.current=false;
  const loadCatalog=forceCatalog||catalogSync.current.user!==user||catalogDue(catalogSync.current.at);
  try{
   let bundled:PosLiveSnapshot|null=null,versioned=false,cachedCatalog=false,nextVersion:string|null=null,nextGroups:unknown;
   if(loadCatalog)catalogBundled.current=false;
   if(profile.catalog_versions&&!revisionUnsupported.current&&!accessOnly){
    const result=await supabase.rpc('get_pos_live_snapshot_v2',{p_catalog:loadCatalog,p_catalog_only:onlyCatalog,p_catalog_version:forceContent?null:catalogVersion.current});
    if(missingLiveRpc(result.error)){revisionUnsupported.current=true;resumeGroupAuto();}
    else {if(result.error)throw result.error;bundled=liveEnvelope(result.data);versioned=true;
     if(loadCatalog&&result.data?.access?.is_active&&!result.data?.access?.must_change_password){
      if(typeof result.data.catalog_version!=='string'||!/^\d+$/.test(result.data.catalog_version))throw Error('Invalid catalog version');
      nextVersion=result.data.catalog_version;cachedCatalog=result.data.catalog_unchanged===true;
      if(cachedCatalog){if(nextVersion!==catalogVersion.current||!groupsRef.current)throw Error('Missing local catalog');nextGroups=groupsRef.current;bundled.catalog={menu:menuRef.current,tables:tablesRef.current};}
      else {nextGroups=result.data.catalog?.groups;if(!isGroupCatalog(nextGroups))throw Error('Invalid groups');}
     }
    }
   }
   if(!bundled&&profile.live_snapshot&&!bundledUnsupported.current&&!accessOnly){
    const result=await supabase.rpc('get_pos_live_snapshot',{p_catalog:loadCatalog,p_catalog_only:onlyCatalog});
    if(missingLiveRpc(result.error))bundledUnsupported.current=true;
    else {if(result.error)throw result.error;bundled=liveEnvelope(result.data);}
   }
   const accessResult=bundled?{data:bundled.access,error:null}:await supabase.rpc('get_my_access');
   if(identity.current!==user)return;
   if(accessResult.error)throw new Error();
   let access:Profile;
   try{access=checkedAccess(accessResult.data);}catch(e){
    setProfile(null);setMenu([]);setTables([]);setSessions([]);setCooking([]);setSelected(null);setReceiptRequest(null);setLastSync('');
    setError(e instanceof Error?e.message:'Không xác nhận được quyền tài khoản.');
    return;
   }
   if(access.must_change_password){setProfile(access);setMenu([]);setTables([]);setSessions([]);setCooking([]);setSelected(null);setReceiptRequest(null);setLastSync('');return;}
   if(syncDataEpoch(user,access.data_epoch)){setError('');setPending(null);setDrafts({});setNotes({});setDraftTakeaway({});setSelected(null);setReceiptRequest(null);setReload(n=>n+1);return;}
   setProfile(prev=>JSON.stringify(prev)===JSON.stringify(access)?prev:access);
   setView(current=>{
    if(current==='invoices'&&access.role==='bep')return 'kitchen';
    const permissions:Record<View,string>={service:'orders.read',kitchen:'orders.read',drinks:'orders.read',tables:'tables.manage',menu:'menu.manage',revenue:access.role==='thu_ngan'?'reports.operations':'reports.read',audit:'audit.read',invoices:'receipts.read_own',employees:'employees.manage'};
    return permitted(access,permissions[current])?current:access.role==='bep'?'kitchen':'service';
   });
   if(accessOnly){lastRefreshOk.current=true;return;}
   if(bundled)validateLiveSnapshot(bundled,loadCatalog,onlyCatalog);
   const [s,k,m,t]=bundled?[
    {data:bundled.snapshot,error:null},
    {data:bundled.snapshot?.kitchen??null,error:null},
    {data:bundled.catalog?.menu??null,error:null},
    {data:bundled.catalog?.tables??null,error:null}
   ]:await Promise.all([
    onlyCatalog?Promise.resolve({data:null,error:null}):access.linked_tables?supabase.rpc('get_linked_table_snapshot'):supabase.from('table_sessions').select(`id,table_id,table_path,opened_at,orders(${orderFields})`).is('closed_at',null),
    onlyCatalog?Promise.resolve({data:null,error:null}):supabase.from('orders').select(`${orderFields},table_sessions!inner(table_id,closed_at,table_path)`).eq('status','cooking').eq('kitchen_relevant',true).order('created_at').order('id'),
    loadCatalog?supabase.from('menu_items').select('id,name,price,category,is_out').eq('is_active',true).order('sort').order('id'):Promise.resolve({data:null,error:null}),
    loadCatalog?supabase.from('restaurant_tables').select('id,name,service_type').eq('is_active',true).order('display_order').order('id'):Promise.resolve({data:null,error:null})
   ]);
   if(s.error||k.error||m.error||t.error){if(loadCatalog&&identity.current===user)catalogSync.current={user,at:0};throw new Error();}
   // An optional badge must never block the dining room/kitchen snapshot.
   let drinkCounts:LiveSnapshot['drinkCounts'];
   try{if(!onlyCatalog)drinkCounts=readDrinkCounts(bundled?.snapshot?.drink_counts);}catch{/* Use legacy badge if the field is unusable. */}
   const snap=s.data as unknown as {sessions:TableSession[];links:unknown};
   const nextSessions=onlyCatalog?[]:projectLinkedSessions(access.linked_tables?snap.sessions:s.data as unknown as TableSession[],access.linked_tables?snap.links:[]);
   if(identity.current===user){
    if(loadCatalog){
    if(versioned){acceptGroups(nextGroups);catalogVersion.current=nextVersion;catalogBundled.current=true;}
    if(Object.values(draftRef.current).some(d=>Object.values(d).some(n=>n>0))&&JSON.stringify(menuRef.current)!==JSON.stringify(m.data))setMessage('Thực đơn đã thay đổi. Kiểm tra lại giá và món đang chọn trước khi gửi.');
    setTables(prev=>JSON.stringify(prev)===JSON.stringify(t.data??[])?prev:t.data??[]);setSelected(prev=>{if(!prev)return null;const next=(t.data??[]).find(t=>t.id===prev.id);return next&&JSON.stringify(next)!==JSON.stringify(prev)?next:prev;});setMenu(prev=>JSON.stringify(prev)===JSON.stringify(m.data??[])?prev:m.data??[]);catalogSync.current={user,at:Date.now()};}
    if(!onlyCatalog){liveSnapshot.current={sessions:nextSessions,kitchen:k.data as unknown as KitchenOrder[],drinkCounts};
    publishDrinkCounts(user,liveSnapshot.current);
    setSessions(prev=>JSON.stringify(prev)===JSON.stringify(nextSessions)?prev:nextSessions);setCooking(prev=>JSON.stringify(prev)===JSON.stringify(k.data)?prev:k.data as unknown as KitchenOrder[]);setLastSync(new Date().toLocaleTimeString('vi-VN'));setSyncError('');liveSync.current=Date.now();failedRead.current={count:0,at:0};}lastRefreshOk.current=true;}
  }catch{
   if(identity.current===user&&!accessOnly)failedRead.current={count:failedRead.current.count+1,at:Date.now()};
   if(loadCatalog&&identity.current===user){catalogSync.current={user,at:0};catalogVersion.current=null;}if(identity.current===user)setSyncError('Chưa đồng bộ được đơn hàng. Dữ liệu có thể đã cũ. Kiểm tra mạng rồi bấm Đồng bộ.');}
  finally{refreshLock.current=false;finish();}
 },[profile,session?.user.id,acceptGroups,resumeGroupAuto,publishDrinkCounts]);
 useEffect(()=>{
  if(navigator.onLine && document.visibilityState==='visible')void refresh();
  let timer:ReturnType<typeof setInterval>|undefined;
  const tick=()=>{
   if(!navigator.onLine||document.visibilityState!=='visible')return;
   if(readWaitMs(failedRead.current)>0)return;
   if(liveReadDue(realtimeReady.current,lastRefreshOk.current,liveSync.current))void refresh();
  };
  // Realtime owns the immediate catch-up. Keep only the regular safety interval here.
  const schedule=()=>{
   clearInterval(timer);
   if(navigator.onLine&&document.visibilityState==='visible')timer=setInterval(tick,LIVE_SYNC_MS);
  };
  schedule();
  document.addEventListener('visibilitychange',schedule);
  window.addEventListener('online',schedule);
  window.addEventListener('offline',schedule);
  return()=>{
   clearInterval(timer);
   document.removeEventListener('visibilitychange',schedule);
   window.removeEventListener('online',schedule);
   window.removeEventListener('offline',schedule);
  };
 },[refresh,refreshGroups]);
 const refreshDelta=async(ids:readonly string[])=>{
  if(!supabase||!session||!liveSnapshot.current||!lastRefreshOk.current)return false;
  const user=session.user.id,previous=liveSnapshot.current;
  let finish=()=>{};refreshDone.current=new Promise<void>(resolve=>{finish=resolve;});refreshLock.current=true;
  try{
   const result=await supabase.rpc('get_pos_sync_delta',{p_session_ids:ids});
   if(identity.current!==user||result.error)return false;
   const next=mergeRealtimeDelta(previous,ids,result.data);
   liveSnapshot.current=next;publishDrinkCounts(user,next);
   setSessions(old=>JSON.stringify(old)===JSON.stringify(next.sessions)?old:next.sessions);
   setCooking(old=>JSON.stringify(old)===JSON.stringify(next.kitchen)?old:next.kitchen);
   setLastSync(new Date().toLocaleTimeString('vi-VN'));setSyncError('');
   // A partial update never postpones the complete 60-second safety read.
   return true;
  }catch{return false;}finally{refreshLock.current=false;finish();}
 };
 async function refreshAffected(sessionId?:string){
  const user=identity.current;if(!user)return false;
  while(refreshLock.current){await refreshDone.current;if(identity.current!==user)return false;}
  if(profile?.linked_tables&&isSessionId(sessionId)&&await refreshDelta([sessionId]))return true;
  if(identity.current!==user)return false;await refresh(true);return identity.current===user&&lastRefreshOk.current;
 }
 const invalidateRealtime=useRef<(kinds:ReadonlySet<SyncKind>,ids?:readonly string[])=>Promise<boolean|'busy'>>(async()=>false);
 invalidateRealtime.current=async(kinds,ids)=>{
  if(kitchenCompletionLock.current||sendLock.current||refreshLock.current)return 'busy';
  if(kinds.has('images'))imageStore?.invalidate();
  const catalog=kinds.has('catalog');
  if(kinds.has('orders')){
   if(canServeDrinks&&view==='drinks')setDrinkRevision(revision=>revision+1);
   if(!ids?.length||catalogDue(liveSync.current)||!await refreshDelta(ids))await refresh(true,catalog);
   else if(catalog)await refresh(true,true,false,true);
  }else if(catalog)await refresh(true,true,false,true);
  if(catalog&&!catalogBundled.current)await refreshGroups();
  return kinds.has('orders')||catalog?lastRefreshOk.current:true;
 };
 const realtimeUser=profile?.is_active&&!profile.must_change_password&&!recovering?session?.user.id:undefined;
 const realtimeImages=!!profile&&permitted(profile,'kitchen_images.read');
 useEffect(()=>{
  setRealtimeStatus(emptyRealtimeStatus());
  if(!supabase||!realtimeUser)return;
  return startRealtimeSync(supabase,realtimeImages,{readWait:()=>readWaitMs(failedRead.current),invalidate:(kinds,ids)=>invalidateRealtime.current(kinds,ids),status:setRealtimeStatus});
 },[realtimeUser,realtimeImages,reload]);
 async function login(e:React.FormEvent){
  e.preventDefault();if(!supabase)return;setBusy(true);setError('');
  try{
   // Tài khoản cũ vẫn đăng nhập được trong lúc chuyển đổi; giao diện chỉ hỏi tên đăng nhập.
   if(email.includes('@')){const r=await supabase.auth.signInWithPassword({email:email.trim(),password});if(r.error)setError('Đăng nhập thất bại. Kiểm tra tên đăng nhập, mật khẩu và kết nối.');else setPassword('');}
   else{
    const r=await supabase.functions.invoke('staff-login',{body:{username:email.trim().toLowerCase(),password}});
    if(r.error||!r.data?.access_token||!r.data?.refresh_token){
     let message='Đăng nhập thất bại. Kiểm tra tên đăng nhập, mật khẩu và kết nối.';
     try{const body=r.error?.context instanceof Response?await r.error.context.json():r.data;if(typeof body?.error==='string')message=body.error;}catch{/* Không hiển thị lỗi nội bộ. */}
     setError(message);
    }else{const session=await supabase.auth.setSession({access_token:r.data.access_token,refresh_token:r.data.refresh_token});if(session.error)setError('Chưa xác nhận được phiên đăng nhập. Vui lòng thử lại.');else setPassword('');}
   }
  }catch{setError('Không kết nối được Supabase.');}finally{setBusy(false);}
 }
 async function logout(){if(!supabase||(profile&&!profile.must_change_password&&(sending||paymentPending||transferPending||tablePending||menuPending||billPending||cancelTablePending||itemCancelBusy)))return;setBusy(true);try{if(session)await detachKitchenPush(session.user.id);const r=await supabase.auth.signOut({scope:'local'});if(r.error)setError('Chưa đăng xuất được.');}catch{setError('Chưa đăng xuất được.');}finally{setBusy(false);}}
 const qty=selected?drafts[selected.id]??{}:{};
 const count=Object.values(qty).reduce((a,b)=>a+b,0);
 const unavailableDraft=Object.entries(qty).some(([id,n])=>n>0&&!menu.some(m=>m.id===id&&!m.is_out));
 const locked=!!pending||sending||paymentPending||transferPending||tablePending||menuPending||billPending||cancelTablePending||itemCancelBusy;
 const changeQty=useCallback((id:string,delta:number)=>{if(!selected||locked)return;const table=selected.id;
 if(delta<0){const next=Math.max(0,(qty[id]||0)+delta);if(!next)setDraftTakeaway(prev=>{
 const remaining={...prev[table]};delete remaining[id];return {...prev,[table]:remaining};
 });
 setNotes(n=>{
 const old=n[table]?.[id];if(!old||(next&&tagged(old)<=next))return n;
 return {...n,[table]:{...n[table],[id]:next?mark(old,next):''}};
 });}
 setDrafts(d=>({...d,[table]:{...d[table],[id]:Math.min(99,Math.max(0,(d[table]?.[id]||0)+delta))}}));},[selected?.id,locked,qty]);
 const changeNote=useCallback((id:string,note:string)=>{if(!selected||locked)return;const table=selected.id;setNotes(current=>({...current,[table]:{...current[table],[id]:note}}));},[selected?.id,locked]);
 async function sendOrder(orderNote='',selection=false,selectionMode:'menu'|'order'='order',autoOther=false){
  if(!navigator.onLine&&!selection&&!pending?.saveOnly){setError('Mất kết nối. Kết nối mạng trước khi gửi món.');return;}
  if(!session||!supabase||sendLock.current||paymentPending||transferPending||tablePending||menuPending||billPending||cancelTablePending||itemCancelBusy||!permitted(profile,'orders.create'))return;
  const user=session.user.id;
  let payload=pending;
  if(!payload){
   const waiting=selected?sessions.find(s=>s.table_id===selected.id)?.orders.filter(orderNeedsNotice)??[]:[];
   const selectedQty=Object.entries(qty).filter(([id,n])=>n>0&&(!autoOther||autoSaveItems.has(id)));
   if(!selected||(!selectedQty.length&&(!waiting.length||selection))||
     selectedQty.some(([id])=>!menu.some(item=>item.id===id&&!item.is_out))||
     (selected.id<0&&!sessions.some(s=>s.table_id===selected.id)))return;
   payload={selection,selectionMode,autoOther,notifyService:!selection,...(!selection&&profile?.saved_menu_selections&&waiting.length?{notifyOrders:waiting.map(o=>o.id),expectedSession:waiting[0].session_id}:{}),requestId:crypto.randomUUID(),tableId:selected.id,items:selectedQty.map(([id,n])=>({menu_item_id:id,qty:n,is_takeaway:draftTakeaway[selected.id]?.[id],...(profile?.linked_tables?{expected_session_id:sessions.find(s=>s.table_id===selected!.id)?.id??null}:{}),note:[orderNote.trim(),notes[selected.id]?.[id]?.trim()??''].filter(Boolean).join('\n'),expected_price:menu.find(m=>m.id===id)!.price}))};
   if(payload.items.some(item=>item.note.length>500)){setError('Tổng ghi chú đơn và ghi chú món tối đa 500 ký tự mỗi món. Hãy rút gọn trước khi gửi.');return;}
   try{localStorage.setItem(storageKey(user),JSON.stringify(payload));}catch{setError('Không lưu được mã đơn trên thiết bị. Hãy cho phép lưu trữ trình duyệt trước khi gửi.');return;}
   setPending(payload);
  }
  if(!navigator.onLine){setError('Chưa lưu món vì mất kết nối. Đã giữ mã yêu cầu trên thiết bị; kết nối mạng rồi bấm Thử gửi lại.');return;}
  if(payload.selection&&!payload.autoOther&&(payload.selectionMode??'order')==='order'){setPosScreen('order');setSelected(tables.find(t=>t.id===payload!.tableId)??null);setView('service');}
  const {tableId,items}=payload;
  const remaining=<T,>(itemsById:Record<string,T>|undefined)=>payload.autoOther
   ?Object.fromEntries(Object.entries(itemsById??{}).filter(([id])=>!items.some(item=>item.menu_item_id===id))):{};
  sendLock.current=true;setSending(true);setError('');setMessage('');let rejectedByMenu=false;const beforeSave=liveSnapshot.current;
  try{
   const args={p_table_id:payload.tableId,p_request_id:payload.requestId,p_items:payload.items,...(payload.notifyOrders?{p_session_id:payload.expectedSession,p_order_ids:payload.notifyOrders}:{})};
   let atomic=!!payload.selection;
   const call=supabase.rpc(atomic?'save_menu_selection_snapshot':payload.notifyService?'notify_service_order':payload.notifyOrders?'send_saved_menu_selections':payload.checkout?'submit_non_kitchen_order':'submit_order',args);
   let r=await (atomic?call.abortSignal(AbortSignal.timeout(15000)):call);
   // Missing deployment only. Never fall back after an ambiguous network/write error.
   if(atomic&&r.error&&['PGRST202','42883'].includes(r.error.code)){atomic=false;r=await supabase.rpc('save_menu_selection',args).abortSignal(AbortSignal.timeout(15000));} 
   if(r.error){
    if(payload.checkout&&r.error.code==='P0001'&&r.error.message==='Đơn có món cần gửi bếp. Kiểm tra và bấm Gửi bếp.'){
     rejectedByMenu=true;localStorage.removeItem(storageKey(user));if(identity.current===user)setPending(null);await refresh(true,true);await refreshGroups();throw new Error(r.error.message);
    }
    if(r.error.code==='P0001'&&r.error.message==='Mã đơn đã hết thời gian lưu. Không gửi lại đơn cũ.'){
     localStorage.removeItem(storageKey(user));
     if(identity.current===user){setPending(null);setDrafts(d=>({...d,[tableId]:remaining(d[tableId])}));setNotes(n=>({...n,[tableId]:remaining(n[tableId])}));setDraftTakeaway(t=>({...t,[tableId]:remaining(t[tableId])}));}
     rejectedByMenu=true;
     throw new Error('Đơn cũ đã được dọn theo thời gian lưu. Không tự gửi lại; kiểm tra bàn hiện tại trước khi gọi món mới.');
    }
    if(r.error.code==='P0001'&&r.error.message==='Bàn không hoạt động.'){
     localStorage.removeItem(storageKey(user));
     if(identity.current===user){setPending(null);setPosScreen('order');setDrafts(d=>({...d,[tableId]:remaining(d[tableId])}));setNotes(n=>({...n,[tableId]:remaining(n[tableId])}));setDraftTakeaway(t=>({...t,[tableId]:remaining(t[tableId])}));setSelected(null);}
     rejectedByMenu=true;
     throw new Error(`Đơn chưa được gửi vì bàn cũ đã ngừng hoạt động. Chọn bàn đang hoạt động và gọi lại: ${payload.items.map(i=>`${i.qty} × ${menu.find(m=>m.id===i.menu_item_id)?.name??i.menu_item_id}${i.note?' ('+i.note+')':''}`).join('; ')}.`);
    }
    if(r.error.code==='P0001'&&['Phiên bàn đã thay đổi. Đồng bộ và kiểm tra bàn trước khi gọi món.','Món đã ngừng bán hoặc hết món.','Giá món đã thay đổi. Kiểm tra thực đơn trước khi gửi lại.'].includes(r.error.message)){
     rejectedByMenu=true;localStorage.removeItem(storageKey(user));if(identity.current===user)setPending(null);await refresh(true,true);await refreshGroups();
     throw new Error(`Đơn chưa được lưu: ${r.error.message} Xóa chọn món không còn bán hoặc kiểm tra giá rồi gửi lại.`);
    }
    throw new Error(r.error.message);
   }
   if(identity.current!==user)return;
   if(payload.notifyService&&canServeDrinks)setDrinkRevision(revision=>revision+1);
   // A committed selection returns its scoped snapshot in the same request.
   // Never replace a newer snapshot or a read already in flight with an older reply.
   let confirmed=false;
   if(atomic&&beforeSave){
    const saved=mergeSavedSelection(beforeSave,payload,r.data);
    while(refreshLock.current){await refreshDone.current;if(identity.current!==user)return;}
    if(identity.current!==user)return;
    if(liveSnapshot.current===beforeSave&&lastRefreshOk.current&&!kitchenCompletionLock.current){
     liveSnapshot.current=saved.next;publishDrinkCounts(user,saved.next);setSessions(saved.next.sessions);setCooking(saved.next.kitchen);
     setLastSync(new Date().toLocaleTimeString('vi-VN'));setSyncError('');confirmed=true;
    }else if(!kitchenCompletionLock.current)confirmed=await refreshDelta([saved.sessionId]);
   }
   // Compatibility and races recover through a fresh read, retaining the UUID until confirmed.
   if(!confirmed)await refresh(true);
   if(identity.current!==user)return;
   if(!lastRefreshOk.current){setError(`Đơn đã được lưu nhưng chưa đồng bộ. Giữ nguyên mã và bấm ${payload.selection?'Thử lưu lại':'Thử gửi lại'} để kiểm tra; không tạo đơn mới.`);return;}
   try{localStorage.removeItem(storageKey(user));}catch{/* Retained request ID is safe to retry after reload. */}
   setPending(null);setPosScreen('order');setDrafts(d=>({...d,[tableId]:remaining(d[tableId])}));setNotes(n=>({...n,[tableId]:remaining(n[tableId])}));setDraftTakeaway(t=>({...t,[tableId]:remaining(t[tableId])}));
   if(payload.selection&&!payload.autoOther){setPosScreen(payload.selectionMode??'order');setSelected(tables.find(t=>t.id===payload!.tableId)??null);setView('service');}else if(payload.checkout&&!payload.saveOnly){setSelected(tables.find(t=>t.id===payload!.tableId)??null);setView('service');setCheckoutIntent({user,tableId:payload.tableId,requestId:payload.requestId});}else{setSelected(null);setView('service');setTableSearch('');setTableFilter('all');}
   setMessage(`${payload.notifyService?'Đã thông báo đơn':'Đã lưu đơn'} ${tables.find(t=>t.id===payload.tableId)?.name??placeLabel(payload.tableId)}.`);
  }catch(e){if(identity.current===user)setError(rejectedByMenu?(e instanceof Error?e.message:'Thực đơn đã thay đổi. Kiểm tra lại trước khi gửi.'):`Chưa xác nhận ${payload.selection?'lưu đơn':payload.saveOnly?'lưu món':'gửi đơn'}: ${e instanceof Error?e.message:'Lỗi kết nối'}. Giữ nguyên đơn và bấm ${payload.selection?'Thử lưu lại':'Thử gửi lại'}; không tạo đơn mới.`);}
  finally{sendLock.current=false;setSending(false);}
 }
 async function complete(id:string,beforeRemove?:()=>Promise<void>){
  if(!navigator.onLine){setError('Mất kết nối. Kết nối mạng trước khi hoàn thành đơn.');return false;}
  if(!supabase||!permitted(profile,'kitchen.complete')||kitchenCompletionLock.current||cancelTablePending||itemCancelBusy)return false;
  kitchenCompletionLock.current=true;setCompleting(id);setError('');
  try{if(refreshLock.current)await refreshDone.current;const affected=cooking.find(order=>order.id===id)?.session_id;const r=await supabase.rpc('complete_kitchen_order',{p_order_id:id});if(r.error)throw new Error(r.error.message);await beforeRemove?.();setCooking(old=>old.filter(order=>order.id!==id));await refreshAffected(affected);return true;}
  catch(e){setError(`Chưa hoàn thành đơn: ${e instanceof Error?e.message:'Lỗi kết nối'}. Có thể thử lại an toàn.`);return false;}finally{kitchenCompletionLock.current=false;setCompleting(null);}
 }
 useEffect(()=>{
  if(!checkoutIntent)return;
  if(session?.user.id!==checkoutIntent.user){setCheckoutIntent(null);return;}
  if(selected?.id!==checkoutIntent.tableId||pending||sending||syncError||!online||!paymentReady)return;
  if(Object.values(drafts[checkoutIntent.tableId]??{}).some(n=>n>0))return;
  if(!sessions.some(s=>s.table_id===checkoutIntent.tableId&&s.orders.some(o=>o.request_id===checkoutIntent.requestId)))return;
  setCheckoutIntent(null);paymentController.current?.open();
 },[checkoutIntent,session?.user.id,selected?.id,pending,sending,syncError,online,paymentReady,drafts,sessions]);

 const byTable=useMemo(()=>indexTableSessions(sessions),[sessions]);
 const sortedCooking=useMemo(()=>fifo(cooking),[cooking]);
 const kitchen=useMemo(()=>{
  if(view!=='kitchen'||!history)return sortedCooking;
  return latestCompleted(uniqueSessions(sessions).flatMap(s=>s.orders.filter(o=>o.status==='done'&&o.kitchen_relevant)
   .map(o=>({...o,table_sessions:{table_id:s.table_id,closed_at:null,table_path:s.table_path}}))));
 },[view,history,sessions,sortedCooking]);
 const canComplete=permitted(profile,'kitchen.complete');
 const currentOrders=useMemo(()=>selected?fifo((byTable.get(selected.id)??[]).flatMap(s=>s.orders)):[],[byTable,selected?.id]);
 const showTableMenu=!!selected&&posScreen==='menu';
 const canPay=permitted(profile,'payments.collect');
 const canDiscount=permitted(profile,'payments.discount');
 const canTransfer=permitted(profile,'tables.transfer'),canSplit=permitted(profile,'bills.split');
 const canCancel=permitted(profile,'orders.cancel');
 const canCancelTable=permitted(profile,'tables.cancel')||canCancel;
 const canReadInvoices=profile?.role!=='bep'&&permitted(profile,'receipts.read_own');
 const canManage=permitted(profile,'menu.manage')||permitted(profile,'tables.manage')||permitted(profile,'reports.read')||permitted(profile,'audit.read')||permitted(profile,'employees.manage');
 const tableNames=useMemo(()=>new Map(tables.map(t=>[t.id,t.name])),[tables]);
 const placeName=useCallback((id:number)=>tableNames.get(id)??placeLabel(id),[tableNames]);
 const canonicalTables=useMemo(()=>tables.flatMap(t=>{
  const active=byTable.get(t.id)?.[0];
  if(t.id<=0||t.service_type==='takeaway'||(active?.canonical_table_id&&active.canonical_table_id!==t.id))return [];
  return [active?.member_table_ids?.length?{...t,name:active.member_table_ids.map(placeName).join(' + ')}:t];
 }),[tables,byTable,placeName]);
 const dineTables=useMemo(()=>canonicalTables.filter(t=>!byTable.get(t.id)?.[0]?.member_table_ids?.length),[canonicalTables,byTable]);
 const selectedSession=selected?byTable.get(selected.id)?.[0]:undefined;
 const selectedCanonical=selectedSession?.canonical_table_id?canonicalTables.find(t=>t.id===selectedSession.canonical_table_id)??selected:selected;
 const linkedNames=selectedSession?.member_table_ids?.filter(id=>id!==selected?.id).map(placeName);
 const kitchenPlace=(o:KitchenOrder)=>{const group=sessions.find(s=>s.id===o.session_id)?.member_table_ids;return group?.length?group.map(placeName).join(' + '):o.service_label||(o.table_path?.length?o.table_path:o.table_sessions.table_path?.length?o.table_sessions.table_path:[o.table_sessions.table_id]).map(placeName).join(' → ');};
 const channelTables=tables;
 const priorityTable=sortedCooking[0]?.table_sessions.table_id;
 const occupied=useMemo(()=>channelTables.filter(t=>byTable.has(t.id)).length,[channelTables,byTable]);
 const prices=useMemo(()=>new Map(menu.map(item=>[item.id,item.price])),[menu]);
 const searchTerm=tableSearch.trim().toLocaleLowerCase('vi-VN');
 const visibleTables=useMemo(()=>channelTables.filter(t=>
  (!searchTerm||t.name.toLocaleLowerCase('vi-VN').includes(searchTerm))&&
  (tableFilter==='all'||(tableFilter==='busy')===byTable.has(t.id))
 ),[channelTables,searchTerm,tableFilter,byTable]);
 const showTableMap=view==='service'&&!selected;
 const rememberTableScroll=useScrollMemory('.table-grid',showTableMap&&!!profile&&!loading,tableFilter,JSON.stringify([session?.user.id,tableSearch]));
 const titles:Record<View,string>={service:selected?(showTableMenu?'Gọi món':'Đơn đã gọi'):'Sơ đồ bàn',kitchen:'Khu vực bếp',drinks:'Khu vực nước',tables:'Quản lý bàn',menu:'Quản lý thực đơn',revenue:'Báo cáo',audit:'Nhật ký hoạt động',invoices:'Hóa đơn gần đây',employees:'Quản lý nhân viên'};
 const drinkQueue=sharedDrinkCount??(drinkCount&&drinkCount.userId===session?.user.id?drinkCount.count:0);
 function closeManagement(){
  const menu=managementNav.current;
  if(menu){menu.open=false;menu.querySelector('summary')?.focus();}
 }
 const stationHeader=(view==='kitchen'||view==='drinks')&&!!profile&&!recovering&&!profile.must_change_password&&!loading;
 const logoutControl=<button className="logout-button" disabled={busy||!!profile&&!profile.must_change_password&&locked} onClick={logout}>Đăng xuất</button>;
 const syncControl=<button aria-label="Đồng bộ" title="Đồng bộ dữ liệu" onClick={()=>{if(session)void manualSync(session.user.id,async()=>{imageStore?.invalidate();if(canServeDrinks)setDrinkManualRevision(revision=>revision+1);await refresh(true,true,false,false,true);if(!catalogBundled.current)await refreshGroups();});}}><PosIcon name="refresh"/><span>Đồng bộ</span></button>;
 return <PresetContext.Provider value={profile?.quick_notes??defaults}><div data-view={view} className={`pos-app${profile&&!recovering&&!profile.must_change_password&&!loading?' has-staff-shell':''}${view==='service'&&selected?' has-pos-workspace pos-workspace-'+posScreen:''}`}><header className="app-header"><a className="brand" href="#" onClick={e=>{e.preventDefault();if(profile)navigate(profile.role==='bep'?'kitchen':'service');}}><img className="brand-mark" src="/brand/goc-pho-logo.webp" alt="Logo Bún Riêu Góc Phố" width={54} height={54}/><span><strong>Bún Riêu Góc Phố</strong><small>QUẢN LÝ BÁN HÀNG</small></span></a>
 {session&&!recovering&&!stationHeader&&<div className="account"><span className="account-name">{profile?.name??'Nhân viên'}{profile?.role!=='admin'&&<small>{profile?roles[profile.role]:''}</small>}</span>{logoutControl}</div>}</header>
 {profile&&!recovering&&!profile.must_change_password&&!loading&&<div className="app-navigation"><nav aria-label="Chức năng">{permitted(profile,'orders.read')&&<button aria-label="Phục vụ" aria-pressed={view==='service'} onClick={()=>navigate('service')}><NavigationIcon name="service"/><span className="nav-label-desktop">Sơ đồ bàn</span><span className="nav-label-mobile">Phục vụ</span></button>}<button aria-label={`Bếp (${cooking.length})`} aria-pressed={view==='kitchen'} onClick={()=>navigate('kitchen')}>
  <span className="station-icon"><NavigationIcon name="kitchen"/>{cooking.length>0&&<b>{cooking.length}</b>}</span>Bếp<span className="station-desktop-count"> ({cooking.length})</span>
 </button>
 {canServeDrinks&&<button className="drinks-nav" aria-label={`Nước (${drinkQueue})`} aria-pressed={view==='drinks'} onClick={()=>navigate('drinks')}>
  <span className="station-icon"><NavigationIcon name="cup"/>{drinkQueue>0&&<b>{drinkQueue}</b>}</span>Nước<span className="station-desktop-count"> ({drinkQueue})</span>
 </button>}
 {!canManage&&canReadInvoices&&<button className="mobile-invoices" aria-label="Hóa đơn của tôi" aria-pressed={view==='invoices'} onClick={()=>navigate('invoices')}><NavigationIcon name="invoice"/>Hóa đơn</button>}
 {canManage&&<details ref={managementNav} data-active={view!=='service'&&view!=='kitchen'&&view!=='drinks'} className="management-menu"
   onKeyDown={e=>{if(e.key==='Escape'&&e.currentTarget.open)closeManagement();}}>
  <summary><NavigationIcon name="manage"/>Quản lý<PosIcon name="chevron"/></summary>
  <div className="station-scrim" aria-hidden="true" onClick={closeManagement}/>
  <div className="management-dropdown">
   <header><strong>Quản lý quán</strong><button type="button" aria-label="Đóng quản lý" onClick={closeManagement}><POSIcon name="close"/></button></header>
   <section aria-label="Kinh doanh">
    {(permitted(profile,'reports.read')||permitted(profile,'reports.operations'))&&<button aria-pressed={view==='revenue'} onClick={()=>navigate('revenue')}><NavigationIcon name="report"/>Báo cáo</button>}
    {canReadInvoices&&<button aria-pressed={view==='invoices'} aria-label="Hóa đơn gần đây" onClick={()=>navigate('invoices')}><NavigationIcon name="invoice"/>Hóa đơn</button>}
    {permitted(profile,'audit.read')&&<button aria-pressed={view==='audit'} aria-label="Nhật ký hoạt động" onClick={()=>navigate('audit')}><NavigationIcon name="audit"/>Nhật ký</button>}
   </section>
   <section aria-label="Thiết lập quán">
    {permitted(profile,'menu.manage')&&<button aria-pressed={view==='menu'} aria-label="Quản lý thực đơn" onClick={()=>navigate('menu')}><NavigationIcon name="book"/>Thực đơn</button>}
    {permitted(profile,'tables.manage')&&<button aria-pressed={view==='tables'} aria-label="Quản lý bàn" onClick={()=>navigate('tables')}><NavigationIcon name="tables"/>Bàn</button>}
    {permitted(profile,'employees.manage')&&<button aria-pressed={view==='employees'} aria-label="Quản lý nhân viên" onClick={()=>navigate('employees')}><NavigationIcon name="employees"/>Nhân viên</button>}
   </section>
  </div>
 </details>}
 <div className="desktop-nav-links">
 {canReadInvoices&&<button aria-pressed={view==='invoices'} aria-label={canManage?'Hóa đơn gần đây':'Hóa đơn của tôi'} onClick={()=>navigate('invoices')}><NavigationIcon name="invoice"/><span>Hóa đơn</span></button>}
 {permitted(profile,'menu.manage')&&<button aria-pressed={view==='menu'} aria-label="Quản lý thực đơn" onClick={()=>navigate('menu')}><NavigationIcon name="book"/><span>Thực đơn</span></button>}
 {(permitted(profile,'reports.read')||permitted(profile,'reports.operations'))&&<button aria-pressed={view==='revenue'} aria-label={'Báo cáo'} onClick={()=>navigate('revenue')}><NavigationIcon name="report"/><span>{'Báo cáo'}</span></button>}
 {permitted(profile,'employees.manage')&&<button aria-pressed={view==='employees'} aria-label="Quản lý nhân viên" onClick={()=>navigate('employees')}><NavigationIcon name="employees"/><span>Nhân viên</span></button>}
 {permitted(profile,'tables.manage')&&<button aria-pressed={view==='tables'} aria-label="Quản lý bàn" onClick={()=>navigate('tables')}><NavigationIcon name="tables"/><span>Quản lý bàn</span></button>}
 {permitted(profile,'audit.read')&&<button aria-pressed={view==='audit'} aria-label="Nhật ký hoạt động" onClick={()=>navigate('audit')}><NavigationIcon name="audit"/><span>Nhật ký</span></button>}
 </div></nav><div className="nav-account"><span className="nav-avatar"><PosIcon name="guests"/></span><div><strong>{profile?.name}</strong><small><i className={!online||syncError?'is-offline':''}/>{!online||syncError?'Chưa kết nối':'Đang hoạt động'}</small></div></div>{!stationHeader&&<div className="sync-tools"><span className={syncError?'connection-status offline':'connection-status'}>{syncError?'Chưa đồng bộ':lastSync?'Đã kết nối':<LoadingIndicator label="Đang kết nối"/>}</span>{syncControl}</div>}</div>}
 <main className="app-main">{changingPassword&&session&&!!profile&&['admin','admin_phu'].includes(profile.role)&&!recovering&&!profile.must_change_password&&<React.Suspense fallback={<LoadingIndicator label="Đang tải"/>}><AdminPasswordChange key={session.user.id} onBusy={setBusy} onClose={()=>setChangingPassword(false)} onSuccess={()=>{setChangingPassword(false);setMessage('Đã đổi mật khẩu Admin.');}}/></React.Suspense>}<PWAControls/><KitchenPushLifecycle user={profile&&!profile.must_change_password&&!recovering&&permitted(profile,'kitchen.complete')?session?.user.id??null:null} active={view==='kitchen'&&realtimeStatus.orders&&!syncError} onOpen={()=>navigate('kitchen')}/><OfflineNotice online={online} lastSync={lastSync}/>
 {error&&<aside className="notice error-notice" role="alert">{error}{!profile&&session&&<p><button onClick={()=>setReload(n=>n+1)}>Thử tải lại</button></p>}</aside>}
 {message&&<Toast message={message}/>} 
 {loading?<div className="loading-state"><LoadingIndicator/></div>:recovering?<PasswordRecovery hasSession={!!session} onExit={async()=>{if(supabase&&session){const result=await supabase.auth.signOut({scope:'local'});if(result.error)throw result.error;}rememberRecovery(null);setRecovering(false);window.history.replaceState(null,'',window.location.pathname);}}/>:!session?<div className="login-shell"><form className="login-form" onSubmit={login}><small>BÚN RIÊU GÓC PHỐ</small><h2>Đăng nhập nhân viên</h2><p>Chào ngày mới, sẵn sàng phục vụ.</p><label>Tên đăng nhập<input type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={254} required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Mật khẩu<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label><button className="primary" disabled={busy||!supabase} type="submit">Đăng nhập</button></form></div>:profile?.must_change_password?<React.Suspense fallback={<LoadingIndicator label="Đang tải thiết lập mật khẩu"/>}><InitialPasswordSetup key={`initial-password:${session!.user.id}`} onBusy={setBusy} onCompleted={()=>setReload(n=>n+1)}/></React.Suspense>:profile&&<>
 <div className={`workspace-heading${stationHeader?' kitchen-heading':''}`}><div><div className={`workspace-title-row${showTableMap?' table-map-title-row':''}`}><h1>{titles[view]}</h1><TableAnnouncement
  key={`${session.user.id}:${profile.role}`} value={profile.table_announcement} canManage={profile.role==='admin'||profile.role==='thu_ngan'} online={online} visible={showTableMap}/>{view==='kitchen'&&<KitchenTools key={`kitchen-tools:${session!.user.id}`} orders={cooking} ready={!!lastSync} syncControl={syncControl}/>}{view==='drinks'&&<div className="kitchen-tools">{syncControl}</div>} {stationHeader&&logoutControl}</div>{showTableMap&&<p className="table-page-subtitle">Quản lý trạng thái bàn và phục vụ</p>}</div></div>
 {syncError&&<aside className="notice error-notice" role="alert">{syncError}</aside>}
 {pending&&!sending&&<aside className="notice" role="status"><strong>Đơn chờ xác nhận — {placeName(pending.tableId)}</strong><ul>{pending.items.map((i,n)=><li key={n}>{i.qty} × {menu.find(m=>m.id===i.menu_item_id)?.name??i.menu_item_id}<ComboBadge count={comboQty(i)} qty={i.qty}/>{editable(i.note??"")&&<small> · {editable(i.note??"")}</small>}</li>)}</ul><p>Giữ nguyên mã gửi để tránh trùng đơn.</p><button disabled={sending||paymentPending||transferPending||tablePending||menuPending||billPending||cancelTablePending||itemCancelBusy} onClick={()=>void sendOrder()}>Thử gửi lại đơn này</button></aside>}
 {tablePending&&view!=='tables'&&<aside className="notice" role="status">Có cập nhật bàn đang chờ. <button onClick={()=>navigate('tables')}>Mở quản lý bàn</button></aside>}
 {menuPending&&view!=='menu'&&<aside className="notice" role="status">Có cập nhật thực đơn cần kiểm tra. <button onClick={()=>navigate('menu')}>Mở quản lý thực đơn</button></aside>}
 {(transferPending||billPending||cancelTablePending||itemCancelBusy||paymentPending)&&view!=='service'&&view!=='invoices'&&<aside className="notice" role="status">Có thao tác hoặc thanh toán đang chờ. <button onClick={()=>navigate('service')}>Kiểm tra thao tác chờ</button></aside>}
 <div hidden={view!=='service'} className="service-page">
 {showTableMap&&<div className="service-layout tables-only"><section className="service-main"><div className="tables-toolbar"><div className="table-filters" role="group" aria-label="Lọc trạng thái bàn"><button aria-pressed={tableFilter==='all'} onClick={()=>setTableFilter('all')}>Tất cả <span>({channelTables.length})</span></button><button aria-pressed={tableFilter==='busy'} onClick={()=>setTableFilter('busy')}>Có khách <span>({occupied})</span></button><button aria-pressed={tableFilter==='empty'} onClick={()=>setTableFilter('empty')}>Trống <span>({channelTables.length-occupied})</span></button></div><div className="map-tools"><label className="search-field"><PosIcon name="search"/><input aria-label="Tìm bàn" placeholder="Tìm bàn…" value={tableSearch} onChange={e=>setTableSearch(e.target.value)}/></label>
 <select aria-label="Số cột sơ đồ bàn" value={gridSize} onChange={e=>{
  setGridSize(e.target.value);
  try{localStorage.setItem('pos-grid-size',e.target.value);}catch{/* Temporary preference */}
 }}><option value="auto">Tự động</option>{[2,3,4,5,6].map(n=><option key={n} value={n}>{n} cột</option>)}</select></div></div>

 <div className="table-grid phase8" data-size={gridSize} style={{'--columns':Number(gridSize)||2} as React.CSSProperties}>{visibleTables.map(t=>{
 const localSessions=byTable.get(t.id)??[],activeSession=localSessions[0];
 const entries=Object.entries(drafts[t.id]??{});
 const draftTotal=entries.reduce((sum,[id,n])=>sum+(prices.get(id)??0)*n,0);
 const status=tableStatus(localSessions,t.id,autoSaveItems);
 const hasSavedUnsent=localSessions.some(s=>s.orders.some(orderNeedsNotice));
 const hasUnsentItems=hasSavedUnsent||entries.some(([id,n])=>n>0&&!autoSaveItems.has(id));
 const known=pending?.tableId===t.id&&sessions.some(s=>s.orders.some(o=>o.request_id===pending.requestId));
 const draftDiscount=entries.length&&!known?combo(entries.map(([id,qty])=>({name:menu.find(m=>m.id===id)?.name??'',price:prices.get(id)??0,qty,note:notes[t.id]?.[id]}))).discount:0;
 const amount=savedTotal(localSessions,t.id)+(known?0:draftTotal-draftDiscount);
 const justPaid=activeSession?.id===settling;
 const hasGuests=!!activeSession,linked=activeSession?.member_table_ids,isPriority=hasGuests&&(t.id===priorityTable||!!linked?.includes(priorityTable!));
 return <button className={`table-card ${!hasGuests?'is-empty':status==='Bếp đang làm'?'is-cooking':'is-ready'}${isPriority?' is-priority':''}`} data-table-id={t.id} key={t.id} title={`${t.name} · ${status}${isPriority?' · Phiếu bếp sớm nhất':''}`} disabled={!lastSync||justPaid} onClick={()=>{rememberTableScroll();tableMotion(t.id,()=>{setSelected(t);setPosScreen(localSessions.some(session=>session.orders.length)?'order':'menu');setMessage('');});}}><div className="table-card-heading"><span className="table-card-icon" aria-hidden="true"><PosIcon name={isPriority?'guests':'diningTable'}/></span><strong>{t.name}</strong></div>{!justPaid&&amount>0&&<span className="table-total">{money(amount)}</span>}<span className="table-state">{lastSync?<>{hasGuests&&<PosIcon name="guests"/>}{justPaid?'Đã thu':hasGuests?'Có khách':'Trống'}</>:null}</span>{hasGuests&&<span className="visually-hidden">{status}</span>}{activeSession&&!justPaid&&<TableProgress orders={activeSession.orders} other={autoSaveItems} drinkCount={liveSnapshot.current?.drinkCounts ? liveSnapshot.current.drinkCounts[activeSession.id]??0 : undefined}/>}
 {linked&&<small className="table-link-badge">Gộp với {linked.filter(id=>id!==t.id).map(placeName).join(', ')}</small>}{hasUnsentItems&&(hasSavedUnsent||!known)&&<small className="notice-pending">Có món chưa xác nhận</small>}{hasGuests&&<TableOpenedTime value={activeSession?.opened_at}/>}</button>;
 })}</div>{!visibleTables.length&&<div className="empty-state"><h3>Không tìm thấy bàn</h3><p>Thử đổi từ khóa hoặc bộ lọc.</p></div>}</section></div>}
 {selected&&<ServiceWorkspace takeaway={draftTakeaway[selected.id]??{}} onTakeaway={(id,value)=>{
  if(!locked)setDraftTakeaway(t=>({...t,[selected.id]:{...t[selected.id],[id]:value}}));
 }} preventSavedReduction={profile.role==='admin_phu'} restrictServedCancellation={['phuc_vu','thu_ngan','bep'].includes(profile.role)} saveSelections={!!profile.saved_menu_selections} selectionPending={!!pending?.selection&&pending.tableId===selected.id} onSaveSelection={(note,mode)=>void sendOrder(note,true,mode)} linkedTableNames={linkedNames} key={`${session!.user.id}:${selected.id}`} userId={session!.user.id} table={selected} sessionId={selectedSession?.id??null} mode={posScreen} onMode={setPosScreen} groups={groupCatalog?.groups} products={groupedMenu} qty={qty} notes={notes[selected.id]??{}} orders={currentOrders} orderNeedsNotice={orderNeedsNotice} savedTotal={savedTotal(byTable.get(selected.id)??[],selected.id)} disabled={locked} sending={sending} retry={pending?.tableId===selected.id} requestId={pending?.tableId===selected.id?pending.requestId:undefined} pendingPaymentAmount={pendingPaymentAmount?.tableId===selected.id?pendingPaymentAmount.total:null} canCancel={canCancel} canPay={canPay} paymentReady={online&&paymentReady} paymentPending={paymentPending} tableActionsVisible={(canTransfer||canSplit||canCancelTable)&&!!(currentOrders.length||transferPending||billPending||cancelTablePending)} onClose={note=>{if(Object.entries(qty).some(([id,n])=>n>0&&autoSaveItems.has(id)))void sendOrder(note,true,'order',true);else tableMotion(selected.id,()=>setSelected(null));}} onChange={changeQty} onNote={changeNote} onClear={()=>{setDrafts(current=>({...current,[selected.id]:{}}));setNotes(current=>({...current,[selected.id]:{}}));}} onSend={note=>void sendOrder(note)} onTransferBill={canTransfer&&canSplit&&selected.id>0?billNo=>billTransferController.current?.open(billNo):undefined} onPayBill={billNo=>{if(navigator.onLine)paymentController.current?.open(billNo);}} onPay={()=>{if(navigator.onLine)paymentController.current?.open();}} onBusy={setItemCancelBusy} onSavedChanged={async()=>{if(!await refreshAffected(selectedSession?.id))throw new Error('Chưa đồng bộ được thay đổi món.');}} sendDisabled={!online||sending||paymentPending||transferPending||tablePending||menuPending||billPending||cancelTablePending||itemCancelBusy||(!pending&&((!count&&!currentOrders.some(orderNeedsNotice))||!lastSync||unavailableDraft))||!!pending&&pending.tableId!==selected.id} feedback={<><OfflineNotice online={online} lastSync={lastSync}/>{pendingPaymentAmount&&pendingPaymentAmount.tableId!==selected.id&&<aside className="notice" role="status">Thanh toán {placeName(pendingPaymentAmount.tableId)} đang chờ. Mở Kiểm tra thanh toán để đối chiếu.</aside>}{error&&<aside className="notice error-notice" role="alert">{error}</aside>}{syncError&&<aside className="notice error-notice" role="alert">{syncError}</aside>}{unavailableDraft&&!pending&&<aside role="alert" className="notice error-notice">Có món đã hết hoặc ngừng bán. Chọn lại trước khi gửi.</aside>}{pending&&!sending&&!pending.selection&&<aside className="notice" role="status">Đơn chờ xác nhận — {placeName(pending.tableId)}. Giữ nguyên yêu cầu để tránh trùng đơn.</aside>}</>}/>}
 <div className="pos-legacy-operations"> <TableActions label={selected&&selected.id<0?'Thao tác đơn':'Thao tác bàn'} key={`table-actions:${session!.user.id}`} visible={(canTransfer||canSplit||canCancelTable)&&!!((selected&&currentOrders.length)||transferPending||billMovePending||linkPending||cancelTablePending)} active={view==='service'} pending={transferPending||billMovePending||linkPending||cancelTablePending} title={selected?.name??'Yêu cầu chờ'}>
 {profile.linked_tables&&canTransfer&&canSplit&&<TableLinkPanel key={`table-link:${session!.user.id}`} userId={session!.user.id} table={selected&&selected.id>0&&selected.service_type!=='takeaway'?selected:null} tables={tables} sessions={sessions} disabled={!online||cancelTablePending||itemCancelBusy||tablePending||menuPending||paymentPending||transferPending||billMovePending||billTablePending||!!pending||sending||!!syncError||!lastSync||Object.values(drafts).some(d=>Object.values(d).some(n=>n>0))} onPending={setLinkPending} onChanged={async()=>{await refresh(true);if(!lastRefreshOk.current)throw new Error('Chưa đồng bộ được nhóm bàn. Giữ nguyên mã và Thử lại cùng mã gộp bàn.');}}/>}
 {canTransfer&&<TransferPanel key={`transfer:${session!.user.id}`} userId={session!.user.id} table={selected&&selected.id>0&&!selectedSession?.member_table_ids?.length?selected:null} tables={dineTables} sessions={sessions} disabled={cancelTablePending||itemCancelBusy||billPending||tablePending||menuPending||paymentPending||!!pending||sending||!!syncError||!lastSync||Object.values(drafts).some(d=>Object.values(d).some(n=>n>0))} onPending={setTransferPending} onTransferred={async id=>{await refresh(true);if(!lastRefreshOk.current)throw new Error('Chưa đồng bộ được bàn sau khi chuyển. Giữ mã và thử lại cùng yêu cầu.');setSelected(tables.find(t=>t.id===id)??null);}}/>}
 {canSplit&&<BillPanel key={`bill-move:${session!.user.id}`} userId={session!.user.id} table={selected} sessions={sessions} disabled={cancelTablePending||itemCancelBusy||tablePending||menuPending||paymentPending||transferPending||billTablePending||linkPending||sending||!!pending||!!syncError||!lastSync||Object.values(drafts).some(d=>Object.values(d).some(n=>n>0))} onPending={setBillPending} onChanged={async id=>{await refresh(true);if(!lastRefreshOk.current)throw new Error('Chưa đồng bộ được dữ liệu bill. Giữ nguyên yêu cầu đang chờ và thử lại cùng mã nếu có.');if(id)setSelected(tables.find(t=>t.id===id)??null);}}/>}
 {canCancelTable&&<CancelTablePanel restrictServedCancellation={['phuc_vu','thu_ngan','bep'].includes(profile.role)} key={`cancel-table:${session!.user.id}`} userId={session!.user.id} table={selected} sessions={sessions} disabled={itemCancelBusy||tablePending||menuPending||paymentPending||transferPending||billPending||sending||!!pending||!!syncError||!lastSync||Object.values(drafts).some(d=>Object.values(d).some(n=>n>0))} onPending={setCancelTablePending} onChanged={async()=>{await refresh(true);if(!lastRefreshOk.current)throw new Error('Chưa đồng bộ sau khi hủy đơn. Giữ mã và thử lại cùng yêu cầu.');}} onCancelled={()=>{setSelected(null);setView('service');setTableSearch('');setTableFilter('all');}} onMessage={setMessage}/>}
 </TableActions></div>
 {canTransfer&&canSplit&&<BillTransferPanel ref={billTransferController} key={`bill-transfer:${session!.user.id}`} userId={session!.user.id} table={selectedCanonical} tables={canonicalTables} sessions={sessions} disabled={!online||sending||paymentPending||transferPending||tablePending||menuPending||billMovePending||linkPending||cancelTablePending||itemCancelBusy||!!pending||!!syncError||!lastSync||Object.values(drafts).some(d=>Object.values(d).some(n=>n>0))} onPending={setBillTablePending} onChanged={async id=>{await refresh(true);if(!lastRefreshOk.current)throw new Error('Đã nhận chuyển bill nhưng chưa đồng bộ. Thử lại cùng mã để kiểm tra.');setSelected(tables.find(t=>t.id===id)??null);setPosScreen('order');setView('service');}}/>}
 <PaymentModal onConfirmed={({sessionId,tableId,itemIds})=>{
  if(selected?.id!==tableId||view!=='service'||pending||syncError||Object.values(drafts[tableId]??{}).some(n=>n>0))return false;
  const current=sessions.find(s=>s.table_id===tableId);
  const paid=new Set(itemIds);
  if(!current||current.id!==sessionId||current.orders.some(o=>o.order_items.some(i=>!i.paid&&!i.cancelled_at&&!paid.has(i.id))))return false;
  setSettling(sessionId);
  setSelected(null);
  return true;
 }} onClosePaid={(sessionId,tableId)=>{if(selected?.id===tableId&&!syncError&&lastRefreshOk.current&&!pending&&!Object.values(drafts[tableId]??{}).some(n=>n>0)&&!sessions.some(s=>s.id===sessionId||s.table_id===tableId)){setSelected(null);setView('service');}}} compact={!!selected} ref={paymentController} onPendingAmount={setPendingPaymentAmount} onReady={setPaymentReady} key={session!.user.id} userId={session!.user.id} table={selected} sessions={sessions} canPay={canPay} canDiscount={canDiscount} manualAllowed={profile.role==='admin'&&canDiscount} hasDraft={currentOrders.some(orderNeedsNotice)||!online||cancelTablePending||itemCancelBusy||billPending||tablePending||menuPending||transferPending||!!count||!!pending||!!syncError||!lastSync} onPending={setPaymentPending} onPaid={async()=>{try{await refresh(true);}finally{if(identity.current===session?.user.id)setSettling(null);}if(!lastRefreshOk.current)throw new Error('Đã nhận thanh toán, chờ đồng bộ. Thử lại cùng mã, không thu tiền lần nữa.');}} receiptRequest={receiptRequest} onReceiptError={setError}/>
 </div>
 {canServeDrinks&&<DrinksPanel key={session!.user.id} active={view==='drinks'} online={online} realtimeReady={realtimeStatus.orders} revision={drinkRevision} manualRevision={drinkManualRevision} useLegacyBadge={sharedDrinkCount===undefined&&!!lastSync} onQueueCount={updateDrinkCount}/>}
 {view==='kitchen'&&<div className="kitchen-page"><p id="kitchen-swipe-help" className="visually-hidden">Vuốt đơn sang trái hoặc phải để hoàn thành.</p><KitchenImageArea store={imageStore} scopeKey={imageScope} realtimeReady={realtimeStatus.images} userId={session!.user.id} canRead={permitted(profile,'kitchen_images.read')} canUpload={permitted(profile,'kitchen_images.upload')} canComplete={canComplete} online={online} history={history} tabs={<><button aria-pressed={!history} onClick={()=>setHistory(false)}>Đang làm ({cooking.length})</button><button aria-pressed={history} onClick={()=>setHistory(true)}>Lịch sử</button>{canComplete&&<KitchenPushControl user={session!.user.id} online={online} onBusy={setBusy}/>}</>} normalCards={kitchen.map((o,index)=>({id:o.id,created_at:o.created_at,content:<SwipeOrderCard disabled={!online||!!history||!canComplete||!!completing||cancelTablePending||itemCancelBusy||!!syncError} onComplete={beforeRemove=>complete(o.id,beforeRemove)} className={`kitchen-card ${!history&&index===0?'first-order':''}`} key={o.id}><div className="order-heading"><TicketTitle title={kitchenFulfillmentTitle(o,kitchenPlace(o))}/>{history?<span>{new Date(o.created_at).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'})}</span>:<TicketClock at={o.created_at} station="kitchen"/>}</div><KitchenOrderLines order={o} place={kitchenPlace(o)}/>{!history&&canComplete&&<button data-complete-ticket className="primary" disabled={!online||!!completing||cancelTablePending||itemCancelBusy||!!syncError} onClick={()=>void complete(o.id)}>Xong</button>}</SwipeOrderCard>}))}/></div>}
 {permitted(profile,'employees.manage')&&view==='employees'&&<div className="management-page"><React.Suspense fallback={<LoadingIndicator label="Đang tải quản lý nhân viên"/>}><EmployeeManagement key={`employees:${session!.user.id}`} userId={session!.user.id} active>
  {['admin','admin_phu'].includes(profile.role)&&<button disabled={busy||locked} onClick={()=>setChangingPassword(true)}>Đổi mật khẩu</button>}
 </EmployeeManagement></React.Suspense></div>}
 {permitted(profile,'tables.manage')&&<div className="management-page" hidden={view!=='tables'}><TableManagement key={`tables:${session!.user.id}`} userId={session!.user.id} active={view==='tables'} disabled={menuPending||cancelTablePending||itemCancelBusy||billPending||paymentPending||transferPending||!!pending||sending||Object.values(drafts).some(d=>Object.values(d).some(n=>n>0))} onPending={setTablePending} onSaved={()=>refresh(true,true)}/></div>}
 {permitted(profile,'menu.manage')&&<div className="management-page" hidden={view!=='menu'}> {profile.quick_notes&&['admin','admin_phu'].includes(profile.role)&&<QuickNoteSettings key={session!.user.id} value={profile.quick_notes} onSaved={saved=>setProfile(previous=>previous?{...previous,quick_notes:saved}:previous)}/>}
 <MenuPanel catalog={groupCatalog} groupError={groupError} onGroupsSaved={refreshGroups} key={`menu:${session!.user.id}`} active={view==='menu'} userId={session!.user.id} disabled={tablePending||cancelTablePending||itemCancelBusy||billPending||paymentPending||transferPending||!!pending||sending||Object.values(drafts).some(d=>Object.values(d).some(n=>n>0))} onPending={setMenuPending} onSaved={()=>refresh(true,true)}/></div>}
 {(permitted(profile,'reports.read')||permitted(profile,'reports.operations'))&&(loadedViews.revenue||view==='revenue')&&<div className="management-page" hidden={view!=='revenue'}><DeferredPanel onBack={()=>navigate('service')}>{profile?.role==='thu_ngan'?<CashierReport key={session!.user.id} active={view==='revenue'} userId={session!.user.id} tables={tables} online={online}/>:<RevenuePanel canSyncSheets={profile.role==='admin'} serverReports={profile.dashboard_aggregates===true} key={`revenue:${session!.user.id}`} active={view==='revenue'} userId={session!.user.id} tables={tables} online={online}/>}</DeferredPanel></div>}
 {permitted(profile,'audit.read')&&(loadedViews.audit||view==='audit')&&<div className="management-page" hidden={view!=='audit'}><DeferredPanel onBack={()=>navigate('service')}><AuditPanel active={view==='audit'}/></DeferredPanel></div>}
 {canReadInvoices&&(loadedViews.invoices||view==='invoices')&&<div className="management-page" hidden={view!=='invoices'}><DeferredPanel onBack={()=>navigate('service')}><InvoiceHistory key={`invoices:${session!.user.id}`} active={view==='invoices'} disabled={paymentPending} ownOnly={!permitted(profile,'receipts.read_all')} onOpen={id=>{setError('');setReceiptRequest(r=>({id,key:(r?.key??0)+1}));}}/></DeferredPanel></div>}
 </>}
 </main></div></PresetContext.Provider>;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>);
