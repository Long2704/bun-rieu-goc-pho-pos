import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mockAccess} from './support/access.mjs';
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
try{
 const context=await browser.newContext({viewport:{width:390,height:844}}),food={id:'food',name:'Canh bún truyền thống',category:'bun',price:58000,is_out:false},drink={id:'water',name:'7Up',category:'do_uong',price:15000,is_out:false},orders=[],saves=[],notifications=[];let abortSave=false;
 await context.route('https://uiwzinyckukaqlbznnam.supabase.co/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname;let body;
  if(path==='/auth/v1/token')body={access_token:'mock',refresh_token:'refresh',token_type:'bearer',expires_in:3600,user:{id:'staff',email:'test@example.test',aud:'authenticated',role:'authenticated'}};
  else if(path==='/auth/v1/user')body={id:'staff',email:'test@example.test'};
  else if(path.endsWith('/get_my_access'))body={...mockAccess({name:'Phục vụ',role:'phuc_vu'}),saved_menu_selections:true,permissions:[...mockAccess({role:'phuc_vu'}).permissions,'orders.cancel']};
  else if(path.endsWith('/menu_group_catalog'))body={non_kitchen_checkout:true,groups:[{id:'bun',name:'Món chính',category:'bun',sort:10},{id:'do_uong',name:'Đồ uống',category:'do_uong',sort:20}],assignments:{}};
  else if(path==='/rest/v1/menu_items')body=[food,drink];
  else if(path==='/rest/v1/restaurant_tables')body=[{id:1,name:'Bàn 1'}];
  else if(path==='/rest/v1/table_sessions')body=orders.length?[{id:'s',table_id:1,orders}]:[];
  else if(path==='/rest/v1/orders')body=orders.filter(o=>o.kitchen_relevant&&o.status==='cooking').map(o=>({...o,table_sessions:{table_id:1,closed_at:null}}));
  else if(path.endsWith('/save_menu_selection_snapshot'))return route.fulfill({status:404,json:{code:'PGRST202',message:'Legacy test server'}});
  else if(path.endsWith('/save_menu_selection')){const p=req.postDataJSON();saves.push(p);let o=orders.find(o=>o.request_id===p.p_request_id);if(!o){o={id:'o'+orders.length,session_id:'s',request_id:p.p_request_id,is_draft:true,status:'cooking',kitchen_relevant:false,created_at:new Date().toISOString(),order_items:p.p_items.map((i,n)=>({...([food,drink].find(m=>m.id===i.menu_item_id)),...i,id:'i'+orders.length+'-'+n,paid:false,bill_no:1}))};orders.push(o);}body=o.id;if(abortSave){abortSave=false;await route.abort('failed');return;}}
  else if(path.endsWith('/list_drink_tickets'))body=[];else if(path.endsWith('/notify_service_order')){const p=req.postDataJSON();notifications.push(p);const pending=orders.filter(o=>p.p_order_ids?.includes(o.id)&&o.is_draft),anchor=pending[0];for(const o of pending){if(o!==anchor){anchor.order_items.push(...o.order_items.filter(i=>i.category!=='do_uong'&&!i.cancelled_at&&!i.paid));o.order_items=o.order_items.filter(i=>i.category==='do_uong'||i.cancelled_at||i.paid);}o.is_draft=false;o.kitchen_relevant=o===anchor;o.status=o===anchor?'cooking':'done';}body=p.p_request_id;}
  else if(path.endsWith('/cancel_order_item')){const p=req.postDataJSON(),i=orders.flatMap(o=>o.order_items).find(i=>i.id===p.p_item_id);i.cancelled_at=new Date().toISOString();body=null;}
  else if(path.endsWith('/edit_saved_menu_selection')){const p=req.postDataJSON(),i=orders.flatMap(o=>o.order_items).find(i=>i.id===p.p_item_id);i.qty=p.p_qty;i.note=p.p_note;body={ok:true};}
  else throw Error('Unexpected API '+path);await route.fulfill({json:body});
 });
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(15000);const base=process.env.POS_TEST_URL||'http://localhost:5173';
 await page.goto(base);await page.getByLabel('Tên đăng nhập',{exact:true}).fill('test@example.test');await page.getByLabel('Mật khẩu',{exact:true}).fill('mock');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await page.getByRole('button',{name:/^Bàn 1 /}).click();
 const card=id=>page.locator(`.pos-product-row[data-product-id="${id}"]`),view=()=>page.getByRole('button',{name:/^Xem đơn \d/}).click();
 await page.getByText('Combo 69K',{exact:true}).click()
 await page.locator('.gp-picker').getByText('7Up',{exact:true}).click()
 assert.deepEqual(await page.locator(".gp-picker label").allInnerTexts().then(a=>a.map(x=>x.trim())),["Ghi chú tô","Ghi chú nước"])
 assert.ok(await page.locator(".gp-combo-qty").evaluate(el=>{const a=el.firstElementChild.getBoundingClientRect(),b=el.lastElementChild.getBoundingClientRect(),p=el.parentElement.getBoundingClientRect();return Math.abs(a.left+b.right-p.left-p.right)<2}))
 const notes=['Ít bún\nKhông hành','Ít đá\nLy riêng']
 for(const [i,text] of notes.entries()){
  const field=page.locator('.gp-picker textarea').nth(i)
  const [first,last]=text.split('\n')
  await field.fill(first)
  await field.press('End')
  await field.press('Enter')
  await field.pressSequentially(last)
  assert.equal(await field.inputValue(),text)
 }
 await page.locator('.gp-picker .primary').click()
 await view()
 await page.locator('[data-selection-item]').nth(1).waitFor()
 await page.reload();await page.getByRole('button',{name:/^Bàn 1 /}).click()
 await page.locator('[data-selection-item]').nth(1).waitFor()
 assert.match(await page.locator('.pos-total-line').innerText(),/69\.000/)
 assert.equal(await page.locator('.pos-saved-selection .combo-line-badge').count(),2)
 assert.ok(!(await page.locator('.pos-order-pane').innerText()).includes('[Combo 69K'))
 await page.getByRole('button',{name:'Thông báo',exact:true}).click()
 await page.locator('.table-card').waitFor()
 assert.equal(saves.length,1);assert.equal(notifications.length,1)
 assert.equal(saves[0].p_items.length,2)
 assert.deepEqual(saves[0].p_items.map(item=>item.note),notes.map(text=>text+'\n[Combo 69K x1]'))
 console.log('PASS persisted combo after reload, one save and one notification')
 await page.getByRole('button',{name:/^Bàn 1 /}).click()
 await page.locator('.pos-saved-line[data-product-id="food"]').getByRole('button',{name:'Thêm '+food.name}).click()
 const draft=page.locator('.pos-draft-row')
 await draft.locator("summary").click()
 const preset=draft.locator(".quick-notes button").first()
 await preset.click()
 assert.ok((await draft.locator("textarea").inputValue()).length>0)
 await draft.locator("summary").click()
 const bag=draft.getByRole('button',{name:/Mang về/})
 for(const value of ['true','false','true']){
  await bag.click()
  assert.equal(await bag.getAttribute('aria-pressed'),value)
 }
 await draft.locator('textarea').fill('Ít bún\nKhông hành')
 assert.equal(notifications.length,1)
 assert.equal(saves.length,1)
 await page.getByRole('button',{name:'Thông báo',exact:true}).click()
 await page.locator('.table-card').waitFor()
 assert.equal(notifications.length,2)
 assert.equal(notifications[1].p_items.length,1)
 assert.equal(notifications[1].p_items[0].is_takeaway,true)
 assert.equal(notifications[1].p_items[0].note,'Ít bún\nKhông hành')
 assert.equal(saves.length,1)
 assert.deepEqual(errors,[])
 console.log('PASS additional takeaway item, multiline note, no intermediate writes')
}finally{await browser.close()}
