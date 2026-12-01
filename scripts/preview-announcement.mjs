import {createServer} from 'vite';
import {mockAccess} from '../tests/support/access.mjs';
import {fileURLToPath} from 'node:url';

const port = 5199;
const origin = 'http://127.0.0.1:' + port;
const repo = fileURLToPath(new URL('../', import.meta.url));
const accounts = {
  admin: ['chu', 'admin', 'Admin thử'],
  thungan: ['thu_ngan', 'thu_ngan', 'Thu ngân thử'],
  phucvu: ['phuc_vu', 'phuc_vu', 'Phục vụ thử'],
  bep: ['bep', 'bep', 'Bếp thử'],
  adminphu: ['chu', 'admin_phu', 'Admin phụ thử'],
};
const tables = [
  {id: 1, name: 'Mang về', service_type: 'takeaway'},
  ...Array.from({length: 8}, (_, index) => ({id: index + 2, name: 'Bàn ' + (index + 1), service_type: 'dine_in'})),
];
const menu = [{id:'demo-food',name:'Bún riêu',price:58000,category:'bun',is_out:false}];
const sessions = [{
  id:'demo-session', table_id:3, opened_at:new Date().toISOString(),
  orders:[{id:'demo-order',session_id:'demo-session',status:'done',kitchen_relevant:false,order_items:[
    {...menu[0],id:'demo-line',menu_item_id:'demo-food',qty:1,note:'',paid:false,bill_no:1}
  ]}],
}];
let notice = {message: '', enabled: false, revision: 0};
process.env.VITE_SUPABASE_URL = origin + '/demo-api';
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'local-demo-key';

function send(response, data, status = 200) {
  response.writeHead(status, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'});
  response.end(JSON.stringify(data));
}

async function body(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString() || '{}');
}

function user(name) {
  return {id: 'demo-' + name, email: name + '@example.test', aud: 'authenticated', role: 'authenticated'};
}

const plugin = {
  name: 'pos-announcement-local-preview',
  transform(code, id) {
    if (id === repo + 'src/supabase.ts') {
      return code.replace('const url = config.VITE_SUPABASE_URL;', "const url = window.location.origin + '/demo-api';");
    }
  },
  configureServer(server) {
    server.middlewares.use('/demo-api', async (request, response) => {
      try {
        const path = new URL(request.url, origin).pathname;
        const token = request.headers.authorization?.replace(/^Bearer demo-/, '');
        if (path === '/auth/v1/token') {
          const credentials = await body(request);
          const account = credentials.email?.split('@')[0] ?? credentials.refresh_token?.replace(/^refresh-/, '');
          if (!Object.hasOwn(accounts, account) || credentials.email && credentials.password !== 'Demo1234') {
            return send(response, {message: 'Thông tin đăng nhập không đúng'}, 400);
          }
          return send(response, {access_token: 'demo-' + account, refresh_token: 'refresh-' + account,
            expires_in: 3600, token_type: 'bearer', user: user(account)});
        }

        if (!Object.hasOwn(accounts, token)) return send(response, {message: 'Đăng nhập trước'}, 401);
        const [role, actual_role, name] = accounts[token];
        const canEdit = actual_role === 'admin' || actual_role === 'thu_ngan';

        if (path === '/auth/v1/user') return send(response, user(token));
        if (path === '/auth/v1/logout') return send(response, {});
        if (path === '/rest/v1/rpc/get_my_access') {
          return send(response, {...mockAccess({name,role}), actual_role,
            table_announcement: notice.enabled || canEdit ? notice : {...notice, message: ''}});
        }
        if (path === '/rest/v1/rpc/save_pos_announcement') {
          if (!canEdit) return send(response, {code:'42501',message:'Tài khoản chỉ có quyền xem'}, 403);
          const {p_message, p_enabled, p_expected_revision} = await body(request);
          if (p_expected_revision !== notice.revision) return send(response, {code:'40001',message:'Thông báo đã thay đổi'}, 409);
          if (typeof p_message !== 'string' || p_message.length > 240 || typeof p_enabled !== 'boolean' ||
              p_enabled && !p_message.trim()) {
            return send(response, {code:'22023',message:'Nội dung không hợp lệ'}, 400);
          }
          notice = {message:p_message.trim(), enabled:p_enabled, revision:notice.revision+1};
          return send(response, notice);
        }
        if (path === '/rest/v1/restaurant_tables') return send(response, tables);
        if (path === '/rest/v1/table_sessions') return send(response, sessions);
        if (path === '/rest/v1/menu_items') return send(response, menu);
        if (['/rest/v1/orders', '/rest/v1/kitchen_image_tickets', '/rest/v1/rpc/list_drink_tickets'].includes(path)) {
          return send(response, []);
        }
        return send(response, {code:'PGRST202',message:'Bản thử chỉ có dữ liệu Sơ đồ bàn và Thông báo'}, 404);
      } catch {
        return send(response, {message:'Lỗi đọc yêu cầu thử nghiệm'}, 400);
      }
    });
  },
};

const server = await createServer({
  root: repo,
  plugins: [plugin],
  server: {host: process.env.POS_DEMO_HOST || '127.0.0.1', port, strictPort: true},
});
await server.listen();
console.log('POS announcement preview available at ' + origin);
