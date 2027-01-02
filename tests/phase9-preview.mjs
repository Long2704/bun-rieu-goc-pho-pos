import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mockAccess} from './support/access.mjs';
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
try{
 const context=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Asia/Ho_Chi_Minh'}),errors=[],writes=[],peers=[];
 const sid='00000000-0000-0000-0000-000000000681',other='00000000-0000-0000-0000-000000000683',fresh='00000000-0000-0000-0000-000000000682';
 const meal={id:'food',name:'Bún riêu truyền thống',price:58000,category:'bun',is_out:false};
 const order=id=>({id:'order-'+id,session_id:id,request_id:id,is_draft:false,status:'cooking',kitchen_relevant:true,created_at:'2026-11-12T07:40:00Z',order_items:[{...meal,id:'line-'+id,menu_item_id:'food',qty:1,note:'Ít bún',paid:false,bill_no:1}]});
 const sessions=[1,2,4,5,6,8,9,11,12,14,15,16,18].map((n,i)=>{
 const id=sid.slice(0,-3)+String(100+n),age=[18,4,7,9,24,6,14,10,4,32,5,8,14][i];
 const opened_at=new Date(Date.parse('2026-11-12T07:19:34Z')-age*60000-i*3000).toISOString();
 const ticket={...order(id),created_at:opened_at,is_draft:n===5,status:[2,4,6,11,14,16].includes(n)?'done':'cooking'};
 ticket.ordered_by_name=i%2?'Bảo':'Linh';
 Object.assign(ticket.order_items[0],{qty:n%3+1,name:['Canh bún đầy đủ','Bún riêu truyền thống','Bún riêu đầy đủ'][n%3],note:n===1?'Ít bún, không hành\n[Combo 69K x1]':n===9?'Không huyết':'',is_takeaway:n===9||n===12});
 if(n===1)ticket.order_items.push({...ticket.order_items[0],id:'extra',qty:1,name:'Chả ốc',note:''});
 if([1,2,4,6,8,9,11,15].includes(n))ticket.order_items.push({id:'water'+n,menu_item_id:'tea',qty:2,name:'Trà đá',category:'do_uong',price:3000,paid:false,drink_done_qty:[1,4,6,9].includes(n)?2:0});
 return {id,table_id:n,opened_at,orders:[ticket]};
 });
 const links=()=>[];
 const kitchen=()=>sessions.flatMap(s=>s.orders.filter(o=>o.status==='cooking'&&!o.is_draft).map(o=>({...o,table_sessions:{table_id:s.table_id,closed_at:null}})));
 const notify=ids=>peers.forEach(({socket,joined})=>{const m=joined.get('realtime:pos:orders');if(m)for(const session_id of ids)socket.send(JSON.stringify([m[0],null,m[2],'broadcast',{event:'invalidate',payload:{version:2,session_id},type:'broadcast'}]));});
 await context.routeWebSocket('**/realtime/v1/websocket**',socket=>{const joined=new Map();peers.push({socket,joined});socket.onMessage(raw=>{const m=JSON.parse(String(raw));if(m[3]==='phx_join')joined.set(m[2],m);if(m[3]==='phx_join'||m[3]==='heartbeat')socket.send(JSON.stringify([m[0],m[1],m[2],'phx_reply',{status:'ok',response:{}}]));});});
 await context.route('https://uiwzinyckukaqlbznnam.supabase.co/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname;let body;
  if(path==='/auth/v1/token')body={access_token:'mock',refresh_token:'refresh',expires_in:3600,token_type:'bearer',user:{id:'staff',email:'staff@example.test',aud:'authenticated',role:'authenticated'}};
  else if(path==='/auth/v1/user')body={id:'staff',email:'staff@example.test'};
  else if(path.endsWith('/get_my_access'))body={...mockAccess({name:'Admin',role:'chu'}),linked_tables:true,saved_menu_selections:true,live_snapshot:true};
  else if(path.endsWith('/get_pos_live_snapshot'))body={version:1,access:{...mockAccess({name:'Admin',role:'chu'}),linked_tables:true,saved_menu_selections:true,live_snapshot:true},snapshot:{sessions,kitchen:kitchen(),links:[],drink_counts:Object.fromEntries(sessions.filter(s=>[2,8,11,15].includes(s.table_id)).map(s=>[s.id,1]))},catalog:{menu:[meal],tables:Array.from({length:18},(_,i)=>({id:i+1,name:'Bàn '+(i+1),service_type:'dine_in'}))}};
  else if(path.endsWith('/list_drink_tickets'))body=[8,4,2,1].map((age,i)=>({id:'drink'+i,place:'Bàn '+[2,8,11,15][i],queued_at:new Date(Date.parse('2026-11-12T07:19:34Z')-age*60000).toISOString(),ordered_by_name:i%2?'Linh':'Bảo',items:[{id:'tea'+i,name:['Trà đá','Nước sâm','Sữa đậu nành','Trà đá'][i],qty:i+1,target_qty:i+1,is_takeaway:i===1,note:i===0?'Ít đá':i===1?'Không đá\n[Combo 69K x1]':''}]}));
  else if(path==='/rest/v1/menu_items')body=[meal];
  else if(path==='/rest/v1/restaurant_tables')body=Array.from({length:18},(_,i)=>i+1).map(id=>({id,name:'Bàn '+id,service_type:'dine_in'}));
  else if(path.endsWith('/menu_group_catalog'))body={groups:[{id:'bun',name:'Món chính',category:'bun',sort:0}],assignments:{},non_kitchen_checkout:true};
  else if(path.endsWith('/get_linked_table_snapshot'))body={sessions,links:links()};
  else if(path==='/rest/v1/orders')body=kitchen();
  else if(path.endsWith('/get_pos_sync_delta')){const ids=req.postDataJSON().p_session_ids;body={session_ids:ids,sessions:sessions.filter(s=>ids.includes(s.id)),links:links().filter(l=>ids.includes(l.session_id)),kitchen:kitchen().filter(o=>ids.includes(o.session_id))};}
  else{writes.push(path);body=[];}
  await route.fulfill({json:body});
 });
 const page=await context.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
 await page.clock.setFixedTime(new Date('2026-11-12T07:19:34Z'));
 await page.addInitScript(()=>{
  sessionStorage.setItem('goc-pho-install-dismissed','1');
  window.__counterTimers=new Set();const set=window.setInterval.bind(window),clear=window.clearInterval.bind(window);
  window.setInterval=(fn,delay,...args)=>{const id=set(fn,delay,...args);if(delay===1000)window.__counterTimers.add(id);return id;};
  window.clearInterval=id=>{window.__counterTimers.delete(id);clear(id);};
  let visibility='visible';Object.defineProperty(document,'visibilityState',{get:()=>visibility,configurable:true});window.__setTableVisibility=value=>{visibility=value;document.dispatchEvent(new Event('visibilitychange'));};
 });
 await page.goto(process.env.POS_TEST_URL||'http://localhost:5196');await page.getByLabel('Tên đăng nhập',{exact:true}).fill('staff@example.test');await page.getByLabel('Mật khẩu',{exact:true}).fill('mock');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();

 await page.locator('.table-card').first().waitFor();
 for(const [label,key] of [['Bếp','kitchen'],['Nước','drinks']]){
  await page.setViewportSize({width:390,height:920});
  await page.getByRole('button',{name:new RegExp('^'+label+' *[(]')}).first().click();
  const summary=page.locator('.queue-overview:visible summary');
  if(key==='kitchen'){
   await page.getByText('Ít bún, không hành',{exact:true}).first().waitFor();
   assert.equal(await summary.count(),0);
   assert.equal(await page.locator('.kitchen-grid .combo-line-badge').count(),0);
   assert.ok(!(await page.locator('.kitchen-grid').innerText()).includes('Combo 69K'));
  }else{
   await page.getByText('Không đá',{exact:true}).first().waitFor();
   assert.equal(await page.locator('.combo-line-badge:visible').count(),0);
   assert.ok(!(await page.locator('body').innerText()).includes('Combo 69K'));
   await summary.waitFor();await summary.click();
   assert.equal(await summary.locator('b').innerText(),'10 phần');
   assert.equal(await page.locator('.queue-overview:visible li').count(),3);
  }
  assert.equal(await page.locator('.ticket-clock[data-wait=late]:visible').count(),key==='kitchen'?3:1);
  for(const width of [390,1440]){
   await page.setViewportSize({width,height:width===390?920:960});
   await page.waitForTimeout(450);
   assert.equal(await page.locator('.app-header').isVisible(),false);
   for(const name of ['Đồng bộ','Đăng xuất'])assert.equal(await page.getByRole('button',{name,exact:true}).count(),1);
   await page.screenshot({path:'/workspace/artifacts/phase9-'+key+'-'+width+'.png'});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
 }
 for(const width of [320,390]){
 await page.setViewportSize({width,height:844})
 const menu=page.locator('.management-menu')
 await menu.locator('summary').click()
 assert.equal(await menu.locator("section button").count(),6)
 await page.waitForTimeout(350)
 await page.screenshot({path:'/workspace/artifacts/menu'+width+'.png'})
 await page.keyboard.press('Escape')
 assert.equal(await menu.evaluate(el=>el.open),false)
 await page.screenshot({path:'/workspace/artifacts/bar'+width+'.png'})
 }
 console.log(writes,errors);
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
}finally{await browser.close();}
