import {mockAccess,mockLegacyMenuGroups} from './support/access.mjs';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
try{
const context=await browser.newContext({viewport:{width:390,height:844}});
const menu=[{id:'food',name:'Bún riêu truyền thống',price:58000,category:'bun',is_out:false},{id:'drink',name:'Trà đá',price:3000,category:'do_uong',is_out:false}];
const order=(table,id)=>({id:'order'+id,session_id:'s'+table,request_id:'req'+id,status:'cooking',kitchen_relevant:true,created_at:new Date().toISOString(),order_items:menu.map((m,n)=>({...m,id:`line${id}-${n}`,qty:1,note:n?'':'Không hành',paid:false,bill_no:1}))});
let sessions=[{id:'s1',table_id:1,orders:[order(1,1)]},{id:'s2',table_id:2,orders:[order(2,2)]},{id:'s3',table_id:3,orders:[order(3,3)]}];
let bills=[],attempts=[],lostResponse=true,receiptUnavailable=false,role='chu',stale=false,receiptReads=0;
await context.routeWebSocket('**/realtime/v1/websocket**',socket=>socket.close());
 let holdSync=false,releaseSync,ackedAt,failSync=false;
 await context.route((process.env.POS_TEST_SUPABASE_URL||'https://uiwzinyckukaqlbznnam.supabase.co')+'/**',async route=>{if(await mockLegacyMenuGroups(route))return;
 if(route.request().url().includes("/rpc/list_drink_tickets"))return route.fulfill({json:[]});
 const req=route.request(),u=new URL(req.url());let body;
 if(u.pathname==='/auth/v1/token')body={access_token:'test-access-token',refresh_token:'test-refresh-token',token_type:'bearer',expires_in:3600,user:{id:'payment-test-user',email:'test@example.com',aud:'authenticated',role:'authenticated'}};
 else if(u.pathname==='/auth/v1/user')body={id:'payment-test-user',email:'test@example.com'};
 else if(u.pathname==='/rest/v1/rpc/get_my_access')body=mockAccess({name:'Chủ quán kiểm thử',role});
 else if(u.pathname==='/rest/v1/menu_items')body=menu;
 else if(u.pathname==='/rest/v1/restaurant_tables')body=Array.from({length:60},(_,i)=>({id:i+1,name:`Bàn ${i+1}`}));
 else if(u.pathname==='/rest/v1/table_sessions'){
  if(holdSync&&ackedAt)await new Promise(resolve=>releaseSync=resolve);
  if(failSync&&ackedAt){failSync=false;return route.fulfill({status:400,json:{message:'Snapshot unavailable'}});}
  body=sessions.filter(s=>!s.closed);
 }
 else if(u.pathname==='/rest/v1/orders')body=sessions.flatMap(s=>s.orders.filter(o=>o.status==='cooking').map(o=>({...o,table_sessions:{table_id:s.table_id,closed_at:s.closed?'2026-10-27':null}})));
 else if(u.pathname==='/rest/v1/rpc/pay_bill'){
  const p=req.postDataJSON();attempts.push(p);
  if(stale){stale=false;return route.fulfill({status:400,json:{code:'P0001',message:'Danh sách món đã thay đổi. Đồng bộ và kiểm tra lại trước khi thanh toán.'}});}
  let b=bills.find(b=>b.request_id===p.p_request_id);
  if(!b){
   const s=sessions.find(s=>s.id===p.p_session_id);const lines=s.orders.flatMap(o=>o.order_items).filter(i=>!i.paid&&i.bill_no===p.p_bill_no);
   assert.deepEqual([...p.p_expected_item_ids].sort(),lines.map(i=>i.id).sort());
   const gross=lines.reduce((n,i)=>n+i.qty*i.price,0),discount=p.p_discount_type==='percent'?Math.round(gross*p.p_discount_value/100):p.p_discount_value;
   b={id:'bill'+(bills.length+1),invoice_no:bills.length+1,request_id:p.p_request_id,table_no:s.table_id,gross,discount,total:gross-discount,method:p.p_method,cash_received:p.p_cash_received,change_due:p.p_method==='cash'?p.p_cash_received-(gross-discount):0,paid_at:new Date().toISOString(),bill_items:structuredClone(lines)};
   bills.push(b);lines.forEach(i=>i.paid=true);s.closed=s.orders.every(o=>o.order_items.every(i=>i.paid));
  }
  if(lostResponse){lostResponse=false;return route.fulfill({status:503,json:{message:'Simulated payment acknowledgement lost'}});}
  ackedAt=Date.now();body=b.id;
 }
 else if(u.pathname==='/rest/v1/bills'){
  if(u.searchParams.has('id')){receiptReads++;if(receiptUnavailable)return route.fulfill({status:503,json:{message:'Receipt unavailable'}});body=bills.find(b=>'eq.'+b.id===u.searchParams.get('id'));}
  else body=[...bills].reverse();
 }
 else throw new Error('Unexpected network '+u.pathname);
 await route.fulfill({status:200,json:body});
});
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));

async function management(name){if(await page.getByRole('button',{name:'Quay lại danh sách bàn',exact:true}).isVisible())if(await page.getByRole('button',{name:'Quay lại danh sách bàn',exact:true}).isVisible())await page.getByRole('button',{name:'Quay lại danh sách bàn',exact:true}).click();const control=page.locator('.management-menu');if(!await control.evaluate(e=>e.open))await control.locator('summary').click();await page.getByRole('button',{name,exact:true}).click();}
async function tableActions(){const control=page.locator('.table-operations');if(!await control.evaluate(e=>e.open))await control.locator('summary').click();}
await page.goto(process.env.POS_TEST_URL||'http://localhost:5173');await page.getByLabel('Tên đăng nhập',{exact:true}).fill('test@example.com');await page.getByLabel('Mật khẩu',{exact:true}).fill('fake-test-password');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
await page.getByRole('button',{name:/^Bàn 1 /}).click();await page.getByRole('button',{name:'Thanh toán',exact:true}).click();
let dialog=page.getByRole('dialog');await dialog.waitFor();
const rebate=dialog.locator('.manual-rebate');
await rebate.locator('summary').click();
await rebate.getByText('10%',{exact:true}).click();
assert.match(await dialog.locator('.payment-amount>strong').innerText(),/54\.900/);
const exact=dialog.locator('.cash-options button').first();
assert.equal(await exact.innerText(),'54.900đ');
assert.equal(await dialog.locator('#payment-cash').getAttribute('placeholder'),'54.900đ');
await dialog.getByRole('button',{name:'100.000đ',exact:true}).click();
assert.equal(await dialog.locator('.payment-change strong').innerText(),'45.100đ');
await rebate.getByText('5%',{exact:true}).click();
assert.equal(await dialog.locator('.payment-change strong').innerText(),'42.050đ');
await exact.click();
assert.equal(await dialog.locator('.payment-change strong').innerText(),'0đ');
await rebate.locator('input').fill('101');
assert.ok(await dialog.locator('button[type=submit]').isDisabled());
await rebate.locator('select').selectOption('amount');
await rebate.locator('input').fill('61001');
assert.ok(await dialog.locator('button[type=submit]').isDisabled());
await rebate.locator('input').fill('10000');
assert.match(await dialog.locator('.payment-amount>strong').innerText(),/51\.000/);
assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
await rebate.getByText('Xóa',{exact:true}).click();
await rebate.locator('summary').click();
await dialog.getByLabel(/Tiền khách đưa/).fill('50');
assert.equal(await dialog.getByRole('button',{name:'Xác nhận thu tiền mặt',exact:true}).isEnabled(),true);
await dialog.getByLabel(/Tiền khách đưa/).fill('100');assert.match(await dialog.innerText(),/39\.000đ/);
await dialog.getByRole('button',{name:'Xác nhận thu tiền mặt',exact:true}).click();
await dialog.getByRole('button',{name:'Thử lại cùng mã',exact:true}).waitFor();
await page.reload();await page.getByRole('button',{name:'Thử lại cùng mã',exact:true}).click();
await dialog.waitFor({state:'hidden'});assert.equal(receiptReads,0);
assert.equal(bills.length,1);assert.equal(bills[0].discount,0);assert.equal(attempts[0].p_discount_value,0);assert.equal(attempts[0].p_discount_type,'amount');assert.equal(attempts.length,2);assert.equal(attempts[0].p_request_id,attempts[1].p_request_id);
if(process.env.POS_SCREENSHOT_DIR)await page.screenshot({path:process.env.POS_SCREENSHOT_DIR+'/receipt-no-print-mobile.png',fullPage:true});
assert.equal(bills[0].total,61000);assert.equal(bills[0].change_due,39000);assert.equal(bills[0].bill_items[0].note,'Không hành');
assert.equal(await page.getByRole('button',{name:'In hóa đơn',exact:true}).count(),0);
await page.getByRole('button',{name:/^Bàn 1 /}).waitFor();assert.match(await page.getByRole('button',{name:/^Bàn 1 /}).innerText(),/Trống/);
await page.getByRole('button',{name:/^Bếp \(/}).click();assert.equal(await page.locator('.kitchen-card').count(),3);
await page.getByRole('button',{name:'Phục vụ',exact:true}).click();await page.getByRole('button',{name:/^Bàn 2 /}).click();await page.getByRole('button',{name:'Thanh toán',exact:true}).click();
await dialog.getByRole('button',{name:'Chuyển khoản',exact:true}).click();
receiptUnavailable=true;
await dialog.getByRole('button',{name:'Xác nhận đã nhận chuyển khoản',exact:true}).click();
await dialog.waitFor({state:'hidden'});await page.getByRole('button',{name:/^Bàn 2 /}).waitFor();
assert.equal(receiptReads,0);assert.equal(bills.length,2);assert.equal(bills[1].total,61000);assert.equal(bills[1].method,'transfer');
receiptUnavailable=false;
await page.getByRole('button',{name:/^Bàn 3 /}).click();await page.getByRole('button',{name:'Thanh toán',exact:true}).click();
stale=true;await dialog.getByRole('button',{name:'Xác nhận thu tiền mặt',exact:true}).click();await dialog.getByText('Danh sách món đã thay đổi.',{exact:false}).waitFor();
assert.equal(bills.length,2);assert.equal(await dialog.locator('.payment-amount>strong').count(),0);assert.match(await dialog.locator('.payment-amount').innerText(),/Kiểm tra lại đơn/);assert.equal(await page.evaluate(()=>localStorage.getItem('goc-pho-payment-v1:payment-test-user')),null);
await dialog.getByRole('button',{name:'Đóng',exact:true}).click();
await management('Hóa đơn gần đây');await page.getByRole('button',{name:/Bàn 1 · Bill 1/}).click();await page.getByRole('heading',{name:'Hóa đơn đã thanh toán',exact:true}).waitFor();
assert.equal(receiptReads,1);assert.match(await dialog.innerText(),/Không hành/);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
await dialog.getByRole('button',{name:'Đóng',exact:true}).click();
role='phuc_vu';await page.reload();await page.getByRole('button',{name:/^Bàn 3 /}).click();await page.getByRole('button',{name:'Thanh toán',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Thanh toán',exact:true}).count(),1);
sessions=Array.from({length:60},(_,i)=>({id:'s'+(i+1),table_id:i+1,orders:[order(i+1,100+i)]}));
sessions[39].orders[0].order_items[1].bill_no=2;
await page.reload();
const card=id=>page.locator('[data-table-id="'+id+'"]').first();
await card(39).waitFor();
await page.getByLabel('Tìm bàn').fill('Bàn');
await page.getByRole('button',{name:/^Có khách/}).first().click();
await card(39).evaluate(el=>el.scrollIntoView({block:'center'}));
await page.waitForTimeout(400);
const y=async()=>Math.round((await card(39).boundingBox()).y);
const before=await y();
const payCash=async()=>{
 await page.getByRole('button',{name:'Thanh toán',exact:true}).click();
 await dialog.getByRole('button',{name:'Xác nhận thu tiền mặt',exact:true}).click();
};
await card(39).click();
ackedAt=0;holdSync=true;
await payCash();
await card(39).getByText('Đã thu').waitFor({timeout:4000});
const elapsed=Date.now()-ackedAt;
await page.waitForTimeout(350);
const after=await y();
console.log({before,after,elapsed});
assert.ok(Math.abs(after-before)<4);
assert.equal(await page.getByLabel('Tìm bàn').inputValue(),'Bàn');
assert.ok(await card(39).isDisabled());
await page.waitForFunction(()=>!!localStorage.getItem('goc-pho-payment-v1:payment-test-user'));
holdSync=false;releaseSync();
await card(39).waitFor({state:'hidden'});
await card(40).click();
await payCash();
await dialog.waitFor({state:'hidden'});
assert.equal(await page.locator('.table-grid').count(),0,'another bill is still open');
assert.equal(bills.at(-1).total,58000);
const count=attempts.length;
ackedAt=0;failSync=true;
await payCash();
await dialog.getByText(/Đã thanh toán, chờ đồng bộ. Không thu thêm tiền/).waitFor({timeout:6000});
assert.equal(bills.at(-1).total,3000);
await dialog.getByRole('button',{name:'Thử lại cùng mã',exact:true}).click();
await dialog.waitFor({state:'hidden'});
await card(40).waitFor({state:'hidden'});
assert.equal(attempts.length,count+1,'reconciliation retry never re-submits the confirmed bill');
assert.equal(await page.evaluate(()=>localStorage.getItem('goc-pho-payment-v1:payment-test-user')),null);
console.log('PASS retained scroll, partial bill, read failure after confirmation, no duplicate payment');
assert.deepEqual(errors,[]);
console.log('PASS: cash validation, manual discount controls, change, persisted retry after lost payment response, no duplicate invoice, transfer without fetching receipts, stale-item rejection, kitchen retains paid orders, empty table, recent receipts, manual receipt history retained without print, mobile width, service can pay without finance administration. All network mocked; no live payments.');
}finally{await browser.close();}
