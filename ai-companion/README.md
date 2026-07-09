# 🌸 AI 陪伴系统 (AI Companion)

基于 gstack 工作流理念构建的本地 AI 陪伴系统。支持多模型接入、自定义人格、微信/QQ 消息集成。

## 功能特性

| 模块 | 功能 |
|------|------|
| 🧠 **模型管理** | 支持所有 OpenAI 兼容 API（OpenAI / DeepSeek / 通义千问 / 智谱等），可视化配置、测试连接 |
| 🤖 **AI Agent** | 8 种预设人格模板（知心姐姐、毒舌损友、学霸导师…），完全自定义 System Prompt，可配知识库 |
| 💬 **聊天对话** | 多会话管理、上下文记忆、对话历史持久化，Web 端聊天界面 |
| 🔌 **外部集成** | 企业微信 Webhook 发送消息、QQ 官方 Bot / 第三方桥接（go-cqhttp） |
| 📊 **仪表盘** | 系统状态总览、今日交互统计 |

## 快速启动

```bash
# 1. 安装依赖
bun run install:all

# 2. 启动后端 (端口 3000)
bun run dev

# 3. 另一个终端启动前端开发服务器 (端口 5173)
bun run dev:client

# 4. 打开浏览器访问
#    - 管理后台: http://localhost:5173
#    - 后端 API:  http://localhost:3000/api
```

## 生产部署

```bash
bun run build:client  # 构建前端
bun start             # 单端口启动 (前端 + 后端一体)
# 访问 http://localhost:3000
```

## 使用流程

### 1. 配置 AI 模型
进入「模型管理」→ 添加模型，填入你的 API 信息：
```
名称: DeepSeek V3
API 地址: https://api.deepseek.com/v1
API Key: sk-xxxxxxxx
模型名: deepseek-chat
```

### 2. 创建 AI Agent
进入「AI Agent」→ 可以使用预设人格模板快速创建，也可以自定义：
- **人格设定**: 描述 AI 的性格和说话风格
- **System Prompt**: 高级自定义（可选，覆盖人格设定）
- **知识库**: 附加背景知识供 AI 参考

### 3. 开始聊天
进入「聊天对话」→ 选择 Agent → 开始对话。系统自动保存历史和上下文。

### 4. 接入微信/QQ

#### 企业微信
1. 企业微信群 → 添加群机器人 → 复制 Webhook URL
2. 在「外部集成」中填入 Webhook URL
3. 系统会通过 Webhook 发送消息到企业微信群

#### QQ
1. 在 [QQ 开放平台](https://bot.q.qq.com) 创建机器人
2. 获取 App ID 和 Client Secret 填入配置
3. 或使用 go-cqhttp 等第三方桥接

## API 接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET/POST/PUT/DELETE | `/api/models/*` | 模型管理 |
| GET/POST/PUT/DELETE | `/api/agents/*` | Agent 管理 |
| GET/POST | `/api/chat/*` | 对话发送与管理 |
| GET/POST/PUT/DELETE | `/api/integrations/*` | 集成配置 |
| POST | `/api/integrate/send` | 向集成平台发送消息 |
| POST | `/api/webhook/wechat` | 微信回调 |
| POST | `/api/webhook/qq` | QQ 回调 |
| GET/PUT | `/api/config/*` | 系统配置 |

## 技术栈

- **运行时**: Bun
- **后端框架**: Hono
- **数据库**: SQLite (Bun 内置)
- **前端**: React 18 + Vite + Tailwind CSS
- **AI**: OpenAI 兼容 API

## 项目结构

```
ai-companion/
├── server/
│   ├── index.ts          # 主服务入口
│   ├── db.ts             # 数据库初始化
│   ├── routes/           # API 路由
│   │   ├── models.ts     # 模型管理
│   │   ├── agents.ts     # Agent 管理
│   │   ├── chat.ts       # 对话核心
│   │   ├── integrations.ts # 集成管理
│   │   └── config.ts     # 系统配置
│   └── integrations/     # 集成模块
│       ├── wechat.ts     # 微信消息
│       └── qq.ts         # QQ 消息
├── client/
│   ├── App.tsx           # 主应用
│   ├── pages/            # 页面组件
│   └── ...
└── data/                 # 数据目录 (自动创建)
    └── companion.db      # SQLite 数据库
```
