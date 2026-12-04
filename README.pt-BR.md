<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo.png">
  <img src="docs/assets/logo-light.png" alt="EchoLang" width="220">
</picture>

### Converse com qualquer pessoa no WhatsApp Web, no idioma dela, com a sua própria voz.

[![Chrome MV3](https://img.shields.io/badge/Chrome-MV3-1daa61?logo=googlechrome&logoColor=white)](#-instalação)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)](tsconfig.json)
[![WXT](https://img.shields.io/badge/feito%20com-WXT-67d55e)](https://wxt.dev)
[![Sem backend](https://img.shields.io/badge/backend-nenhum-111b21)](#-privacidade)
[![UI](https://img.shields.io/badge/UI-EN%20%C2%B7%20PT%20%C2%B7%20ES-008069)](public/_locales)

[English](README.md) · **Português**

</div>

---

EchoLang é uma extensão de navegador para o **WhatsApp Web**. Você grava um áudio no seu idioma, e ele chega para a outra pessoa como um áudio de verdade do WhatsApp, **no idioma dela** e **com a sua voz clonada**. O que ela manda para você, áudio ou texto, é traduzido com um clique ou automaticamente.

É gratuita e **não tem servidor**. Você usa as suas próprias chaves de API, que ficam no seu navegador. Áudio e texto vão direto do seu navegador para os provedores que você escolher.

## ✨ Recursos

| | |
|---|---|
| 🎙️ **Áudios traduzidos** | Fale no seu idioma, e o EchoLang envia um áudio nativo no idioma da outra pessoa. Se quiser, revise e edite o texto antes. |
| 🧬 **A sua voz** | Clone sua voz lendo um texto por cerca de um minuto, ou escolha qualquer voz pronta. |
| 🎭 **Emoção** | Com o **Eleven v4** da ElevenLabs, a IA coloca tags como `[laughs]` ou `[excited]` onde a sua mensagem mostra isso, e a sua voz interpreta. |
| 🧹 **Fala limpa** | A IA corrige erros de transcrição, vícios de linguagem e repetições antes de a sua voz falar. |
| 🎧 **Entenda os áudios recebidos** | O botão **Traduzir** embaixo de cada áudio mostra a transcrição e a tradução, e lê a tradução em voz alta no seu idioma. |
| 💬 **Texto nos dois sentidos** | Traduza textos recebidos e traduza o que você digitou antes de enviar (`Ctrl+Shift+Enter`). |
| 🔁 **Tradução automática por conversa** | Ligue uma vez, e cada mensagem nova daquela conversa já chega traduzida. |
| 🧠 **Escolha sua IA** | Gemini, OpenAI, Claude, qualquer proxy compatível com OpenAI ou Anthropic, ou um modelo local (Ollama, LM Studio). Os modelos são listados sozinhos. |
| 🎨 **Parece nativo** | Visual do próprio WhatsApp, claro e escuro, seguindo o tema que você usa. |
| 🌍 **3 idiomas** | Interface em português, inglês e espanhol. |

## ⚙️ Como funciona

```mermaid
flowchart LR
    A[🎙️ Você fala] --> B[Fala para texto<br/><sub>ElevenLabs / VoiceStudio</sub>]
    B --> C[Tradução<br/><sub>Gemini · OpenAI · Claude · proxy · local</sub>]
    C --> D[Texto para fala<br/><sub>sua voz clonada</sub>]
    D --> E[📨 Áudio nativo<br/>do WhatsApp]
```

O EchoLang toca o áudio gerado **dentro do gravador do próprio WhatsApp**, então a mensagem chega como áudio de verdade, não como arquivo. Se isso falhar, ele anexa o áudio como MP3 e avisa você.

| Função | Provedores |
|---|---|
| Transcrição, voz e clonagem | [ElevenLabs](https://elevenlabs.io) (nuvem) ou [VoiceStudio](https://github.com/debpalash/voicestudio) (local, código aberto) |
| Tradução | Google Gemini, OpenAI, Anthropic Claude, proxy / revendedor de tokens, ou um servidor local compatível com OpenAI |

> [!WARNING]
> O EchoLang automatiza ações no WhatsApp Web, e o WhatsApp pode restringir contas que usam automação. Use por sua conta e risco.

## 📦 Instalação

Você precisa de **Node.js 20+** e **Chrome ou Edge 116+**.

```bash
git clone https://github.com/SYNKOD3/EchoLang.git
cd EchoLang
npm install
npm run build
```

1. Abra `chrome://extensions` e ligue o **Modo do desenvolvedor**.
2. Clique em **Carregar sem compactação** e escolha a pasta `.output/chrome-mv3`.
3. A página de configurações abre sozinha. Depois, você a reabre pelo ícone do EchoLang → ⚙.

## 🔧 Configuração

### 1. Provedor de voz

<details open>
<summary><b>ElevenLabs</b> (nuvem, mais simples)</summary>

1. Crie uma chave em <https://elevenlabs.io/app/settings/api-keys>. Ela começa com `sk_`; o *ID da chave*, que aparece ao lado, não funciona.
   Se restringir a chave, libere **Text to Speech**, **Speech to Text** e **Voices** (leitura, e escrita para clonar).
2. Cole em **Configurações → Provedor de voz → Chave de API** e clique em **Testar**.
3. Escolha o **modelo de voz**. O padrão é o **Eleven v4**, o mais expressivo, que aceita tags de emoção. O **Eleven v4 Turbo** é mais rápido. Se o seu plano não tiver acesso ao v4, use o **Multilingual v2**.
4. A clonagem de voz exige um plano pago (Starter ou superior).

</details>

<details>
<summary><b>VoiceStudio</b> (local, código aberto)</summary>

1. Rode o VoiceStudio, por exemplo com Docker:
   ```bash
   docker run -d --name voicestudio -p 127.0.0.1:3900:3900 \
     -e OMNIVOICE_ALLOWED_ORIGINS=chrome-extension://<id-da-sua-extensao> \
     -e OMNIVOICE_DATA_DIR=/app/omnivoice_data -v omnivoice-data:/app/omnivoice_data \
     ghcr.io/debpalash/voicestudio:stable
   ```
2. O VoiceStudio só aceita origens liberadas. A página de configurações mostra **a origem exata da sua extensão** e os comandos prontos para copiar, para Docker e para o app de desktop.
3. Informe a URL do servidor (padrão `http://127.0.0.1:3900`) e clique em **Testar**.
4. Os pesos padrão do OmniVoice têm licença CC-BY-NC, ou seja, só para uso não comercial.

</details>

### 2. Vozes

- Clique em **Carregar vozes** e escolha a voz dos seus áudios e a voz que lê as mensagens recebidas para você.
- **Clonar minha voz:** leia o texto de exemplo em voz alta por cerca de um minuto e clique em **Criar voz**. Ela já fica selecionada para os seus áudios.

### 3. Provedor de tradução

Escolha o provedor e cole a chave. A lista de modelos carrega sozinha, e um modelo adequado já vem selecionado.

| Provedor | Chave | Observações |
|---|---|---|
| Gemini | <https://aistudio.google.com/apikey> | tem camada gratuita |
| OpenAI | <https://platform.openai.com/api-keys> | |
| Claude | <https://console.anthropic.com/settings/keys> | |
| Proxy | a chave do seu revendedor | qualquer URL que venda GPT e/ou Claude. O EchoLang detecta se cada modelo fala o formato OpenAI (`/v1/chat/completions`) ou Anthropic (`/v1/messages`) e lembra disso. |
| Local | nenhuma | **Ollama:** `ollama pull llama3.1`, URL `http://localhost:11434/v1`. Se der HTTP 403, reinicie com `OLLAMA_ORIGINS=chrome-extension://*`. **LM Studio:** `http://localhost:1234/v1`. |

Para servidores fora de `localhost`, o Chrome pede permissão quando você salva a URL.

## 💬 Uso

Abra <https://web.whatsapp.com> e uma conversa. A **logo do EchoLang** aparece na barra de mensagem, ao lado do microfone do WhatsApp. Clique nela para abrir a barra do EchoLang:

| Ícone | O que faz |
|---|---|
| ⚙ | Configurações |
| **EN** | O idioma para o qual suas mensagens são traduzidas nesta conversa. Clique para trocar o idioma e para ligar ou desligar a **tradução automática** das mensagens recebidas. O EchoLang também aprende o idioma pelas mensagens do contato. |
| 文A | Traduz o texto que você digitou (`Ctrl+Shift+Enter`). O aviso que aparece permite restaurar o original. |
| 🎙 | Grava um áudio traduzido. Clique em ➤ para parar e enviar. |

- **Envio:** por padrão é direto. Parou de gravar, o áudio traduzido é enviado. Para conferir antes, ligue **Configurações → Revisar antes de enviar**. Aí aparece uma prévia onde você edita a tradução, troca o idioma, regenera e ouve a voz antes de enviar.
- **Recebimento:** clique em **Traduzir** embaixo de um áudio ou texto, ou ligue a tradução automática da conversa. Áudios traduzidos automaticamente ficam marcados como ouvidos.

## 🔒 Privacidade

- Sem servidor do EchoLang, sem analytics, sem contas.
- As chaves ficam em `chrome.storage.local`, só na sua máquina.
- Áudio e texto vão apenas para os provedores que você configurou, direto do seu navegador.
- As traduções ficam em cache local, para você não pagar duas vezes pela mesma mensagem. Dá para limpar o cache ou apagar tudo na página de configurações.

A política completa está em [PRIVACY.md](PRIVACY.md).

## 🛠️ Desenvolvimento

```bash
npm run dev       # Chrome com hot reload (ID fixo da extensão de dev)
npm test          # testes unitários (Vitest + happy-dom)
npm run compile   # checagem de tipos (TypeScript strict)
npm run build     # build de produção em .output/chrome-mv3
npm run zip       # zip pronto para a loja
```

```
entrypoints/
  background.ts            service worker: toda chamada de rede acontece aqui
  page-bridge.content.ts   mundo da página: injeta o áudio gerado no gravador do WhatsApp
  whatsapp.content.ts      mundo isolado: UI e fluxos dentro do WhatsApp Web
  options/  popup/         página de configurações e popup da barra
lib/
  providers/               ElevenLabs, VoiceStudio, Gemini, OpenAI, Claude, proxy, local
  wa/                      integração com o WhatsApp: seletores, ponte, envio, fluxos
  wa/ui/                   componentes em Shadow DOM (sem innerHTML, compatível com Trusted Types)
tests/                     testes Vitest + fixtures do DOM do WhatsApp
```

**Quando o WhatsApp muda a interface:** o EchoLang encontra os controles por `data-testid`, títulos de SVG, `data-icon` e `aria-label`s localizados, tudo em [`lib/wa/selectors.ts`](lib/wa/selectors.ts). Cole o [`scripts/wa-dom-probe.js`](scripts/wa-dom-probe.js) no console do DevTools no WhatsApp Web. Ele copia um relatório da estrutura, sem texto de mensagens e com os números mascarados, que mostra o que atualizar. O checklist manual está em [`docs/TESTING.md`](docs/TESTING.md).

### Publicar na Chrome Web Store

1. `npm run zip`. Os builds de produção não incluem o `key` do manifest, porque a loja o rejeita.
2. Envie `.output/echolang-<versão>-chrome.zip` e use o [PRIVACY.md](PRIVACY.md) como política de privacidade.
3. Copie a chave pública da loja para `keys/public-key.txt`, para que os builds de dev usem o mesmo ID da extensão da loja.

## ❓ Problemas comuns

| Problema | Solução |
|---|---|
| "API key ID used as API key" (ElevenLabs) | Cole a chave que começa com `sk_`, não o ID dela. |
| Aparece "Texto traduzido", mas nada mudou | O idioma da conversa é o seu próprio idioma. Escolha o idioma da outra pessoa no menu **EN**. |
| A logo do EchoLang não aparece no WhatsApp | Recarregue a extensão e depois a aba do WhatsApp. Se o WhatsApp mudou o layout, rode o probe do DOM e abra uma issue com o relatório. |
| Ollama retorna 403 | Inicie o Ollama com `OLLAMA_ORIGINS=chrome-extension://*`. |

---

<div align="center">
<sub>O EchoLang não tem relação com o WhatsApp nem com a Meta.</sub>
</div>
