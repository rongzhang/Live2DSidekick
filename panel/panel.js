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
      if (chrome.runtime.lastError) {
        this.statusDot.className = 'status-dot disconnected';
        this.statusText.textContent = '离线';
        return;
      }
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
        await this.handleStream();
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
        if (chrome.runtime.lastError) {
          resolve({ error: true, message: chrome.runtime.lastError.message });
          return;
        }
        resolve(response);
      });
    });
  }

  // 处理流式响应 (Port-based)
  async handleStream() {
    let fullText = '';
    
    // 创建 AI 消息元素
    const msgEl = document.createElement('div');
    msgEl.className = 'message ai';
    this.messagesEl.appendChild(msgEl);
    this.scrollToBottom();
    
    return new Promise((resolve) => {
      // 连接到 stream port
      const port = chrome.runtime.connect({ name: 'stream' });
      
      port.onMessage.addListener((msg) => {
        if (msg.done) {
          port.disconnect();
          
          // 保存消息
          this.messages.push({ role: 'assistant', content: fullText });
          if (this.messages.length > 20) {
            this.messages = this.messages.slice(-20);
          }
          
          this.handleResponseComplete(fullText);
          resolve();
        } else if (msg.error) {
          msgEl.textContent = `出错了：${msg.error}`;
          msgEl.style.color = '#f87171';
          port.disconnect();
          resolve();
        } else if (msg.chunk) {
          fullText += msg.chunk;
          msgEl.textContent = fullText;
          this.scrollToBottom();
        }
      });
      
      port.onDisconnect.addListener(() => {
        // 如果 port 断开但还没收到 done，保存已有文本
        if (fullText) {
          this.messages.push({ role: 'assistant', content: fullText });
          this.handleResponseComplete(fullText);
        }
        resolve();
      });
    });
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
