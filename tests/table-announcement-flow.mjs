import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mockAccess, mockLegacyMenuGroups} from './support/access.mjs';

const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox']});
const appUrl = process.env.POS_TEST_URL || 'http://127.0.0.1:5199';
const supabaseUrl = process.env.POS_TEST_SUPABASE_URL || 'https://pos-announcement.example.test';
const roles = ['admin', 'thu_ngan', 'phuc_vu', 'bep', 'admin_phu'];
const editable = role => ['admin', 'thu_ngan'].includes(role);
const noticeText = 'Hôm nay tạm hết bún thêm.';
const updatedText = 'Hôm nay tạm hết bún thêm và chả cua. Khi khách gọi món, vui lòng báo trước và gợi ý đổi sang đậu hũ hoặc giò heo. <b>Thu ngân sẽ cập nhật khi có món trở lại.</b>';
let announcement = {message: '', enabled: false, revision: 0};
const writes = [];

async function openTableMap(role) {
  const context = await browser.newContext({viewport: {width: 390, height: 844}});
  await context.routeWebSocket('**/realtime/v1/websocket**', socket => socket.onMessage(() => {}));
  await context.route(supabaseUrl + '/**', async route => {
    if (await mockLegacyMenuGroups(route)) return;
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const legacyRole = ['admin', 'admin_phu'].includes(role) ? 'chu' : role;
    let json;
    if (path === '/auth/v1/token') {
      json = {access_token: 'mock', refresh_token: 'refresh', expires_in: 3600, token_type: 'bearer', user: {id: role, aud: 'authenticated', role: 'authenticated'}};
    } else if (path.endsWith('/get_my_access')) {
      json = {...mockAccess({name: role, role: legacyRole}), actual_role: role,
        table_announcement: {...announcement, message: announcement.enabled || editable(role) ? announcement.message : ''}};
    } else if (path.endsWith('/save_pos_announcement')) {
      assert.ok(editable(role));
      const {p_message, p_enabled, p_expected_revision} = request.postDataJSON();
      writes.push({role, p_message, p_enabled, p_expected_revision});
      if (p_expected_revision !== announcement.revision) {
        return route.fulfill({status: 409, json: {code: '40001', message: 'Stale revision'}});
      }
      announcement = {message: p_message, enabled: p_enabled, revision: announcement.revision + 1};
      json = announcement;
    } else if (path === '/rest/v1/restaurant_tables') {
      json = [{id: 1, name: 'Bàn thử 1', service_type: 'dine_in'}];
    } else if (['menu_items','table_sessions','orders','kitchen_image_tickets','rpc/list_drink_tickets'].some(name => path === '/rest/v1/' + name)) {
      json = [];
    } else {
      throw new Error('Unexpected mock request: ' + path);
    }
    await route.fulfill({json});
  });

  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(12_000);
  await page.goto(appUrl);
  await page.getByLabel('Tên đăng nhập', {exact: true}).fill(role + '@example.test');
  await page.getByLabel('Mật khẩu', {exact: true}).fill('test-password');
  await page.getByRole('button', {name: 'Đăng nhập', exact: true}).click();
  await page.getByRole('button', {name: 'Phục vụ', exact: true}).click();
  await page.locator('.table-card').first().waitFor();
  return {page, errors};
}

const banner = page => page.getByRole('status', {name: 'Thông báo', exact: true});
const edit = page => page.getByRole('button', {name: 'Chỉnh sửa thông báo', exact: true});
const dialog = page => page.getByRole('dialog', {name: 'Thông báo', exact: true});
const newNotice = page => page.getByRole('button', {name: 'Thông báo', exact: true});

try {
  const clients = await Promise.all(roles.map(openTableMap));
  const [{page: admin}, {page: cashier}, {page: staff}] = clients;

  for (const [index, {page}] of clients.entries()) {
    assert.equal(await banner(page).count(), 0);
    assert.equal(await newNotice(page).count(), editable(roles[index]) ? 1 : 0);
    assert.equal(await page.getByLabel('Tổng quan bàn', {exact: true}).count(), 0);
    assert.deepEqual(await page.getByRole('group', {name: 'Lọc trạng thái bàn'}).getByRole('button').allTextContents(), ['Tất cả (1)', 'Có khách (0)', 'Trống (1)']);
    assert.equal(await page.getByLabel('Tìm bàn', {exact: true}).isVisible(), true);
  }

  await newNotice(admin).click();
  await dialog(admin).getByRole('radio', {name: 'Bật', exact: true}).check();
  assert.equal(await dialog(admin).getByRole('button', {name: 'Lưu', exact: true}).isEnabled(), false);
  await dialog(admin).getByLabel('Nội dung thông báo').fill(noticeText);
  await dialog(admin).getByRole('button', {name: 'Lưu', exact: true}).click();

  await Promise.all(clients.map(async ({page}, index) => {
    await banner(page).getByText(noticeText, {exact: true}).waitFor();
    assert.equal(await edit(page).count(), editable(roles[index]) ? 1 : 0);
    assert.equal(await banner(page).getByRole('button').isEnabled(), false);
  }));

  for (const width of [320, 390, 1440]) {
    await admin.setViewportSize({width, height: 844});
    const title = await admin.getByRole('heading', {name: 'Sơ đồ bàn', exact: true}).boundingBox();
    const notice = await banner(admin).boundingBox();
    assert.ok(title && notice && notice.y >= title.y + title.height, 'announcement below title at ' + width);
    assert.ok(await admin.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal overflow at ' + width);
  }
  await edit(admin).click();
  await edit(cashier).click();
  await dialog(cashier).getByLabel('Nội dung thông báo').fill(updatedText);
  await dialog(cashier).getByRole('button', {name: 'Lưu', exact: true}).click();
  await banner(cashier).getByText(updatedText, {exact: true}).waitFor();
  assert.equal(await banner(cashier).locator('b').count(), 0);

  const read = banner(staff).getByRole('button', {name: updatedText, exact: true});
  await banner(staff).locator('button[aria-expanded="false"]').waitFor();
  const collapsed = await read.boundingBox();
  await read.click();
  assert.equal(await read.getAttribute('aria-expanded'), 'true');
  const expanded = await read.boundingBox();
  assert.ok(collapsed && expanded && expanded.height > collapsed.height);
  await read.click();
  assert.equal(await read.getAttribute('aria-expanded'), 'false');

  await dialog(admin).getByRole('alert').filter({hasText: 'Thông báo đã thay đổi trên thiết bị khác.'}).waitFor();
  assert.equal(await dialog(admin).getByRole('button', {name: 'Lưu', exact: true}).isEnabled(), false);
  await dialog(admin).getByRole('button', {name: 'Đóng', exact: true}).click();
  await edit(admin).click();
  await dialog(admin).getByRole('radio', {name: 'Tắt', exact: true}).check();
  await dialog(admin).getByRole('button', {name: 'Lưu', exact: true}).click();
  await Promise.all(clients.map(({page}) => banner(page).waitFor({state: 'detached'})));
  await newNotice(admin).click();
  assert.equal(await dialog(admin).getByLabel('Nội dung thông báo').inputValue(), updatedText);
  assert.equal(await dialog(admin).getByRole('radio', {name: 'Tắt', exact: true}).isChecked(), true);
  assert.deepEqual(writes.map(({role, p_enabled, p_expected_revision}) => [role, p_enabled, p_expected_revision]),
    [['admin', true, 0], ['thu_ngan', true, 1], ['admin', false, 2]]);
  for (const {errors} of clients) assert.deepEqual(errors, []);
  console.log('PASS table announcement browser: Admin and Cashier edit, all five roles see enabled notice, two devices cannot silently overwrite, full text and existing filters fit mobile and desktop.');
} finally {
  await browser.close();
}
