# samyestmind

Site para realizar organizações de tasks de rotina.

## Integração com Google Calendar

Sincroniza nos dois sentidos com a **agenda principal** do usuário: tarefas com
prazo viram eventos, e eventos da agenda viram tarefas. Cor e horário acompanham
nos dois lados; concluídas ganham "✓" no título.

Usa a agenda principal (e não um calendário dedicado) para que qualquer evento
criado no Google vire tarefa sem exigir escolher um calendário na hora. O custo
é que compromissos comuns também viram tarefa — convites recusados são o único
filtro. Feriados e aniversários ficam de fora por serem calendários separados no
Google.

### 1. Banco

Todo o SQL fica em `supabase/` e roda à mão no SQL Editor do Supabase. Os arquivos
podem rodar mais de uma vez sem problema.

- `supabase/schema_base.sql` — as tabelas que nasceram pelo painel (`profiles`,
  `projects`, `project_members`, `tasks`, `task_comments`), as funções
  `is_project_owner`, `is_project_member` e `accept_invite_by_code`, o bucket
  `avatars` e as policies de tudo isso, **como estão em produção hoje**. Serve de
  registro e para montar um banco novo.
- `supabase/rls_correcoes.sql` — fecha os furos de RLS que a revisão encontrou nas
  policies do schema base: visualizador que se promovia a editor, editor que tomava
  o projeto do dono, tarefa enfiada em projeto alheio, perfis legíveis sem login,
  bucket listável e outros. Cada bloco explica o risco que fecha. Rode **depois** do
  schema base. O app esconde botões de quem só visualiza, mas a proteção de verdade
  é este RLS.
- `supabase/inspecionar_schema.sql` — só leitura. Devolve numa célula de texto as
  colunas, policies, funções, grants e storage do banco, para conferir se ele bate
  com os arquivos daqui.

Num banco novo, a ordem é: `schema_base.sql`, depois as migrações
(`google_credentials`, `task_color`, `eventos_ignorados`, `task_sync_google`,
`routines`, `task_tags`, `tarefas_google_unicas`, `desafio`, `desafio_v2`),
`rls_correcoes.sql` e, por último, as correções que vieram depois dele:
`convites_pendentes.sql` e `tarefas_projeto_acesso.sql`.

Os convites por email confiam no email do login, então mantenha ligada a
confirmação de email do Supabase ("Confirm email", nas configurações do provedor
Email em Authentication). Sem ela, alguém poderia criar conta com o email de outra pessoa
e aceitar os convites dela.

O "Esqueci minha senha" da tela de login usa o email "Reset Password" do Supabase
(Authentication → Emails → Templates); o template padrão já serve. O link volta
para a raiz do app, então a origem dele (`https://SEU-APP.vercel.app` e, para testar,
`http://localhost:8000`) precisa estar em **Redirect URLs**, em Authentication → URL
Configuration. Fora da lista, o Supabase manda a pessoa para a Site URL e o app não
abre o formulário de senha nova.

Rode `supabase/google_credentials.sql` no SQL Editor do Supabase. A tabela fica
com RLS ligado e **sem policies**, então nada no navegador consegue ler os
refresh tokens — só as funções em `api/`, que usam a service role key.

Depois rode `supabase/tarefas_google_unicas.sql`: ele cria o índice que impede a
mesma reunião de virar duas tarefas quando o app está aberto em mais de um
aparelho. O passo 1 do arquivo lista duplicatas que já existam (o índice não é
criado enquanto houver alguma).

Para o chat e as chamadas dos projetos (RFC 0002), rode `supabase/chat_projeto.sql`
e depois `supabase/chamadas.sql`. A chamada já funciona assim: o canal dela é privado,
e as policies do `chamadas.sql` só deixam entrar quem é do projeto.

Para os canais (RFC 0004: categorias, canais de texto e salas de voz em cada projeto),
rode `supabase/canais_projeto.sql` depois dos dois. Ele transforma o chat de cada
projeto em `#geral` e a chamada em sala Geral, sem perder histórico. Pode rodar antes
ou depois de publicar o código: sem ele, a aba Canais mostra só o `#geral` e a sala
Geral, como era antes. A última linha do arquivo confere tudo e deve vir toda `true`.

`supabase/autor_das_mensagens.sql` (depois do `chat_projeto.sql`) guarda em cada
mensagem o nome de quem escreveu, preenchido pelo banco. Assim quem sai do projeto
continua assinando as próprias mensagens, em vez de virar "Ex-membro". Ele também
preenche as mensagens que já existem. Sem ele, o app segue mostrando "Ex-membro".

`supabase/ordem_projetos.sql` guarda a ordem dos projetos que cada pessoa escolhe na
barra lateral (segurar o projeto e arrastar, ou Alt + seta). Sem ele, a ordem vale só
no navegador em que a pessoa mexeu; com ele, vale em todos os aparelhos da conta.

`supabase/icone_projeto.sql` dá a cada projeto um ícone: a inicial do nome, um dos
ícones prontos ou uma imagem quadrada, numa cor escolhida. Dono e editores mudam
clicando no ícone do topo do projeto. A imagem vai para o bucket `avatars`, na pasta
de quem enviou (SEC-083). Sem o arquivo, o app mostra a inicial e avisa, ao salvar,
que falta rodar o SQL.

Para os cargos, as salas privadas e as configurações do projeto (RFC 0005), rode na
ordem, depois dos arquivos de cima:

1. `supabase/configuracoes_projeto.sql` — o cargo **Participante** (mexe nas tarefas,
   não na estrutura), a função com que o dono muda o cargo de alguém, as **regras de
   cargo** (quem silencia e quem move outros nas salas) e a **ordem das abas** do
   projeto. Sem ele, o app mostra os cargos e a ordem de antes e avisa ao salvar.
2. `supabase/salas_projeto.sql` — **canais e salas privadas** (com tópico próprio no
   Realtime), o **microfone ao entrar** de cada sala (livre, entra mudo ou silêncio) e
   a **moderação de voz** (silenciar, mover e desconectar), autorizada pelo banco. Na
   primeira vez, as salas chamadas "Silêncio" viram sala de silêncio.
3. `supabase/fonte_do_nome.sql` — a **fonte e a cor do nome** de cada pessoa. Sem
   ele, todo nome aparece na fonte do app.

Os três podem rodar antes ou depois de publicar o código, e mais de uma vez. A última
linha de cada um confere tudo e deve vir toda `true`.

O `configuracoes_projeto.sql` ganhou depois a regra **Convidar pessoas** (editor e
participante convidam, para cargo igual ou abaixo do seu). Quem já tinha rodado o
arquivo roda de novo: as regras de cargo já salvas ganham o convidar no editor e no
participante só nessa primeira vez.

Para as fotos no chat, as mensagens diretas e as regras de cargo por área (RFC 0006),
rode de novo e na ordem:

1. `supabase/configuracoes_projeto.sql` — as regras **Mudar cargos**, **Mudar o nome**,
   **Mudar a foto**, **Canais de texto** e **Salas de voz**, e o **nome de cada cargo**
   (o dono renomeia). Na primeira vez, o editor que já tinha regras salvas ganha nome,
   foto, texto e voz (o que ele já fazia).
2. `supabase/salas_projeto.sql` — canais por tipo de regra e as **mensagens diretas**
   (só as duas pessoas veem, nem o dono).
3. `supabase/imagens_no_chat.sql` (novo) — a coluna da foto na mensagem e o bucket
   privado `chat`. Precisa vir depois do `salas_projeto.sql`.

Os três conferem tudo na última linha, que deve vir toda `true`.

Falta o reforço do SEC-075, que depende do passo 6 da RFC: conferir se uma conta de
fora do projeto, assinando um canal **público** chamado `chamada:<id do projeto>`,
recebe os sinais do privado. Se receber, a saída é desligar **Allow public access**
em **Project Settings → Realtime**. Mas o quadro, as notas e o chat usam canais
públicos (`app-changes`, `notas-projeto`, `chat-projeto`) e podem parar de atualizar
sozinhos com isso desligado. Desligue, abra um projeto em duas abas e confira; se
pararem, ligue de novo e anote na RFC.

Para o botão **Excluir conta** e o código de convite que vence em 7 dias (RFC 0013), rode
`supabase/conta_e_convites.sql` depois de todos os outros. A última linha deve vir toda
`true`. Sem ele, o botão avisa que não deu e nada é apagado, e os códigos continuam sem
prazo.

Para os lembretes com o site fechado (RFC 0014), rode `supabase/lembretes.sql` depois de todos
os outros. A última linha deve vir toda `true`. Ele liga as extensões `pg_cron` e `pg_net` e
agenda a conferência de cada minuto. Depois, no Mac, rode `node scripts/chaves-lembretes.mjs`:
ele cria os dois segredos e copia um de cada vez para você colar na Vercel e no Supabase, sem
mostrar nenhum. Publique de novo no fim. Sem o SQL, a aba Lembretes avisa que falta; sem as
chaves, ligar dá erro e o resto do site segue igual. Se o endereço do site mudar, troque também
o que está em `disparar_lembretes()`.

### 2. Google Cloud Console

1. Criar projeto em <https://console.cloud.google.com>
2. **APIs e Serviços → Biblioteca** → ativar **Google Calendar API**
3. **Tela de permissão OAuth** → tipo **Externo**
   - Adicionar seu email em **Usuários de teste**
   - Manter em modo **Teste** (o escopo de Calendar é sensível; publicar exigiria
     verificação do Google, e em teste funciona para até 100 contas adicionadas)
4. **Credenciais → Criar credenciais → ID do cliente OAuth** → **Aplicativo da Web**
   - **Origens JavaScript autorizadas:** `https://SEU-APP.vercel.app`
   - **URIs de redirecionamento autorizados:** `https://SEU-APP.vercel.app/api/google/callback`
5. Guardar o **ID do cliente** e a **Chave secreta**

### 3. Cloudflare (TURN das chamadas)

A chamada vai direto entre as pessoas sempre que a rede deixa. Em redes que bloqueiam
isso (4G de algumas operadoras, Wi-Fi de empresa), o áudio e o vídeo precisam passar
por um servidor de apoio, o TURN. Sem ele configurado, a chamada funciona, mas nessas
redes a conexão não sai.

1. Criar uma conta em <https://dash.cloudflare.com>
2. **Realtime → TURN Server → Create TURN key**
3. Guardar o **Key ID** e o **API token** (o token aparece uma vez só)

A franquia grátis é de 1.000 GB por mês; depois, US$ 0,05 por GB, sem teto de gasto.
Confira o uso no painel uma vez por mês.

### 4. Variáveis de ambiente (Vercel → Settings → Environment Variables)

| Variável | Onde obter |
|---|---|
| `GOOGLE_CLIENT_ID` | Google Cloud Console (passo 2) |
| `GOOGLE_CLIENT_SECRET` | Google Cloud Console (passo 2) |
| `SUPABASE_URL` | Supabase → Project Settings → API |
| `SUPABASE_ANON_KEY` | Supabase → Project Settings → API (chave pública) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API (**secreta**) |
| `OAUTH_STATE_SECRET` | Qualquer string aleatória longa: `openssl rand -base64 32` |
| `GOOGLE_REDIRECT_URI` | Opcional. Só se o domínio do callback for diferente do host da requisição |
| `APP_ORIGIN` | Opcional, mas recomendado. Origem fixa do app (`https://SEU-APP.vercel.app`). Sem ela, o redirect do callback é montado a partir do header `x-forwarded-host`, que vem do cliente |
| `TURN_KEY_ID` | Cloudflare (passo 3). Sem ela, as chamadas seguem só com conexão direta |
| `TURN_KEY_API_TOKEN` | Cloudflare (passo 3) (**secreta**) |
| `GEMINI_API_KEY` | Google AI Studio, em <https://aistudio.google.com/apikey> (**secreta**). Sem ela, só a foto da refeição não funciona; por texto o cálculo é local |
| `GEMINI_MODELO` | Opcional. Modelo da foto; o padrão é `gemini-3.8-flash` |
| `VAPID_PRIVATE_KEY` | `node scripts/chaves-lembretes.mjs` (**secreta**). Identifica o site para os serviços de notificação. Trocar desliga os lembretes de todo mundo |
| `LEMBRETES_SEGREDO` | O mesmo script (**secreta**). Precisa ser igual ao `lembretes_segredo` do Vault do Supabase |

> A service role key ignora todo o RLS do Supabase, o client secret dá acesso ao
> Google em nome do app e o token TURN gera credenciais à vontade na conta da
> Cloudflare. Nenhum deles pode ir para o repositório nem para o navegador — só nas
> variáveis de ambiente da Vercel.

### 5. Saúde: iPhone, Android, Hevy e foto da refeição (RFC 0007 e 0008)

Rode `supabase/saude.sql` (depois do `desafio_v2.sql`). A última linha deve vir toda
`true`. A área aparece na barra lateral e no topo do celular, para a conta dona e para
quem ela liberar.

- **Foto:** crie a `GEMINI_API_KEY`, coloque na Vercel e publique de novo.
- **Hevy:** em **Configurações → Integrações**, cole a chave de
  <https://hevy.com/settings?developer>. Precisa do Hevy Pro.
- **Saúde da Apple:** em **Configurações → Integrações**, no iPhone. Quem envia pode ser:
  - o app grátis [Actually Free Health Data](https://apps.apple.com/br/app/id6847408042)
    (código aberto, sem conta), que envia sozinho. Rode antes `supabase/saude_amostras.sql` e
    depois `supabase/saude_completa.sql`, com a última linha toda `true` nos dois; depois toque em **Conectar** pelo iPhone e siga os
    três passos;
  - o **Atalhos**, também de graça: buscar as amostras de hoje no app Saúde, somar, e
    **Obter Conteúdo de URL** com método POST, o mesmo cabeçalho e um JSON com
    `passos`, `kcal_ativas`, `kcal_repouso`, `exercicio_min`, `sono_horas` e
    `fc_repouso` (todos opcionais). Sem `dia`, vale hoje; com ele, `2026-12-31` ou
    `31/12/2026`. Se as amostras forem sem somar, uma por linha, o app soma. Quando
    algo é recusado, a resposta diz qual campo corrigir.
- **Faixa de repetições:** rode `supabase/saude_faixa.sql` depois do `saude.sql`, com a
  última linha toda `true`. Sem ele, a aba Treinos usa 8 a 12.
- **Outras pessoas e Android:** rode `supabase/saude_convidados.sql` depois do
  `saude_completa.sql`, com a última linha toda `true`. Em **Configurações → Integrações**,
  libere o email da conta da pessoa. Ela aceita guardar os dados, toca em **Conectar** no
  topo da Saúde e segue os passos (três no iPhone, cinco no Android). Pelo computador
  aparece um QR code que abre a mesma tela no celular. No Android quem envia é o
  [HC Webhook](https://github.com/mcnaveen/health-connect-webhook) (código aberto), com o
  arquivo de configuração que o site gera. É o APK grátis do GitHub, não o da Play Store,
  que é pago.
- **Aplicativo Android (RFC 0011, em teste):** fica em `android/` e conecta a saúde em um
  toque, sem o HC Webhook. Para compilar: `brew install openjdk@21 gradle`, o cask
  `android-commandlinetools`, e pelo `sdkmanager` o `platforms;android-36` e o
  `build-tools;36.0.0`. Com `JAVA_HOME` e `ANDROID_HOME` definidos, rode
  `gradle assembleDebug` dentro de `android/`. O `-Psite=<endereço>` troca o site que a
  versão de teste abre; a de publicação sempre abre o de verdade.
- **Aplicativo de iPhone (RFC 0012, em teste):** fica em `ios/` e precisa só do Xcode. Para pôr
  no próprio iPhone: entre com a conta Apple em **Xcode → Settings → Accounts**, ligue o celular
  pelo cabo, ative **Ajustes → Privacidade e Segurança → Modo de Desenvolvedor**, abra
  `ios/samyestmind.xcodeproj`, escolha sua equipe em **Signing & Capabilities** e toque em ▶. Com
  conta grátis o app vence em 7 dias; é só repetir.
- **Publicar uma versão do app:** aumente `versionCode` e `versionName` em
  `android/app/build.gradle.kts` e rode `android/gerar.sh`, que assina com a chave definitiva
  (SEC-098) e mostra o SHA-256. Crie a Release `app-vX.Y.Z` no GitHub com o
  `android/app/build/entrega/samyestmind.apk` e atualize a versão, o link e o SHA-256 em
  `app/index.html`. **Guarde uma cópia da chave e da senha**: sem elas não dá para atualizar o
  app de quem já instalou.

### Como funciona

- `api/google/start` — monta a URL de consentimento com um `state` assinado (HMAC)
  contendo a identidade do usuário e um nonce, que também vai num cookie `HttpOnly`
  deste navegador; o callback não confia no navegador e só aceita a volta no mesmo
  navegador que começou o fluxo
- `api/google/callback` — confere state e cookie, troca o código pelos tokens e
  guarda o refresh token
- `api/google/token` — devolve ao navegador um access token curto, renovando pelo
  refresh token quando vence; também guarda o id do calendário e o sync token. Se o Google
  falhar de forma passageira ao renovar, responde 503 e o app tenta de novo depois,
  sem dar a conta por desconectada
- `api/google/disconnect` — revoga no Google e apaga a credencial

O navegador nunca vê o refresh token; por isso a conexão sobrevive a recarregar a
página e dura até ser revogada.

- `api/chamada/turn` — credencial TURN da Cloudflare para a chamada de um projeto,
  válida por 1 hora. Só sai para o dono ou membro aceito de projeto com pelo menos 2
  pessoas, no máximo 20 por hora por pessoa (SEC-077). O app pede outra aos 45
  minutos de chamada. Sem `TURN_KEY_ID`, responde 503 e o app segue só com conexão
  direta. A chamada em si é P2P: o áudio e o vídeo não passam pela Vercel nem pelo
  Supabase, que só carregam a combinação inicial das conexões.
- `api/lembretes/enviar` — chamada pelo banco no minuto em que algo vence, com o segredo.
  Reserva os avisos, manda para cada aparelho e confirma. O que falha tenta até 3 vezes e,
  passados 10 minutos da hora do aviso, desiste.
- `api/lembretes/aparelho` — entrega a chave pública para ligar os lembretes (GET) e manda o
  aviso de teste (POST), no máximo um a cada 10 segundos.

### Limitações conhecidas

- O sync Google → app roda a cada 2 minutos **com o app aberto**. Sincronizar com o
  app fechado exigiria um cron job chamando a API.
- Compromissos recorrentes viram **uma tarefa por ocorrência** (a busca expande a
  recorrência), mas só dentro dos **próximos 90 dias**: uma daily sem data de fim
  vira umas 90 tarefas, um aniversário anual vira uma, e as ocorrências seguintes
  entram conforme a janela anda (o app faz uma busca completa por dia). Sem esse
  limite, cada aniversário da agenda virava ~30 tarefas, uma por ano até 2056.
- Em projetos compartilhados, cada membro sincroniza no próprio calendário. O id do
  evento de tarefas de terceiros fica por dispositivo (localStorage), senão os
  membros sobrescreveriam o mapeamento uns dos outros.
- Apagar um evento no Google só apaga a tarefa se ela for sua.
- O lembrete usa o que está no banco. Mudança feita no Google com o site fechado só vale para
  ele depois que alguém abre o site e a sincronização roda.
