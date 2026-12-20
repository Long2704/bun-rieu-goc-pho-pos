import './quick-notes.css';

const food = ['Không hành', 'Không cay', 'Ít bún', 'Nhiều bún', 'Không huyết', 'Nước riêng'];
const drinks = ['Ít đá', 'Không đá', 'Đá riêng', 'Ít đường', 'Không đường'];
const exclusive = [['Ít bún','Nhiều bún'], ['Ít đá','Không đá','Đá riêng'], ['Ít đường','Không đường']];

type Props = {
 category: string;
 note: string;
 disabled: boolean;
 onChange: (value: string) => void;
};

export default function QuickNotes({category,note,disabled,onChange}: Props) {
 const choices = category==='do_uong' ? drinks : food;
 const parts = note.split(',');
 const matches = (part:string, label:string) => part.trim().toLowerCase()===label.toLowerCase();
 return <div className="quick-notes" role="group" aria-label="Ghi chú nhanh">
  {choices.map(label=>{
   const selected = parts.some(part=>matches(part,label));
   const group = exclusive.find(options=>options.includes(label)) ?? [label];
   const remaining = parts.filter(part=>!group.some(option=>matches(part,option))).join(',').trim();
   const next = selected ? remaining : [remaining,label].filter(Boolean).join(', ');
   return <button type="button" key={label} aria-pressed={selected}
    disabled={disabled || next.length>500} onClick={()=>onChange(next)}>{label}</button>;
  })}
 </div>;
}
