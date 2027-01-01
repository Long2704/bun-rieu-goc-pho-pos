import {build} from 'esbuild';
import assert from 'node:assert/strict';
const {outputFiles}=await build({entryPoints:['src/combo.ts'],bundle:true,write:false,format:'esm'});
const {combo,mark,keepCombo,editable,comboDrinks}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'));
const a={name:'Bún riêu truyền thống',price:58000,qty:1,note:mark('Ít bún',1)};
const b={name:'Pepsi',price:15000,qty:1,note:mark('',1)};
for(const name of ['Nước sâm','Sữa đậu nành'])assert.ok(comboDrinks.includes(name));
for(const drink of comboDrinks)for(const name of [a.name,'Canh bún truyền thống']){
 assert.equal(combo([{...a,name},{...b,name:drink}]).discount,4000);
}
for(const change of [{name:'Đầy đủ'},{paid:true},{bill_no:2},{cancelled_at:'today'},{note:''},{price:60000}]){
 assert.equal(combo([{...a,...change},b]).discount,0);
}
assert.equal(combo([a,{...b,name:'Trà đá'}]).discount,0);
assert.equal(combo([{...a,qty:4},{...b,qty:3}]).pairs,1);
assert.equal(combo([a,b,{...a,bill_no:2},{...b,bill_no:2}]).discount,8000);
assert.equal(combo([a,b,b]).unpaired,1);
assert.equal(editable(keepCombo(a.note,'Không hành')),'Không hành');
assert.equal(combo([{...a,note:keepCombo(a.note,'Không hành')},b]).pairs,1);
console.log('PASS combo pricing, sides, split bills, notes and exclusions');
