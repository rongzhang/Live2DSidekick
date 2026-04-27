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
    
    // 流式响应：使用 Port 逐块转发
    if (stream && response.body) {
      const port = chrome.runtime.connect({ name: 'stream' });
      
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            port.postMessage({ done: true });
            port.disconnect();
            break;
          }
          // 将 Uint8Array 转为字符串发送（可序列化）
          const text = decoder.decode(value, { stream: true });
          port.postMessage({ chunk: text });
        }
      } catch (err) {
        port.postMessage({ error: err.message });
        port.disconnect();
      }
      
      sendResponse({ stream: true, port: true });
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
