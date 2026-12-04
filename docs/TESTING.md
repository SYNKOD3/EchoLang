# Checklist de testes manuais

Os testes automáticos (`npm test`) cobrem provedores, storage, mensagens, seletores, a ponte com a página e o envio. Esta lista cobre o que só dá para ver no WhatsApp Web de verdade. Rode antes de cada versão.

**Preparação:**
- `npm run build`, depois carregue `.output/chrome-mv3` em `chrome://extensions`.
- Tenha duas contas de WhatsApp, ou peça ajuda a alguém para receber e enviar mensagens.

## 0. Seletores

- [ ] Abra uma conversa, cole `scripts/wa-dom-probe.js` no console (F12) e confira:
  - `#main`, o footer e o composer foram encontrados;
  - existem mensagens recebidas (`incoming > 0`);
  - os `data-icon` do footer e do áudio recebido aparecem nas listas `ICONS` de `lib/wa/selectors.ts`.
- [ ] Comece a gravar um áudio pelo WhatsApp e rode o script de novo. Os ícones de apagar e enviar da gravação devem estar em `ICONS.cancelRecording` / `ICONS.send`.

## 1. Configuração

- [ ] A página de configurações abre sozinha na primeira instalação.
- [ ] ElevenLabs: chave válida dá ✓ em **Testar conexão** e **Carregar vozes** lista as vozes.
- [ ] ElevenLabs: chave inválida mostra "Chave de API inválida…".
- [ ] VoiceStudio sem a origem liberada mostra o erro de CORS com a explicação. Depois de liberar com o comando copiado e reiniciar, aparece ✓.
- [ ] Gemini, OpenAI, Claude e local (Ollama): **Testar conexão** dá ✓ com chave e modelo válidos e erro claro com chave errada.
- [ ] Clonagem: gravar menos de 30 s mostra o aviso; com 1 minuto, **Criar voz** cria a voz e a seleciona como voz dos áudios.
- [ ] O popup mostra ✓ ou ✗ para voz e tradução, e trocar "Meu idioma" no popup reflete nas configurações.
- [ ] **Limpar cache** e **Apagar todos os dados** funcionam (o segundo pede confirmação).

## 2. Envio de áudio traduzido

- [ ] A barra EchoLang aparece acima do canto direito da caixa de mensagem, some sem conversa aberta e acompanha o redimensionamento da janela.
- [ ] 🎤 → falar → 🎤 de novo mostra o painel com "Você disse", a tradução editável e a prévia de áudio.
- [ ] Trocar o idioma no painel refaz a tradução e a voz, e o idioma fica salvo para a conversa.
- [ ] Editar o texto e clicar **Regerar voz** gera a prévia nova.
- [ ] Editar o texto e clicar **Enviar** direto envia a versão editada.
- [ ] **Enviar** chega como **mensagem de voz nativa** (onda sonora, não arquivo), com a duração certa e sem cortar o começo nem o fim.
- [ ] O destinatário ouve a voz escolhida ou a clonada.
- [ ] Fallback B: com o seletor do mic quebrado de propósito (por exemplo, trocando `ICONS.mic` por um nome inexistente), o áudio vai como arquivo MP3 e aparece o toast avisando.
- [ ] Cancelar durante a gravação, a tradução ou a revisão fecha tudo sem enviar nada.
- [ ] Trocar de conversa com o painel aberto fecha o painel.
- [ ] Microfone bloqueado mostra a mensagem de microfone bloqueado.

## 3. Recebimento

- [ ] Áudio recebido mostra o botão **Traduzir**. Ao clicar: "Lendo o áudio…", depois "Transcrevendo e traduzindo…", depois o card `EN → PT` com a tradução, e a tradução toca.
- [ ] **Ouvir tradução** toca de novo; **Ver original** mostra a transcrição.
- [ ] Áudio que nunca foi baixado também funciona (o EchoLang baixa antes).
- [ ] Áudio já no meu idioma mostra "Já está em …" com a transcrição.
- [ ] Texto recebido: o botão aparece ao passar o mouse; a tradução aparece no card.
- [ ] Recarregar a página mantém as traduções do cache.
- [ ] Ligar a tradução automática na conversa e receber um áudio novo e um texto novo: os dois são traduzidos sozinhos e a voz **não** toca. As mensagens antigas não são traduzidas.
- [ ] Depois de receber um áudio em espanhol, o idioma da conversa (🌐) vira ES, a menos que você tenha escolhido outro manualmente.

## 4. Texto digitado

- [ ] Digitar "bom dia, tudo bem?" e apertar `Ctrl+Shift+Enter` (ou o botão 文A) troca o texto pela tradução. **Restaurar original** no toast volta o texto.
- [ ] Enter depois da tradução envia o texto traduzido normalmente.

## 5. Idiomas da interface

- [ ] Com o Chrome em português, inglês e espanhol (`chrome://settings/languages`, depois reiniciar), as configurações, o popup e a interface no WhatsApp aparecem no idioma certo e sem chaves cruas (do tipo `opt_title`).
- [ ] Tema escuro do WhatsApp: a barra, o painel e os cards ficam legíveis.

## 6. Recuperação

- [ ] Recarregar a extensão com o WhatsApp aberto não quebra a página; depois de recarregar o WhatsApp, tudo volta.
- [ ] Sem internet, aparece um erro claro e **Tentar de novo** funciona quando a conexão volta.
