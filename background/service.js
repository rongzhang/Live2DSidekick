// Background Service Worker - pure API forwarding, no business logic

const DEFAULT_API_BASE = 'http://127.0.0.1:8642/v1';

// Get API config from storage
async function getApiConfig() {
  const result = await chrome.storage.local.get(['apiBase', 'apiKey']);
  return {
    apiBase: result.apiBase || DEFAULT_API_BASE,
    apiKey: result.apiKey || '',
  };
}

// Parse SSE chunk and extract content token
function parseSSEChunk(rawText) {
  const tokens = [];
  const lines = rawText.split('\n');
  for (const line of lines) {
    if (!line.startsWith('data: ')) continue;
    const data = line.slice(6);
    if (data === '[DONE]') continue;
    try {
      const parsed = JSON.parse(data);
      const token = parsed.choices?.[0]?.delta?.content;
      if (token) tokens.push(token);
    } catch {
      // Ignore malformed JSON lines
    }
  }
  return tokens.join('');
}

// Handle chat request - forward to Hermes API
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
    ...(conversation_id && { conversation_id }),
  };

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

    // Streaming: parse SSE and forward extracted content
    if (stream && response.body) {
      sendResponse({ stream: true });

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      // Wait for panel to connect to stream port
      const port = await new Promise((resolve) => {
        const onConnect = (p) => {
          if (p.name === 'stream') {
            chrome.runtime.onConnect.removeListener(onConnect);
            resolve(p);
          }
        };
        chrome.runtime.onConnect.addListener(onConnect);
        setTimeout(() => resolve(null), 5000);
      });

      if (!port) {
        reader.cancel();
        return;
      }

      port.onDisconnect.addListener(() => {
        reader.cancel();
      });

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            port.postMessage({ done: true });
            port.disconnect();
            break;
          }
          const rawText = decoder.decode(value, { stream: true });
          const content = parseSSEChunk(rawText);
          if (content) {
            port.postMessage({ chunk: content });
          }
        }
      } catch (err) {
        port.postMessage({ error: err.message });
        port.disconnect();
      }
    } else {
      const data = await response.json();
      sendResponse(data);
    }
  } catch (error) {
    sendResponse({
      error: true,
      message: error.message || 'Connection failed',
    });
  }
}

// Listen for messages from panel
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'chat') {
    handleChat(request, sendResponse);
    return true;
  }

  if (request.type === 'health') {
    getApiConfig().then(({ apiBase }) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);

      fetch(`${apiBase}/health`, { signal: controller.signal })
        .then(res => res.json())
        .then(data => {
          clearTimeout(timeout);
          sendResponse({ ok: true, data });
        })
        .catch(err => {
          clearTimeout(timeout);
          sendResponse({ ok: false, error: err.message });
        });
    });
    return true;
  }
});
