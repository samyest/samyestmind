# RFC 0013 — Excluir a conta e convite que vence

- **Estado:** implementada e com o SQL aplicado; falta excluir uma conta de teste em produção
- **Requisitos:** SEC-046 e SEC-099

## Problema

Qualquer pessoa pode criar conta, e desde a página `/app` o endereço é divulgado. Para sair, só
pedindo por email; a LGPD dá esse direito e as lojas pedem o botão dentro do app. E o código de
convite não vencia nem limitava tentativas: um código esquecido abria o projeto para sempre.

## Excluir a conta

- Fica em **Configurações → Conta**. A janela diz o que some e pede a senha.
- `POST /api/conta/excluir` confere a sessão e a senha, chama `preparar_exclusao_conta()`, apaga
  os arquivos pela API de Storage, revoga o Google e, por último, apaga o usuário. O resto sai
  por `on delete cascade`. Falhou no meio? A conta continua e dá para repetir.
- É na hora e sem volta: não há período de espera nem cópia guardada pelo app.

| O quê | O que acontece |
|---|---|
| Tarefas pessoais, rotinas, metas, perfil, fotos, Saúde, credencial do Google | Apagados |
| Projetos da pessoa | Apagados para todo mundo; a janela lista os que têm outras pessoas |
| Tarefas que outras pessoas criaram nesses projetos | Voltam a ser privadas de cada uma, como ao excluir um projeto |
| Tarefas que ela criou no projeto de outra pessoa | Ficam, no nome do dono do projeto |
| Comentários dela | Apagados |
| Mensagens dela no projeto de outra pessoa | Ficam sem nome ("Ex-membro") e sem foto |
| Eventos já criados no Google Agenda | Ficam na agenda da pessoa |

## Convite por código

- Vale 7 dias. Quem define é um gatilho no banco; o valor mandado pelo navegador é ignorado.
- Os códigos que já existiam ganham 7 dias a partir do dia em que o SQL rodar.
- Dez erros em 15 minutos travam novas tentativas daquela conta.
- Convite por email não vence: só serve para quem entra com aquele email.

## Fora do escopo

Passar o projeto para outra pessoa antes de sair, baixar uma cópia dos dados e escolher o prazo
do convite.
