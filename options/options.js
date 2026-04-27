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
