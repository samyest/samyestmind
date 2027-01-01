# RFC 0010 — Treinos: progresso de carga e dicas

- **Estado:** implementada, falta aplicar `supabase/saude_faixa.sql`
- **Data:** 2027-01-01
- **Requisitos:** SEC-092, SEC-093 e SEC-096, sem mudança

## Problema

A Saúde lista os treinos do Hevy, mas não responde se a carga está subindo nem o que
fazer no próximo treino.

## Decisões

1. **Aba Treinos**, ao lado de Evolução. Em Hoje fica só o último treino. No celular as
   cinco abas cabem na largura, com letra menor nas telas estreitas.
2. **Progresso pela força estimada:** peso × (1 + repetições ÷ 30), da melhor série de cada
   treino. Ela enxerga a repetição a mais, que o peso sozinho não mostra. O peso real
   aparece sempre ao lado, e a tela diz que é estimativa.
3. **Primeiro os exercícios mais repetidos**, entre os feitos nos últimos 28 dias,
   separados em subindo, parado e caindo. O resto fica em "Ver os outros".
4. **Dicas por regra fixa, no navegador.** Nada vai para IA.
   - Menos de 5 treinos do exercício: "ainda juntando dados".
   - Caindo: média dos 2 últimos pelo menos 5% abaixo da média dos 3 anteriores, e os dois abaixo
     dela. Um dia ruim sozinho não conta.
   - Parado: 4 treinos seguidos sem passar do melhor dos 3 anteriores a eles.
   - Subir a carga: nos 2 últimos treinos, com o mesmo peso, todas as séries desse peso
     chegaram ao topo da faixa. O passo é 2,5kg, ou 1kg abaixo de 20kg.
   - Parado ou caindo mostra junto o sono e a proteína dos últimos 14 dias quando estão
     baixos, sem dizer que um causou o outro.
5. **Faixa de repetições única**, 8 a 12, que se troca em Metas.
6. **Cada série é guardada** (peso, repetições e esforço) dentro de `exercicios`, que já
   era jsonb. Treino antigo não tem as séries, então a primeira abertura busca de novo os
   120 dias no Hevy.
7. **Sem peso, valem as repetições.** Exercício por tempo e barra com ajuda da máquina, em
   que menos peso é melhor, ficam só no histórico.
8. **Desenho de cada exercício.** São 150 desenhos do Open Exercise Art (CC BY-SA 4.0),
   guardados em `icones/exercicios/`, com o crédito no fim do cartão. O `exercicios.js` liga
   pelo código do exercício no Hevy e, sem ele, pelo nome. Só vale nome igual: sem par
   certo, aparece um halter. Coleções de fotos ficaram de fora porque a origem delas não é
   conhecida, e as miniaturas do Hevy porque não está claro se podem ser usadas aqui.

## Riscos aceitos

- Os desenhos foram feitos com IA e revisados pelo autor. Cada um foi olhado antes de entrar,
  mas mostram só uma posição e não ensinam a execução.

- A conta da força erra mais acima de umas 12 repetições. Serve para comparar a pessoa com
  ela mesma, não para dizer o máximo dela.
- Em barra ou paralela com peso extra, a conta vê só o peso extra, e a variação em
  porcentagem sai maior que a real.
- O exercício é reconhecido pelo nome: trocar o nome no Hevy começa outro histórico.

## Fora do escopo

Montar treino, divisão por grupo muscular, aviso de recorde, dor e lesão.
