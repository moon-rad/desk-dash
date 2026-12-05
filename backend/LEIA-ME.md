# Intermediário pessoal do Desk Dash

Um pequeno script do Google (Apps Script) que roda na **sua** conta e entrega ao app: Google Agenda, Gmail (só leitura), Notion e a voz (Claude). As chaves ficam nas "Propriedades do script", nunca no app nem no repositório.

## Passo a passo

1. Abra https://script.google.com e crie um **novo projeto**. Dê o nome "Desk Dash".
2. Apague o código padrão e cole todo o conteúdo de `backend/desk-dash.gs`.
3. Na barra de cima, escolha a função **setup** e clique em **Executar**. Autorize o acesso quando o Google pedir (Agenda, Gmail e conexões externas). O aviso "app não verificado" é esperado: o script é seu.
4. Abra **Execuções** (ou Registro de execução) e copie o valor de **TOKEN** que aparece.
5. Em **Configurações do projeto > Propriedades do script**, adicione, se quiser usar:
   - `NOTION_TOKEN` e `NOTION_DB`: token da integração do Notion e o ID do banco de tarefas (compartilhe o banco com a integração).
   - `CLAUDE_KEY`: chave da API do Claude. Opcional: `CLAUDE_MODEL` (padrão `claude-sonnet-4-5`).
   - `TUYA_ENDPOINT`, `TUYA_ACCESS_ID`, `TUYA_ACCESS_SECRET` e `TUYA_UID`: casa inteligente (luzes do Smart Life), hoje desligada no app. Vêm do projeto de nuvem em platform.tuya.com.
6. **Implantar > Nova implantação > App da Web**. Executar como: **Eu**. Quem tem acesso: **Qualquer pessoa**. Copie o endereço que termina em `/exec`.
7. No app: **Config > Contas > Conectar**. Cole o endereço e o token e toque em **Testar e salvar**.

## Segurança

- O endereço só responde se o token estiver certo.
- O Gmail é lido apenas (contagem e 5 remetentes não lidos). O Google descreve esse acesso como amplo, mas o código é seu e só usa leitura.
- Para trocar o token: apague a propriedade `TOKEN`, rode `setup` de novo e atualize o app.
- Ao editar o script, faça uma **nova implantação** (ou "Gerenciar implantações > Editar > Nova versão") para valer.
