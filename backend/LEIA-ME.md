# Intermediário pessoal do Desk Dash

Um pequeno script do Google (Apps Script) que roda na **sua** conta e entrega ao app a sua Google Agenda e o seu Gmail (só leitura). Não precisa de chave nenhuma além do token que o próprio script gera.

## Passo a passo

1. Abra https://script.google.com e crie um **novo projeto**. Dê o nome "Desk Dash".
2. Apague o código padrão e cole todo o conteúdo de `backend/desk-dash.gs`. Salve.
3. Na barra de cima, escolha a função **setup** e clique em **Executar**. Autorize o acesso quando o Google pedir (Agenda e Gmail). Se aparecer "O Google não verificou este app", clique em **Avançado › Acessar Desk Dash**: o aviso é esperado, porque o script é seu.
4. No **Registro de execução**, copie o token da linha "COPIE ESTE TOKEN E COLE NO DESK DASH".
5. **Implantar › Nova implantação › App da Web**. Executar como: **Eu**. Quem tem acesso: **Qualquer pessoa**. Copie o endereço que termina em `/exec`.
6. No app: **Configurações › Contas › Intermediário › Conectar**. Cole o endereço e o token e toque em **Testar e salvar**.

## Segurança

- O endereço só responde se o token estiver certo.
- O Gmail é só lido: contagem de não lidos, as 5 mensagens mais recentes e o texto da mensagem que você abrir no app. O script não envia, não apaga e não marca nada como lido. O Google descreve esse acesso como amplo, mas o código é seu e só usa leitura.
- Para trocar o token: apague a propriedade `TOKEN` (Configurações do projeto › Propriedades do script), rode `setup` de novo e atualize o app.
- Ao editar o script, faça uma **nova implantação** (ou "Gerenciar implantações › Editar › Nova versão") para valer.
