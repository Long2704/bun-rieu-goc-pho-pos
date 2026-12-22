import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mockAccess} from './support/access.mjs';
import {aggregateSales,matchesSale,bounds,defaultBands,vnToday,shiftDay} from '../src/dashboard-model.ts';
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
try{
 const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true}),today=vnToday(),before=shiftDay(today,-1);let requests=0,rawReads=0,fail=false,bad=false,summaryBytes=0,rawBytes=0,holdExport=false,releaseExport;
 await context.addInitScript(()=>localStorage.setItem('pos:dashboard-bands:aggregate-owner',JSON.stringify([['06:00','09:00'],['09:00','11:00'],['11:00','13:00'],['13:00','15:00'],['15:00','17:00'],['17:00','22:00']].map(([start,end])=>({start,end})))));
 let retentionEnabled=true,retentionReads=0;
 const sales=Array.from({length:601},(_,i)=>({id:'bill-'+i,session_id:'session-'+Math.floor(i/3),table_no:i%2?1:2,service_label:i%2?'Bàn 1':'Mang về 2',paid_at:`${today}T${String(6+i%16).padStart(2,'0')}:00:00+07:00`,gross:119000,discount:0,total:119000,method:i%3?'cash':'transfer',bill_items:[{name:'Bún riêu',qty:2,price:58000,category:'bun',is_takeaway:i%2===0},{name:'Trà đá',qty:1,price:3000,category:'do_uong',is_takeaway:i%2===0}]}));
 sales.push({...sales[0],id:'previous',paid_at:before+'T08:00:00+07:00'});
 const groups=[{id:'bun',name:'Món chính',category:'bun',sort:10},{id:'an_them',name:'Món thêm',category:'an_them',sort:20},{id:'do_uong',name:'Đồ uống',category:'do_uong',sort:30}];
 await context.routeWebSocket('**/realtime/v1/websocket**',socket=>socket.onMessage(raw=>{const m=JSON.parse(String(raw));if(['phx_join','heartbeat'].includes(m[3]))socket.send(JSON.stringify([m[0],m[1],m[2],'phx_reply',{status:'ok',response:{}}]));}));
 await context.route((process.env.POS_TEST_SUPABASE_URL||'https://uiwzinyckukaqlbznnam.supabase.co')+'/**',async route=>{
  const req=route.request(),u=new URL(req.url()),path=u.pathname;let body;
  if(path==='/auth/v1/token')body={access_token:'mock',refresh_token:'refresh',expires_in:3600,token_type:'bearer',user:{id:'aggregate-owner',email:'test@example.test',aud:'authenticated',role:'authenticated'}};
  else if(path==='/auth/v1/user')body={id:'aggregate-owner'};
  else if(path==='/auth/v1/logout')body={};
  else if(path.endsWith('/get_my_access'))body={...mockAccess({name:'Admin',role:'chu'}),dashboard_aggregates:true};
  else if(path==='/rest/v1/table_sessions'||path==='/rest/v1/orders'||path.endsWith('/list_drink_tickets'))body=[];
  else if(path==='/rest/v1/restaurant_tables')body=[{id:1,name:'Bàn 1'},{id:2,name:'Mang về 2'}];
  else if(path==='/rest/v1/menu_items')return route.fulfill({json:[{id:'food',name:'Bún riêu',price:58000,category:'bun',sort:0,is_active:true,is_out:false},{id:'drink',name:'Trà đá',price:3000,category:'do_uong',sort:1,is_active:true,is_out:false}],headers:{'content-range':'0-1/2','access-control-expose-headers':'content-range'}});
  else if(path.endsWith('/menu_group_catalog'))body={groups,assignments:{},non_kitchen_checkout:true};
  else if(path.endsWith('/get_sales_retention_status')){
   retentionReads++;body={retention_days:30,retention_mode:'calendar_days',schedule_kind:'daily',enabled:retentionEnabled,scheduled:true,next_run:new Date().toISOString(),last_run:null,eligible:{sessions:0,orders:0,invoices:0}};
  }else if(path.endsWith('/set_sales_retention_enabled')){retentionEnabled=req.postDataJSON().p_enabled;body=null;}
  else if(path.endsWith('/admin_dashboard_window')){
   requests++;assert.equal(req.postDataJSON().p_bands.length,7,'legacy default settings upgrade before querying');if(fail)return route.fulfill({status:503,json:{message:'Test unavailable'}});
   assert.equal(req.postDataJSON().p_kind,'all');assert.equal(req.postDataJSON().p_table,null);const p=req.postDataJSON(),r=bounds(p.p_from_local,p.p_to_local),local=ms=>new Date(ms+7*3600000).toISOString().slice(0,19),filtered=sales.filter(s=>matchesSale(s,p.p_kind,p.p_table===null?'all':String(p.p_table))),generated=today+'T23:59:59+07:00';
   body={version:1,kind:p.p_kind,table_id:p.p_table,current:aggregateSales(filtered,p.p_from_local,p.p_to_local,p.p_bands,'',generated),previous:aggregateSales(filtered,local(r.previous),local(r.start-1000),p.p_bands,'',generated),table_options:[{table_id:1,name:'Bàn 1',kinds:['dine']},{table_id:2,name:'Mang về 2',kinds:['takeaway']}]};
   if(p.p_kind==='all'&&p.p_table===null)body.operations={
    single:1,tables:1,missing:0,timed:12,seconds:421,slow:2,prior:1000000,until:generated,
    items:[{item:'Bún thử',qty:3,amount:174000}],
    staff:[{name:'Thu ngân A',placed:3,completed:12,cancellations:2,invoices:body.current.invoices,amount:body.current.total}]
   };
   if(requests===1){summaryBytes=Buffer.byteLength(JSON.stringify(body));rawBytes=Buffer.byteLength(JSON.stringify(sales));assert.ok(summaryBytes<rawBytes/4);}
   if(bad)body.current.slots.pop();
  }else if(path==='/rest/v1/bills'){
   rawReads++;if(holdExport)await new Promise(resolve=>releaseExport=resolve);const dates=u.searchParams.getAll('paid_at');assert.ok(dates.some(s=>s.startsWith('gte.')&&Date.parse(s.slice(4))===bounds(today+'T00:00:00',today+'T23:59:59').start),'Excel fetches selected period only');
   const selected=sales.filter(s=>dates.every(rule=>{const op=rule.slice(0,rule.indexOf('.')),t=Date.parse(rule.slice(rule.indexOf('.')+1)),v=Date.parse(s.paid_at);return op==='gte'?v>=t:op==='lt'?v<t:v<=t;}));
   const off=Number(u.searchParams.get('offset')||0),limit=Number(u.searchParams.get('limit')||500),rows=selected.slice(off,off+limit);return route.fulfill({json:rows,headers:{'content-range':`${off}-${off+rows.length-1}/${selected.length}`,'access-control-expose-headers':'content-range'}});
  }else throw Error('Unexpected '+path);await route.fulfill({json:body});
 });
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));let downloadCount=0;page.on('download',()=>downloadCount++);page.setDefaultTimeout(12000);await page.clock.setFixedTime(new Date(today+'T23:59:59+07:00'));
 await page.goto(process.env.POS_TEST_URL||'http://localhost:5199');await page.getByLabel('Tên đăng nhập',{exact:true}).fill('test@example.test');await page.getByLabel('Mật khẩu',{exact:true}).fill('mock');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await page.locator('.table-card').first().waitFor();
 if(await page.locator('.management-menu summary').isVisible())await page.locator('.management-menu summary').click();await page.getByRole('button',{name:'Báo cáo',exact:true}).click();
 const firstBand=page.locator('.dash-slot-bars > div').first();await firstBand.getByText('13.566.000đ',{exact:true}).waitFor();
 assert.equal(await firstBand.locator('small').innerText(),'228 phần món chính · 114 hóa đơn');
 assert.equal(await page.locator('.dash-hours').getByRole('button',{name:'Thực thu'}).getAttribute('aria-pressed'),'true');
 const chart=page.locator('.dash-hours');
 for(const [label,value] of [['Thực thu','13.566.000đ'],['Hóa đơn','114 hóa đơn'],['Món chính','228 phần món chính']]){
  await chart.getByRole('button',{name:label}).click();
  assert.equal(await firstBand.locator('strong').innerText(),value);
 }
 await page.waitForTimeout(450);
 assert.equal(requests,1);assert.equal(rawReads,0);
 for(const width of [320,375,390,430,768]){
  await page.setViewportSize({width,height:844});
  const boxes=await page.locator('.dash-period-inputs input,.report-clock-trigger').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()));
  for(const i of [0,2]){
   assert.ok(boxes[i].right+8<=boxes[i+1].left,'date and clock spacing '+width);
   assert.equal(boxes[i].height,boxes[i+1].height);
   assert.equal(boxes[i].top,boxes[i+1].top);
  }
 }
 await page.setViewportSize({width:1440,height:1000});
 if(process.env.CHART_SHOT){
  await page.setViewportSize({width:390,height:844});
  await chart.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
  await chart.screenshot({path:process.env.CHART_SHOT,animations:'disabled'});
  await page.setViewportSize({width:1440,height:1000});
 }
 const dash=page.getByRole('region',{name:'Báo cáo kinh doanh'}),kpi=()=>dash.locator('.dash-kpis>div').filter({has:page.getByText('Số hóa đơn',{exact:true})}).locator('dd');await kpi().waitFor();assert.equal(await kpi().innerText(),'601');assert.equal(requests,1);assert.equal(rawReads,0,'view never downloads invoice rows');
 assert.equal(retentionReads,0,'no cleanup request on report open');
 const schedule=dash.locator('.dash-retention summary');
 assert.match(await schedule.innerText(),/30 ngày/);
 await schedule.click();
 await dash.getByText(/Giữ ngày hôm nay và 29 ngày trước/).waitFor();
 await dash.getByRole('button',{name:'Tạm dừng dọn tự động'}).click();
 await dash.getByRole('button',{name:'Bật dọn tự động (giữ 30 ngày)'}).click();
 await dash.getByRole('button',{name:'Tạm dừng dọn tự động'}).waitFor();
 assert.equal(retentionReads,3);
 await schedule.click();
 const panel=dash.getByRole('region',{name:'Phân tích toàn quán'});
 assert.equal(await panel.getByText('Thời gian làm phiếu bếp').count(),0);assert.equal(await dash.locator('.dash-insights').count(),0);
 await panel.getByText('Thu ngân A').waitFor();
 await panel.getByText('Xem món đã hủy').click();
 await panel.getByText('Bún thử').waitFor();
 assert.equal(await dash.getByText('Tùy chỉnh Excel').count(),0);
 assert.equal(requests,1);assert.equal(rawReads,0);
 const form=dash.locator('form').first();
 assert.deepEqual(await form.locator('.dash-presets button').allTextContents(),['Hôm qua','Hôm nay','7 ngày']);
 assert.equal(await form.locator('select,.dash-filter-chips').count(),0);
 const dates=form.locator('input[type=date]');
 const current=await dates.first().inputValue();
 const dayAt=n=>new Date(Date.parse(current+'T00:00:00Z')+86400000*n).toISOString().slice(0,10);
 const readsBefore=requests;
 for(const [name,start,end] of [['Hôm qua',-1,-1],['7 ngày',-6,0],['Hôm nay',0,0]]){
  await form.getByRole('button',{name,exact:true}).click();
  assert.equal(await dates.first().inputValue(),dayAt(start));assert.equal(await dates.last().inputValue(),dayAt(end));
 }
 await page.waitForTimeout(450);assert.equal(requests,readsBefore);
 const downloaded=page.waitForEvent('download');await dash.getByRole('button',{name:'Xuất Excel · tất cả khung',exact:true}).click();assert.ok((await downloaded).suggestedFilename().endsWith('.xlsx'));if(process.env.TEST_XLSX)await (await downloaded).saveAs(process.env.TEST_XLSX);assert.equal(rawReads,2,'detail is paged only on export');
 const repeat=page.waitForEvent('download');await dash.getByRole('button',{name:'Xuất Excel · tất cả khung',exact:true}).click();await repeat;assert.equal(rawReads,2,'same snapshot reuses both invoice pages');console.log('Reads after two exports:',rawReads);
 for(const type of ['failure','malformed']){fail=type==='failure';bad=type==='malformed';await dash.getByRole('button',{name:'Xem báo cáo',exact:true}).click();await dash.getByRole('alert').waitFor();assert.equal(await dash.locator('.dash-kpis').count(),0);fail=false;bad=false;await dash.getByRole('button',{name:'Xem báo cáo',exact:true}).click();await kpi().waitFor();}
 assert.equal(rawReads,2,'failed aggregate cannot silently download raw invoices');
 for(const width of [375,768,1440]){await page.setViewportSize({width,height:950});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
 holdExport=true;await dash.getByRole('button',{name:'Xuất Excel · tất cả khung',exact:true}).click();for(let n=0;n<100&&!releaseExport;n++)await page.waitForTimeout(20);assert.ok(releaseExport);await page.getByRole('button',{name:'Đăng xuất',exact:true}).click();await page.getByLabel('Tên đăng nhập',{exact:true}).waitFor();holdExport=false;releaseExport();await page.waitForTimeout(100);assert.equal(downloadCount,2,'logout aborts a pending export');
 assert.deepEqual(errors,[]);console.log(JSON.stringify({fixtureSummaryBytes:summaryBytes,fixtureRawInvoiceBytes:rawBytes,reductionPercent:Math.round((1-summaryBytes/rawBytes)*100)}));console.log('PASS aggregate browser: 601 invoices rendered from one summary, no raw invoice reads on view/filter; date presets make no extra requests; selected-period Excel only on demand; failed/malformed response fails closed; responsive UI. All HTTP/WebSocket mocked.');
}finally{await browser.close();}
