import {createContext,useState} from 'react';
import {supabase} from '../supabase';
import './quick-notes.css';

export type Presets={food:string[];drinks:string[];revision:number};
export const defaults:Presets={
 food:['Không hành','Không cay','Ít bún','Nhiều bún','Không huyết','Nước riêng'],
 drinks:['Ít đá','Không đá','Đá riêng','Ít đường','Không đường'],revision:0
};
export const PresetContext=createContext(defaults);
function lines(value:string){return value.split('\n').map(line=>line.trim()).filter(Boolean);}

export default function QuickNoteSettings({value,onSaved}:{value:Presets;onSaved:(saved:Presets)=>void}){
 const [draft,setDraft]=useState<{food:string;drinks:string;revision:number}>();
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState(false);
 const current=draft??{food:value.food.join('\n'),drinks:value.drinks.join('\n'),revision:value.revision};
 async function save(){
  if(!supabase||busy||!draft)return;
  const food=lines(draft.food),drinks=lines(draft.drinks);
  for(const list of [food,drinks]){
   if(list.length>20||list.some(text=>text.length>60||text.includes(','))||new Set(list.map(text=>text.toLowerCase())).size!==list.length){
    setMessage('Mỗi nhóm tối đa 20 dòng. Mỗi dòng tối đa 60 ký tự, không trùng và không chứa dấu phẩy.');return;
   }
  }
  setBusy(true);
  try{
   const {data,error}=await supabase.rpc('save_quick_notes',{p_food:food,p_drinks:drinks,p_revision:draft.revision});
   if(error||!data){
    setMessage(error && ['PT409','40001'].includes(error.code)?'Có thay đổi từ máy khác. Bấm Đồng bộ rồi chọn Bỏ chỉnh sửa để xem bản mới.':'Chưa lưu được. Kiểm tra kết nối và quyền Admin.');
    return;
   }
   onSaved(data);setDraft(undefined);setMessage('Đã lưu ghi chú nhanh.');
  }catch{setMessage('Chưa xác nhận lưu. Bấm Đồng bộ để kiểm tra.');}
  finally{setBusy(false);}
 }
 return <details className="preset-settings">
  <summary>Ghi chú nhanh</summary>
  <p>Mỗi dòng là một nút. Xóa dòng để bỏ nút đó.</p>
  {(['food','drinks'] as const).map(key=><label key={key}>{key==='food'?'Món ăn':'Nước uống'}
   <textarea rows={6} disabled={busy} value={current[key]} onChange={e=>{setMessage('');setDraft({...current,[key]:e.target.value});}}/>
  </label>)}
  <button type="button" className="primary" disabled={!draft||busy} onClick={save}>Lưu ghi chú nhanh</button>
  <button type="button" disabled={!draft||busy} onClick={()=>{setDraft(undefined);setMessage('');}}>Bỏ chỉnh sửa</button>
  {message&&<p role="status">{message}</p>}
 </details>;
}
