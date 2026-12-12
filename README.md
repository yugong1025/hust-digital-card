# 华科数字身份名片

> 以华中科技大学为背景的 **3D 数字身份名片**：正面是可自由旋转/缩放的校园场景（亭子、校史馆、花田、树木、山体），点击翻转进入背面个人展示台，8 件个人展品（3D 模型）支持摆放与编辑，并可一键分享给访客浏览。

- **赛道**：Track 01 校园产品（冰岩命题）
- **当前状态**：可本地运行；核心创作/编辑/分享闭环可用；扫描导入后端已就绪但**前端未开放**。

## 解决什么问题

大学生的自我介绍分散在简历、朋友圈、作品集、社交平台之间。本项目把它们收拢到一张可分享、可 3D 浏览的"数字名片"里：正面是校园归属感，背面是可视化的个人成果展示。

## 核心使用方式

1. 打开首页 `/`，拖拽旋转、滚轮缩放观察校园场景；
2. 点击卡片 / 「背面」翻转到个人展示台；
3. 登录后点击「编辑」进入展品编辑：新增展品（模型地址）、移动/旋转/缩放、顺序调整、撤销/重做、保存；
4. 「分享」复制 `?user=<id>` 链接或二维码；访客无需登录即可浏览公开展品与公开简历网站。

## 主要功能与当前实现状态

| 模块 | 状态 | 说明 |
| --- | --- | --- |
| 3D 校园场景 | ✅ | 正面亭子/校史馆/花田/树木/山体/飞鹤，可旋转缩放 |
| FlipCard 翻转 | ✅ | 正面场景 ↔ 背面展台，带翻转动画 |
| 多展品展示 | ✅ | 最多 8 件 GLB 模型，独立缩放、地面对齐、单件错误隔离 |
| 展品编辑 | ✅ | 选择/移动/旋转/缩放/顺序/撤销/重做/保存，刷新后恢复 |
| 用户资料 | ✅ 已实现 | 昵称/学院/专业/年级/介绍/头像/二维码上传（字段级公开控制）；头像与二维码的实际上传未现场验收 |
| 公开分享 | ✅ | `/site?user=<id>` 与 `/?user=<id>`，访客免登录、不可编辑 |
| 隐私白名单 | ✅ | `/api/site` 仅返回公开字段，学号永不返回 |
| 智能简历 | ✅ 页面已实现 | `/resume/edit`、`/resume3d`、`/resume/print`（本轮未逐个现场验收） |
| 团队空间 | ✅ 页面已实现 | `/team`（多人展示馆；本轮未现场验收） |
| 扫描导入 | 🚧 **前端未开放** | 后端 `/api/scan`、`/api/showcase/scan-import` 已实现并有测试；编辑器内按钮为禁用态，提示"即将开放" |
| 二维码 | ⚠️ **未验收** | 上传入口和花田编码渲染已实现，真实上传、刷新持久化及扫码尚未完成现场验收。 |

## 技术栈

| 层 | 选型 |
| --- | --- |
| 框架 | Next.js 15（App Router）+ React 19 + TypeScript |
| 3D | Three.js + @react-three/fiber + @react-three/drei |
| 样式 | Tailwind CSS |
| 数据 | Prisma + SQLite |
| 鉴权 | JWT（`src/lib/auth.ts`），文件私有存储 + `/api/files/:id` 鉴权读取 |
| 测试 | Vitest（138 例） |

## 环境要求

- Node.js ≥ 20（开发实测 20.x）
- npm ≥ 10
- 操作系统：Windows / macOS / Linux 均可（SQLite 单文件数据库）

## 项目克隆

```bash
git clone <仓库地址>
cd <仓库目录>
```

## 环境配置

```bash
cp .env.local.example .env.local
```

`.env.local.example`（复制后按需修改）区分两类变量：

**必需**

| 变量 | 说明 |
| --- | --- |
| `DATABASE_URL` | SQLite 路径，默认 `file:./dev.db` |
| `JWT_SECRET` | 登录令牌签名密钥，请替换为至少 32 位随机字符串 |

**可选**

| 变量 | 说明 |
| --- | --- |
| `MESHY_API_KEY` / `TRIPO_API_KEY` | 3D 扫描服务密钥。当前扫描前端未开放（按钮禁用），**不填写也能运行核心产品** |

> 密钥文件已被 `.gitignore` 忽略，**不会**提交到仓库。

## 安装与启动

```bash
npm install
npx prisma migrate deploy   # 应用全部迁移（空库将建出 10 张表）
npm run dev                 # http://localhost:3000
```

其他命令：

```bash
npm run build      # 生产构建
npm test           # 全量测试（138 例）
npm run lint       # ESLint
```

**生产运行方式**

```bash
npm run build      # 生产构建（输出 .next）
npm run start      # 以生产模式启动，默认 http://localhost:3000
```

访问地址：开发与生产模式均为 `http://localhost:3000`（端口被占用时可用 `PORT=3001 npm run dev` 覆盖）。

## 数据库初始化

- 首次运行：`npx prisma migrate deploy`（迁移位于 `prisma/migrations/`，共 6 个，空库可完整建表）；
- 无内置种子数据：注册账号后即可创建自己的名片与展品；
- 迁移历史不可修改（已应用的迁移不得变更）。

## 演示说明

1. 启动后访问 `/`，登录（或先 `/api/auth/register` 注册）；
2. 在 `/profile` 完善资料与头像；正面编辑模式可上传微信二维码（花田将按二维码矩阵排布，俯视可读——**该效果依赖真实二维码图片，尚未完成扫码验收**）；
3. 背面「编辑」新增展品：填入公网可访问的 GLB 地址；调整位置/旋转/缩放后「保存」；
4. 点「分享」得到 `/site?user=<id>`，用无登录窗口打开即为访客视角。

## 截图（当前真实页面）

| 截图 | 说明 |
|---|---|
| `docs/screenshots/02-front-campus.webp` | 3D 校园正面（桌面） |
| `docs/screenshots/03-back-showcase.webp` | 背面展台（桌面） |
| `docs/screenshots/04-editor.webp` | 展品编辑面板（所有者） |
| `docs/screenshots/01-qr-upload.webp` | 二维码上传入口（正面编辑模式；实际扫码未验收） |
| `docs/screenshots/05-visitor-back.webp` | 访客背面（免登录，8 件公开展品） |
| `docs/screenshots/06-visitor-site.webp` | 访客个人网站 |
| `docs/screenshots/07-mobile-front.webp` | 手机端正面（390px） |
| `docs/screenshots/08-mobile-back.webp` | 手机端背面（390px） |
| `docs/screenshots/09-mobile-visitor-back.webp` | 手机端访客背面（390px） |

## 已知限制

1. **扫描导入未开放**：按钮为禁用态，不发起任何付费扫描请求；后端能力已就绪，待接入。
2. **二维码扫码未验收**：真实微信二维码的上传、刷新持久化、3D 花田可扫性未完成现场验证。
3. 移动端 390px 布局验证通过（无横向溢出）；移动端编辑抽屉的遮挡情况未逐项验收。
4. 展品仅支持**模型地址**添加，暂无本地 GLB 文件上传入口。
5. 数据库为 SQLite，适合单机演示；生产部署需替换为 PostgreSQL。
6. 公开展品若引用私有文件（`/api/files/:id`），匿名访问会 401（示例数据均使用 `/models/*` 公共模型）。

## 常见启动问题

| 现象 | 原因与解决 |
|---|---|
| `JWT_SECRET not set` | 未配置 `.env`；执行 `cp .env.local.example .env.local` 并设置 `JWT_SECRET` |
| Prisma `no such table` / 表不存在 | 未执行迁移；运行 `npx prisma migrate deploy` |
| 端口 3000 被占用 | `PORT=3001 npm run dev`（生产：`PORT=3001 npm run start`） |
| 登录后刷新掉线 | 浏览器禁用了 localStorage / 跨域访问；请使用 `localhost` 直接访问 |
| 模型不显示 | 展品需为有效 GLB 地址（公网可访问）；控制台会给出单件加载错误 |
| 构建失败提示 ESLint | 使用 `npm run build`（Next 15 默认跳过构建期 ESLint 阻塞）与 `npm run lint` 分开执行 |

## License

本项目以 **Apache License 2.0** 开源，完整协议见仓库根目录 [`LICENSE`](./LICENSE)。

- 第三方素材（three.js 示例模型 Flamingo/Horse/Parrot 等）遵循其原有许可，详见 [`NOTICE`](./NOTICE)；
- Apache-2.0 仅覆盖本项目原创代码与文档，不改变第三方素材的许可；
- 版权主体：待项目负责人确认。
