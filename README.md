# Verse Console

> Verse LLM 网关的多租户管理控制台与独立自助补账前端。

[![Vue](https://img.shields.io/badge/Vue-3.5-42B883?logo=vuedotjs&logoColor=white)](https://vuejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Ant Design Vue](https://img.shields.io/badge/Ant%20Design%20Vue-4-1677FF?logo=antdesign&logoColor=white)](https://antdv.com/)
[![Vitest](https://img.shields.io/badge/Vitest-5-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev/)
[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)
[![Status](https://img.shields.io/badge/status-active%20development-blue)](#项目状态)

Verse Console 为团队提供模型服务、API Key、PlayGround 实验调试、用量与多级成本风控、调用审计、SkillHub 技能库、多租户协作以及三档套餐订阅支付的一站式管理体验。项目与后端 [Verse Gateway](https://github.com/Yonagi04/Verse) 配套使用，采用双入口多页（MPA）构建：主控制台（`index.html`）负责日常管理与运营，独立补账页（`reconciliation.html`）专用于告警通知触发的隔离式自助补账。

## 核心功能

- **多维运营工作台（Dashboard）**：16+8 双栏布局展示可下钻 KPI 卡片（今日费用、今日 Token、今日调用、可用网关资产）、交互式趋势图、按模型/API Key/成员维度的 Top 消耗排行、最近调用记录、新手上手进度引导、预算风控与租户公告横幅、待审批提醒，并内置 **API 快速接入代码生成弹窗**（一键生成 cURL / Python / Node.js 接入代码）。
- **模型服务目录**：内置 24 个海外、国内、聚合及企业云供应商目录（含 SVG 图标与默认地址）及自定义选项；支持搜索、标签筛选、最多 2 个模型并排参数/定价对比、RPM/TPM 限流、备用模型降级、峰谷分时段定价以及 **模型级成本限额与预警**。
- **PlayGround 工作台**：支持单模型对话与按套餐上限最多 3 栏并排对比（免费版 1 栏 / 标准版 2 栏 / 尊享版 3 栏），同模型可对比不同参数；具备 SSE 流式生成、Markdown 与代码高亮一键复制、系统提示词/Temperature/Top P/最大输出 Token 同步或独立配置、停止/重试/重生成/会话分叉、多版本个人预设保存与恢复、耗时与费用计量详情，以及 cURL / Python / JavaScript 代码与 Markdown / JSON 会话导出。
- **API Key 管理**：创建、编辑、分页查询与吊销租户访问凭证，配置单 Key RPM/TPM 限流与日/周/月成本限额，并通过成本详情抽屉实时查看消费状态。
- **用量统计、四级成本风控与独立自助补账**：
  - 支持近 24 小时 / 7 天 / 30 天 / 本月 / 自定义区间与时/日/周/月粒度切换、上周期对比、预算水位条、趋势/成本构成/多维排行图表与明细下钻，以及 XLSX 汇总报表与逐请求明细（RAW）导出。
  - 打通 API Key、模型、租户与个人跨租户四级成本限额及站内信/邮件/短信多渠道预警（含通道就绪检测）。
  - 提供独立自助补账入口（`reconciliation.html`），通过主站 PKCE 续接换取临时批次凭证，支持按调用历史定价高精度试算并提交补账或免计费决议。
- **调用审计日志**：分页检索租户模型调用记录（标准版及以上开放，升级后实时解锁），详情抽屉展示 Request ID、耗时、Token、错误码及格式化语法高亮的输入 Prompt 与输出 Response。
- **SkillHub 技能库（跨租户账号级）**：
  - **广场与详情**：关键词、来源（GitHub / ZIP）、分类、标签与发布者多维筛选；安全净化渲染 `SKILL.md`、文件树只读预览代码与 Markdown、社区楼中楼评论与点赞互动、客户端 **SHA-256 摘要校验**安全下载。
  - **发布与版本工作区**：支持 ZIP 上传与公开 GitHub 仓库导入（自动识别候选目录）、草稿保存与合规声明、版本历史与基于 **Web Worker** 的跨版本文件文本 Diff 对比。
  - **私人收藏夹**：自定义收藏夹管理、移动收藏与取消收藏 5 秒撤销恢复。
- **多租户协作与治理**：支持租户切换器（搜索/置顶/收藏 + 未保存表单切换守卫）、品牌 Logo/Banner 裁剪上传与预设头图、公告与群发通知、邀请码与二维码分享（`/join/:code`）、加入申请审批、角色管理与超管转让、租户完整动态时间线（无限滚动）。
- **三档租户套餐与在线支付闭环**：支持免费版、标准版、尊享版按月/按年切换与 6 大领域权益对比矩阵；全站集成 `PlanFeatureBadge` 门禁引导并在升级/支付生效后无刷新响应式解锁；接入 **支付宝（CNY）** 与 **Stripe（USD）** 在线下单与续费（同时兼容开发态直连升级），配套历史订单管理弹窗（继续支付、主动查单同步、取消订单、迟到扣款核查）及支付结果回跳页（`/billing/result`，自动轮询与自动退款状态展示）。
- **账号安全、外部认证与实时通知**：统一认证流（登录、注册、三步短信找回密码）；支持 **Google、GitHub、GitLab、飞书** 外部登录、注册关联与绑定/解绑（可用平台由后端动态下发）；个人中心包含资料与公开预览、**近一年模型调用活动热力图**、个人消费预警、隐私设置、登录设备与登录历史及账号注销；基于 STOMP/SockJS（`/ws`）实时推送站内通知与未读红点。
- **全站外观主题**：支持浅色、深色与跟随系统自动切换，首屏防闪烁，偏好持久化并跨同源标签页同步，联动界面 CSS 变量、Ant Design Vue 主题与 ECharts 图表配色。

## 主要页面入口

| 路由 / 入口 | 说明 | 作用域 / 权限 |
| --- | --- | --- |
| `/dashboard` | 多维运营工作台与 API 快速接入弹窗 | 租户级（登录） |
| `/tenants`、`/tenants/:tenantId`、`/tenants/:tenantId/activities` | 我的租户列表、详情（首页/成员/邀请/设置）与完整动态时间线 | 租户级（登录） |
| `/llm-services`、`/api-keys` | 模型服务目录与成本预算管理、API Key 管理 | 租户级（登录） |
| `/usage`、`/logs` | 用量统计与报表导出、调用审计日志 | 租户级（登录，部分能力按套餐解锁） |
| `/playground` | PlayGround 单模型调试与多路对比工作台 | 租户级（需当前租户开启） |
| `/skills`、`/skills/:skillId`、`/skills/mine`、`/skills/favorites`、`/skills/publish`、`/skills/:skillId/versions` | SkillHub 广场、详情预览、我的发布、私人收藏夹、发布与版本 Diff 工作区 | 账号级（跨租户） |
| `/billing/result` | 租户套餐支付结果轮询、同步与生效回跳页 | 登录（过期后支持回跳恢复） |
| `/notifications`、`/profile` | 站内通知中心、个人中心（资料/活动热力图/消费预警/隐私/设备/登录历史/外部账号） | 账号级（登录） |
| `/login`、`/register`、`/reset-password/*`、`/join/:code`、`/auth/external/*` | 登录、注册、找回密码、邀请加入与外部 OAuth 回调流程 | 公开认证路由 |
| `reconciliation.html` + `/reconciliation/continue` | 独立自助补账站点与主站跨站登录续接中转 | 隔离批次凭证 |

## 快速开始

### 环境要求

- Node.js `>=22.13.0 <23`（仓库提供 `.nvmrc` 指定为 `22`）
- npm 10+
- 已启动的 [Verse Gateway](https://github.com/Yonagi04/Verse) 后端（默认 `http://localhost:8080`）

### 安装与启动

```bash
git clone git@github.com:Yonagi04/Verse-FE.git
cd Verse-FE
npm ci
npm run dev
```

浏览器访问 `http://localhost:3000`。开发服务器会将 `/api/v1` 和 `/ws` 代理至 `http://localhost:8080`（仅代理 `/api/v1`，避免刷新 `/api-keys` 等前端路由时被误转发）。

### 环境变量与联调配置

| 变量名 | 默认值 | 说明 |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `/api/v1` | `.env.development` 与 `.env.production` 均默认 `/api/v1`，供 Axios、Fetch（SSE/补账）与报表下载使用 |
| `VITE_MAIN_SITE_ORIGIN` | 开发态回退 `http://localhost:3000` | 启用独立自助补账子域名时，生产构建需配置主站 Origin（如 `https://console.example.com`）用于跨站续接校验 |

- 开发代理目标位于 `vite.config.ts` 的 `server.proxy`，调整后端地址时需同步更新 `/api/v1` 与 `/ws`。
- 本地调试独立自助补账页时，访问 `http://reconciliation.localhost:3000/<8位批次码>` 会由开发中间件自动重写至 `/reconciliation.html`。
- 外部账号登录（Google / GitHub / GitLab / 飞书）与在线支付渠道（支付宝 / Stripe）的可用性均由后端配置动态返回，未启用项在界面自动隐藏或降级。

## 构建、测试与质量门禁

```bash
# 代码规范检查（ESLint 10，零告警要求）
npm run lint

# 全量 Vue + TypeScript 严格类型检查
npm run typecheck

# 单元测试（Vitest 5，当前包含 55 个测试文件）
npm test
npm run test:watch

# 依赖安全审计（含 devDependencies，high/critical 阻断；audit:prod 仅查生产依赖）
npm run audit
npm run audit:prod

# 类型构建检查 + 生产打包（输出至 dist/，含 index.html 与 reconciliation.html）
npm run build
npm run preview

# 一键执行完整质量门禁（lint -> audit -> test -> build）
npm run check
```

> 建议使用 `npm ci` 复现锁文件依赖，确保 Vite（>= 6.4.4）与 Vitest（>= 5.0.5）工具链版本一致。

### CI/CD 与安全扫描

仓库已接入 GitHub Actions 自动化门禁（`.github/workflows/`）：

- **Frontend CI（`frontend-ci.yml`）**：在 PR 与推送 `main` 时执行 `npm ci` → `lint` → `typecheck` → `test:ci`（输出 JUnit XML）→ `build` 并归档产物。
- **Release Build（`release.yml`）**：在 `v*` 标签或手动触发时注入 `VITE_MAIN_SITE_ORIGIN` 并运行完整 `npm run check` 生成发布产物 `dist/`。
- **Security（`security.yml`）**：执行 CodeQL JavaScript/TypeScript `security-extended` 静态安全扫描（高危 Fail-Closed 阻断）与 Trivy 全依赖（含开发依赖）漏洞扫描（`HIGH` / `CRITICAL` 阻断），并配合 Dependabot 每周自动检测依赖更新。

### 生产部署要点

构建产物位于 `dist/`，使用 Nginx 或反向代理部署时需注意：

1. **HTML5 History 回退**：主站将未知前端路由回退到 `index.html`（覆盖 `/auth/external/*`、`/billing/result`、`/skills/*` 等所有子路径）。
2. **后端与实时代理**：将 `/api/v1` 转发至 Verse Gateway，将 `/ws` 配置为 WebSocket 升级代理。
3. **SSE 流式无缓冲**：Playground 对话与对比工作台依赖 SSE，请对流式接口关闭反向代理缓冲（例如 Nginx `proxy_buffering off`）。
4. **独立自助补账站点（可选）**：如部署独立补账子域名，需将 `^/[A-Za-z][A-Za-z0-9]{7}/?$` 回退至 `reconciliation.html` 并代理 `/api/v1`，同时在构建阶段注入 `VITE_MAIN_SITE_ORIGIN`。

## 技术栈

Vue 3.5 · TypeScript 5.6 · Vite 6 · Ant Design Vue 4 · Pinia 2.3 · Vue Router 4.5 · Axios · ECharts 6 / vue-echarts · STOMP / SockJS · SSE (Fetch) · Marked / DOMPurify / Highlight.js · Decimal.js · QRCode · Web Worker · SCSS · ESLint 10 · Vitest 5

## 目录结构

```text
├── index.html                  # 主控制台入口（含首屏防主题闪烁内联脚本）
├── reconciliation.html         # 独立自助补账 MPA 入口
├── src/
│   ├── api/                    # Axios 实例与 20+ 领域 API 模块（含租户恢复与切号取消）
│   ├── assets/styles/          # theme.scss、自动注入的 variables.scss 与全局样式
│   ├── components/             # 通用组件、认证组件、成本预算组件、支付图标、UpgradePlanModal 与 PlanFeatureBadge
│   ├── composables/            # WebSocket 通知、Skill 发布/版本/评论、活动热力图等组合逻辑
│   ├── constants/              # 24 个具名 LLM 供应商目录与 SVG Logo 映射
│   ├── hooks/                  # 权限、外部认证流、Playground 工作台、图表主题与注销流程
│   ├── layouts/                # 响应式 AppLayout、侧边栏、租户切换器、外观切换与通知弹窗
│   ├── reconciliation/         # 独立自助补账应用入口与核销页面
│   ├── router/                 # 路由表与登录/账号级/租户级/Playground 守卫
│   ├── stores/                 # 8 个 Pinia Store（user / tenant / tenantPlan / permission / playground / skillFavorite / theme / settings）
│   ├── types/                  # 22 份完整业务领域 TypeScript 类型定义
│   ├── utils/                  # 认证、高精度金额、峰谷时段、Skill Diff/收藏、套餐文案与导出工具
│   ├── views/                  # 16 个功能视图目录（工作台/租户/模型/密钥/用量/审计/Playground/SkillHub/支付/通知/个人中心/认证）
│   └── workers/                # skillDiff.worker.ts（Web Worker 异步文件 Diff）
└── tests/                      # 55 个 Vitest 单元测试文件（工作台/套餐门禁/支付/成本预算/补账/SkillHub/认证/主题等）
```

## 项目约定

- **编码与类型**：统一采用 Vue Composition API 与 `<script setup lang="ts">`；TypeScript 启用严格模式，ESLint 禁止 `any` 与未净化 `v-html`，告警容忍度为 `0`。
- **请求与状态恢复**：常规请求通过 `src/api/request.ts` 自动注入 Bearer Token、解包 `Result<T>` 并集中提示错误；支持租户上下文异常（`B000338`）自动恢复、登录态过期后保留 SkillHub/支付结果页回跳地址，以及切换账号时自动中止在途请求。Playground 流式响应通过原生 `fetch` 解析 SSE。
- **套餐与权限响应**：页面权限通过 `usePermission` 判定，套餐功能门禁通过 `PlanFeatureBadge` 与 `tenantPlanStore.planRevision` 实现升级后即时无刷新解锁。
- **样式与主题**：SCSS 自动注入设计变量，所有色值统一收敛至 `theme.scss` CSS 变量并同步驱动 Ant Design Vue 与 ECharts 主题。

## 项目状态

Verse Console 处于积极开发阶段，已形成覆盖网关治理、多级成本风控、独立补账、SkillHub 技能库、Playground 与商业化套餐支付的完整前端闭环，并接入了 ESLint、TypeScript 严格检查、55 个 Vitest 单元测试文件以及 CI / CodeQL / Trivy 安全门禁。仓库目前尚未内置容器部署文件（Dockerfile / Nginx 模板）与端到端测试，生产上线前建议补充错误监控与浏览器兼容性回归验证。

## 相关项目

- [Verse Gateway](https://github.com/Yonagi04/Verse) — Spring Boot 模块化单体 LLM 网关与后端服务

## 开源许可证

本项目基于 [Apache License 2.0](LICENSE) 开源，版权归属 `Yonagi04`。
