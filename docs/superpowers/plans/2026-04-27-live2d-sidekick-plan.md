# Live2DSidekick Chrome 插件实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 创建 Chrome 浏览器扩展，作为本地 Hermes Agent 的聊天界面，支持 Live2D 角色、TTS 语音、情绪分析

**架构:** Manifest V3 + 纯 HTML/CSS/JS，Background worker 纯 API 转发，Panel 左右分栏布局

**Tech Stack:** Chrome Extension Manifest V3, Web Speech API, Live2D Widget, vanilla JS

---

## 文件结构

| 文件 | 职责 |
|------|------|
| `manifest.json` | 扩展配置、权限声明 |
| `panel/panel.html` | Side Panel 主页面结构 |
| `panel/panel.js` | UI 逻辑、事件绑定、消息渲染、情绪分析 |
| `panel/panel.css` | 蓝色海洋主题样式 |
| `background/service.js` | Background worker，纯 API 转发 |
| `options/options.html` | 设置页面结构 |
| `options/options.js` | 配置管理逻辑 |
| `options/options.css` | 设置页样式 |
| `lib/live2d.js` | Live2D 初始化 + 表情控制 |
| `lib/tts.js` | Web Speech API 封装 |

---

### Task 1: Manifest 配置

**Files:**
- Create: `manifest.json`

- [ ] **Step 1: 创建 manifest.json**

```json
{
  "manifest_version": 3,
  "name": "Live2DSidekick",
  "description": "Hermes Agent 聊天界面，带 Live2D 角色陪伴",
  "version": "1.0.0",
  "icons": {
    "16": "assets/icon-16.png",
    "48": "assets/icon-48.png",
    "128": "assets/icon-128.png"
  },
  "permissions": [
    "storage",
    "sidePanel"
  ],
  "host_permissions": [
    "http://127.0.0.1:*/*",
    "http://localhost:*/*"
  ],
  "background": {
    "service_worker": "background/service.js"
  },
  "action": {
    "default_title": "打开 Live2DSidekick"
  },
  "options_page": "options/options.html",
  "side_panel": {
    "default_path": "panel/panel.html"
  }
}
```

- [ ] **Step 2: 创建占位图标**

创建 `assets/` 目录和三个尺寸的 PNG 图标（16x16, 48x48, 128x128），可以使用简单的蓝色圆形 + 白色字母 "L" 作为临时图标。

- [ ] **Step 3: 验证 manifest**

在 Chrome 中加载扩展（chrome://extensions → 开发者模式 → 加载已解压的扩展），确认无错误。

- [ ] **Step 4: Commit**

```bash
git add manifest.json assets/
git commit -m "feat: add manifest.json for Chrome extension"
```

---

### Task 2: Background Service Worker

**Files:**
- Create: `background/service.js`

- [ ] **Step 1: 创建 background/service.js**

```javascript
// Background Service Worker - 纯 API 转发，无业务逻辑

const DEFAULT_API_BASE = 'http://127.0.0.1:8642/v1';

// 从 storage 获取 API 配置
async function getApiConfig() {
  const result = await chrome.storage.local.get(['apiBase', 'apiKey']);
  return {
    apiBase: result.apiBase || DEFAULT_API_BASE,
    apiKey: result.apiKey || '',
  };
}

// 处理聊天请求
async function handleChat(request, sendResponse) {
  const { apiBase, apiKey } = await getApiConfig();
  
  const { messages, stream = true, conversation_id } = request;
  
  const url = `${apiBase}/chat/completions`;
  
  const headers = {
    'Content-Type': 'application/json',
  };
  
  if (apiKey) {
    headers['Authorization'] = `Bearer ${apiKey}`;
  }
  
  const body = {
    messages,
    stream,
  };
  
  if (conversation_id) {
    body.conversation_id = conversation_id;
  }
  
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      sendResponse({
        error: true,
        status: response.status,
        message: errorText,
      });
      return;
    }
    
    // 流式响应：使用 ReadableStream 透传
    if (stream && response.body) {
      sendResponse({
        stream: true,
        reader: response.body,
      });
    } else {
      const data = await response.json();
      sendResponse(data);
    }
  } catch (error) {
    sendResponse({
      error: true,
      message: error.message || '连接失败',
    });
  }
}

// 监听来自 panel 的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'chat') {
    handleChat(request, sendResponse);
    return true; // 保持消息通道开放（异步响应）
  }
  
  if (request.type === 'health') {
    getApiConfig().then(({ apiBase }) => {
      fetch(`${apiBase}/health`)
        .then(res => res.json())
        .then(data => sendResponse({ ok: true, data }))
        .catch(err => sendResponse({ ok: false, error: err.message }));
    });
    return true;
  }
});
```

- [ ] **Step 2: Commit**

```bash
git add background/service.js
git commit -m "feat: add background service worker for API forwarding"
```

---

### Task 3: TTS 模块

**Files:**
- Create: `lib/tts.js`

- [ ] **Step 1: 创建 lib/tts.js**

```javascript
// TTS 模块 - 封装浏览器 Web Speech API

class TTS {
  constructor() {
    this.synth = window.speechSynthesis;
    this.enabled = false;
    this.voice = null;
    this.lang = 'zh-CN';
    this.volume = 0.8;
    this.pitch = 1.2;
    this.rate = 1.0;
    this.currentUtterance = null;
  }

  // 初始化配置
  async init(config = {}) {
    this.enabled = config.enabled || false;
    this.lang = config.lang || 'zh-CN';
    this.volume = config.volume ?? 0.8;
    this.pitch = config.pitch ?? 1.2;
    this.rate = config.rate ?? 1.0;

    // 等待语音列表加载
    await this._loadVoices();
    
    // 设置音色
    if (config.voiceName) {
      this.setVoice(config.voiceName);
    }
  }

  // 加载可用语音列表
  _loadVoices() {
    return new Promise((resolve) => {
      if (this.synth.getVoices().length > 0) {
        resolve();
        return;
      }
      
      this.synth.onvoiceschanged = () => {
        resolve();
      };
      
      // 超时保护
      setTimeout(resolve, 2000);
    });
  }

  // 获取可用语音列表
  getVoices() {
    const voices = this.synth.getVoices();
    return voices.filter(v => v.lang.startsWith(this.lang.split('-')[0]));
  }

  // 设置音色
  setVoice(voiceName) {
    const voices = this.synth.getVoices();
    this.voice = voices.find(v => v.name === voiceName) || null;
  }

  // 播放文本
  speak(text) {
    if (!this.enabled || !text) return;
    
    // 停止当前播放
    this.stop();
    
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = this.lang;
    utterance.volume = this.volume;
    utterance.pitch = this.pitch;
    utterance.rate = this.rate;
    
    if (this.voice) {
      utterance.voice = this.voice;
    }
    
    this.currentUtterance = utterance;
    this.synth.speak(utterance);
  }

  // 停止播放
  stop() {
    if (this.synth.speaking) {
      this.synth.cancel();
    }
    this.currentUtterance = null;
  }

  // 试听
  test() {
    this.speak('你好，我是你的 AI 助手');
  }

  // 应用角色预设
  applyPreset(preset) {
    const presets = {
      '活泼少女': { pitch: 1.4, rate: 1.1, volume: 0.9 },
      '温柔姐姐': { pitch: 1.0, rate: 0.9, volume: 0.8 },
      '正太少年': { pitch: 1.3, rate: 1.2, volume: 0.9 },
      '沉稳大叔': { pitch: 0.8, rate: 0.8, volume: 0.7 },
    };
    
    const p = presets[preset];
    if (p) {
      this.pitch = p.pitch;
      this.rate = p.rate;
      this.volume = p.volume;
    }
  }
}

// 导出单例
window.TTS = new TTS();
```

- [ ] **Step 2: Commit**

```bash
git add lib/tts.js
git commit -m "feat: add TTS module with Web Speech API"
```

---

### Task 4: Live2D 模块

**Files:**
- Create: `lib/live2d.js`

- [ ] **Step 1: 创建 lib/live2d.js**

```javascript
// Live2D 模块 - 初始化 + 表情控制

class Live2DController {
  constructor() {
    this.initialized = false;
    this.model = null;
    this.currentExpression = 'neutral';
    
    // 默认表情映射
    this.expressionMap = {
      happy: 'exp_01.json',
      sad: 'exp_04.json',
      angry: 'exp_03.json',
      shy: 'exp_02.json',
      surprised: 'exp_05.json',
      sleepy: 'exp_06.json',
      neutral: null,
    };
  }

  // 初始化 Live2D
  async init(config = {}) {
    const {
      model = 'shizuku',
      customUrl = null,
      width = 100,
      height = 120,
      expressionMap = null,
    } = config;

    if (expressionMap) {
      this.expressionMap = { ...this.expressionMap, ...expressionMap };
    }

    // 加载 Live2D 库
    await this._loadLibrary();

    // 获取模型 URL
    let modelUrl = customUrl;
    if (!modelUrl) {
      const models = {
        shizuku: 'https://unpkg.com/live2d-widget-model-shizuku@1.0.5/assets/shizuku.model.json',
        koharu: 'https://cdn.jsdelivr.net/npm/live2d-widget-model-koharu@1.0.5/assets/koharu.model.json',
        haruto: 'https://cdn.jsdelivr.net/npm/live2d-widget-model-haruto@1.0.5/assets/haruto.model.json',
        hijiki: 'https://cdn.jsdelivr.net/npm/live2d-widget-model-hijiki@1.0.5/assets/hijiki.model.json',
        wanko: 'https://cdn.jsdelivr.net/npm/live2d-widget-model-wanko@1.0.5/assets/wanko.model.json',
      };
      modelUrl = models[model] || models.shizuku;
    }

    // 初始化
    L2Dwidget.init({
      model: { jsonPath: modelUrl },
      display: {
        position: 'right',
        width,
        height,
        hOffset: 0,
        vOffset: 0,
      },
      mobile: { show: false },
      dialog: { disable: true },
      react: { opacity: 1 },
    });

    this.initialized = true;
  }

  // 加载 Live2D 库
  _loadLibrary() {
    return new Promise((resolve, reject) => {
      if (window.L2Dwidget) {
        resolve();
        return;
      }

      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/live2d-widget@3.1.4/lib/L2Dwidget.min.js';
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }

  // 切换表情
  setEmotion(emotion) {
    if (!this.initialized) return;

    const expression = this.expressionMap[emotion];
    if (!expression) return;

    try {
      const model = L2Dwidget.getModel();
      if (model && model.expression) {
        model.expression().crossFadeTo(expression, 0.4);
        this.currentExpression = emotion;
      }
    } catch (e) {
      console.warn('Live2D 表情切换失败:', e);
    }
  }

  // 更新表情映射
  updateExpressionMap(newMap) {
    this.expressionMap = { ...this.expressionMap, ...newMap };
  }
}

// 导出单例
window.Live2DController = new Live2DController();
```

- [ ] **Step 2: Commit**

```bash
git add lib/live2d.js
git commit -m "feat: add Live2D controller module"
```

---

### Task 5: Panel HTML 结构

**Files:**
- Create: `panel/panel.html`

- [ ] **Step 1: 创建 panel/panel.html**

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Live2DSidekick</title>
  <link rel="stylesheet" href="panel.css">
</head>
<body>
  <div class="sidekick-panel">
    <!-- 左侧 Live2D 角色栏 -->
    <aside class="character-sidebar">
      <div id="live2d-container"></div>
      <div class="emotion-badge" id="emotion-badge">
        <span class="emotion-dot"></span>
        <span class="emotion-text">中性</span>
      </div>
      <div class="character-controls">
        <button id="tts-toggle" class="control-btn" title="TTS 开关">🔊</button>
        <button id="emotion-toggle" class="control-btn" title="情绪分析开关">😊</button>
      </div>
    </aside>

    <!-- 右侧聊天区域 -->
    <main class="chat-area">
      <!-- 头部 -->
      <header class="chat-header">
        <div class="header-info">
          <h1>Hermes Agent</h1>
          <span id="connection-status" class="status-dot"></span>
          <span id="status-text">连接中...</span>
        </div>
        <button id="settings-btn" class="header-btn" title="设置">⚙️</button>
      </header>

      <!-- 消息列表 -->
      <div id="messages" class="messages-container">
        <div class="message system">
          👋 和 Hermes 打个招呼吧~
        </div>
      </div>

      <!-- 输入区 -->
      <div class="input-area">
        <textarea
          id="message-input"
          placeholder="说点什么..."
          rows="1"
          maxlength="2000"
        ></textarea>
        <button id="send-btn" class="send-btn" title="发送">➤</button>
      </div>
    </main>
  </div>

  <!-- 脚本加载 -->
  <script src="../lib/tts.js"></script>
  <script src="../lib/live2d.js"></script>
  <script src="panel.js"></script>
</body>
</html>
```

- [ ] **Step 2: Commit**

```bash
git add panel/panel.html
git commit -m "feat: add panel HTML structure"
```

---

### Task 6: Panel CSS 样式

**Files:**
- Create: `panel/panel.css`

- [ ] **Step 1: 创建 panel/panel.css**

```css
/* 蓝色海洋主题 */
:root {
  --sidebar-bg: linear-gradient(180deg, #0c1445 0%, #1a2a6c 50%, #0c1445 100%);
  --sidebar-text: #9ecbff;
  --header-gradient: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  --user-msg-bg: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  --ai-msg-bg: #eef2ff;
  --chat-bg: #f5f8ff;
  --input-bg: #f0f4ff;
  --input-border: #d8e0f0;
  --send-btn-bg: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  --text-primary: #1a1a2e;
  --text-secondary: #666;
  --text-muted: #999;
}

* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif;
  font-size: 14px;
  color: var(--text-primary);
  background: var(--chat-bg);
  height: 100vh;
  overflow: hidden;
}

.sidekick-panel {
  display: flex;
  height: 100vh;
  width: 100%;
}

/* 左侧角色栏 */
.character-sidebar {
  width: 100px;
  background: var(--sidebar-bg);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 12px 8px;
  flex-shrink: 0;
}

#live2d-container {
  width: 80px;
  height: 100px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.emotion-badge {
  background: rgba(102, 126, 234, 0.2);
  border: 1px solid rgba(102, 126, 234, 0.3);
  border-radius: 12px;
  padding: 4px 8px;
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: var(--sidebar-text);
}

.emotion-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--sidebar-text);
}

.character-controls {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}

.control-btn {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.1);
  border: none;
  color: var(--sidebar-text);
  cursor: pointer;
  font-size: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.2s;
}

.control-btn:hover {
  background: rgba(255, 255, 255, 0.2);
}

.control-btn.active {
  background: rgba(102, 126, 234, 0.4);
}

/* 右侧聊天区 */
.chat-area {
  flex: 1;
  display: flex;
  flex-direction: column;
  background: #fff;
  min-width: 0;
}

/* 头部 */
.chat-header {
  background: var(--header-gradient);
  padding: 12px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: #fff;
  flex-shrink: 0;
}

.header-info h1 {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 2px;
}

.header-info {
  display: flex;
  align-items: center;
  gap: 8px;
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #4ade80;
}

.status-dot.disconnected {
  background: #f87171;
}

.status-dot.connecting {
  background: #fbbf24;
}

#status-text {
  font-size: 11px;
  opacity: 0.8;
}

.header-btn {
  background: rgba(255, 255, 255, 0.2);
  border: none;
  color: #fff;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  cursor: pointer;
  font-size: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* 消息区 */
.messages-container {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  scroll-behavior: smooth;
}

.messages-container::-webkit-scrollbar {
  width: 6px;
}

.messages-container::-webkit-scrollbar-thumb {
  background: #d0d8e8;
  border-radius: 3px;
}

.message {
  max-width: 80%;
  padding: 10px 14px;
  border-radius: 16px;
  line-height: 1.5;
  word-break: break-word;
  animation: messageIn 0.3s ease;
}

@keyframes messageIn {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.message.user {
  align-self: flex-end;
  background: var(--user-msg-bg);
  color: #fff;
  border-bottom-right-radius: 4px;
}

.message.ai {
  align-self: flex-start;
  background: var(--ai-msg-bg);
  color: var(--text-primary);
  border-bottom-left-radius: 4px;
}

.message.system {
  align-self: center;
  background: transparent;
  color: var(--text-muted);
  font-size: 12px;
  text-align: center;
}

.typing-indicator {
  align-self: flex-start;
  display: flex;
  gap: 4px;
  padding: 10px 14px;
  background: var(--ai-msg-bg);
  border-radius: 16px;
  border-bottom-left-radius: 4px;
}

.typing-indicator span {
  width: 6px;
  height: 6px;
  background: #667eea;
  border-radius: 50%;
  animation: bounce 1.2s infinite;
}

.typing-indicator span:nth-child(2) {
  animation-delay: 0.2s;
}

.typing-indicator span:nth-child(3) {
  animation-delay: 0.4s;
}

@keyframes bounce {
  0%, 80%, 100% {
    transform: translateY(0);
  }
  40% {
    transform: translateY(-6px);
  }
}

/* 输入区 */
.input-area {
  padding: 12px 16px;
  border-top: 1px solid var(--input-border);
  display: flex;
  gap: 8px;
  background: #fff;
  flex-shrink: 0;
}

#message-input {
  flex: 1;
  padding: 10px 14px;
  border: 1px solid var(--input-border);
  border-radius: 20px;
  font-size: 14px;
  outline: none;
  resize: none;
  max-height: 80px;
  font-family: inherit;
  background: var(--input-bg);
  transition: border-color 0.2s;
}

#message-input:focus {
  border-color: #667eea;
}

.send-btn {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: var(--send-btn-bg);
  border: none;
  color: #fff;
  cursor: pointer;
  font-size: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.2s, opacity 0.2s;
  flex-shrink: 0;
}

.send-btn:hover {
  transform: scale(1.05);
}

.send-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  transform: none;
}
```

- [ ] **Step 2: Commit**

```bash
git add panel/panel.css
git commit -m "feat: add panel CSS with blue ocean theme"
```

---

### Task 7: Panel JS 逻辑

**Files:**
- Create: `panel/panel.js`

- [ ] **Step 1: 创建 panel/panel.js**

```javascript
// Panel 主逻辑 - UI 渲染 + 事件绑定 + 情绪分析

class SidekickPanel {
  constructor() {
    this.conversationId = null;
    this.isStreaming = false;
    this.messages = [];
    this.ttsEnabled = false;
    this.emotionEnabled = false;
    
    // DOM 元素
    this.messagesEl = document.getElementById('messages');
    this.inputEl = document.getElementById('message-input');
    this.sendBtn = document.getElementById('send-btn');
    this.statusDot = document.getElementById('connection-status');
    this.statusText = document.getElementById('status-text');
    this.emotionBadge = document.getElementById('emotion-badge');
    this.emotionText = document.getElementById('emotion-text');
    this.ttsToggle = document.getElementById('tts-toggle');
    this.emotionToggle = document.getElementById('emotion-toggle');
    this.settingsBtn = document.getElementById('settings-btn');
    
    // 情绪映射
    this.emotionMap = {
      happy: { label: '开心', emoji: '😊' },
      sad: { label: '难过', emoji: '😢' },
      angry: { label: '生气', emoji: '😠' },
      shy: { label: '害羞', emoji: '😳' },
      surprised: { label: '惊讶', emoji: '😲' },
      sleepy: { label: '困倦', emoji: '😴' },
      neutral: { label: '中性', emoji: '😐' },
    };
  }

  // 初始化
  async init() {
    // 加载配置
    const config = await this.loadConfig();
    this.ttsEnabled = config.ttsEnabled || false;
    this.emotionEnabled = config.emotionEnabled || false;
    this.conversationId = config.conversationId || null;
    
    // 初始化 TTS
    if (window.TTS) {
      await window.TTS.init({
        enabled: this.ttsEnabled,
        ...config.tts,
      });
    }
    
    // 初始化 Live2D
    if (window.Live2DController) {
      await window.Live2DController.init(config.live2d || {});
    }
    
    // 更新 UI 状态
    this.updateToggleButtons();
    this.checkConnection();
    
    // 绑定事件
    this.bindEvents();
    
    // 聚焦输入框
    this.inputEl.focus();
  }

  // 加载配置
  async loadConfig() {
    return new Promise((resolve) => {
      chrome.storage.local.get([
        'ttsEnabled', 'ttsConfig',
        'emotionEnabled', 'emotionMap',
        'live2dConfig', 'conversationId',
      ], (result) => {
        resolve({
          ttsEnabled: result.ttsEnabled,
          tts: result.ttsConfig || {},
          emotionEnabled: result.emotionEnabled,
          live2d: result.live2dConfig || {},
          conversationId: result.conversationId,
        });
      });
    });
  }

  // 绑定事件
  bindEvents() {
    // 发送按钮
    this.sendBtn.addEventListener('click', () => this.sendMessage());
    
    // 输入框回车
    this.inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.sendMessage();
      }
    });
    
    // 输入框自动调整高度
    this.inputEl.addEventListener('input', () => {
      this.inputEl.style.height = 'auto';
      this.inputEl.style.height = Math.min(this.inputEl.scrollHeight, 80) + 'px';
    });
    
    // TTS 开关
    this.ttsToggle.addEventListener('click', () => {
      this.ttsEnabled = !this.ttsEnabled;
      this.updateToggleButtons();
      chrome.storage.local.set({ ttsEnabled: this.ttsEnabled });
      if (window.TTS) {
        window.TTS.enabled = this.ttsEnabled;
      }
    });
    
    // 情绪分析开关
    this.emotionToggle.addEventListener('click', () => {
      this.emotionEnabled = !this.emotionEnabled;
      this.updateToggleButtons();
      chrome.storage.local.set({ emotionEnabled: this.emotionEnabled });
    });
    
    // 设置按钮
    this.settingsBtn.addEventListener('click', () => {
      if (chrome.runtime.openOptionsPage) {
        chrome.runtime.openOptionsPage();
      }
    });
  }

  // 更新开关按钮状态
  updateToggleButtons() {
    this.ttsToggle.classList.toggle('active', this.ttsEnabled);
    this.emotionToggle.classList.toggle('active', this.emotionEnabled);
  }

  // 检查连接
  async checkConnection() {
    this.statusDot.className = 'status-dot connecting';
    this.statusText.textContent = '连接中...';
    
    chrome.runtime.sendMessage({ type: 'health' }, (response) => {
      if (response && response.ok) {
        this.statusDot.className = 'status-dot';
        this.statusText.textContent = '在线';
      } else {
        this.statusDot.className = 'status-dot disconnected';
        this.statusText.textContent = '离线';
      }
    });
  }

  // 发送消息
  async sendMessage() {
    const text = this.inputEl.value.trim();
    if (!text || this.isStreaming) return;
    
    // 清空输入框
    this.inputEl.value = '';
    this.inputEl.style.height = 'auto';
    
    // 添加用户消息
    this.addMessage(text, 'user');
    
    // 显示打字指示器
    const typingEl = this.showTyping();
    
    // 发送请求
    this.isStreaming = true;
    this.sendBtn.disabled = true;
    
    try {
      const response = await this.chatWithHermes(text);
      
      // 移除打字指示器
      typingEl.remove();
      
      if (response.error) {
        this.addMessage(`出错了：${response.message}`, 'system');
        return;
      }
      
      // 处理流式响应
      if (response.stream) {
        await this.handleStream(response.reader);
      } else {
        // 非流式响应
        const aiText = response.choices?.[0]?.message?.content || '';
        this.addMessage(aiText, 'ai');
        this.handleResponseComplete(aiText);
      }
    } catch (error) {
      typingEl.remove();
      this.addMessage('网络错误，请检查 Hermes Agent 是否运行', 'system');
    } finally {
      this.isStreaming = false;
      this.sendBtn.disabled = false;
    }
  }

  // 与 Hermes 对话
  chatWithHermes(userMessage) {
    const messages = [
      ...this.messages.map(m => ({ role: m.role, content: m.content })),
      { role: 'user', content: userMessage },
    ];
    
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({
        type: 'chat',
        messages,
        stream: true,
        conversation_id: this.conversationId,
      }, (response) => {
        resolve(response);
      });
    });
  }

  // 处理流式响应
  async handleStream(reader) {
    const decoder = new TextDecoder();
    let fullText = '';
    let buffer = '';
    
    // 创建 AI 消息元素
    const msgEl = document.createElement('div');
    msgEl.className = 'message ai';
    this.messagesEl.appendChild(msgEl);
    this.scrollToBottom();
    
    const readableStream = new ReadableStream({
      start(controller) {
        // reader 是 response.body，已经是 ReadableStream
        reader.pipeTo(new WritableStream({
          write(chunk) {
            controller.enqueue(chunk);
          },
          close() {
            controller.close();
          }
        })).catch(() => {});
      }
    });
    
    // 直接处理原始流
    const rawReader = reader.getReader();
    
    while (true) {
      const { done, value } = await rawReader.read();
      if (done) break;
      
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      
      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        
        const data = line.slice(6);
        if (data === '[DONE]') continue;
        
        try {
          const parsed = JSON.parse(data);
          const token = parsed.choices?.[0]?.delta?.content || '';
          if (token) {
            fullText += token;
            msgEl.textContent = fullText;
            this.scrollToBottom();
          }
        } catch (e) {
          // 忽略解析错误
        }
      }
    }
    
    // 保存消息
    this.messages.push({ role: 'user', content: this.messages[this.messages.length - 1]?.content || '' });
    this.messages.push({ role: 'assistant', content: fullText });
    
    // 保留最近 20 条消息
    if (this.messages.length > 20) {
      this.messages = this.messages.slice(-20);
    }
    
    // 处理回复完成
    this.handleResponseComplete(fullText);
  }

  // 处理回复完成
  handleResponseComplete(text) {
    // 情绪分析
    if (this.emotionEnabled) {
      const emotion = this.analyzeEmotion(text);
      this.setEmotion(emotion);
    }
    
    // TTS 播放
    if (this.ttsEnabled && window.TTS) {
      window.TTS.speak(text);
    }
  }

  // 本地情绪分析
  analyzeEmotion(text) {
    const emotions = {
      happy: ['开心', '高兴', '喜欢', '好棒', '哈哈', '耶', '太棒', '爱你', '可爱', '真好', '棒', '赞', '厉害', '优秀'],
      sad: ['难过', '伤心', '哭了', '呜呜', '寂寞', '孤独', '不开心'],
      angry: ['生气', '讨厌', '哼', '烦', '怒'],
      shy: ['害羞', '脸红', '才没', '不不不'],
      surprised: ['哇', '啊', '咦', '真的', '不会吧'],
      sleepy: ['困', '累了', '睡觉', '晚安'],
    };
    
    const textLower = text.toLowerCase();
    let bestEmotion = 'neutral';
    let bestScore = 0;
    
    for (const [emotion, keywords] of Object.entries(emotions)) {
      const score = keywords.filter(kw => textLower.includes(kw)).length;
      if (score > bestScore) {
        bestScore = score;
        bestEmotion = emotion;
      }
    }
    
    return bestEmotion;
  }

  // 设置情绪
  setEmotion(emotion) {
    const meta = this.emotionMap[emotion] || this.emotionMap.neutral;
    
    // 更新 UI
    this.emotionText.textContent = meta.label;
    
    // 更新 Live2D
    if (window.Live2DController) {
      window.Live2DController.setEmotion(emotion);
    }
  }

  // 添加消息
  addMessage(text, role) {
    const msgEl = document.createElement('div');
    msgEl.className = `message ${role}`;
    msgEl.textContent = text;
    this.messagesEl.appendChild(msgEl);
    this.scrollToBottom();
    
    if (role !== 'system') {
      this.messages.push({ role: role === 'user' ? 'user' : 'assistant', content: text });
    }
  }

  // 显示打字指示器
  showTyping() {
    const typingEl = document.createElement('div');
    typingEl.className = 'typing-indicator';
    typingEl.innerHTML = '<span></span><span></span><span></span>';
    this.messagesEl.appendChild(typingEl);
    this.scrollToBottom();
    return typingEl;
  }

  // 滚动到底部
  scrollToBottom() {
    requestAnimationFrame(() => {
      this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
    });
  }
}

// 初始化
document.addEventListener('DOMContentLoaded', () => {
  const panel = new SidekickPanel();
  panel.init();
});
```

- [ ] **Step 2: Commit**

```bash
git add panel/panel.js
git commit -m "feat: add panel JavaScript logic"
```

---

### Task 8: Options 设置页面

**Files:**
- Create: `options/options.html`
- Create: `options/options.js`
- Create: `options/options.css`

- [ ] **Step 1: 创建 options/options.html**

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Live2DSidekick 设置</title>
  <link rel="stylesheet" href="options.css">
</head>
<body>
  <div class="options-container">
    <h1>⚙️ Live2DSidekick 设置</h1>
    
    <!-- 连接设置 -->
    <section class="option-section">
      <h2>🔗 连接设置</h2>
      <div class="option-group">
        <label for="api-base">Hermes API 地址</label>
        <input type="text" id="api-base" placeholder="http://127.0.0.1:8642/v1">
        <span class="hint">默认: http://127.0.0.1:8642/v1</span>
      </div>
      <div class="option-group">
        <label for="api-key">API Key</label>
        <input type="password" id="api-key" placeholder="your-secret-key">
        <span class="hint">与 Hermes Agent 的 API_SERVER_KEY 一致</span>
      </div>
    </section>

    <!-- TTS 设置 -->
    <section class="option-section">
      <h2>🔊 TTS 语音播报</h2>
      <div class="option-group">
        <label class="toggle-label">
          <input type="checkbox" id="tts-enabled">
          <span class="toggle-slider"></span>
          启用 TTS 语音播报
        </label>
        <span class="hint">使用浏览器内置语音合成（默认关闭）</span>
      </div>
      <div class="option-group">
        <label for="tts-lang">语言</label>
        <select id="tts-lang"></select>
      </div>
      <div class="option-group">
        <label for="tts-voice">音色</label>
        <select id="tts-voice"></select>
      </div>
      <div class="option-group">
        <label for="tts-volume">音量: <span id="tts-volume-value">80</span>%</label>
        <input type="range" id="tts-volume" min="0" max="100" value="80">
      </div>
      <div class="option-group">
        <label for="tts-pitch">音调: <span id="tts-pitch-value">120</span>%</label>
        <input type="range" id="tts-pitch" min="0" max="200" value="120">
      </div>
      <div class="option-group">
        <label for="tts-rate">语速: <span id="tts-rate-value">100</span>%</label>
        <input type="range" id="tts-rate" min="10" max="300" value="100">
      </div>
      <div class="option-group">
        <label for="tts-preset">角色预设</label>
        <select id="tts-preset">
          <option value="">自定义</option>
          <option value="活泼少女">活泼少女</option>
          <option value="温柔姐姐">温柔姐姐</option>
          <option value="正太少年">正太少年</option>
          <option value="沉稳大叔">沉稳大叔</option>
        </select>
      </div>
      <div class="option-group">
        <button id="tts-test" class="btn">🔊 播放测试语音</button>
      </div>
    </section>

    <!-- 情绪分析设置 -->
    <section class="option-section">
      <h2>😊 情绪分析</h2>
      <div class="option-group">
        <label class="toggle-label">
          <input type="checkbox" id="emotion-enabled">
          <span class="toggle-slider"></span>
          启用情绪分析
        </label>
        <span class="hint">根据回复内容驱动 Live2D 表情（默认关闭）</span>
      </div>
      <div class="option-group">
        <label for="emotion-mode">分析模式</label>
        <select id="emotion-mode">
          <option value="keyword">关键词匹配（本地）</option>
        </select>
      </div>
    </section>

    <!-- Live2D 设置 -->
    <section class="option-section">
      <h2>🎭 Live2D 形象</h2>
      <div class="option-group">
        <label for="live2d-source">模型来源</label>
        <select id="live2d-source">
          <option value="builtin">内置模型</option>
          <option value="custom">自定义 URL</option>
        </select>
      </div>
      <div class="option-group" id="builtin-model-group">
        <label for="live2d-model">内置模型</label>
        <select id="live2d-model">
          <option value="shizuku">shizuku（活泼少女）</option>
          <option value="koharu">koharu（俏皮女孩）</option>
          <option value="haruto">haruto（阳光男孩）</option>
          <option value="hijiki">hijiki（萌系黑猫）</option>
          <option value="wanko">wanko（可爱柴犬）</option>
        </select>
      </div>
      <div class="option-group" id="custom-url-group" style="display: none;">
        <label for="live2d-custom-url">自定义模型 URL</label>
        <input type="text" id="live2d-custom-url" placeholder="https://example.com/model.model.json">
      </div>
      <div class="option-group">
        <label for="live2d-width">显示宽度: <span id="live2d-width-value">100</span>px</label>
        <input type="range" id="live2d-width" min="60" max="200" value="100">
      </div>
      <div class="option-group">
        <label for="live2d-height">显示高度: <span id="live2d-height-value">120</span>px</label>
        <input type="range" id="live2d-height" min="80" max="250" value="120">
      </div>
    </section>

    <!-- 保存按钮 -->
    <div class="actions">
      <button id="save-btn" class="btn btn-primary">💾 保存设置</button>
      <span id="save-status" class="save-status"></span>
    </div>
  </div>

  <script src="options.js"></script>
</body>
</html>
```

- [ ] **Step 2: 创建 options/options.css**

```css
* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif;
  background: #f5f8ff;
  color: #1a1a2e;
  padding: 24px;
  min-height: 100vh;
}

.options-container {
  max-width: 600px;
  margin: 0 auto;
}

h1 {
  font-size: 24px;
  margin-bottom: 24px;
  color: #667eea;
}

.option-section {
  background: #fff;
  border-radius: 12px;
  padding: 20px;
  margin-bottom: 16px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
}

.option-section h2 {
  font-size: 16px;
  margin-bottom: 16px;
  color: #667eea;
  border-bottom: 1px solid #eef2ff;
  padding-bottom: 8px;
}

.option-group {
  margin-bottom: 16px;
}

.option-group:last-child {
  margin-bottom: 0;
}

.option-group label {
  display: block;
  font-size: 14px;
  font-weight: 500;
  margin-bottom: 6px;
}

.option-group input[type="text"],
.option-group input[type="password"],
.option-group select {
  width: 100%;
  padding: 8px 12px;
  border: 1px solid #d8e0f0;
  border-radius: 8px;
  font-size: 14px;
  outline: none;
  transition: border-color 0.2s;
}

.option-group input:focus,
.option-group select:focus {
  border-color: #667eea;
}

.option-group input[type="range"] {
  width: 100%;
  margin-top: 4px;
}

.hint {
  display: block;
  font-size: 12px;
  color: #999;
  margin-top: 4px;
}

/* Toggle switch */
.toggle-label {
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
}

.toggle-label input {
  opacity: 0;
  width: 0;
  height: 0;
}

.toggle-slider {
  position: relative;
  width: 44px;
  height: 24px;
  background: #ccc;
  border-radius: 24px;
  transition: background 0.3s;
  flex-shrink: 0;
}

.toggle-slider::before {
  content: '';
  position: absolute;
  width: 18px;
  height: 18px;
  left: 3px;
  bottom: 3px;
  background: #fff;
  border-radius: 50%;
  transition: transform 0.3s;
}

.toggle-label input:checked + .toggle-slider {
  background: #667eea;
}

.toggle-label input:checked + .toggle-slider::before {
  transform: translateX(20px);
}

/* Buttons */
.btn {
  padding: 8px 16px;
  border: none;
  border-radius: 8px;
  font-size: 14px;
  cursor: pointer;
  transition: background 0.2s, transform 0.1s;
}

.btn:hover {
  transform: translateY(-1px);
}

.btn-primary {
  background: #667eea;
  color: #fff;
}

.btn-primary:hover {
  background: #5a6fd6;
}

.actions {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 20px;
}

.save-status {
  font-size: 14px;
  color: #4ade80;
}
```

- [ ] **Step 3: 创建 options/options.js**

```javascript
// Options 页面逻辑 - 配置管理

class OptionsManager {
  constructor() {
    this.tts = window.TTS || { enabled: false, getVoices: () => [] };
  }

  async init() {
    // 加载已保存的配置
    const config = await this.loadConfig();
    
    // 填充表单
    this.populateForm(config);
    
    // 加载语音列表
    this.loadVoiceList();
    
    // 绑定事件
    this.bindEvents();
  }

  // 加载配置
  async loadConfig() {
    return new Promise((resolve) => {
      chrome.storage.local.get([
        'apiBase', 'apiKey',
        'ttsEnabled', 'ttsConfig',
        'emotionEnabled', 'emotionMode',
        'live2dConfig',
      ], (result) => {
        resolve({
          apiBase: result.apiBase || 'http://127.0.0.1:8642/v1',
          apiKey: result.apiKey || '',
          ttsEnabled: result.ttsEnabled || false,
          ttsConfig: result.ttsConfig || {},
          emotionEnabled: result.emotionEnabled || false,
          emotionMode: result.emotionMode || 'keyword',
          live2dConfig: result.live2dConfig || {},
        });
      });
    });
  }

  // 填充表单
  populateForm(config) {
    document.getElementById('api-base').value = config.apiBase;
    document.getElementById('api-key').value = config.apiKey;
    document.getElementById('tts-enabled').checked = config.ttsEnabled;
    document.getElementById('emotion-enabled').checked = config.emotionEnabled;
    document.getElementById('emotion-mode').value = config.emotionMode;
    
    // TTS 配置
    const tts = config.ttsConfig;
    document.getElementById('tts-lang').value = tts.lang || 'zh-CN';
    document.getElementById('tts-volume').value = (tts.volume ?? 0.8) * 100;
    document.getElementById('tts-volume-value').textContent = Math.round((tts.volume ?? 0.8) * 100);
    document.getElementById('tts-pitch').value = (tts.pitch ?? 1.2) * 100;
    document.getElementById('tts-pitch-value').textContent = Math.round((tts.pitch ?? 1.2) * 100);
    document.getElementById('tts-rate').value = (tts.rate ?? 1.0) * 100;
    document.getElementById('tts-rate-value').textContent = Math.round((tts.rate ?? 1.0) * 100);
    document.getElementById('tts-preset').value = tts.preset || '';
    
    // Live2D 配置
    const live2d = config.live2dConfig;
    document.getElementById('live2d-source').value = live2d.customUrl ? 'custom' : 'builtin';
    document.getElementById('live2d-model').value = live2d.model || 'shizuku';
    document.getElementById('live2d-custom-url').value = live2d.customUrl || '';
    document.getElementById('live2d-width').value = live2d.width || 100;
    document.getElementById('live2d-width-value').textContent = live2d.width || 100;
    document.getElementById('live2d-height').value = live2d.height || 120;
    document.getElementById('live2d-height-value').textContent = live2d.height || 120;
    
    // 切换显示
    this.toggleModelSource();
  }

  // 加载语音列表
  loadVoiceList() {
    const langSelect = document.getElementById('tts-lang');
    const voiceSelect = document.getElementById('tts-voice');
    
    // 获取可用语言
    const voices = speechSynthesis.getVoices();
    const langs = [...new Set(voices.map(v => v.lang))].sort();
    
    langSelect.innerHTML = langs.map(lang => 
      `<option value="${lang}">${lang}</option>`
    ).join('');
    
    // 默认选择中文
    if (langs.includes('zh-CN')) {
      langSelect.value = 'zh-CN';
    }
    
    // 更新音色列表
    langSelect.addEventListener('change', () => {
      const selectedLang = langSelect.value;
      const filteredVoices = voices.filter(v => v.lang.startsWith(selectedLang.split('-')[0]));
      voiceSelect.innerHTML = filteredVoices.map(v => 
        `<option value="${v.name}">${v.name}</option>`
      ).join('');
    });
    
    // 触发一次
    langSelect.dispatchEvent(new Event('change'));
    
    // 等待语音列表加载
    if (voices.length === 0) {
      speechSynthesis.onvoiceschanged = () => {
        langSelect.dispatchEvent(new Event('change'));
      };
    }
  }

  // 切换模型来源显示
  toggleModelSource() {
    const source = document.getElementById('live2d-source').value;
    document.getElementById('builtin-model-group').style.display = source === 'builtin' ? 'block' : 'none';
    document.getElementById('custom-url-group').style.display = source === 'custom' ? 'block' : 'none';
  }

  // 绑定事件
  bindEvents() {
    // 滑块值更新
    ['tts-volume', 'tts-pitch', 'tts-rate', 'live2d-width', 'live2d-height'].forEach(id => {
      const slider = document.getElementById(id);
      const valueSpan = document.getElementById(`${id}-value`);
      slider.addEventListener('input', () => {
        valueSpan.textContent = slider.value;
      });
    });
    
    // 模型来源切换
    document.getElementById('live2d-source').addEventListener('change', () => {
      this.toggleModelSource();
    });
    
    // 角色预设应用
    document.getElementById('tts-preset').addEventListener('change', (e) => {
      if (e.target.value && this.tts.applyPreset) {
        this.tts.applyPreset(e.target.value);
        // 更新滑块
        document.getElementById('tts-pitch').value = this.tts.pitch * 100;
        document.getElementById('tts-pitch-value').textContent = Math.round(this.tts.pitch * 100);
        document.getElementById('tts-rate').value = this.tts.rate * 100;
        document.getElementById('tts-rate-value').textContent = Math.round(this.tts.rate * 100);
        document.getElementById('tts-volume').value = this.tts.volume * 100;
        document.getElementById('tts-volume-value').textContent = Math.round(this.tts.volume * 100);
      }
    });
    
    // TTS 测试
    document.getElementById('tts-test').addEventListener('click', () => {
      if (this.tts.test) {
        this.tts.test();
      }
    });
    
    // 保存按钮
    document.getElementById('save-btn').addEventListener('click', () => {
      this.saveConfig();
    });
  }

  // 保存配置
  async saveConfig() {
    const config = {
      apiBase: document.getElementById('api-base').value,
      apiKey: document.getElementById('api-key').value,
      ttsEnabled: document.getElementById('tts-enabled').checked,
      ttsConfig: {
        lang: document.getElementById('tts-lang').value,
        voiceName: document.getElementById('tts-voice').value,
        volume: parseInt(document.getElementById('tts-volume').value) / 100,
        pitch: parseInt(document.getElementById('tts-pitch').value) / 100,
        rate: parseInt(document.getElementById('tts-rate').value) / 100,
        preset: document.getElementById('tts-preset').value,
      },
      emotionEnabled: document.getElementById('emotion-enabled').checked,
      emotionMode: document.getElementById('emotion-mode').value,
      live2dConfig: {
        model: document.getElementById('live2d-model').value,
        customUrl: document.getElementById('live2d-custom-url').value || null,
        width: parseInt(document.getElementById('live2d-width').value),
        height: parseInt(document.getElementById('live2d-height').value),
      },
    };
    
    chrome.storage.local.set(config, () => {
      const status = document.getElementById('save-status');
      status.textContent = '✅ 已保存';
      setTimeout(() => {
        status.textContent = '';
      }, 2000);
    });
  }
}

// 初始化
document.addEventListener('DOMContentLoaded', () => {
  const manager = new OptionsManager();
  manager.init();
});
```

- [ ] **Step 4: Commit**

```bash
git add options/
git commit -m "feat: add options page with full configuration"
```

---

### Task 9: 测试与验证

**Files:**
- 测试整个扩展

- [ ] **Step 1: 加载扩展**

1. 打开 Chrome，访问 `chrome://extensions`
2. 开启"开发者模式"
3. 点击"加载已解压的扩展"
4. 选择项目根目录

- [ ] **Step 2: 验证功能**

- [ ] 确认扩展图标出现在工具栏
- [ ] 点击图标打开 Side Panel
- [ ] 确认左侧显示 Live2D 角色（或加载占位符）
- [ ] 确认右侧显示聊天界面
- [ ] 确认连接状态显示（在线/离线）
- [ ] 点击设置按钮，确认设置页面正常打开
- [ ] 在设置页面修改配置，确认保存成功

- [ ] **Step 3: 测试 Hermes Agent 连接**

确保 Hermes Agent 正在运行：
```bash
hermes gateway
```

确认 API 服务器启用：
```bash
# 在 ~/.hermes/.env 中
API_SERVER_ENABLED=true
API_SERVER_KEY=your-secret-key
```

在设置页面填写正确的 API 地址和 Key，保存后刷新 Panel，确认状态显示"在线"。

- [ ] **Step 4: 测试聊天功能**

- [ ] 在输入框输入消息并发送
- [ ] 确认消息显示在聊天区域
- [ ] 确认 Hermes Agent 回复正常显示
- [ ] 确认流式输出逐字显示

- [ ] **Step 5: 测试 TTS**

- [ ] 在设置页面开启 TTS
- [ ] 点击"播放测试语音"确认有声音
- [ ] 发送消息，确认回复自动播放语音

- [ ] **Step 6: 测试情绪分析**

- [ ] 在设置页面开启情绪分析
- [ ] 发送包含情绪关键词的消息（如"太棒了"）
- [ ] 确认 Live2D 表情切换

- [ ] **Step 7: Commit（如有修改）**

```bash
git add .
git commit -m "fix: address issues found during testing"
```

---

## 自检清单

**Spec 覆盖检查:**
- ✅ Manifest V3 配置
- ✅ Background worker 纯转发
- ✅ Panel 左右分栏布局
- ✅ 蓝色海洋主题
- ✅ TTS 模块（Web Speech API）
- ✅ Live2D 模块
- ✅ 情绪分析（本地关键词，默认关闭）
- ✅ 设置页面（完整配置项）
- ✅ SSE 流式支持
- ✅ 零后端依赖

**占位符扫描:**
- ✅ 无 TBD/TODO
- ✅ 所有代码步骤包含完整代码
- ✅ 无"类似 Task N"引用

**类型一致性:**
- ✅ chrome.storage.local 键名一致
- ✅ API 响应格式一致
- ✅ 情绪映射格式一致
