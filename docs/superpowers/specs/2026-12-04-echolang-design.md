# EchoLang — Design Spec

**Data:** 2026-12-04
**Status:** aprovado em brainstorming, aguardando revisão do spec

## 1. Visão geral

EchoLang é uma extensão de Chrome (Manifest V3) que traduz a comunicação no **WhatsApp Web**:

- **Envio de áudio:** o usuário grava no próprio idioma; a extensão transcreve, traduz para o idioma do contato, sintetiza a voz (clonada ou pré-definida) e envia como **mensagem de voz nativa**.
- **Recebimento de áudio:** áudios recebidos ganham botão "Traduzir"; a extensão transcreve, traduz para o idioma do usuário, mostra o texto e reproduz a tradução em voz.
- **Texto:** traduz mensagens de texto recebidas e permite escrever no próprio idioma e enviar traduzido.

### Premissas de produto

- Produto **gratuito**, modelo **BYOK** (cada usuário usa as próprias chaves).
- **Sem backend.** Nenhum servidor do autor recebe dados. Toda chamada vai direto da extensão para o provedor escolhido pelo usuário.
- Entrega **completa** (não MVP): dois provedores de voz, quatro de tradução, clonagem de voz, texto + áudio, UI em PT/EN/ES.

### Fora do escopo

- Tradução em tempo real de chamadas de voz/vídeo.
- Navegadores fora da família Chromium (Firefox, Safari).
- WhatsApp Desktop / mobile.

## 2. Provedores

Duas escolhas independentes nas configurações.

### 2.1 Provedor de voz (STT + TTS + clonagem + listagem de vozes)

| Função | ElevenLabs (nuvem) | VoiceStudio (local, `debpalash/VoiceStudio`) |
|---|---|---|
| Base URL | `https://api.elevenlabs.io` (fixo) | configurável, padrão `http://127.0.0.1:3900` |
| Auth | header `xi-api-key` (obrigatória) | `Authorization: Bearer <key>` (opcional; necessária em Docker com `OMNIVOICE_API_KEY`) |
| STT + idioma | `POST /v1/speech-to-text` (multipart `file`, `model_id=scribe_v1`) → `text`, `language_code` | `POST /v1/audio/transcriptions` (multipart, `response_format=verbose_json`) → `text`, `language` |
| TTS | `POST /v1/text-to-speech/{voice_id}?output_format=mp3_44100_128` JSON `{text, model_id: "eleven_multilingual_v2"}` | `POST /v1/audio/speech` JSON `{model, voice, input, response_format: "mp3"}` |
| Vozes | `GET /v1/voices` | `GET /v1/audio/voices` |
| Clonagem | `POST /v1/voices/add` (multipart `name`, `files`) → `voice_id` | `POST /elevenlabs/v1/voices/add` → `voice_id` |

**A confirmar contra instância real do VoiceStudio durante a implementação:** nomes exatos dos campos multipart de `/v1/audio/transcriptions` (esperado `file`, padrão OpenAI) e de `/elevenlabs/v1/voices/add` (esperado `name` + `files`, padrão ElevenLabs); valor aceito em `model` do `/v1/audio/speech`. O adaptador deve isolar esses nomes em constantes.

**CORS do VoiceStudio:** o servidor responde 403 a POSTs de origens fora de `OMNIVOICE_ALLOWED_ORIGINS`. O usuário precisa incluir `chrome-extension://<id-da-extensao>`. Mitigações:
- ID de extensão fixo via campo `key` no manifest (mesma origem em dev e na Web Store).
- Página de opções exibe a origem exata com botão copiar e os comandos prontos (Docker e app desktop), lembrando de manter as origens padrão na lista.
- "Testar conexão" reconhece 403 e mostra essa instrução.
- Aviso de licença: pesos padrão do OmniVoice são CC-BY-NC.

### 2.2 Provedor de tradução (texto → texto)

Interface única:

```ts
interface Translator {
  translate(input: { text: string; from: LangCode | "auto"; to: LangCode }): Promise<string>;
}
```

| Provedor | Endpoint | Modelo padrão (editável) |
|---|---|---|
| Gemini | `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` (header `x-goog-api-key`) | `gemini-2.5-flash` |
| OpenAI | `POST https://api.openai.com/v1/chat/completions` | `gpt-4o-mini` |
| Claude | `POST https://api.anthropic.com/v1/messages` (headers `x-api-key`, `anthropic-version: 2023-06-01`, `anthropic-dangerous-direct-browser-access: true`) | `claude-haiku-5-5` |
| OpenAI-compatível local | `POST {baseUrl}/chat/completions` (Ollama `http://localhost:11434/v1`, LM Studio `http://localhost:1234/v1`) | definido pelo usuário |

Prompt de sistema comum: tradutor de mensagens de chat, preserva tom/informalidade/emojis, devolve **apenas** o texto traduzido. Temperatura baixa (0.2). O nome do modelo é campo editável para não envelhecer.

Combinação **VoiceStudio + OpenAI-compatível local** = funcionamento 100% offline, sem chave de nuvem.

## 3. Arquitetura

Framework: **WXT** + TypeScript, Manifest V3. UI das páginas da extensão (popup/options) em HTML/TS puro com CSS próprio — sem framework de UI (superfície pequena). UI injetada no WhatsApp dentro de **Shadow DOM** para isolamento de estilos.

```
┌──────────────── web.whatsapp.com ─────────────────┐
│ [MAIN world]  mic-bridge.content.ts               │ override de getUserMedia
│        ▲ window.postMessage (canal com nonce)     │
│ [ISOLATED]    whatsapp.content.ts                 │ UI injetada, observers, sender/receiver
└────────┼──────────────────────────────────────────┘
         │ chrome.runtime.sendMessage (áudio em base64)
┌────────▼──────────── background.ts ───────────────┐
│ pipeline + providers (todas as chamadas de rede)  │
└───────────────────────────────────────────────────┘
  options page · popup · _locales/{pt_BR,en,es}
```

Toda chamada de rede ocorre no **service worker** (evita CORS da página e mantém as chaves fora do contexto do WhatsApp). Content scripts nunca leem as chaves.

### 3.1 Estrutura de arquivos

```
entrypoints/
  background.ts                 roteador de mensagens → pipeline
  whatsapp.content.ts           ISOLATED: monta UI, liga sender/receiver/text
  mic-bridge.content.ts         MAIN: override getUserMedia
  options/                      index.html, main.ts, style.css
  popup/                        index.html, main.ts, style.css
lib/
  types.ts                      LangCode, Settings, ChatPrefs, mensagens runtime
  messages.ts                   contrato tipado content ↔ background
  storage.ts                    settings globais, prefs por chat, cache
  languages.ts                  lista de idiomas (código, nome nativo)
  i18n.ts                       wrapper de chrome.i18n.getMessage
  audio.ts                      base64 ↔ Blob, duração, conversões
  pipeline.ts                   speechToTranslatedSpeech, textTranslate, resynthesize
  providers/
    voice/types.ts              VoiceProvider interface
    voice/elevenlabs.ts
    voice/voicestudio.ts
    voice/index.ts              factory por settings
    translate/types.ts
    translate/gemini.ts
    translate/openai.ts         (também usado pelo OpenAI-compatível local)
    translate/anthropic.ts
    translate/prompt.ts
    translate/index.ts
    errors.ts                   ProviderError tipado (auth, quota, rate, network, cors, empty, timeout)
    http.ts                     fetch com timeout, retry em 429, mapeamento de erros
  wa/
    selectors.ts                TODOS os seletores do WhatsApp Web
    chat.ts                     id e nome da conversa ativa
    mic-channel.ts              lado ISOLATED do canal com mic-bridge
    sender.ts                   estratégia A (mic sintético) + B (anexo)
    receiver.ts                 detecta áudios, extrai blob, aciona tradução
    text.ts                     tradução de texto recebido + composer traduzido
    ui/                         componentes em Shadow DOM: record-button, review-panel,
                                translation-card, toast, chat-menu, styles.ts
public/_locales/{pt_BR,en,es}/messages.json
tests/                          vitest + fixtures HTML
```

### 3.2 Interfaces centrais

```ts
interface VoiceProvider {
  transcribe(audio: Blob): Promise<{ text: string; language: LangCode | null }>;
  synthesize(input: { text: string; voiceId: string; language: LangCode }): Promise<Blob>; // mp3
  listVoices(): Promise<Voice[]>;
  cloneVoice(input: { name: string; samples: Blob[] }): Promise<{ voiceId: string }>;
  testConnection(): Promise<void>;
}

// pipeline.ts
speechToTranslatedSpeech(audio, { to, voiceId }) → { transcript, detectedLang, translation, audio }
translateText(text, { from, to }) → string
synthesize(text, { language, voiceId }) → Blob
```

Mensagens runtime (`lib/messages.ts`), todas com resposta `{ ok: true, data } | { ok: false, error: SerializedProviderError }`:
`pipeline/speech`, `pipeline/text`, `pipeline/synthesize`, `voices/list`, `voices/clone`, `provider/test`.

## 4. Fluxos

### 4.1 Envio de áudio

1. Botão **EchoLang** injetado ao lado do microfone nativo do composer.
2. Clique → grava com `MediaRecorder` (microfone real, webm/opus). Clique de novo (ou botão parar) encerra. Limite: 5 min.
3. Painel de revisão (Shadow DOM, ancorado acima do composer) mostra progresso por etapa: *Transcrevendo → Traduzindo → Gerando voz*.
4. Painel exibe: transcrição original + idioma detectado, tradução **editável**, seletor de idioma de destino (padrão = idioma salvo da conversa ou o padrão global), player de prévia, **Regerar voz** (refaz só o TTS com o texto editado; trocar idioma refaz tradução + TTS), **Enviar**, **Cancelar**.
5. **Enviar** → `sender.send(mp3Blob)`:
   - **Estratégia A (mic sintético):**
     a. ISOLATED envia ao MAIN (via canal com nonce) o áudio em ArrayBuffer e o comando `arm`.
     b. MAIN mantém override de `navigator.mediaDevices.getUserMedia`: se armado e a requisição pede `audio`, decodifica o mp3 num `AudioContext`, conecta `AudioBufferSourceNode → MediaStreamAudioDestinationNode`, inicia a reprodução e retorna `destination.stream`; desarma. Caso contrário, delega ao original.
     c. ISOLATED clica no botão de microfone do WhatsApp; espera o estado de gravação (seletor do botão de enviar gravação) em até 3 s.
     d. Aguarda `duração + 400 ms` (barra de progresso no painel), clica em enviar.
     e. MAIN reporta `ended`; qualquer timeout ou seletor ausente → aborta gravação (botão descartar, se existir) e cai para B.
   - **Estratégia B (anexo):** cria `File` mp3 e despacha um `drop` com `DataTransfer` na área da conversa; aguarda o preview de mídia e clica em enviar. Toast "Enviado como arquivo de áudio".
   - Falha em B: painel mantém o áudio com **Baixar mp3**.
6. Após envio: salva `targetLang` como idioma da conversa.

### 4.2 Recebimento de áudio

1. `MutationObserver` no painel de mensagens detecta balões de áudio **recebidos** (não os enviados) e injeta botão **Traduzir** (uma vez por `data-id`).
2. Se a conversa tiver **auto-tradução** ligada, dispara automaticamente para áudios novos que aparecem após abrir a conversa (não retroativo ao histórico).
3. Extração do áudio (`receiver.extractAudio`, função isolada e substituível):
   - procura `<audio>` com `src` `blob:` no balão;
   - se não houver: guarda volume, silencia elementos de áudio da página, clica em play, espera o `src` aparecer (até 8 s), pausa, rebobina e restaura o volume;
   - `fetch(blobUrl)` no ISOLATED → Blob → base64.
4. Background: STT. Se `detectedLang == meuIdioma` → card "Já está em {idioma}" com transcrição; fim (sem tradução/TTS).
5. Senão: tradução → TTS com **voz de leitura** → card abaixo do balão: tradução, rótulo `en → pt`, **Ouvir tradução**, **Ver original**. Toca automaticamente quando disparado por clique (não quando auto).
6. Salva `detectedLang` como idioma da conversa (se ela ainda não tiver um definido manualmente).
7. Cache por `data-id` em `chrome.storage.local`: `{transcript, detectedLang, translation, to}`. O áudio traduzido **não** é cacheado; é regenerado ao tocar. Cache com limite de 500 entradas (LRU por timestamp).

### 4.3 Texto

- **Recebido:** ícone 🌐 aparece ao passar o mouse sobre bolhas de texto recebidas; clique traduz para o meu idioma e mostra a tradução abaixo do texto (cache por `data-id`). Com auto-tradução da conversa ligada, textos novos recebidos são traduzidos automaticamente. Se a tradução for idêntica ao original, nada é exibido.
- **Envio:** botão **Traduzir texto** no composer (e atalho `Ctrl+Shift+Enter`): lê o texto do composer, traduz para o idioma da conversa e **substitui** o conteúdo do composer (foco + selecionar tudo + `document.execCommand('insertText')`). O usuário revisa e envia normalmente com Enter. `Ctrl+Z` não é garantido; o texto original fica num tooltip "Original" por 30 s com botão **Restaurar**.

### 4.4 Preferências por conversa

Menu EchoLang no cabeçalho da conversa: idioma de envio, auto-tradução (áudio e texto) on/off. Chave de conversa: id extraído do DOM (`data-id` da conversa ativa quando disponível) com fallback para o título da conversa.

## 5. Configurações

### 5.1 Página de opções

- **Geral:** meu idioma (padrão: idioma do navegador), idioma de destino padrão.
- **Provedor de voz:** ElevenLabs | VoiceStudio. ElevenLabs: chave. VoiceStudio: URL base, chave opcional, bloco CORS (origem da extensão + comandos Docker/desktop), aviso de licença. **Testar conexão**.
- **Vozes:** voz de envio (lista do provedor + "Minha voz clonada" se existir), voz de leitura.
- **Assistente de clonagem:** texto sugerido para leitura (no idioma do usuário), gravação de ~60 s com medidor de nível e timer, prévia, nome da voz, enviar → salva `voiceId`. Aviso: na ElevenLabs exige plano pago.
- **Tradução:** Gemini | OpenAI | Claude | OpenAI-compatível local; chave; modelo (editável, com padrão); URL base (só no local). **Testar**.
- **Privacidade:** texto explicando o fluxo de dados (direto ao provedor escolhido, nada passa por servidores do autor); botões **Limpar cache** e **Apagar todos os dados**.

### 5.2 Popup

Status dos provedores (OK / não configurado / erro do último teste), meu idioma (troca rápida), link para opções, link "Abrir WhatsApp Web".

### 5.3 Storage

`chrome.storage.local` (nunca `sync`):
- `settings`: `{ myLang, defaultTargetLang, voice: {provider, elevenlabs: {apiKey}, voicestudio: {baseUrl, apiKey}}, translate: {provider, gemini: {apiKey, model}, openai: {apiKey, model}, anthropic: {apiKey, model}, local: {baseUrl, model, apiKey?}}, sendVoiceId, readVoiceId, clonedVoice?: {id, name, provider} }`
- `chats`: `Record<chatKey, { targetLang?, targetLangSource: "manual"|"detected", auto: boolean }>`
- `cache`: `Record<messageId, {...; ts}>`

## 6. i18n

`chrome.i18n` com `_locales/pt_BR`, `en`, `es` (`default_locale: en`). Todas as strings de UI (popup, options, UI injetada, toasts, erros) vêm de `messages.json`. Nome e descrição da extensão também localizados.

## 7. Tratamento de erros

`ProviderError` com `kind`: `auth | quota | rate_limit | network | cors | empty | timeout | bad_response`, `provider` e `stage` (`stt | translate | tts | clone | list`).

| Situação | Comportamento |
|---|---|
| Chave ausente | Bloqueia ação; toast com botão **Abrir configurações** |
| 401/403 de auth | "Chave {provedor} inválida" + **Abrir configurações** |
| 403 CORS do VoiceStudio | Instrução de `OMNIVOICE_ALLOWED_ORIGINS` com origem copiável |
| 402 / cota | "Sem créditos em {provedor}" |
| 429 | 1 retry após 2 s; depois erro |
| Rede / servidor local fora | "Não consegui falar com {provedor} em {url}" |
| STT vazio | "Não entendi o áudio, grave de novo" |
| Timeout (30 s por etapa; 60 s para TTS longo) | Cancela e informa a etapa |
| Seletor ausente no envio A | Fallback B automático |
| B falha | **Baixar mp3** no painel |
| Extração de áudio recebido falha | Botão vira "Tentar de novo" |
| Permissão de microfone negada | Instrução para liberar o microfone para web.whatsapp.com |

Logs: `console.debug` com prefixo `[EchoLang]`, nunca contendo chaves ou conteúdo das mensagens.

## 8. Segurança e privacidade

- Chaves só em `chrome.storage.local`, só lidas pelo background e pela página de opções.
- Canal MAIN↔ISOLATED: mensagens com `source: "echolang"` + nonce gerado por sessão; MAIN ignora mensagens sem nonce válido. O MAIN só recebe bytes de áudio, nunca chaves.
- `host_permissions`: `https://web.whatsapp.com/*`, `https://api.elevenlabs.io/*`, `https://generativelanguage.googleapis.com/*`, `https://api.openai.com/*`, `https://api.anthropic.com/*`, `http://127.0.0.1/*`, `http://localhost/*`. URLs base locais fora de loopback exigem `optional_host_permissions` (`<all_urls>`) solicitadas em runtime ao salvar.
- Sem analytics, sem telemetria.

## 9. Testes

- **Unitários (Vitest):** pipeline com providers fake (incluindo "mesmo idioma, pula tradução"); adaptadores de voz e tradução com `fetch` mockado (sucesso, 401, 402, 403-CORS, 429 com retry, timeout, resposta vazia); prompt builder; storage (prefs por chat, LRU do cache); `audio.ts`; mapeamento de erros.
- **Seletores:** fixtures HTML do WhatsApp Web (conversa com áudio recebido, áudio enviado, texto recebido, composer, estado de gravação) testados com happy-dom contra `selectors.ts`.
- **Integração do canal:** teste do mic-bridge com `getUserMedia` mockado (armado/desarmado, nonce inválido ignorado).
- **E2E manual:** checklist em `docs/TESTING.md` cobrindo envio A, fallback B, recebimento manual e auto, texto recebido/enviado, clonagem, cada provedor, erros de chave, CORS do VoiceStudio, troca de idioma da UI.
- Build: `wxt build` sem erros e `tsc --noEmit` limpo.

## 10. Riscos conhecidos

1. **Seletores do WhatsApp Web mudam.** Mitigação: tudo em `selectors.ts`, seletores com múltiplos candidatos (aria-label, data-icon, data-testid), fixtures de teste, fallback B.
2. **Extração de áudio recebido** depende de o WhatsApp criar o `blob:` ao tocar. Isolada em `extractAudio` para troca de estratégia.
3. **Banimento:** automação de UI no WhatsApp Web pode violar os termos. Ação é sempre iniciada pelo usuário (exceto auto-tradução, que só lê). README informa o risco.
4. **VoiceStudio:** campos multipart não documentados (confirmar em instância real); CORS exige configuração do usuário.
