# Live2DSidekick Chrome 插件设计文档

## 概述

Live2DSidekick 是一个 Chrome 浏览器扩展，作为本地 Hermes Agent 的聊天界面。采用左右分栏布局，左侧为 Live2D 角色栏，右侧为聊天区域。插件极简设计，只做 UI 渲染和 API 转发，所有智能能力由 Hermes Agent 提供。

## 核心原则

- **插件极简**：纯 UI + API 转发，零后端依赖
- **Hermes 优先**：Hermes Agent 能做的事，插件一律不做
- **完全离线**：TTS 使用浏览器内置 Web Speech API，无需网络连接
- **可配置**：TTS、情绪分析、Live2D 形象均可自定义

## 架构设计

### 系统架构

```
┌─────────────────┐     ┌──────────────────────┐     ┌──────────────────┐
│   Side Panel    │────▶│  Background Worker   │────▶│  Hermes Agent    │
│   (UI 渲染)     │◀────│  (纯 API 转发)       │◀────│  API Server      │
│                 │     │                      │     │  :8642           │
│ - Live2D 角色栏 │     │ - SSE 透传           │     │                  │
│ - 聊天消息区    │     │ - CORS 绕过          │     │ - AI 对话        │
│ - 输入框        │     │ - 无会话管理         │     │ - 工具调用       │
│ - TTS 播放      │     │                      │     │ - 会话管理       │
└─────────────────┘     └──────────────────────┘     └──────────────────┘
```

### 数据流

1. 用户输入消息 → Panel 构建请求体
2. Panel 发送到 Background → Background 转发到 Hermes API
3. Hermes 处理（可能调用工具）→ SSE 流式返回
4. Background 透传 SSE → Panel 逐字显示
5. 回复完成 → 本地情绪分析（如开启）→ Live2D 表情切换 + TTS 播放（如开启）

## 文件结构

```
Live2DSidekick/
├── manifest.json              # Manifest V3 配置
├── panel/
│   ├── panel.html             # Side Panel 主页面
│   ├── panel.js               # UI 逻辑 + 事件绑定 + 情绪分析
│   └── panel.css              # 蓝色海洋主题样式
├── background/
│   └── service.js             # Background worker（纯 API 转发）
├── options/
│   ├── options.html           # 设置页面
│   ├── options.js             # 配置管理逻辑
│   └── options.css            # 设置页样式
├── lib/
│   ├── live2d.js              # Live2D 初始化 + 表情控制
│   └── tts.js                 # Web Speech API 封装
└── assets/
    └── live2d/                # Live2D 模型资源（内置 5 种）
```

## 模块设计

### 1. Background Service Worker (service.js)

**职责**：纯 API 转发，无任何业务逻辑

**功能**：
- 接收来自 panel 的聊天请求
- 转发到 Hermes Agent API (`POST /v1/chat/completions`)
- SSE 流式响应透传回 panel
- 处理连接错误和超时

**不做的**：
- 不维护会话状态
- 不存储消息历史
- 不处理业务逻辑

### 2. Panel (panel.html / panel.js / panel.css)

**布局**：左右分栏
- 左侧：Live2D 角色栏（100px 宽，深色背景）
- 右侧：聊天区域（剩余宽度，浅色背景）

**功能**：
- 渲染聊天消息（用户/助手）
- SSE 流式逐字显示
- 输入框 + 发送按钮
- Live2D 表情切换（如情绪分析开启）
- TTS 播放（如 TTS 开启）

**情绪分析**（默认关闭）：
- 本地关键词匹配（约 10 行代码）
- 支持 6 种情绪：开心、难过、生气、害羞、惊讶、困倦
- 表情映射可自定义

### 3. Options (options.html / options.js / options.css)

**配置项**：

| 分类 | 配置项 | 默认值 | 说明 |
|------|--------|--------|------|
| 连接 | API 地址 | `http://127.0.0.1:8642/v1` | Hermes Agent API 地址 |
| 连接 | API Key | 空 | 与 `API_SERVER_KEY` 一致 |
| TTS | 启用开关 | 关闭 | 是否启用语音播报 |
| TTS | 语言 | 自动检测 | 浏览器可用语言 |
| TTS | 音色 | 默认 | 浏览器可用语音列表 |
| TTS | 音量 | 80% | 0-100% |
| TTS | 音调 | 120% | 0-200%（偏高，少女音） |
| TTS | 语速 | 100% | 10-300% |
| TTS | 角色预设 | 自定义 | 活泼少女/温柔姐姐/正太少年/沉稳大叔 |
| 情绪 | 启用开关 | 关闭 | 是否启用情绪分析 |
| 情绪 | 分析模式 | 关键词匹配 | 关键词匹配 / AI 分析 |
| 情绪 | 表情映射 | 默认 | 情绪→Live2D 表情文件名 |
| Live2D | 模型来源 | 内置 | 内置 / 自定义 URL / 本地文件 |
| Live2D | 模型 | shizuku | shizuku/koharu/haruto/hijiki/wanko |
| Live2D | 宽度 | 100px | 角色栏宽度 |
| Live2D | 高度 | 120px | 角色区域高度 |
| Live2D | 表情映射 | 默认 | 适配不同模型的表情文件名 |

### 4. Live2D 模块 (live2d.js)

**功能**：
- 初始化 Live2D 模型（Cubism 2.x / 4.x）
- 表情切换（根据情绪分析结果）
- 支持内置 5 种模型 + 自定义 URL

**内置模型**：
- shizuku（活泼少女）
- koharu（俏皮女孩）
- haruto（阳光男孩）
- hijiki（萌系黑猫）
- wanko（可爱柴犬）

### 5. TTS 模块 (tts.js)

**功能**：
- 封装浏览器 `SpeechSynthesis` API
- 支持语言/音色/音量/音调/语速配置
- 角色预设一键应用
- 完全离线可用

## 视觉设计

### 主题：蓝色海洋

| 元素 | 颜色 |
|------|------|
| 侧栏背景 | `linear-gradient(180deg, #0c1445, #1a2a6c)` |
| 侧栏文字 | `#9ecbff` |
| 头部渐变 | `linear-gradient(135deg, #667eea, #764ba2)` |
| 用户消息 | `linear-gradient(135deg, #667eea, #764ba2)` |
| AI 消息背景 | `#eef2ff` |
| 聊天背景 | `#f5f8ff` |
| 输入框背景 | `#f0f4ff` |
| 发送按钮 | `linear-gradient(135deg, #667eea, #764ba2)` |

## 技术约束

- **Manifest V3**：Chrome 扩展最新规范
- **Chrome 114+**：Side Panel API 最低版本
- **零外部依赖**：纯原生 HTML/CSS/JS
- **CORS**：Background worker 绕过 CORS 限制
- **存储**：`chrome.storage.local` 持久化配置和会话 ID

## 已知限制

1. 自定义 URL 模型需要 CORS 允许或本地托管
2. Live2D Cubism 4.x 模型需要额外的 runtime 库
3. Web Speech API 音色因浏览器/操作系统差异较大
4. 本地情绪分析不如 LLM 分析准确（但默认关闭，影响小）
