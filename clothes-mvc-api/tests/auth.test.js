const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/database/models');
const { app } = require('../server');
const authService = require('../src/services/authService').default;

test('password hashing and JWT signing/verification', async () => {
  const hash = await authService.hashPassword('MatKhau123!');
  assert.ok(hash.startsWith('scrypt$'));
  assert.equal(await authService.verifyPassword('MatKhau123!', hash), true);
  assert.equal(await authService.verifyPassword('SaiMatKhau', hash), false);
  assert.equal(await authService.verifyPassword('MatKhau123!', 'plain-text'), false);

  const token = authService.signToken({ MaTaiKhoan: 7, TenDangNhap: 'khach1', VaiTro: { TenMa: 'KHACH_HANG' } });
  const payload = authService.verifyToken(token);
  assert.equal(payload.sub, 7);
  assert.equal(payload.username, 'khach1');
  assert.equal(payload.role, 'KHACH_HANG');

  const tampered = token.slice(0, -1) + (token.endsWith('a') ? 'b' : 'a');
  assert.throws(() => authService.verifyToken(tampered), err => err.status === 401 && err.errorKey === 'INVALID_TOKEN');
});

test('auth HTTP endpoints: register, login, profile, change-password and error cases', async t => {
  const users = [];
  let nextId = 100;
  const customerRole = { MaVaiTro: 3, TenMa: 'KHACH_HANG', TenVaiTro: 'Khách hàng' };

  const attachRow = record => ({
    ...record,
    VaiTro: customerRole,
    get() { return { ...this }; },
    async update(patch) {
      Object.assign(record, patch);
      Object.assign(this, patch);
      return this;
    },
  });

  t.mock.method(db.sequelize, 'transaction', async fn => fn({ LOCK: { UPDATE: 'UPDATE' } }));
  t.mock.method(db.VaiTro, 'findOrCreate', async () => [customerRole, false]);
  t.mock.method(db.TaiKhoan, 'findOne', async ({ where }) => {
    const found = users.find(u => {
      if (where.TenDangNhap && u.TenDangNhap === where.TenDangNhap) return true;
      if (where.Email && u.Email === where.Email) return true;
      const orClauses = Object.getOwnPropertySymbols(where).flatMap(sym => where[sym] || []);
      return orClauses.some(clause =>
        (clause.TenDangNhap && u.TenDangNhap === clause.TenDangNhap) ||
        (clause.Email && u.Email === clause.Email));
    });
    return found ? attachRow(found) : null;
  });
  t.mock.method(db.TaiKhoan, 'create', async data => {
    const row = { MaTaiKhoan: nextId++, NgayTao: new Date().toISOString(), ...data };
    users.push(row);
    return attachRow(row);
  });
  t.mock.method(db.TaiKhoan, 'findByPk', async id => {
    const found = users.find(u => u.MaTaiKhoan === id);
    return found ? attachRow(found) : null;
  });

  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;

  const call = async (url, method = 'GET', body, token) => {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(base + url, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: res.status, body: await res.json() };
  };

  // Reject disallowed field MaVaiTro
  const badField = await call('/api/auth/register', 'POST', {
    TenDangNhap: 'user01', HoTen: 'Nguyen Van A', Email: 'a@example.com', MatKhau: '123456', MaVaiTro: 1,
  });
  assert.equal(badField.status, 400);
  assert.equal(badField.body.errorKey, 'UNKNOWN_FIELD');

  // Reject weak password & bad email
  const badEmail = await call('/api/auth/register', 'POST', {
    TenDangNhap: 'user01', HoTen: 'Nguyen Van A', Email: 'not-an-email', MatKhau: '123456',
  });
  assert.equal(badEmail.status, 422);
  assert.equal(badEmail.body.errorKey, 'INVALID_EMAIL');

  const shortPass = await call('/api/auth/register', 'POST', {
    TenDangNhap: 'user01', HoTen: 'Nguyen Van A', Email: 'a@example.com', MatKhau: '123',
  });
  assert.equal(shortPass.status, 422);
  assert.equal(shortPass.body.errorKey, 'INVALID_PASSWORD');

  // Successful register
  const registered = await call('/api/auth/register', 'POST', {
    TenDangNhap: 'khach_hang_01', HoTen: 'Nguyễn Văn An', Email: 'An@Example.com', SoDienThoai: '0901234567', MatKhau: 'secret123',
  });
  assert.equal(registered.status, 201);
  assert.equal(registered.body.errCode, 0);
  assert.ok(registered.body.data.token);
  assert.equal(registered.body.data.user.Email, 'an@example.com');
  assert.equal(registered.body.data.user.VaiTro.TenMa, 'KHACH_HANG');
  assert.equal(registered.body.data.user.MatKhauBam, undefined);

  // Duplicate username & email
  const dupUser = await call('/api/auth/register', 'POST', {
    TenDangNhap: 'khach_hang_01', HoTen: 'Khac', Email: 'khac@example.com', MatKhau: 'secret123',
  });
  assert.equal(dupUser.status, 409);
  assert.equal(dupUser.body.errorKey, 'DUPLICATE_USERNAME');

  const dupEmail = await call('/api/auth/register', 'POST', {
    TenDangNhap: 'khach_hang_02', HoTen: 'Khac', Email: 'an@example.com', MatKhau: 'secret123',
  });
  assert.equal(dupEmail.status, 409);
  assert.equal(dupEmail.body.errorKey, 'DUPLICATE_EMAIL');

  // Login by email & by username
  const loginEmail = await call('/api/auth/login', 'POST', { TaiKhoan: 'AN@EXAMPLE.COM', MatKhau: 'secret123' });
  assert.equal(loginEmail.status, 200);
  const token = loginEmail.body.data.token;

  const loginWrong = await call('/api/auth/login', 'POST', { TaiKhoan: 'khach_hang_01', MatKhau: 'wrongpass' });
  assert.equal(loginWrong.status, 401);
  assert.equal(loginWrong.body.errorKey, 'INVALID_CREDENTIALS');

  // Protected /me without token
  const unauth = await call('/api/auth/me', 'GET');
  assert.equal(unauth.status, 401);

  // Protected /me with token
  const me = await call('/api/auth/me', 'GET', undefined, token);
  assert.equal(me.status, 200);
  assert.equal(me.body.data.TenDangNhap, 'khach_hang_01');

  // Update profile
  const updated = await call('/api/auth/me', 'PATCH', { HoTen: 'Nguyễn Văn Bình', SoDienThoai: '0987654321' }, token);
  assert.equal(updated.status, 200);
  assert.equal(updated.body.data.HoTen, 'Nguyễn Văn Bình');
  assert.equal(updated.body.data.SoDienThoai, '0987654321');

  // Change password
  const changed = await call('/api/auth/change-password', 'PATCH', { MatKhauCu: 'secret123', MatKhauMoi: 'newSecret456' }, token);
  assert.equal(changed.status, 200);
  const loginOld = await call('/api/auth/login', 'POST', { TaiKhoan: 'khach_hang_01', MatKhau: 'secret123' });
  assert.equal(loginOld.status, 401);
  const loginNew = await call('/api/auth/login', 'POST', { TaiKhoan: 'khach_hang_01', MatKhau: 'newSecret456' });
  assert.equal(loginNew.status, 200);

  // Locked account rejected
  users[0].TrangThai = 'BI_KHOA';
  const locked = await call('/api/auth/login', 'POST', { TaiKhoan: 'khach_hang_01', MatKhau: 'newSecret456' });
  assert.equal(locked.status, 403);
  assert.equal(locked.body.errorKey, 'ACCOUNT_LOCKED');
});
