# RFC 0011 — Aplicativo Android

- **Estado:** em teste no celular do dono, fora das lojas
- **Data:** 2027-01-01
- **Requisitos:** SEC-094, SEC-096, SEC-097 e SEC-098

## Problema

Conectar a saúde do Android pede cinco passos, um app de terceiro instalado por fora da
loja e um arquivo importado à mão (RFC 0008). Quem testou achou difícil e não conseguiu.
O dono também quer o samyest.mind na Play Store.

## Decisões

1. **O app é o site dentro de uma janela própria (WebView)**, mais uma parte nativa que lê a
   Conexão Saúde. Tarefas, agenda e Saúde continuam num lugar só: mudou o site, mudou o app.
   Fica em `android/`, em Kotlin. É a única parte do repositório que é compilada; o site
   segue sem build, e a pasta não vai para a Vercel (`.vercelignore`).
2. **Conectar é um toque.** O botão do site chama a tela de permissão do Android; aceitou, o
   app pede a chave, envia 30 dias e passa a enviar de hora em hora. Sem arquivo e sem outro
   app.
3. **Do Android 14 em diante a Conexão Saúde conta os passos pelo próprio celular** assim que
   um app pode lê-los. Não precisa de Google Fit nem de Samsung Health. No 9 ao 13 é preciso
   instalar a Conexão Saúde, e algum app tem de gravar nela.
4. **O envio usa a mesma entrada de hoje** (`/api/saude/android`) e o mesmo formato do HC
   Webhook. O servidor e o banco não mudam, e quem já usa o HC Webhook continua.
5. **A ponte entre o site e o app só existe no endereço do site** e só no quadro principal
   (SEC-097). Ela não devolve dado de saúde nem a chave: só diz se está ligado e quando enviou.
6. **Sair da conta desliga o envio**, para o próximo que entrar no mesmo celular não mandar
   dados para a conta errada.

## Huawei

O Huawei Health não grava na Conexão Saúde no aparelho testado. Para ler os dados do relógio
direto, a Huawei exige, de pessoa física, um app publicado na AppGallery, e pode não liberar
tudo. Fica para depois do app publicado. Até lá, sono e batimentos do relógio dependem do
Health Sync.

## Download pelo site

- A página `/app` (`app/index.html`) explica, baixa e ensina a instalar. O arquivo fica numa
  Release do GitHub, e não no repositório: são 11 MB a cada versão.
- O app é assinado com uma chave definitiva, fora do repositório, com a senha no Keychain do
  dono (SEC-098). Perder a chave impede atualizar o app de quem já instalou.
- **Verificação de desenvolvedor do Google.** Desde 30/09/2026 ela vale no Brasil para apps
  vindos das lojas, e ainda não para quem baixa de um site. Em 2027 passa a valer para toda
  instalação: antes disso, registrar `com.samyest.mind` com esta chave, numa conta de
  distribuição completa (25 dólares e documento) ou limitada (grátis, até 50 aparelhos).
  Fonte: <https://developer.android.com/developer-verification>.

## Fora desta versão

- Publicar na Play Store e na AppGallery: pede conta de desenvolvedor, a declaração de uso
  de dados de saúde e uma chave de assinatura guardada pelo dono.
- Chamadas com câmera e microfone dentro do app.
- Avisar o servidor do que foi apagado na Conexão Saúde.
- Trocar o passo a passo do navegador por "baixe o app", o que só faz sentido com ele na loja.

## Riscos aceitos

- A leitura com o app fechado depende de uma permissão à parte. Sem ela, o envio acontece
  quando o app é aberto.
- As versões de teste foram assinadas com uma chave local. Quem tem uma delas precisa
  desinstalar antes de instalar a da página.
- Fabricantes que economizam bateria podem atrasar o envio de hora em hora.
- O Google não aceita login dentro de WebView, e a volta só vale no navegador que começou
  (o cookie do `state`). Nesta versão, o Google Agenda se liga pelo site, no navegador; depois
  vale também no app, porque a ligação é da conta.
