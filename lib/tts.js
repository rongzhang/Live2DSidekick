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
