# Live2DSidekick

A Chrome browser extension that serves as a chat interface for your local [Hermes Agent](https://github.com/NousResearch/hermes-agent), featuring a Live2D character companion.

![Chrome Extension](https://img.shields.io/badge/chrome-extension-4285F4?logo=googlechrome&logoColor=white)
![Manifest V3](https://img.shields.io/badge/manifest-v3-green)
![License](https://img.shields.io/badge/license-MIT-blue)

## Features

- **Split-panel layout** — Live2D character sidebar + chat area, always visible
- **SSE streaming** — Real-time token-by-token response display
- **TTS voice** — Browser-built SpeechSynthesis, fully configurable (language, voice, volume, pitch, rate, character presets)
- **Emotion analysis** — Local keyword-based emotion detection drives Live2D expressions
- **Customizable Live2D** — 5 built-in models + custom URL support
- **Zero backend dependencies** — TTS works offline, no external services needed
- **Blue ocean theme** — Clean, calming visual design

## Screenshot

```
┌─────────────────────────────────────────┐
│ 🔮 Hermes Agent          在线      ⚙️  │
├──────┬──────────────────────────────────┤
│      │                                  │
│  👧  │  帮我查下天气                     │
│      │                                  │
│ 😊开 │  今天北京晴，15-25°C ☀️          │
│      │                                  │
│ 🔊😊 │  说点什么...              ➤     │
└──────┴──────────────────────────────────┘
```

## Quick Start

### 1. Prerequisites

- **Chrome 114+** (Side Panel API requirement)
- **Hermes Agent** running locally with API server enabled

### 2. Configure Hermes Agent

Add to `~/.hermes/.env`:

```env
API_SERVER_ENABLED=true
API_SERVER_KEY=your-secret-key
```

Start the gateway:

```bash
hermes gateway
```

Verify it's running:

```bash
curl http://127.0.0.1:8642/health
# {"status": "ok"}
```

### 3. Load the Extension

1. Open Chrome and navigate to `chrome://extensions`
2. Enable **Developer mode** (top right toggle)
3. Click **Load unpacked**
4. Select the `Live2DSidekick` project directory

### 4. Configure the Extension

1. Click the extension icon in the toolbar to open the Side Panel
2. Click the ⚙️ settings button in the panel header
3. Configure:
   - **API Address**: `http://127.0.0.1:8642/v1` (default)
   - **API Key**: Your `API_SERVER_KEY` value
4. Click **💾 Save Settings**

### 5. Start Chatting

Type a message and press Enter or click the send button. The Live2D character will respond with expressions based on the conversation.

## Configuration

### TTS Settings

| Option | Default | Description |
|--------|---------|-------------|
| Enabled | Off | Toggle voice playback |
| Language | zh-CN | Speech language |
| Voice | Default | Browser-available voice |
| Volume | 80% | 0-100% |
| Pitch | 120% | 0-200% (higher = more feminine) |
| Rate | 100% | 10-300% |
| Preset | Custom | One-click character voice presets |

**Character Presets:**
- **活泼少女** (Lively Girl): Pitch 140%, Rate 110%, Volume 90%
- **温柔姐姐** (Gentle Sister): Pitch 100%, Rate 90%, Volume 80%
- **正太少年** (Young Boy): Pitch 130%, Rate 120%, Volume 90%
- **沉稳大叔** (Calm Uncle): Pitch 80%, Rate 80%, Volume 70%

### Live2D Settings

| Option | Default | Description |
|--------|---------|-------------|
| Model | shizuku | Built-in model selection |
| Custom URL | None | Load any Live2D model via URL |
| Width | 100px | Character sidebar width |
| Height | 120px | Character display height |

**Built-in Models:**
- `shizuku` — Lively girl (default)
- `koharu` — Playful girl
- `haruto` — Sunny boy
- `hijiki` — Cute black cat
- `wanko` — Adorable Shiba Inu

### Emotion Analysis

| Option | Default | Description |
|--------|---------|-------------|
| Enabled | Off | Toggle emotion-driven expressions |
| Mode | Keyword | Local keyword matching |

**Supported Emotions:**

| Emotion | Keywords | Live2D Expression |
|---------|----------|-------------------|
| Happy | 开心, 高兴, 喜欢, 好棒, 哈哈, love, great | `exp_01` |
| Sad | 难过, 伤心, 哭了, 呜呜, sad, cry | `exp_04` |
| Angry | 生气, 讨厌, 烦, 怒, angry, hate | `exp_03` |
| Shy | 害羞, 脸红, 才没, shy | `exp_02` |
| Surprised | 哇, 啊, 真的, wow, omg | `exp_05` |
| Sleepy | 困, 累了, 睡觉, zzz, sleepy | `exp_06` |

## Architecture

```
┌─────────────────┐     ┌──────────────────────┐     ┌──────────────────┐
│   Side Panel    │────▶│  Background Worker   │────▶│  Hermes Agent    │
│   (UI)          │◀────│  (API Proxy)         │◀────│  API Server      │
│                 │     │                      │     │  :8642           │
│ - Live2D panel  │     │ - SSE port streaming │     │                  │
│ - Chat UI       │     │ - No session mgmt    │     │ - AI + tools     │
│ - TTS playback  │     │ - No business logic  │     │ - Memory         │
└─────────────────┘     └──────────────────────┘     └──────────────────┘
```

**Design principle:** The extension does only what it must — UI rendering and API forwarding. All intelligence (conversation, tools, memory, skills) is handled by Hermes Agent.

## Project Structure

```
Live2DSidekick/
├── manifest.json              # Chrome extension manifest (V3)
├── background/
│   └── service.js             # Background worker — pure API forwarding
├── panel/
│   ├── panel.html             # Side Panel HTML structure
│   ├── panel.css              # Blue ocean theme styles
│   └── panel.js               # Panel logic: chat, TTS, emotion, Live2D
├── options/
│   ├── options.html           # Settings page HTML
│   ├── options.css            # Settings page styles
│   └── options.js             # Settings logic: load/save config
├── lib/
│   ├── tts.js                 # Web Speech API wrapper
│   └── live2d.js              # Live2D init + expression control
└── assets/
    ├── icon-16.png            # Extension icons
    ├── icon-48.png
    └── icon-128.png
```

## Troubleshooting

### Extension shows "离线" (Offline)

1. Verify Hermes Agent is running: `hermes gateway`
2. Check API server is enabled in `~/.hermes/.env`:
   ```env
   API_SERVER_ENABLED=true
   ```
3. Verify API address and key in extension settings match your Hermes config

### TTS not working

1. Enable TTS in extension settings
2. Check your browser has available voices: open any page, press F12, run `speechSynthesis.getVoices()`
3. Try the "🔊 播放测试语音" test button in settings

### Live2D character not showing

1. Check your internet connection (models load from CDN)
2. Try switching to a different built-in model in settings
3. Check browser console for errors (F12 → Console)

### Streaming shows garbled text

This was fixed in the latest version. If you still see raw JSON/SSE format, make sure you're using the latest code.

## License

MIT
