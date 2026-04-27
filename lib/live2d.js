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
