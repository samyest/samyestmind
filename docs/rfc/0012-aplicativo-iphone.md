# RFC 0012 — Aplicativo de iPhone

- **Estado:** em teste no iPhone do dono, fora da App Store
- **Data:** 2027-01-01
- **Requisitos:** SEC-094, SEC-096 e SEC-097

## Problema

No iPhone a Saúde depende de um app de terceiro, três passos e uma chave colada à mão (RFC
0008). No Android já virou um toque (RFC 0011). O dono quer o mesmo no iPhone e, depois, a
App Store.

## Decisões

1. **O app é o site dentro de uma janela própria (WKWebView)**, mais uma parte nativa que só lê
   o app Saúde. Fica em `ios/`, em Swift, sem biblioteca de fora, e não vai para a Vercel.
2. **A ponte é a mesma do Android** (`window.samyestApp`), com `sistema: 'ios'`. O site só
   troca os textos.
3. **O envio usa a entrada que já existe** (`/api/saude/apple`), no formato
   `open-health-export/v1`. O servidor e o banco não mudam.
4. **O app envia quando há novidade, e não de hora em hora.** O iPhone avisa o app fechado no
   máximo uma vez por hora e por tipo. Cada tipo tem uma marca de até onde já foi lido, que só
   anda depois que o site confirma; o que foi apagado na Saúde também é avisado.
   Falha de conexão se repete sozinha, e sair do app no meio do envio não o interrompe na hora.
5. **O iPhone não conta que a pessoa recusou a leitura.** Se nunca chegou nada, o app responde
   `vazio` e o site mostra onde ativar. Tipo que nunca trouxe dado não ganha marca: liberou
   depois, os 30 dias chegam inteiros.
6. **O nome do aparelho não sai do celular**, porque costuma ter o nome da pessoa. Vai só
   "Apple Watch" ou "iPhone", que é o que o banco usa para preferir o relógio.
7. **A versão de teste tem outro identificador** (`com.samyest.mind.teste`), para conviver com a
   da loja e não prender o definitivo a uma conta grátis.

## Distribuição

- No Brasil, fora da App Store só por loja alternativa autorizada pela Apple: não dá para
  oferecer o arquivo para baixar num site, como no Android.
- Publicar (loja ou TestFlight) pede o Apple Developer Program, 99 dólares por ano.
- Até ir para a loja, quem usa iPhone fixa o site na tela de início. O passo a passo fica em
  **Mais** (`celFixar()`, no `celular.js`) e na página `/app`. Pelo site, a Saúde segue os três
  passos da RFC 0008.
- Com uma conta Apple grátis o app instala pelo cabo no próprio iPhone e vence em 7 dias.

## Fora desta versão

- App Store, TestFlight e a declaração de uso de dados de saúde.
- Chamadas com câmera e microfone dentro do app.
- iPad e app próprio para o Apple Watch: os dados dele já chegam pela Saúde do iPhone.

## Riscos aceitos

- A Apple pode recusar na loja um app que seja só um site. A leitura da Saúde é a parte nativa
  que sustenta o pedido, e pode não bastar.
- Com o celular bloqueado a Saúde fica cifrada: o envio espera o próximo aviso.
- O Google não aceita login dentro do app, e a volta só vale no navegador que começou. O Google
  Agenda se liga pelo site, como no Android.
