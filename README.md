# Desk Dash

Dashboard ambiente configurável para celular antigo de mesa (alvo: Redmi Note 8). Segunda tela do relógio ambiente: informação de relance, visual elegante, moderno e minimalista.

## Funcionalidades

**Base**
- Relógio e data
- Resumo do dia em uma frase
- Clima atual, com modo opcional de previsão dos próximos 3 dias
- Chips do dia: fase da lua, nascer e pôr do sol, qualidade do ar

**Cards**
- Música: tocando agora, capa, play/pause, próxima (qualquer player, via APK)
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
- Contas conectadas, cidade, tela sempre ligada, relógio grande, segundos

**Fora do escopo:** esportes ao vivo, cotações, GitHub, Google Tasks, métricas de planilha.

## Estilos (temas)

Mesmas telas e funções, dois estilos visuais, cada um com modo dia e noite:

1. **Gradiente e vidro:** degradê suave, cartões translúcidos, tipografia fina. Noite em roxo escuro com detalhes laranja.
2. **Neumorfismo:** relevo suave, tons cinza-azulados (dia) e ardósia (noite), detalhes índigo e microfone coral.

Cores, bordas e sombras ficam em variáveis; cada estilo é um tema trocável nas configurações.

## Decisões técnicas

- App web (PWA) empacotado em APK, no mesmo modelo do relógio ambiente.
- Card de música universal: o APK usa o acesso às notificações do Android para ler a mídia em reprodução e acionar os controles de mídia (Spotify, Amazon Music, YouTube Music etc.), sem exigir Premium. Não funciona na versão PWA.
- Clima, lua, nascer/pôr do sol e qualidade do ar: Open-Meteo e cálculo local, sem login.
- Google Agenda, Gmail, Notion e voz: um intermediário pessoal em Google Apps Script (`backend/`, guia em `backend/LEIA-ME.md`), que guarda as chaves. O login do Google não funciona dentro de WebView, por isso esse caminho.
- Voz: reconhecimento nativo do Android (pt-BR) e resposta falada; Alfred (endereço configurável) e Claude.
- Desempenho no Redmi Note 8: vidro simulado com transparência (sem blur real); neumorfismo com texto de contraste reforçado.
- Permissões do Android: microfone e acesso às notificações. Localização só se for usado GPS.

## Segurança

O repositório é público. Chaves, tokens e Client Secrets nunca entram no código: ficam só no dispositivo ou no intermediário.

## Status

Funcionalidades completas: dois estilos (gradiente e neumorfismo), cartões configuráveis, integrações via intermediário e voz. Falta apenas testar no aparelho e ligar o Alfred.
