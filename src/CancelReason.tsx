export default function CancelReason({value,disabled,onChange}:{value:string;disabled:boolean;onChange:(reason:string)=>void}){
 return <label>Lý do hủy (không bắt buộc)
  <input value={value} disabled={disabled} maxLength={500} placeholder="Ví dụ: Khách đổi ý" onChange={e=>onChange(e.target.value)}/>
 </label>;
}
