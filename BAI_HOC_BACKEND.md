# Bài học: xây dựng backend Node.js, Express, Sequelize và MySQL

Tài liệu ghi lại dự án `fullstackv2` để có thể học lại và xây dựng dự án tương tự. Các ví dụ bên dưới dùng tên và thông tin database minh họa, không chứa thông tin kết nối thật.

> Phân biệt: phần **hiện trạng** mô tả code đang có; phần **hướng dẫn dựng lại** là cách triển khai đề xuất, có sửa một số điểm chưa hoàn thiện. Tài liệu không có nghĩa là dự án hiện tại đã được sửa hoặc đã kiểm thử database.

## 1. Mục tiêu của bài học

Xây dựng backend có khả năng:

- Kết nối MySQL bằng Sequelize.
- Tạo, xem, sửa và xóa người dùng (CRUD).
- Băm mật khẩu bằng bcrypt và kiểm tra đăng nhập.
- Cung cấp API JSON cho frontend riêng.
- Render giao diện quản lý đơn giản bằng EJS.
- Quản lý cấu trúc database bằng migration và dữ liệu mẫu bằng seeder.

Dự án định hướng đặt lịch khám bệnh. Hiện tại phần xử lý chính là người dùng và danh mục Allcode; các model đặt lịch, bác sĩ, phòng khám đã có nhưng chưa có đầy đủ API nghiệp vụ.

## 2. Công nghệ và vai trò

| Công nghệ | Công dụng |
| --- | --- |
| Node.js | Chạy JavaScript ở server |
| Express | Xây dựng ứng dụng và định tuyến HTTP |
| MySQL | Lưu trữ dữ liệu |
| Sequelize | ORM để truy vấn database bằng JavaScript |
| sequelize-cli | Chạy migration và seeder |
| mysql2 | Driver kết nối MySQL |
| bcryptjs | Băm và kiểm tra mật khẩu |
| dotenv | Đọc biến môi trường từ `.env` |
| cors | Cấu hình quyền truy cập từ frontend khác origin |
| EJS | Render HTML bằng dữ liệu server |
| Babel | Hỗ trợ cách viết `import` trong dự án hiện tại |
| nodemon | Khởi động lại server khi sửa code |

## 3. Cấu trúc dự án hiện tại

```text
fullstackv2/
├── src/
│   ├── config/
│   │   ├── config.json
│   │   ├── connectDB.js
│   │   └── viewEngine.js
│   ├── controllers/
│   │   ├── homeController.js
│   │   └── userController.js
│   ├── services/
│   │   ├── CRUDservices.js
│   │   └── userServieces.js
│   ├── route/
│   │   └── web.js
│   ├── models/
│   │   ├── index.js
│   │   ├── user.js
│   │   ├── allcode.js
│   │   ├── booking.js
│   │   ├── clinic.js
│   │   ├── doctor_clinic_specialty.js
│   │   ├── history.js
│   │   ├── schedule.js
│   │   └── specialty.js
│   ├── migrations/
│   ├── seeders/
│   ├── views/
│   │   ├── homepage.ejs
│   │   ├── getCRUD.ejs
│   │   ├── displayGetCRUD.ejs
│   │   └── editCRUD.ejs
│   └── server.js
├── .babelrc
├── .env
├── .env.example
├── .gitignore
├── .prettierrc
├── .sequelizerc
├── package.json
└── package-lock.json
```

Tên `userServieces.js` đang sai chính tả. Khi dựng dự án mới, nên dùng `userService.js` và cập nhật đường dẫn import tương ứng. Tương tự, có thể dùng `crudService.js` và thư mục `routes/` để thống nhất tên.

### Trách nhiệm từng tầng

```text
Client gửi HTTP request
        ↓
Route chọn controller
        ↓
Controller đọc body/query/params và kiểm tra đầu vào
        ↓
Service xử lý nghiệp vụ
        ↓
Model truy vấn MySQL
        ↓
Service trả kết quả cho controller
        ↓
Controller trả JSON hoặc render EJS
```

- **Route:** xác định URL và HTTP method gọi hàm nào.
- **Controller:** xử lý phần HTTP; không nên chứa quá nhiều nghiệp vụ.
- **Service:** thực hiện công việc như kiểm tra email, băm mật khẩu, tạo user.
- **Model:** mô tả dữ liệu và cung cấp các hàm truy vấn Sequelize.
- **View:** hiển thị dữ liệu thành HTML.

Ví dụ đăng nhập trong dự án:

```text
POST /api/login
→ userController.handleUser
→ userServieces.handleUserLogin
→ db.User.findOne + bcrypt.compareSync
→ JSON chứa kết quả đăng nhập
```

## 4. Các file ở thư mục gốc dùng để làm gì?

### `package.json`

Lưu thông tin dự án, dependencies và các lệnh chạy trong `scripts`.

Dự án hiện chạy bằng `npm start`. Script gọi nodemon và Babel để chạy `src/server.js`. Script `test` hiện chỉ là placeholder báo chưa có test.

### `package-lock.json`

Lưu phiên bản cụ thể của cây dependencies để các lần cài đặt có thể tái tạo nhất quán.

- Được npm tạo/cập nhật tự động khi cài package.
- Nên lưu cùng source code trong Git.
- Không cần viết hoặc sửa bằng tay.
- Với bản sao dự án đã có lockfile phù hợp, dùng `npm ci` để cài lại dependencies.

### `.sequelizerc`

Chỉ cho Sequelize CLI biết nơi đặt cấu hình, model, migration và seeder:

```js
const path = require('path');

module.exports = {
  config: path.resolve('src/config', 'config.json'),
  'models-path': path.resolve('src/models'),
  'seeders-path': path.resolve('src/seeders'),
  'migrations-path': path.resolve('src/migrations'),
};
```

### `.babelrc`

```json
{
  "presets": ["@babel/preset-env"]
}
```

Dự án hiện khai báo `type: commonjs` nhưng có sử dụng `import`. Babel chuyển đổi cú pháp khi chạy qua `babel-node`. Không đổi tùy tiện sang `type: module` vì các file Sequelize hiện vẫn dùng `require` và `module.exports`.

### `.env` và `.env.example`

`.env` chứa cấu hình riêng của máy, không đưa lên Git. `.env.example` ghi tên các biến cần cấu hình để người khác biết cách thiết lập.

Trong dự án hiện tại, `.env.example` chỉ có `PORT=`. Thông tin kết nối database được đọc từ `src/config/config.json`; thêm `DB_HOST` vào `.env` sẽ chưa có tác dụng nếu chưa sửa phần đọc cấu hình.

### `.gitignore`

Tối thiểu nên bỏ qua:

```gitignore
node_modules/
.env
*.log
```

Không bỏ qua `package-lock.json`. Không commit thông tin database thật; với dự án dùng chung, nên chuyển thông tin nhạy cảm sang biến môi trường và chỉnh cấu hình CLI tương ứng.

### `.prettierrc`

Lưu quy tắc định dạng code, không thay đổi logic chạy:

```json
{
  "singleQuote": true,
  "semi": true,
  "tabWidth": 2,
  "printWidth": 100
}
```

File cấu hình không tự cài Prettier; cần extension hoặc package tương ứng nếu muốn format tự động.

## 5. Hướng dẫn dựng lại ở dự án mới

Các lệnh dưới đây dành cho **thư mục dự án mới**, không cần chạy lại `init` trên dự án hiện tại.

### Bước 1: khởi tạo và cài thư viện

Chuẩn bị Node.js/npm và một MySQL server đang hoạt động.

```powershell
mkdir backend-bai-hoc
cd backend-bai-hoc
npm init -y
npm install express@4 sequelize@6 mysql2@2 bcryptjs@2 cors@2 dotenv@8 ejs@3 body-parser@1
npm install --save-dev nodemon@2 @babel/core@7 @babel/node@7 @babel/preset-env@7 sequelize-cli@6
```

Các major version trên bám theo bài học hiện tại, không phải danh sách phiên bản mới nhất. Để tái tạo đúng bộ dependencies đã khóa của dự án cũ, sao chép `package.json` và `package-lock.json` rồi dùng `npm ci` thay cho việc cài lại theo danh sách này.

Trong dự án mới, `sequelize` được đặt trong dependencies vì server cần nó lúc chạy. Dự án hiện tại đang đặt nó ở devDependencies.

### Bước 2: chuẩn bị cấu hình và thư mục

Tạo `.sequelizerc` và `.babelrc` theo phần trên, sau đó chạy:

```powershell
npx sequelize-cli init
```

CLI tạo các thư mục Sequelize theo đường dẫn đã cấu hình. Tạo thêm `controllers`, `services`, `route`, `views` bên trong `src`.

Giữ `type` là `commonjs` trong `package.json`, thêm script:

```json
"scripts": {
  "start": "nodemon --watch src --ext js,ejs,json --exec babel-node src/server.js",
  "db:migrate": "sequelize-cli db:migrate",
  "db:seed": "sequelize-cli db:seed:all"
}
```

Đây là đoạn cần gộp vào `package.json`, không phải toàn bộ file JSON.

### Bước 3: cấu hình MySQL

Trong `src/config/config.json`, điền môi trường development bằng tài khoản MySQL của bạn:

```json
{
  "development": {
    "username": "YOUR_MYSQL_USER",
    "password": "YOUR_MYSQL_PASSWORD",
    "database": "backend_bai_hoc",
    "host": "127.0.0.1",
    "dialect": "mysql",
    "timezone": "+07:00"
  }
}
```

Ví dụ trên chỉ phục vụ development. Nếu dùng `NODE_ENV=test` hoặc `production`, phải thêm cấu hình tương ứng. Tài khoản cần có quyền tạo database nếu chạy lệnh sau:

```powershell
npx sequelize-cli db:create
```

Tạo `.env`:

```dotenv
PORT=6969
```

### Bước 4: tạo model User và migration

```powershell
npx sequelize-cli model:generate --name User --attributes email:string,password:string,firstName:string,lastName:string,address:string,phonenumber:string,gender:boolean,image:string,roleId:string,positionId:string
```

CLI tạo model và migration. Trước khi chạy migration lần đầu, chỉnh trường email trong migration để database cũng ngăn trùng email:

```js
email: {
  type: Sequelize.STRING,
  allowNull: false,
  unique: true,
},
password: {
  type: Sequelize.STRING,
  allowNull: false,
},
```

Đồng bộ các ràng buộc cần thiết trong model. Sau đó chạy:

```powershell
npm run db:migrate
```

**Cần nhớ:** sửa model không tự sửa bảng database. Nếu migration đã chạy, hãy tạo migration mới để thay đổi schema. Không chỉ sửa migration cũ rồi mong database tự cập nhật.

`src/models/index.js` do CLI tạo sẽ nạp các model và xuất object `db`. Vì vậy có thể dùng `db.User.findAll()`, `db.User.create()` và `db.sequelize.authenticate()`.

### Bước 5: viết service

Ví dụ tối thiểu trong `src/services/userService.js`:

```js
import db from '../models';
import bcrypt from 'bcryptjs';

const createUser = async (data) => {
  const existed = await db.User.findOne({ where: { email: data.email } });
  if (existed) {
    return { errCode: 1, errMessage: 'Email đã tồn tại' };
  }

  const passwordHash = await bcrypt.hash(data.password, 10);
  await db.User.create({
    email: data.email,
    password: passwordHash,
    firstName: data.firstName,
    lastName: data.lastName,
    address: data.address,
  });

  return { errCode: 0, errMessage: 'Tạo người dùng thành công' };
};

export default { createUser };
```

Hàm `async` đã trả Promise, không cần bọc thêm `new Promise(async ...)`. Truy vấn kiểm tra email giúp trả thông báo dễ hiểu; ràng buộc unique trong database vẫn cần để xử lý hai request tạo cùng email đồng thời. Ví dụ tối thiểu này chưa ánh xạ riêng lỗi unique phát sinh khi hai request chạy đồng thời.

### Bước 6: viết controller

`src/controllers/userController.js`:

```js
import userService from '../services/userService';

const createUser = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (
      typeof email !== 'string' || !email.trim() ||
      typeof password !== 'string' || !password
    ) {
      return res.status(400).json({
        errCode: 1,
        errMessage: 'Email và mật khẩu không được để trống',
      });
    }

    const result = await userService.createUser({
      ...req.body,
      email: email.trim(),
    });
    return res.status(result.errCode === 0 ? 201 : 409).json(result);
  } catch (error) {
    next(error);
  }
};

export default { createUser };
```

Đây là kiểm tra đầu vào cơ bản để học luồng. Khi hoàn thiện, bổ sung kiểm tra định dạng email, độ dài mật khẩu và các trường được phép gửi.

### Bước 7: khai báo route

`src/route/web.js`:

```js
import express from 'express';
import userController from '../controllers/userController';

const router = express.Router();
router.post('/api/createUser', userController.createUser);

const initWebRouter = (app) => app.use('/', router);
export default initWebRouter;
```

### Bước 8: khởi tạo server

`src/server.js`:

```js
import express from 'express';
import cors from 'cors';
import db from './models';
import initWebRouter from './route/web';

require('dotenv').config();

const app = express();
app.use(cors({ origin: 'http://localhost:3000', credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

initWebRouter(app);

// Middleware xử lý lỗi đặt sau routes; giữ đủ 4 tham số.
app.use((error, req, res, next) => {
  console.error(error);
  res.status(500).json({ errCode: -1, errMessage: 'Lỗi server' });
});

const start = async () => {
  try {
    await db.sequelize.authenticate();
    const port = process.env.PORT || 6969;
    app.listen(port, () => console.log(`Server đang chạy tại cổng ${port}`));
  } catch (error) {
    console.error('Không kết nối được database:', error);
    process.exitCode = 1;
  }
};

start();
```

Ví dụ này dùng chung kết nối với model và chỉ mở server sau khi xác thực kết nối thành công. Dự án hiện tại tạo một Sequelize instance riêng trong `connectDB.js`, còn model sử dụng instance ở `models/index.js`.

### Bước 9: chạy và gọi API thử

```powershell
npm start
```

Mở terminal khác, gửi request:

```powershell
$userBody = @{
  email = 'student@example.com'
  password = 'DemoPassword123!'
  firstName = 'Van'
  lastName = 'Nguyen'
  address = 'Ho Chi Minh'
} | ConvertTo-Json

Invoke-RestMethod -Method Post -Uri 'http://localhost:6969/api/createUser' -ContentType 'application/json' -Body $userBody
```

Kỳ vọng lần đầu trả `errCode: 0`. Gọi lại cùng email sẽ báo email đã tồn tại. Kiểm tra database để xác nhận password được lưu dưới dạng hash.

Đến bước này, ví dụ mới chỉ hoàn thành luồng **tạo user**. Triển khai tiếp các chức năng ở phần sau theo cùng cách chia tầng.

## 6. Danh sách API của dự án hiện tại

| Method | URL | Dữ liệu đầu vào | Công việc |
| --- | --- | --- | --- |
| POST | `/api/login` | Body: `email`, `password` | Kiểm tra đăng nhập |
| POST | `/api/createUser` | Body: thông tin user | Tạo user |
| GET | `/api/getUser?id=ALL` | Query: `id=ALL` | Lấy danh sách user |
| GET | `/api/getUser?id=1` | Query: ID user | Lấy một user |
| PUT | `/api/editUser` | Body: `id`, `firstName`, `lastName`, `address` | Sửa user |
| DELETE | `/api/deleteUser` | Body: `id` | Xóa user |
| GET | `/api/getAllcode?type=ROLE` | Query: `type` | Lấy các Allcode có type tương ứng |

`ROLE` chỉ trả dữ liệu nếu database đã có các bản ghi mang type này. Dự án chưa có seeder Allcode.

### Đăng nhập

1. Controller nhận email và mật khẩu.
2. Kiểm tra dữ liệu đầu vào.
3. Service tìm user theo email.
4. Dùng `bcrypt.compare(password, user.password)` để đối chiếu với hash.
5. Trả thông tin user đã loại password.

Không băm lại mật khẩu rồi so sánh hai chuỗi hash. bcrypt dùng salt nên phải dùng hàm compare.

**Hiện trạng:** đăng nhập mới kiểm tra thông tin, chưa tạo session hoặc token. Muốn bảo vệ API, cần triển khai cơ chế xác thực và middleware kiểm tra quyền ở các request tiếp theo.

### Lấy người dùng

Dùng `findAll` cho danh sách và `findOne` cho một người dùng. Loại mật khẩu ngay trong truy vấn:

```js
const users = await db.User.findAll({
  attributes: { exclude: ['password'] },
});
```

### Sửa người dùng

Tìm theo ID, kiểm tra tồn tại, gán các trường cho phép rồi `await user.save()`. Không gán toàn bộ `req.body` vào model vì client có thể gửi trường không được phép thay đổi.

### Xóa người dùng

Kiểm tra ID và quyền thao tác, sau đó dùng `destroy`. Với API mới, có thể dùng `DELETE /api/users/:id` để ID nằm trên URL; đây là lựa chọn thiết kế mới, khác route hiện tại nhận ID trong body.

### Lấy Allcode

Allcode lưu danh mục dùng chung với các trường `key`, `type`, `valueEn`, `valueVi`. Service dùng:

```js
const data = await db.Allcode.findAll({ where: { type: typeInput } });
```

Khi dựng lại, gọi service trực tiếp trong `try/catch`; không cần `setTimeout` 5 giây như code hiện tại.

## 7. Giao diện EJS trong dự án

| Route | Chức năng |
| --- | --- |
| `GET /` | Render `homepage.ejs` |
| `GET /getCRUD` | Hiển thị form tạo user |
| `POST /post-crud` | Nhận dữ liệu tạo user |
| `GET /get-crud` | Hiển thị danh sách user |
| `GET /edit-crud?id=...` | Hiển thị form sửa |
| `POST /put-crud` | Lưu thay đổi |
| `GET /delete-crud?id=...` | Xóa user theo cách hiện tại |

Để thêm EJS vào ví dụ mới, tạo `src/config/viewEngine.js`:

```js
import express from 'express';
import path from 'path';

export default (app) => {
  app.use(express.static(path.join(__dirname, '../public')));
  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, '../views'));
};
```

Import và gọi `viewEngine(app)` trước khi đăng ký routes. Tạo `src/public` nếu có CSS, ảnh hoặc JavaScript tĩnh.

Ví dụ controller render dữ liệu:

```js
const users = await db.User.findAll({
  attributes: { exclude: ['password'] },
  raw: true,
});
return res.render('displayGetCRUD.ejs', { getall: users });
```

Nếu sao chép template cũ, cần bỏ cột password. Không đưa hash mật khẩu ra HTML. Khi dựng lại chức năng xóa bằng form, dùng POST hoặc gọi DELETE từ JavaScript, tránh dùng GET để thay đổi dữ liệu.

## 8. Các model mở rộng cho bài toán đặt lịch

| Model | Ý nghĩa dự kiến |
| --- | --- |
| User | Người dùng, bác sĩ, bệnh nhân, quản trị viên |
| Allcode | Danh mục dùng chung |
| Schedule | Ngày, khung giờ và sức chứa lịch bác sĩ |
| Booking | Lịch hẹn khám của bệnh nhân |
| Clinic | Phòng khám |
| Specialty | Chuyên khoa |
| History | Lịch sử khám |
| doctor_clinic_specialty | Liên kết bác sĩ, phòng khám và chuyên khoa |

Các hàm `associate` hiện còn trống. Khi triển khai tiếp, cần quyết định quan hệ, khai báo association và tạo khóa ngoại/index qua migration phù hợp.

Những chỗ phải thống nhất trước khi sao chép schema:

- Booking hiện dùng `patienId`; nên thống nhất thành `patientId` ở cả code và database.
- Clinic dùng `desription`; nên thống nhất thành `description`.
- Specialty: model dùng `descrection`, migration dùng `description`; migration tạo bảng `Specilty`. Cần thống nhất cả tên bảng và tên cột với model.
- Bảng liên kết: model dùng `doctorId`, `SpeccialtyId`; migration dùng `docterId`, `specialty`. Cần thống nhất thành `doctorId`, `specialtyId` và chỉ định tên bảng phù hợp.
- `History.doctorId` hiện là STRING trong khi một số model khác dùng INTEGER cho ID bác sĩ.
- Form CRUD dùng role `1/2/3`, nhưng seeder dùng `R1`; cần chọn một quy ước chung.

Với database đã có dữ liệu, thay đổi tên cột phải được thực hiện bằng migration có kế hoạch; không chỉ đổi tên trong model.

## 9. Seeder: tạo dữ liệu mẫu

Tạo seeder mới:

```powershell
npx sequelize-cli seed:generate --name demo-user
```

Trong hàm `up`, băm mật khẩu trước khi insert:

```js
const bcrypt = require('bcryptjs');

module.exports = {
  async up(queryInterface) {
    const password = await bcrypt.hash('DemoPassword123!', 10);
    await queryInterface.bulkInsert('Users', [{
      email: 'seed.student@example.com',
      password,
      firstName: 'Demo',
      lastName: 'User',
      createdAt: new Date(),
      updatedAt: new Date(),
    }]);
  },
  async down(queryInterface) {
    await queryInterface.bulkDelete('Users', {
      email: 'seed.student@example.com',
    });
  },
};
```

Chạy trên database học tập:

```powershell
npm run db:seed
```

Không chạy seed nhiều lần một cách tùy ý: có thể tạo dữ liệu trùng hoặc gặp lỗi unique. Seeder hiện tại của dự án lưu mật khẩu dạng rõ nên cần sửa cách băm trước khi sử dụng cho đăng nhập bcrypt.

## 10. Những bài học cần nhớ từ code hiện tại

1. **Bắt lỗi bất đồng bộ đúng vị trí.** Trong Express 4, đưa lỗi từ controller async vào `next(error)` và có middleware xử lý lỗi tập trung. `try/catch` bên ngoài `setTimeout` không bắt lỗi Promise bị reject bên trong callback.
2. **Promise phải kết thúc.** `updateDataUser` hiện có nhánh chỉ viết `resolve;` và nhánh catch chỉ log lỗi, khiến request có thể chờ mãi. Dùng async/await trực tiếp và return/throw rõ ràng.
3. **HTTP status phải có ý nghĩa.** Dùng 400 cho đầu vào sai, 401 cho chưa xác thực, 403 cho thiếu quyền, 404 cho không tìm thấy, 409 cho xung đột và 500 cho lỗi server. Thống nhất `errCode` là số và thống nhất tên trường thông báo.
4. **Băm mật khẩu cho từng lần tạo.** Dùng `await bcrypt.hash(password, 10)` để tạo salt cho từng mật khẩu. Code hiện tại tạo salt một lần ở cấp module rồi tái sử dụng.
5. **Không trả password/hash cho client.** Áp dụng cho cả API lẫn trang EJS.
6. **CORS không thay thế xác thực.** Cần middleware xác thực/phân quyền để bảo vệ API quản lý user.
7. **Model và migration phải khớp.** Kiểm tra tên bảng, tên cột, kiểu dữ liệu và ràng buộc.
8. **Dùng chung cấu hình/kết nối database.** Tránh kiểm tra một instance nhưng truy vấn bằng instance khác với cấu hình khác.
9. **Tách nghiệp vụ dùng chung.** CRUD EJS và API hiện lặp lại logic tạo user, băm mật khẩu; có thể dùng chung service.

## 11. Checklist khi tự làm lại

- [ ] Khởi tạo npm và cài dependencies.
- [ ] Tạo cấu trúc thư mục, `.babelrc`, `.sequelizerc`, `.gitignore`, `.env.example`.
- [ ] Cấu hình MySQL và tạo database học tập.
- [ ] Tạo model User và migration khớp nhau.
- [ ] Chạy migration thành công.
- [ ] Viết service → controller → route cho tạo user.
- [ ] Khởi động server và gọi thử API.
- [ ] Xác nhận password trong database là hash.
- [ ] Thêm đăng nhập, lấy danh sách, sửa và xóa user.
- [ ] Kiểm tra thiếu dữ liệu, email trùng, ID không tồn tại, mật khẩu sai.
- [ ] Thêm xử lý lỗi tập trung, xác thực và phân quyền.
- [ ] Thêm EJS nếu cần giao diện do server render.
- [ ] Chuẩn hóa Allcode và các model đặt lịch trước khi phát triển tiếp.
- [ ] Ghi README hướng dẫn cài đặt; lưu `package-lock.json`, không lưu bí mật.

Mỗi lần thêm chức năng, tự trả lời: **URL nào nhận request? Controller đọc gì? Service xử lý gì? Model truy vấn bảng nào? Client nhận kết quả hoặc lỗi gì?**
