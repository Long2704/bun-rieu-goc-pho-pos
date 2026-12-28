import {useEffect,useRef,useState} from 'react';
import {sendRow} from './pos-sheets';

const env=(import.meta as ImportMeta & {env:Record<string,string>}).env;
const id=env.VITE_POS_SHEET_ID,client=env.VITE_GOOGLE_CLIENT_ID;
export const sheetsEnabled=Boolean(id&&client);
type OAuth={initTokenClient:(options:{client_id:string;prompt:string;scope:string;callback:(res:{access_token?:string;error?:string})=>void;error_callback:(e:{type?:string})=>void})=>{requestAccessToken:()=>void}};
const oauth=()=>(window as Window & {google?:{accounts:{oauth2:OAuth}}}).google?.accounts.oauth2;
let loading:Promise<void>|undefined;
function loadGoogle(){
 if(oauth())return Promise.resolve();
 if(!loading)loading=new Promise<void>((resolve,reject)=>{
  const script=document.createElement('script');
  const timer=setTimeout(()=>reject(),15000);
  script.src='https://accounts.google.com/gsi/client';
  script.onload=()=>{clearTimeout(timer);if(oauth())resolve();else reject();};
  script.onerror=()=>{clearTimeout(timer);script.remove();reject();};
  document.head.append(script);
 }).finally(()=>{loading=undefined;});
 return loading;
}
export function SheetsButton({row}:{row:number[]|null}){
 const [msg,status]=useState(''),[busy,setBusy]=useState(false),[fallback,show]=useState(false);
 const controller=useRef<AbortController|null>(null);
 useEffect(()=>{
  let current=true;
  status('');show(false);setBusy(false);
  if(row&&sheetsEnabled&&!oauth()){
   setBusy(true);status('Đang tải đăng nhập Google…');
   loadGoogle().then(()=>{if(current)status('');},()=>{
    if(current){status('Không tải được accounts.google.com. Kiểm tra mạng hoặc tiện ích chặn nội dung.');show(true);}
   }).finally(()=>{if(current)setBusy(false);});
  }
  return ()=>{current=false;controller.current?.abort();};
 },[row]);
 if(!sheetsEnabled)return null;
 function sync(){
  if(!row){status('Chọn trọn một ngày và xuất Excel trước khi đồng bộ.');return;}
  const google=oauth();
  if(!google){
   setBusy(true);
   loadGoogle().then(()=>status('Đã tải Google. Bấm đồng bộ để đăng nhập.'),()=>status('Không tải được accounts.google.com. Kiểm tra mạng hoặc tiện ích chặn nội dung.')).finally(()=>setBusy(false));
   return;
  }
  const request=new AbortController();controller.current=request;
  const fail=(message:string)=>{
   if(request.signal.aborted)return;
   request.abort();status(message);setBusy(false);show(true);
  };
  show(false);setBusy(true);status('Chọn tài khoản Google có quyền sửa sổ Giá Vốn.');
  try{
   google.initTokenClient({client_id:client,scope:'https://www.googleapis.com/auth/spreadsheets',
    prompt:'select_account',
    error_callback:e=>fail(e.type==='popup_failed_to_open'?'Chrome không mở được cửa sổ Google. Cho phép cửa sổ bật lên cho trang POS.':
     e.type==='popup_closed'?'Cửa sổ Google đã đóng trước khi POS nhận quyền.':'Google không mở được đăng nhập. '+(e.type||'')),
    callback:async res=>{
     if(request.signal.aborted)return;
     if(!res.access_token)return fail(res.error==='access_denied'?'Google chưa cấp quyền. Chọn Gmail được phép thử nghiệm và cấp quyền Sheets.':'Google không cấp quyền. '+(res.error||''));
     status('Đang đối chiếu ngày trong Sheets…');
     try{const message=await sendRow(id,res.access_token,row,request.signal);if(!request.signal.aborted){status(message);setBusy(false);}}
     catch(e){fail(e instanceof Error?e.message:'Kiểm tra lại trang POS.');}
    }
   }).requestAccessToken();
  }catch{fail('Không khởi động được đăng nhập Google. Kiểm tra quyền mở cửa sổ bật lên.');}
 }
 async function copy(){
  if(!row)return;
  const day=String(row[0]);
  try{
   await navigator.clipboard.writeText(row.slice(0,17).join('\t'));
   status('Dán vào cột B ngày '+day.slice(6)+'/'+day.slice(4,6)+'/'+day.slice(0,4)+' trên tab POS. Giữ nguyên S và nhập '+row[17]+' vào T (riêu thêm).');
  }catch{status('Chrome chưa cho phép sao chép. Kiểm tra quyền bộ nhớ tạm.');}
 }
 return <><button type="button" disabled={busy} onClick={sync}>Đồng bộ Google Sheets</button>
 {fallback&&row&&!busy&&<button type="button" onClick={copy}>Sao chép B–R</button>}
 {msg&&<span role="status" style={{flexBasis:'100%',fontSize:14}}>{msg}</span>}</>;
}
