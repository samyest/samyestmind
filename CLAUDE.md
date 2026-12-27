# samyestmind

Site para organizar tarefas e rotinas, com sync bidirecional com o Google Calendar.
O `README.md` cobre a configuração do Google, do Supabase e das variáveis de ambiente
— leia ele antes de mexer no fluxo de OAuth ou de sync.

## Stack

Sem framework e sem build step. Não existe `package.json`; nada é compilado.

- **Front** — `index.html`, `styles.css` (~7.700 linhas), `script.js` (~18.000 linhas),
  em HTML/CSS/JS puro. Todo o app vive nesses três arquivos. O `alimentos.js` é só
  dado: o banco de comidas da área Saúde, com a fonte de cada valor.
- **Componentes** — daisyUI com prefixo `d-` (`d-btn`, `d-input`…), em
  `vendor/daisyui-<versão>.css`. O arquivo é gerado e versionado; o deploy continua
  sem build. Ver a RFC 0008 e a regra abaixo.
- **Back** — funções serverless da Vercel em `api/` (ESM, `.mjs`), mais Supabase
  (Postgres com RLS) para persistência.
- **SQL** — versionado em `supabase/*.sql` e aplicado à mão no SQL Editor do Supabase.
  Mudou schema? Escreva o `.sql` correspondente ali. Ao terminar, **sempre mande o
  SQL em texto no chat**, num bloco de código pronto para copiar e colar, na ordem em
  que precisa rodar, sem esperar o dono pedir. Se ele já rodou o arquivo antes, mande
  só o trecho novo, com uma verificação no fim.

## Regras do projeto

- `SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_CLIENT_SECRET`, `OAUTH_STATE_SECRET`,
  `TURN_KEY_API_TOKEN` e `GEMINI_API_KEY` nunca vão para o repositório nem para o navegador — só
  variáveis de ambiente da Vercel. A service role key ignora todo o RLS; o refresh
  token do Google e o token TURN da Cloudflare só são tocados pelas funções em `api/`.
- `styles.css` e `script.js` são grandes e sem módulos. Antes de adicionar código novo,
  procure o padrão que já existe no arquivo e siga ele, em vez de introduzir uma
  segunda convenção.
- Mensagens de commit em português, descritivas e no presente, como as que já estão no
  histórico: "Corrige atalho N disparando dentro das notas do projeto".
- O `supabase-js` é carregado do jsDelivr com **versão fixa e hash SRI** (`integrity`
  no `index.html`). Nunca volte para `@2` solto: qualquer release nova entraria no
  app no mesmo dia. Para atualizar, escolha uma versão publicada há pelo menos duas
  semanas, troque o número na URL e recalcule o hash:
  `curl -s https://cdn.jsdelivr.net/npm/@supabase/supabase-js@X.Y.Z/dist/umd/supabase.js | openssl dgst -sha384 -binary | openssl base64 -A`
- daisyUI (RFC 0008): classe sempre com o prefixo `d-`; cor de componente sai dos
  tokens do tema (o mapeamento no fim do `styles.css`), nunca de um tema do daisyUI.
  Ajuste vai no `styles.css`, fora de camada, e reset global novo vai em
  `@layer app-reset`. O `vendor/daisyui-*.css` nunca se edita à mão: para trocar a
  versão, mude `DAISYUI` em `scripts/daisyui/gerar.sh` (publicada há pelo menos duas
  semanas), rode `bash scripts/daisyui/gerar.sh`, troque o `<link>` no `index.html` e
  apague o arquivo antigo. O `<link>` dele vem depois do `styles.css`, que fixa a
  ordem das camadas. Nada de CDN para CSS: o SEC-021 barra.
- HTML montado por template string: texto do usuário sempre por `esc()`, cor por
  `corSegura()`, e colunas (pessoais ou de projeto) só depois de `normalizarColunas()`
  — a chave delas vai crua para dentro de `onclick`.

## Specs, RFCs e o agente guardião

- Requisitos de segurança e qualidade ficam em `docs/specs/` com id estável
  (`SEC-xxx`, `QUA-xxx`). Mudança que afeta um requisito começa pela spec; mudança
  grande (integração nova, dado sensível novo, superfície pública nova) começa por uma
  RFC em `docs/rfc/`.
- `node scripts/verificar.mjs` checa os requisitos automáticos. Rode antes de commit;
  `FALHA` bloqueia, `AVISO` se confirma lendo o código.
- O agente `guardiao` (`.claude/agents/guardiao.md`) roda verificador, revisão e teste
  no navegador e corrige um requisito por commit. Nunca dá push nem deploy.

## Skills deste repositório

As skills em `.claude/skills/` são cópias fixadas aqui, então valem para este projeto
mesmo em sessões na nuvem ou para quem clonar o repo. Existem versões globais das
mesmas skills em `~/.claude/skills/`; **a cópia do repositório é a que vale aqui.**

| Skill | Quando usar |
|---|---|
| `impeccable` | Trabalho visual de peso: repensar hierarquia, tipografia, cor, espaçamento, motion, estados vazios e de erro. É a principal para design neste projeto. |
| `frontend-design` | Ajuste pontual de direção estética, quando o pedido é pequeno e `impeccable` seria pesado demais. |
| `web-design-guidelines` | Auditoria de UI já existente: acessibilidade, semântica de HTML, conformidade com as Web Interface Guidelines. Recebe arquivo ou padrão como argumento. |
| `grilling` | **Antes** de construir feature nova. Entrevista em rodadas para fechar as decisões do plano. Não serve para trabalho visual. |

Use uma de cada vez. `impeccable` e `frontend-design` se sobrepõem — não empilhe as duas
no mesmo pedido; escolha pelo tamanho do trabalho.
