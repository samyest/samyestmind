# RFC 0007 — Saúde: Apple Watch, Hevy e foto da refeição

- **Estado:** implementada, falta aplicar o SQL e configurar as conexões
- **Data:** 2026-12-25
- **Requisitos:** SEC-092 a SEC-095

## Problema

O Desafio já registra comida por texto e peso, mas termina em 31/12/2026, não vê o
que o relógio e o Hevy medem e pede para descrever cada prato. O objetivo agora é
reduzir a barriga sem perder músculo, e para isso faltam a cintura e a média da semana.

## Decisões

1. **Uma tela Saúde, só da conta dona.** Hoje, Evolução e Metas. Hevy e iPhone se ligam
   em Configurações → Integrações, junto do Google Agenda, e só aparecem para ela.
2. **Comida, peso e cintura continuam em `challenge_entries`.** Um lançamento feito na
   Saúde aparece no Desafio e vice-versa. As metas salvas na Saúde passam a valer nos
   dois; enquanto não forem salvas, valem as do Desafio.
3. **O iPhone envia, o site recebe, sem pagar nada.** O HealthKit não existe para site.
   A tela ensina o Actually Free Health Data (grátis, código aberto, envio automático) e,
   como opção, o Atalhos. A rota ainda aceita o formato do Health Auto Export, que é pago
   e saiu da tela.
4. **Envio parcial não apaga o dia.** No Atalhos, contadores guardam o maior valor
   recebido. O app grátis manda leituras avulsas, uma vez cada: elas ficam em
   `saude_amostras` por 60 dias e o total do dia é refeito a cada envio. Quando iPhone e
   relógio medem o mesmo horário, vale o relógio. A Saúde mostra tudo o que o app envia:
   movimento, sono por fase, batimentos por hora, variabilidade, peso e treinos.
5. **Hevy pela API oficial** (`/v1/workouts/events`), que exige o Hevy Pro. A busca roda
   ao abrir a tela, no máximo a cada 30 minutos, sem cron.
6. **Treino repetido:** o Hevy também grava no app Saúde. Quando os horários se cruzam,
   fica o do Hevy com as calorias do relógio.
7. **Foto pelo Gemini**, que tem plano gratuito. O resultado é sempre editável (gramas de
   cada item) antes de entrar no dia, porque a porção é onde a foto mais erra.
   Com a IA cheia, a rota insiste em outros modelos por até 52 segundos; se nem assim
   der, a pessoa escreve o prato e o banco de comidas (`alimentos.js`) calcula.
8. **Meta mínima de 1.500 kcal**, na tela e no banco.
9. **Dicas por regra fixa, no navegador.** `analisesSaude()` compara a pessoa com ela
   mesma ou com recomendação pública (OMS, CDC, Cleveland Clinic, com link). Nada vai
   para IA. Cada regra exige um mínimo de dias, não dá nome de doença e, no que pode ser
   sério, manda procurar um médico.

## Riscos aceitos

- No plano gratuito, o Google pode usar o conteúdo enviado para melhorar os produtos
  dele. Está na política de privacidade; uma chave com cobrança ativa muda isso.
- O envio depende de um app de terceiro, mantido por uma pessoa só. Se ele sumir, o
  Atalhos continua funcionando.
- O nome do modelo envelhece. `GEMINI_MODELO` troca sem mexer no código.
- Estimativa por foto não vê óleo nem o que está embaixo. Vale a média, não um prato.

## Fora do escopo

App nativo, envio com o iPhone desligado, gordura corporal por foto e plano alimentar.
