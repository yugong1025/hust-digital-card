# src — 技术架构与实现说明

## 1. 整体架构

Next.js 15 App Router 单体应用，分为四层：

```
src/
├── app/                页面与 API（Route Handlers）
│   ├── page.tsx        3D 名片（FlipCard）
│   ├── login/          登录
│   ├── profile/        个人中心（资料/头像/二维码）
│   ├── projects/       项目/教育/经历
│   ├── resume/…        简历编辑 / 打印 / 3D 简历
│   ├── site/           公开个人网站（访客视图）
│   ├── team/           团队空间
│   └── api/            auth / card / profile / projects / resume / showcase / scan / site / upload / visibility
├── components/         3D 与 UI 组件
├── hooks/              编辑器状态（useShowcaseEditor / useUndoRedo）
└── lib/                领域逻辑（鉴权、服务、隐私投影、扫描、清理、历史引擎）
```

## 2. 前端 3D 场景

- 渲染入口 `components/FlipCard.tsx`：`<Canvas>` + 相机（`position [4.2,2.5,7.2], fov 40`）+ 灯光 + `OrbitControls`（交互时禁用）与第一人称漫游。
- 校园场景 `components/BackGarden.tsx`：亭子、校史馆、花田、树木、山体、飞鹤等，全部为代码内置几何/材质，无外部模型依赖。
- 花田即二维码：`FlipCard` 从 `/api/card` 读取 `qrMatrix`，经 `JSON.parse` 后作为 `flowerGrid` 传入场景；花朵按矩阵排布，**俯视视角拼出微信二维码**。当前仓库演示数据未上传二维码，花田为默认白花。
- 性能：`dpr` 自适应、移动端降级（`lowQuality`）、静态几何复用。

## 3. FlipCard 翻转与展示

- 单组件承载正反两面：`Card` 负责绕轴翻转，正反面共用一个顶部栏（昵称/分享/编辑）。
- 三种身份：
  - **所有者**（登录且无 `?user=`）：正面显示自己的场景，可进入编辑；
  - **访客**（带 `?user=<id>`）：`/api/site` 拉取公开档案，背面数据来自 `siteItemsToViews(showcaseItems)`（独立 `targetItems`，**只读**）；
  - **未登录无参数**：引导登录。
- 编辑态 = `editorMode && flipped && 选中展品 && orbit`，访客永远不会进入编辑态。

## 4. 多展品渲染

- `components/showcase/ShowcaseItems.tsx`：遍历展品，计算布局；`computeLayout` 仅给"无有效位置"的展品分配环绕坐标，已保存的布局一律保留。
- `components/showcase/ShowcaseItemModel.tsx`：
  - `useGLTF` 加载 + `SkeletonUtils.clone` 克隆实例；
  - 自动归一化：`computeFitScale(maxDim, target)` 把目标尺寸 clamp 到 `[minTarget, maxTarget]` 再按最大边缩放，底部对齐 `y=0`、x/z 居中；
  - `frustumCulled=false`，单件错误由 `ErrorBoundary` 隔离，不拖垮场景；
  - 克隆实例的几何/材质与 `useGLTF` 缓存共享，卸载时 `dispose={null}`，禁止误释放共享资源。
- 上限 8 件（`MAX_ITEMS`，前端与后端一致）。

## 5. 展品编辑与持久化

- 状态源 `hooks/useShowcaseEditor.ts`：`items / selectedId / update / add / remove / move / load / save / status`。
- 撤销/重做：`lib/undoHistory.ts`（纯引擎，上限 30）+ `hooks/useUndoRedo.ts`（React 绑定），位移/旋转/缩放/属性修改均入栈。
- 变换：`TransformControls`（移动/旋转/缩放三模式），选中展品 `onSelect` 高亮包围盒。
- 保存：`PUT /api/showcase { version, items }`，服务端乐观锁（`version`），冲突返回 409 由前端提示；保存后刷新可完整恢复。

## 6. 用户资料与公开访问

- `/profile`：昵称、学院、专业、年级、介绍、头像（`/api/upload`）、二维码（导入 → 解析矩阵 → 保存 `qrImageUrl/qrMatrix`）。
- 公开访问：`/api/site?userId=<id>` 只返回**白名单字段**（姓名/学院/专业/年级/简介/技能/研究方向/标签/公开项目/公开展品/二维码），**学号永不返回**；字段级可见性由 `UserVisibility` 控制（`/api/visibility`）。
- 访客页面 `/site?user=` 与 `/?user=` 均可免登录浏览，且无任何编辑入口。

## 7. 权限控制

- 鉴权：`lib/auth.ts` 签发/校验 JWT（`Authorization: Bearer` 或 header）；`userIdFromRequest` 统一取当前用户。
- 资源归属：`Showcase` 属于 `BusinessCard`（一人一张）→ 用户；所有读写接口均校验归属。
- 文件：`FileAsset`（`userId/purpose/url/path/mime/bytes/sha256/isPublic`），默认私密；`/api/files/:id` 对私密文件要求登录且为所有者（401/403）。
- 隐私：`/api/site` 的展品查询带 `isPublic: true` 且按 `sortOrder` 排序。

## 8. 文件存储

- 上传（`/api/upload`）：落盘到 `uploads/<userId>/`（**非 public**），写 `FileAsset`；图片用途可公开（封面/头像等），模型用途默认私密。
- 读取：`/api/files/:id` 按 `isPublic` 决定匿名可读或仅所有者；私有文件不会复制到 `public/`。
- 清理：`lib/scanClaimCleanup.ts` + `scripts/cleanup-scan-claims.mjs`，只清理"租约过期且无展品引用"的孤儿资产。

## 9. 扫描后端现状（前端未开放）

- `POST /api/scan`：创建扫描任务（幂等键、每日额度 5 次、创建上限 10 次、超时 3 分钟、重试 3 次），调用 Tripo/Meshy（需 API Key）。
- `GET /api/scan?id=`：查询任务状态。
- `POST /api/showcase/scan-import`：扫描成功后把模型**下载到私有存储**（https + 域名白名单 + DNS/IP 校验 + 固定 IP + 逐跳重定向 + 流式 10MB 限制 + GLB 魔数），创建默认私密展品（幂等、8 件上限、认领租约与恢复）。
- **前端按钮当前为禁用态**（"3D 扫描导入功能即将开放"），不会发起任何付费调用；该能力需接入 UI 后才对用户开放。

## 10. 测试

- 框架：Vitest（`tests/`，19 个文件 / 138 例）；
- 覆盖：鉴权与隐私白名单、上传与文件权限、扫描任务/故障注入/并发/清理、展品编辑纯逻辑、GLTF 缩放、渲染大数据量降级、undo/redo 引擎、站点公开展品投影等；
- 运行：`npm test`。

## 11. API 路由与核心接口

| 路由 | 方法 | 作用 | 关键校验 |
|---|---|---|---|
| `/api/auth/register`、`/api/auth/login` | POST | 注册 / 登录，返回 JWT | 邮箱唯一、密码 scrypt 哈希 |
| `/api/card` | GET / PUT | 名片主题、二维码原图与矩阵 | 所有者、`qrMatrixVersion` 递增 |
| `/api/profile`、`/api/projects`、`/api/resume` | GET / PUT | 档案 / 项目 / 简历 | 所有者 |
| `/api/visibility` | PUT | 字段级公开/私密 | 白名单字段键 |
| `/api/showcase` | GET / PUT | 读取/保存展品（`version` 乐观锁） | 所有者、归属、409 冲突 |
| `/api/site?userId=` | GET | 访客公开档案 + 公开展品 | 字段白名单、`isPublic:true`、学号永不返回 |
| `/api/upload`、`/api/files/:id` | POST / GET / DELETE | 私有文件存储、鉴权读取、删除 | 归属、`isPublic`、魔数与大小 |
| `/api/scan`、`/api/scan/retry`、`/api/scan/cancel` | POST / GET | 扫描任务（后端就绪，前端未开放） | 归属、幂等、额度 |
| `/api/showcase/scan-import` | POST | 扫描结果 → 私有模型 → 展品 | 归属、DNS/IP、10MB、GLB、幂等、8 件上限 |

## 12. 端到端调用关系（两条主链路）

**所有者编辑并保存**

```
用户拖动/属性面板
  → useShowcaseEditor.update() → commit（undoHistory 入栈）
  → 3D 场景即时更新（TransformControls）
  → 点击「保存」→ editor.save()
  → PUT /api/showcase { version, items }
  → 服务端校验归属/数量/字段 → 事务写 ShowcaseItem
  → 返回新 version；冲突 409 时前端提示重载
  → 刷新：GET /api/showcase → editor.load() → 场景重建
```

**访客浏览**

```
分享链接 /site?user=<id> 或 /?user=<id>
  → GET /api/site?userId=
  → 白名单投影（profile + projects + showcaseItems[isPublic]）
  → 3D 页面：targetItems = siteItemsToViews(showcaseItems)
  → ShowcaseItems → ShowcaseItemModel(useGLTF/computeFitScale)
  → 只读渲染，无编辑入口
```
