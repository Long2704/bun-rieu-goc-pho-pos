import {useEffect,useRef,useState} from 'react';
import {sendRow} from './pos-sheets';

const env=(import.meta as ImportMeta & {env:Record<string,string>}).env;
const id=env.VITE_POS_SHEET_ID,client=env.VITE_GOOGLE_CLIENT_ID;
export const sheetsEnabled=Boolean(id&&client);
type OAuth={initTokenClient:(options:{client_id:string;scope:string;callback:(res:{access_token?:string})=>void;error_callback:()=>void})=>{requestAccessToken:()=>void}};
const oauth=()=>(window as Window & {google?:{accounts:{oauth2:OAuth}}}).google?.accounts.oauth2;
export function SheetsButton({row}:{row:number[]|null}){
 const [msg,status]=useState(''),[busy,setBusy]=useState(false);
 const controller=useRef<AbortController|null>(null);
 useEffect(()=>()=>controller.current?.abort(),[]);
 if(!id||!client)return null;

 async function sync(){
  if(!row){status('Chọn trọn một ngày, bấm Xuất Excel và kiểm tra tổng hóa đơn.');return;}
  if(!id||!client){
   status('Thiếu cấu hình Google Sheets.');return;
  }
  const fail=()=>{status('Chưa kết nối Google. Thử lại.');setBusy(false);};
  if(!oauth()){
   setBusy(true);const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';
   script.onload=()=>{status('Bấm lại để chọn tài khoản Google.');setBusy(false);};script.onerror=fail;document.head.append(script);return;
  }
  status('');setBusy(true);const request=new AbortController();controller.current=request;
  oauth()!.initTokenClient({client_id:client,scope:'https://www.googleapis.com/auth/spreadsheets',error_callback:fail,callback:async res=>{
   if(request.signal.aborted)return;
   if(!res.access_token)return fail();
   try{status(await sendRow(id,res.access_token,row,request.signal));}
   catch(e){status(e instanceof Error?e.message:'Kiểm tra lại trang POS.');}finally{setBusy(false);}
  }}).requestAccessToken();
 }
 return <><button type="button" disabled={busy} onClick={sync}>Đồng bộ Google Sheets</button>{msg&&<span role="status">{msg}</span>}</>;
}
