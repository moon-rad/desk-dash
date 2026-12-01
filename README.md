# Desk Dash

Dashboard ambiente configurável para celular antigo de mesa (alvo: Redmi Note 8). Segunda tela do relógio ambiente: informação de relance, visual elegante, moderno e minimalista.

## Usar agora

**[Abrir o Desk Dash](https://moon-rad.github.io/desk-dash/)** — um link só, sem loja de apps. O app se adapta sozinho à tela (celular em pé, celular deitado ou notebook).

| Onde | Como instalar | Observações |
|---|---|---|
| Notebook (Windows, ChromeOS, Mac, Linux) | Abra o link no Chrome ou Edge e clique em **Instalar** na barra de endereço, ou em Config › Versão › Instalar | Abre em janela própria, funciona offline e atualiza sozinho |
| Android (navegador) | Abra o link no Chrome › menu › **Instalar app** | Mesma versão da web |
| Android (app completo) | Baixe o `desk-dash.apk` em [Releases](https://github.com/moon-rad/desk-dash/releases/latest) | Lê qualquer player de música do aparelho, voz nativa e notificações do sistema |
| iPhone / iPad | Abra o link no Safari › Compartilhar › **Adicionar à Tela de Início** | Mesma versão da web |

Música na versão web: conecte o Spotify em Config › Contas (mostra e controla o que toca em qualquer aparelho da conta; os controles exigem Premium). No APK o card lê qualquer player sem login.

## Funcionalidades

**Base**
- Relógio e data
- Resumo do dia em uma frase
- Clima atual, com modo opcional de previsão dos próximos 3 dias
- Chips do dia: fase da lua, nascer e pôr do sol, qualidade do ar

**Cards**
- Música: tocando agora, capa, play/pause, próxima (qualquer player no APK; Spotify na versão web)
- Agenda: próximos compromissos do Google Agenda
- Próxima reunião: dia e hora
- Gmail: não lidos e remetentes importantes
- Tarefas via Notion
- Lembretes recorrentes (contas, pet, plantas, rotina da casa)
- Contagem regressiva (Natal, aniversários, prazos)
- Temporizador / Pomodoro

**Voz**
- Botão de falar, com escolha entre Alfred e Claude
- Resposta na tela, com opção de resposta falada

**Configuração**
- Ligar, desligar e reordenar cada card
- Escolha de estilo e de modo dia/noite (automático pelo pôr do sol, ou manual)
- Contas conectadas, cidade, tela sempre ligada, formato da hora (24h ou AM/PM)

**Fora do escopo:** esportes ao vivo, cotações, GitHub, Google Tasks, métricas de planilha.

## Estilos (temas)

Mesmas telas e funções em quatro estilos visuais, com modo dia e noite:

1. **Gradiente e vidro:** degradê suave, cartões translúcidos, tipografia fina. Noite em roxo escuro com detalhes laranja.
2. **Neumorfismo:** relevo suave, tons cinza-azulados (dia) e ardósia (noite), detalhes índigo e microfone coral.

3. **8 bits:** visual de pixel art, com fontes e bordas retrô.
4. **Rádio relógio:** fundo preto e dígitos de 7 segmentos em LED vermelho (duplo toque no relógio).

Cores, bordas e sombras ficam em variáveis; cada estilo é um tema trocável nas configurações.

## Decisões técnicas

- App web instalável (PWA) publicado no GitHub Pages, e o mesmo app empacotado em APK para Android.
- Card de música universal: o APK usa o acesso às notificações do Android para ler a mídia em reprodução e acionar os controles de mídia (Spotify, Amazon Music, YouTube Music etc.), sem exigir Premium. Na versão web, o card usa a Web API do Spotify (login PKCE, sem Client Secret).
- Clima, lua, nascer/pôr do sol e qualidade do ar: Open-Meteo e cálculo local, sem login.
- Google Agenda, Gmail, Notion e voz: um intermediário pessoal em Google Apps Script (`backend/`, guia em `backend/LEIA-ME.md`), que guarda as chaves. O login do Google não funciona dentro de WebView, por isso esse caminho.
- Voz: reconhecimento nativo do Android (pt-BR) e resposta falada; Alfred (endereço configurável) e Claude.
- Desempenho no Redmi Note 8: vidro simulado com transparência (sem blur real); neumorfismo com texto de contraste reforçado.
- Permissões do Android: microfone e acesso às notificações. Localização só se for usado GPS.

## Segurança

O repositório é público. Chaves, tokens e Client Secrets nunca entram no código: ficam só no dispositivo ou no intermediário.

## Status

Em uso diário. Versão web instalável e APK Android publicados a partir deste repositório.
