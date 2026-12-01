import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

export async function checkTableAnnouncement(db, admin) {
  const one = async (sql, args = []) => (await db.query(sql, args)).rows[0];
  const actAs = async id => {
    await db.exec('reset role');
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
    await db.exec('set role authenticated');
  };
  const access = async () => (await one('select get_my_access() as value')).value;
  const save = async (message, enabled, revision) =>
    (await one('select save_pos_announcement($1, $2, $3) as value', [message, enabled, revision])).value;

  await db.exec('reset role');
  const users = {admin};
  for (const role of ['thu_ngan', 'phuc_vu', 'bep', 'admin_phu']) {
    const id = crypto.randomUUID();
    users[role] = id;
    await db.query('insert into auth.users(id) values($1)', [id]);
    await db.query('insert into profiles(id,name,role,username) values($1,$2,$2,$3)', [id, role, 'notice_' + role]);
  }
  const baseline = {};
  for (const [role, id] of Object.entries(users)) {
    await actAs(id);
    baseline[role] = await access();
  }

  await db.exec('reset role');
  await db.exec(readFileSync(new URL('../../supabase/migrations/20261201101000_pos_announcement.sql', import.meta.url), 'utf8'));
  assert.equal((await one("select has_function_privilege('anon', 'save_pos_announcement(text,boolean,integer)', 'execute') as allowed")).allowed, false);
  const disabled = {message: '', enabled: false, revision: 0};
  for (const [role, id] of Object.entries(users)) {
    await actAs(id);
    const {table_announcement, ...existing} = await access();
    assert.deepEqual(existing, baseline[role]);
    assert.deepEqual(table_announcement, disabled);
    await assert.rejects(db.query('select * from pos_announcement'), {code: '42501'});
    if (['phuc_vu', 'bep', 'admin_phu'].includes(role)) {
      await assert.rejects(save('Không có quyền', true, 0), {code: '42501'});
    }
  }

  await actAs(admin);
  await assert.rejects(save(' \n\t ', true, 0), {code: '22023'});
  await assert.rejects(save('x'.repeat(241), true, 0), {code: '22023'});
  const published = await save('  Hôm nay hết bún thêm.', true, 0);
  assert.deepEqual(published, {message: 'Hôm nay hết bún thêm.', enabled: true, revision: 1});
  for (const id of Object.values(users)) {
    await actAs(id);
    assert.deepEqual((await access()).table_announcement, published);
  }

  await actAs(users.thu_ngan);
  const edited = await save('Đã có bún thêm.', true, 1);
  assert.equal(edited.revision, 2);
  await actAs(admin);
  await assert.rejects(save('Ghi đè từ thiết bị khác', true, 1), {code: '40001'});
  assert.deepEqual((await access()).table_announcement, edited);
  const turnedOff = await save(edited.message, false, 2);

  for (const [role, id] of Object.entries(users)) {
    await actAs(id);
    const message = ['admin', 'thu_ngan'].includes(role) ? edited.message : '';
    assert.deepEqual((await access()).table_announcement, {...turnedOff, message});
    const bundled = (await one('select get_pos_live_snapshot_v2(false, false, null) as value')).value;
    assert.deepEqual(bundled.access.table_announcement, {...turnedOff, message});
  }

  for (const setting of [
    'is_active=false',
    'must_change_password=true',
    'staff_sessions_revoked_before=clock_timestamp()',
  ]) {
    await db.exec('reset role');
    await db.query('update profiles set is_active=true, must_change_password=false, staff_sessions_revoked_before=null where id=$1', [users.thu_ngan]);
    await db.query('update profiles set ' + setting + ' where id=$1', [users.thu_ngan]);
    await actAs(users.thu_ngan);
    assert.equal((await access()).table_announcement, null);
    await assert.rejects(save('Tài khoản bị hạn chế', true, 3), {code: '42501'});
  }

  await db.exec('reset role');
  console.log('PASS table announcement SQL: Admin/Cashier only, all five roles read active text, hidden draft privacy, suspended and revoked access, stale edits, unchanged access fields.');
}
