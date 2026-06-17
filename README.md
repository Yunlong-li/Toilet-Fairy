# Toilet Fairy

Toilet Fairy 是一个如厕健康记录应用。当前版本已从纯静态 `localStorage` 应用改写为全栈架构：

- 前端：Vite + React + Lucide Icons
- 后端：Node.js + Express
- 登录：JWT + bcrypt 密码哈希
- 数据库：MySQL 8，按用户隔离记录数据

## 目录结构

```text
client/        React 前端
server/        Express API 服务
database/      MySQL 建表与初始化脚本
assets/        原始图片资源
```

## 数据库初始化

先在 MySQL 中执行建表脚本：

```bash
mysql -u root -p < database/schema.sql
```

再按需导入演示数据：

```bash
mysql -u root -p < database/seed.sql
```

## 后端配置

复制环境变量示例：

```bash
cp server/.env.example server/.env
```

根据本机 MySQL 修改 `server/.env`：

```env
PORT=3001
CLIENT_ORIGIN=http://localhost:5173
JWT_SECRET=replace-with-a-long-random-secret

DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=toilet_fairy
```

## 本地运行

安装依赖：

```bash
npm install
```

同时启动前后端：

```bash
npm run dev
```

前端默认地址：

```text
http://localhost:5173
```

后端健康检查：

```text
http://localhost:3001/api/health
```

## API 概览

- `POST /api/auth/register` 注册
- `POST /api/auth/login` 登录
- `GET /api/auth/me` 获取当前用户
- `GET /api/records` 获取当前用户记录
- `POST /api/records` 新增记录
- `DELETE /api/records/:id` 删除记录

除注册和登录外，其余接口都需要请求头：

```text
Authorization: Bearer <token>
```
