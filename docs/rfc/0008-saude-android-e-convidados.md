# RFC 0008 — Saúde no Android e para convidados

- **Estado:** implementada, falta aplicar o SQL
- **Data:** 2026-12-27
- **Requisitos:** SEC-093, SEC-094 e SEC-096

## Problema

A Saúde só existe na conta do dono e só recebe do iPhone. Ele quer que algumas pessoas,
escolhidas por ele, usem com um celular Android, sem pagar nada.

## Decisões

1. **O dono libera por email**, em Configurações → Integrações. A pessoa entra com uma
   conta comum do app; o email precisa estar confirmado. Ninguém é avisado por email.
2. **Cada um vê só o que é seu.** Nem o dono vê os dados de um convidado. O Desafio
   continua só dele: do que é compartilhado em `challenge_entries`, o convidado alcança
   apenas peso, cintura, comida e alimentos próprios.
3. **Consentimento antes de tudo** e botão para apagar os dados (SEC-096). Tirar alguém da
   lista corta o acesso e o envio; os dados ficam e voltam se a pessoa for liberada de novo,
   e o botão de apagar continua lá para quem saiu.
4. **Quem envia é o HC Webhook**, de código aberto, que lê o Health Connect. Na Play Store
   ele é pago, mas o autor publica o mesmo app de graça no GitHub, e é esse que a tela
   indica.
5. **A configuração vai num arquivo** que o site gera com o endereço, a chave e os tipos de
   dado. No app, a pessoa só importa. Não há o que copiar e colar.
6. **Passos e calorias vêm como total do dia.** O Health Connect já tira a repetição entre
   relógio e celular, então não passam por `saude_amostras`. Batimentos vêm em médias de 10
   minutos: um mês inteiro cabe num pedido (o limite da Vercel é 4,5 MB) e o banco não
   enche com várias pessoas.
7. **Uma chave por pessoa.** O iPhone e Android usam a mesma conexão: gerar outra derruba a
   anterior.

8. **A conexão do Android são cinco passos, um por vez** (2027-01-01): juntar os dados na
   Conexão Saúde, instalar, importar o arquivo, liberar a leitura e fazer o primeiro envio.
   - Os nomes dos botões são os que o HC Webhook mostra em português, conferidos no código
     da 1.9.34 e da 1.9.40. O texto antigo pedia "Permitir acesso" na tela inicial, que na
     primeira vez não tem esse botão.
   - Health Connect se chama **Conexão Saúde** no Android em português.
   - **Huawei Health vai pelo Health Sync**, de terceiro e pago depois de uma semana. O aviso
     de privacidade da Huawei (09/2026, versão de Hong Kong) promete envio direto para o
     Health Connect, mas no aparelho testado em 2027-01-01 a tela de compartilhamento só tem
     adidas Running e Strava. O direto fica na ajuda, para quem tiver a opção. Os dois juntos
     podem contar em dobro.
   - O passo fica guardado no aparelho, porque a pessoa sai do navegador várias vezes. Se a
     página recarregar em menos de uma hora, a tela volta sozinha.
   - A versão do Android e o modelo são lidos só para escolher o texto e não são enviados.
9. **Entrada pela própria Saúde.** Enquanto nenhum celular mandou dados, um convite no topo
   de Hoje abre direto a conexão. No computador, um QR code fixo
   (`icones/conectar-celular.svg`) abre `/?conectar=celular`. O link só abre a tela: não
   leva chave nem conecta nada sozinho. Mudou o endereço do site? Gere o desenho de novo e
   troque `SITE_DO_QR` no `script.js`.

## Riscos aceitos

- Instalar fora da loja assusta e exige permitir a fonte. Desde 30/09/2026 o Android barra
  no Brasil apps de autor não verificado, por enquanto só em sete lojas; o download direto
  continua valendo. O Google diz que a regra chega a toda instalação ao longo de 2027. Se o
  APK deixar de instalar, resta o app pago da Play Store, com os mesmos passos.
- No Samsung, o Bloqueador automático impede a instalação. A tela manda desligar, instalar
  e ligar de novo.
- O arquivo de configuração tem a chave. Ela só grava, nunca lê, e gerar outra resolve.
- Variabilidade do Android é RMSSD e a da Apple é SDNN. Os números não se comparam entre
  pessoas; as dicas só comparam cada uma com ela mesma.
- Minutos de exercício no Android são a duração dos treinos: caminhada solta não conta.
- As fotos dos convidados gastam a mesma cota do Gemini do dono (30 por dia por pessoa).

## Fora do escopo

App próprio na Play Store, ver dados de outra pessoa e escolher convidados por projeto.
