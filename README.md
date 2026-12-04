<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo.png">
  <img src="docs/assets/logo-light.png" alt="EchoLang" width="220">
</picture>

### Talk to anyone on WhatsApp Web, in their language, with your own voice.

[![Chrome MV3](https://img.shields.io/badge/Chrome-MV3-1daa61?logo=googlechrome&logoColor=white)](#-install)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)](tsconfig.json)
[![WXT](https://img.shields.io/badge/built%20with-WXT-67d55e)](https://wxt.dev)
[![No backend](https://img.shields.io/badge/backend-none-111b21)](#-privacy)
[![UI](https://img.shields.io/badge/UI-EN%20%C2%B7%20PT%20%C2%B7%20ES-008069)](public/_locales)

**English** · [Português](README.pt-BR.md)

</div>

---

EchoLang is a browser extension for **WhatsApp Web**. Record a voice note in your language. It reaches the other person as a real WhatsApp voice note in **their** language, spoken in **your cloned voice**. Messages they send you, voice or text, are translated with one click or automatically.

It is free and has **no server**. You bring your own API keys. They stay in your browser, and your audio and text go straight from your browser to the providers you pick.

## ✨ Features

| | |
|---|---|
| 🎙️ **Translated voice notes** | Speak in your language, and EchoLang sends a native voice note in the other person's language. Optionally review and edit the text first. |
| 🧬 **Your own voice** | Clone your voice from about one minute of reading, or pick any preset voice. |
| 🎭 **Emotion** | With ElevenLabs **Eleven v4**, the AI adds tags like `[laughs]` or `[excited]` where your message shows them, and your voice performs them. |
| 🧹 **Clean speech** | The AI fixes transcription mistakes, filler words and repetitions before your words are spoken. |
| 🎧 **Understand incoming audio** | A **Translate** chip under every voice note shows the transcript and the translation, and reads it back in your language. |
| 💬 **Text both ways** | Translate received texts, and translate what you typed before sending (`Ctrl+Shift+Enter`). |
| 🔁 **Auto-translate per chat** | Turn it on once, and every new message in that chat is translated as it arrives. |
| 🧠 **Choose your AI** | Gemini, OpenAI, Claude, any OpenAI- or Anthropic-compatible proxy, or a local model (Ollama, LM Studio). Models are listed automatically. |
| 🎨 **Feels native** | WhatsApp's own look, light and dark, and it follows the theme you use. |
| 🌍 **3 languages** | Interface in English, Portuguese and Spanish. |

## ⚙️ How it works

```mermaid
flowchart LR
    A[🎙️ You speak] --> B[Speech to text<br/><sub>ElevenLabs / VoiceStudio</sub>]
    B --> C[Translate<br/><sub>Gemini · OpenAI · Claude · proxy · local</sub>]
    C --> D[Text to speech<br/><sub>your cloned voice</sub>]
    D --> E[📨 Native WhatsApp<br/>voice note]
```

EchoLang plays the generated audio into **WhatsApp's own recorder**, so the message arrives as a real voice note and not as a file. If that ever fails, it attaches the audio as an MP3 and tells you.

| Job | Providers |
|---|---|
| Transcription, voice and cloning | [ElevenLabs](https://elevenlabs.io) (cloud) or [VoiceStudio](https://github.com/debpalash/voicestudio) (local, open source) |
| Translation | Google Gemini, OpenAI, Anthropic Claude, a proxy / token reseller, or a local OpenAI-compatible server |

> [!WARNING]
> EchoLang automates actions in WhatsApp Web, and WhatsApp may restrict accounts that use automation. Use it at your own risk.

## 📦 Install

You need **Node.js 20+** and **Chrome or Edge 116+**.

```bash
git clone https://github.com/SYNKOD3/EchoLang.git
cd EchoLang
npm install
npm run build
```

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select the `.output/chrome-mv3` folder.
3. The settings page opens by itself. Later you can reopen it from the EchoLang icon → ⚙.

## 🔧 Setup

### 1. Voice provider

<details open>
<summary><b>ElevenLabs</b> (cloud, simplest)</summary>

1. Create an API key at <https://elevenlabs.io/app/settings/api-keys>. It starts with `sk_`, and the *key ID* shown next to it does not work.
   If you restrict the key, allow **Text to Speech**, **Speech to Text** and **Voices** (read, plus write for cloning).
2. Paste it in **Settings → Voice provider → API key** and click **Test**.
3. Choose the **voice model**. The default is **Eleven v4**, the most expressive, which supports emotion tags. **Eleven v4 Turbo** is faster. If your plan has no v4 access, pick **Multilingual v2**.
4. Voice cloning needs a paid plan (Starter or higher).

</details>

<details>
<summary><b>VoiceStudio</b> (local, open source)</summary>

1. Run VoiceStudio, for example with Docker:
   ```bash
   docker run -d --name voicestudio -p 127.0.0.1:3900:3900 \
     -e OMNIVOICE_ALLOWED_ORIGINS=chrome-extension://<your-extension-id> \
     -e OMNIVOICE_DATA_DIR=/app/omnivoice_data -v omnivoice-data:/app/omnivoice_data \
     ghcr.io/debpalash/voicestudio:stable
   ```
2. VoiceStudio only accepts allowed origins. The settings page shows **your exact extension origin** and ready-to-copy commands for Docker and for the desktop app.
3. Set the server URL (default `http://127.0.0.1:3900`) and click **Test**.
4. The default OmniVoice weights are licensed CC-BY-NC, so they are for non-commercial use only.

</details>

### 2. Voices

- Click **Load voices**, then choose the voice used for your voice notes and the one used to read received messages to you.
- **Clone my voice:** read the sample text aloud for about a minute and click **Create voice**. It is selected for your voice notes automatically.

### 3. Translation provider

Pick a provider and paste the key. The model list loads by itself and a sensible model is preselected.

| Provider | Key | Notes |
|---|---|---|
| Gemini | <https://aistudio.google.com/apikey> | has a free tier |
| OpenAI | <https://platform.openai.com/api-keys> | |
| Claude | <https://console.anthropic.com/settings/keys> | |
| Proxy | your reseller's key | any URL that sells GPT and/or Claude. EchoLang detects whether each model speaks the OpenAI (`/v1/chat/completions`) or Anthropic (`/v1/messages`) format, and remembers it. |
| Local | none | **Ollama:** `ollama pull llama3.1`, URL `http://localhost:11434/v1`. If you get HTTP 403, restart it with `OLLAMA_ORIGINS=chrome-extension://*`. **LM Studio:** `http://localhost:1234/v1`. |

For servers that are not on `localhost`, Chrome asks for permission when you save the URL.

## 💬 Use

Open <https://web.whatsapp.com> and a chat. The **EchoLang logo** appears in the message bar, next to WhatsApp's mic. Click it to open the EchoLang bar:

| Icon | What it does |
|---|---|
| ⚙ | Settings |
| **EN** | The language your messages are translated to in this chat. Click it to change it and to switch **auto-translate** for incoming messages on or off. EchoLang also learns the language from the contact's messages. |
| 文A | Translates the text you typed (`Ctrl+Shift+Enter`). The toast lets you restore the original. |
| 🎙 | Records a translated voice note. Click ➤ to stop and send. |

- **Sending** is direct by default: stop recording, and the translated voice note goes out. To check the text first, turn on **Settings → Review before sending**. You then get a preview where you can edit the translation, switch language, regenerate and play the voice before sending.
- **Receiving:** click **Translate** under a voice note or text, or turn on auto-translate for the chat. Voice notes translated automatically are marked as played.

## 🔒 Privacy

- No EchoLang server, no analytics, no accounts.
- Keys are stored in `chrome.storage.local`, on your machine only.
- Audio and text are sent only to the providers you configured, directly from your browser.
- Translations are cached locally so the same message is not paid for twice. You can clear the cache or wipe everything from the settings page.

The full policy is in [PRIVACY.md](PRIVACY.md).

## 🛠️ Development

```bash
npm run dev       # Chrome with hot reload (fixed dev extension ID)
npm test          # unit tests (Vitest + happy-dom)
npm run compile   # type check (TypeScript strict)
npm run build     # production build in .output/chrome-mv3
npm run zip       # store-ready zip
```

```
entrypoints/
  background.ts            service worker: every network call happens here
  page-bridge.content.ts   page world: feeds the generated audio into WhatsApp's recorder
  whatsapp.content.ts      isolated world: UI and flows inside WhatsApp Web
  options/  popup/         settings page and toolbar popup
lib/
  providers/               ElevenLabs, VoiceStudio, Gemini, OpenAI, Claude, proxy, local
  wa/                      WhatsApp integration: selectors, bridge, sender, flows
  wa/ui/                   Shadow-DOM components (no innerHTML, Trusted Types-safe)
tests/                     Vitest suites + WhatsApp DOM fixtures
```

**When WhatsApp changes its interface,** EchoLang finds controls by `data-testid`, SVG titles, `data-icon` and localized `aria-label`s, all in [`lib/wa/selectors.ts`](lib/wa/selectors.ts). Paste [`scripts/wa-dom-probe.js`](scripts/wa-dom-probe.js) into the DevTools console on WhatsApp Web. It copies a structural report with no message text and masked numbers, which shows what to update. There is a manual checklist in [`docs/TESTING.md`](docs/TESTING.md).

### Publishing to the Chrome Web Store

1. `npm run zip`. Production builds leave out the manifest `key`, because the store rejects it.
2. Upload `.output/echolang-<version>-chrome.zip` and use [PRIVACY.md](PRIVACY.md) as the privacy policy.
3. Copy the store's public key into `keys/public-key.txt`, so that dev builds share the store extension ID.

## ❓ Troubleshooting

| Problem | Fix |
|---|---|
| "API key ID used as API key" (ElevenLabs) | Paste the key that starts with `sk_`, not its ID. |
| "Text translated" but nothing changed | The chat's language is your own language. Pick the other person's language in the **EN** menu. |
| No EchoLang logo in WhatsApp | Reload the extension, then reload the WhatsApp tab. If WhatsApp changed its layout, run the DOM probe and open an issue with the report. |
| Ollama returns 403 | Start Ollama with `OLLAMA_ORIGINS=chrome-extension://*`. |

---

<div align="center">
<sub>EchoLang is not affiliated with WhatsApp or Meta.</sub>
</div>
