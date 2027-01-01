// Preserve both ordinary menu IDs, station routing and stock counts.
// A promotion is only valid for a matched pair on the same unpaid bill.
export const savings = 4000;
export const comboDrinks = ['Pepsi','7Up','Sting','Ô long','Trà C2','Trà xanh 0 độ','Nước sâm','Sữa đậu nành'];
const norm=(s:string)=>s.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
const sodas=new Set(comboDrinks.map(norm));
export function eligible(item:{price:number;name:string}){
 if(item.price===58000 && /^(bún riêu|canh bún) truyền thống$/.test(norm(item.name)))return 'bowl';
 if(item.price===15000 && sodas.has(norm(item.name)))return 'drink';
 return null;
}
const tag=/(?:^|\n)\[Combo 69K x([1-9]\d?)\]$/;
export function tagged(note=''){return Number(tag.exec(note)?.[1]??0)}
export function plain(note=''){return note.replace(tag,'').trim()}
export function mark(note:string,n:number){return [plain(note),n?'[Combo 69K x'+n+']':''].filter(Boolean).join('\n')}
type Line={name:string;price:number;qty:number;note?:string;bill_no?:number;paid?:boolean;cancelled_at?:string|null};
export function combo(lines:Line[]){
 const bills=new Map<number,{bowl:number;drink:number}>();
 for(const line of lines){
  if(line.paid||line.cancelled_at||!line.note||line.qty<=0)continue;
  const n=Math.min(tagged(line.note),line.qty);
  if(!n)continue;
  const key=line.bill_no??1,part=eligible(line);
  if(!part)continue;
  const b=bills.get(key)??{bowl:0,drink:0};
  b[part]+=n;bills.set(key,b);
 }
 let pairs=0,unpaired=0;
 for(const b of bills.values()){pairs+=Math.min(b.bowl,b.drink);unpaired+=Math.abs(b.bowl-b.drink)}
 return {pairs,unpaired,discount:savings*pairs};
}

// Editing kitchen instructions must not remove an existing promotion.
export function keepCombo(original:string|undefined,text:string,qty=99){
 const n=Math.min(tagged(original),qty);
 if(!n)return text;
 return [text.replace(tag,''),'[Combo 69K x'+n+']'].filter(Boolean).join('\n');
}
export function editable(note=''){return note.replace(tag,'')}
