# RFC 0014 — Lembretes com o site fechado

- **Estado:** fase 1 (site) construída; falta aplicar o SQL e as chaves e testar com aparelhos de
  verdade. A fase 2 (aplicativos) não começou
- **Requisitos novos:** SEC-100 a SEC-103; muda o SEC-001

## Problema

O alarme de hoje é um relógio dentro da página: confere a cada 20 segundos e só existe com o site
aberto. No celular, a pessoa marca a tarefa das 15h, fecha o site e não é avisada.

## O que foi decidido

| # | Decisão |
|---|---|
| 1 | Começa pelo site: iPhone (fixado na tela de início, iOS 16.4 ou mais novo), Android e computador. Os aplicativos ficam para a fase 2. |
| 2 | Avisa o que tem dia e hora: tarefas pessoais, rotinas, eventos de projeto (para o dono e todos os membros) e tarefas de projeto para a pessoa responsável. Chat e chamada ficam de fora. |
| 3 | Padrão de 10 minutos antes, trocável nas Configurações e em cada item: na hora, 10 min, 30 min, 1 hora, 1 dia ou sem aviso. |
| 4 | O que veio do Google (`from_google`) não avisa, a não ser que a pessoa ligue naquele item. O que foi criado aqui avisa, mesmo que também vá para o Google. |
| 5 | Resumo do dia desligado por padrão; quem liga escolhe a hora (começa em 8h). Dia sem nada pendente não manda resumo. |
| 6 | O aviso mostra o nome e o horário, com opção de esconder o nome. O toque abre o item. |

## Como a pessoa usa

**Configurações → Lembretes**, uma aba nova:

- **Avisar neste aparelho.** O pedido de permissão só aparece depois desse toque.
- Antecedência padrão, resumo do dia e hora dele, esconder o nome na tela bloqueada.
- **Mandar um teste**, para a pessoa ver o aviso chegar na hora.

Quando não dá para ligar, a tela diz por quê e o que fazer: no iPhone sem fixar, abre o passo a
passo que já existe; com a permissão bloqueada, explica onde liberar; dentro dos aplicativos, diz
que por enquanto é pelo site.

**Na tarefa, no evento e na rotina**, um campo "Aviso" ao lado da hora. Sem hora, ele não aparece.
A escolha é de cada pessoa: desligar o aviso de uma reunião do projeto não desliga o dos outros.

**O aviso:** "Reunião com o cliente" e, embaixo, "Às 15:00, em 10 minutos". Com o nome escondido:
"Você tem um compromisso" e a hora. O resumo: "Você tem 4 tarefas hoje". Chega em todos os
aparelhos em que a pessoa ligou. Se o item foi apagado antes do toque, o site abre em Hoje.

## Como funciona

```
Supabase, a cada minuto (pg_cron)
  └─ tem algo para avisar agora? não → para aqui
       └─ sim → chama POST /api/lembretes/enviar (pg_net, com segredo)
            └─ reserva os avisos no banco, criptografa e manda
                 └─ Apple / Google / Mozilla / Microsoft → aparelho → sw.js mostra
```

O cron da Vercel no plano grátis roda uma vez por dia, por isso o relógio fica no Supabase. A
Vercel só é chamada quando há aviso: no pior caso, 43 mil chamadas por mês, de 1 milhão incluído.

### Quando avisa

- O banco guarda a hora sem fuso. O site salva o fuso sempre que abre em um aparelho com
  lembretes ligados; vale o último usado.
- Momento do aviso = hora do item menos a antecedência. Se o item foi marcado quando esse momento
  já tinha passado, avisa na hora dele. Sem isso, com "1 dia antes", uma tarefa criada hoje para
  hoje não avisaria nunca, ou avisaria no instante em que fosse salva.
- Item concluído, apagado ou sem hora não avisa. Mudou a hora, avisa de novo na nova.
- Atraso de até 10 minutos ainda manda; depois disso, desiste. Aviso velho atrapalha.

### Rotinas

A tarefa do dia de uma rotina só nasce quando a pessoa abre o site. Criar essas tarefas no servidor
encheria a lista de atrasadas de quem ficasse semanas sem entrar. Então o servidor **avisa a partir
da própria rotina**, sem criar nada, enquanto a tarefa de hoje não existe (`last_generated_date`).
O toque abre o site, que cria a tarefa como sempre e a mostra. Depois que ela existe, vale a tarefa.

### Sem repetir nem perder

- Cada aviso é reservado no banco antes do envio, com chave única de pessoa, origem e horário. A
  origem de uma tarefa de rotina é a rotina, para abrir o site no meio não render dois avisos.
- Falhou em todos os aparelhos? Tenta de novo no minuto seguinte, até três vezes.
- Aparelho que respondeu 404 ou 410 não existe mais e sai da lista.
- Com o site aberto, continuam a faixa e o som. Em aparelho com lembrete ligado, a página deixa de
  criar a notificação dela, para não aparecerem duas.
- "Sem aviso" escolhido em um item cala também a faixa e o som. No resto, o alarme da página
  continua como hoje, na hora do item.

## Banco (`supabase/lembretes.sql`)

| Peça | Para quê |
|---|---|
| `lembretes_config` | Uma linha por pessoa: fuso, antecedência, resumo, esconder nome. Fora de `profiles`, que os colegas de projeto leem. |
| `lembretes_aparelhos` | Endereço de envio e chaves de cada aparelho. Até 10 por pessoa. |
| `lembretes_escolhas` | Antecedência escolhida por pessoa em uma tarefa ou rotina. |
| `lembretes_enviados` | Reservas e tentativas. Apagado depois de 30 dias. |
| `tasks.marcada_em` | Gatilho grava quando a data ou a hora mudou. |
| `reservar_lembretes()` | Só `service_role`. Escolhe o que vence e confere o acesso ao projeto naquele minuto. |
| Duas tarefas no `pg_cron` | O relógio de cada minuto e a limpeza diária, inclusive do histórico do próprio `pg_cron`, que cresce sozinho. |

Tudo sai junto na exclusão da conta, por `on delete cascade`.

## Site e servidor

- `sw.js`, o primeiro service worker do projeto. Só recebe o aviso e trata o toque. **Não guarda
  página nem arquivo**, para uma publicação nova continuar valendo na hora.
- `api/lembretes/enviar` e `api/lembretes/aparelho` (chave pública e teste), com a criptografia do
  Web Push feita no `node:crypto`: o projeto não tem pacotes e continua sem. As duas dividem uma
  função, `api/lembretes/[acao].mjs`, porque o plano grátis da Vercel aceita 12 (QUA-009).
- Textos e campos também no `celular.js`.
- Sair da conta desliga os lembretes naquele aparelho. Se outra conta entrar e ligar, o aparelho
  passa a ser dela.

## Segurança

- **SEC-001 (muda).** Entram na lista `VAPID_PRIVATE_KEY` e `LEMBRETES_SEGREDO`. O segundo também
  fica no Vault do Supabase, nunca no `.sql`.
- **SEC-100 — Só o banco dispara o envio.** `/api/lembretes/enviar` recusa chamada sem o segredo,
  comparado em tempo constante, e não aceita texto nem destinatário de fora.
- **SEC-101 — Endereço de aparelho só de serviço conhecido.** `https`, sem redirecionamento, em
  `fcm.googleapis.com`, `updates.push.services.mozilla.com`, `*.push.apple.com` e
  `*.notify.windows.com`. **Por quê:** o endereço vem do navegador; sem lista, o nosso servidor
  chamaria qualquer site que alguém mandasse.
- **SEC-102 — Aparelhos, escolhas e configuração só da própria pessoa.** As chaves do aparelho não
  voltam para o navegador.
- **SEC-103 — Aviso segue o acesso de agora.** Quem saiu do projeto não recebe mais nada dele.

O texto vai criptografado até o aparelho; o serviço da Apple ou do Google vê só que houve um aviso.
A política de privacidade ganha o endereço do aparelho, o fuso e esses serviços.

## Limites

- Som de notificação comum, respeitando o modo silencioso. Não toca sem parar.
- A precisão é de um minuto, e o aparelho sem internet recebe ao voltar só se a hora do item
  ainda não passou há mais de 10 minutos.
- O que for criado direto no Google só chega aqui quando o site abre, como hoje.
- No plano grátis, o Supabase pausa um projeto com pouco uso por uma semana. Pausado, nada avisa.

## Testes antes de publicar

1. Banco local: fusos, virada do dia, cada antecedência, hora trocada, rotina com e sem a tarefa,
   item do Google, pessoa removida do projeto, dois envios ao mesmo tempo, hora inválida.
2. Criptografia contra o exemplo oficial da RFC 8291.
3. Envio com serviço de mentira: 201, 404, 410, 429, 500 e demora; endereço fora da lista.
4. Telas no celular e no computador, em cada estado da permissão.
5. De verdade, com o dono: um aviso com o site fechado no iPhone fixado, no Android e no Mac. Como
   depende do servidor, acontece **depois** de publicar, com os lembretes desligados para todos até
   cada um ligar o seu.

## O que o dono precisa fazer

1. Rodar um script que gera as chaves e copiar os valores para as variáveis da Vercel. Elas não
   passam pelo chat nem pelo repositório.
2. Rodar `supabase/lembretes.sql` e guardar o segredo no Vault, com um comando à parte.

## Ordem

- **Fase 1:** site, como descrito aqui.
- **Fase 2:** aplicativos. Eles não recebem Web Push; o caminho é o aparelho agendar os avisos dos
  próximos dias sempre que o app abre, sem conta paga. Pede uma decisão própria.

## Fora do escopo

Chat, chamadas e menções; adiar o aviso ("lembrar em 10 minutos"); mais de um aviso por item;
horário de silêncio; aviso por email.
