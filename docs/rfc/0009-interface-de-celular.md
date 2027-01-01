# RFC 0009 — Interface de celular

- **Estado:** implementada, falta testar em iPhone e Android de verdade
- **Data:** 2026-12-31
- **Requisitos:** SEC-010, QUA-020, QUA-022, QUA-040, QUA-041 e QUA-042

## Problema

No celular o app era o site do computador encolhido. Cinco contadores empurravam as
tarefas do dia para fora da tela, arrastar cartões não funcionava com o dedo, a agenda
não tinha o mês e "Todas as tarefas" era uma tabela espremida. A ideia é levar o app
para a App Store e a Play Store depois, então a base precisa se comportar como app.

## Decisões

1. **Dois arquivos novos, `celular.js` e `celular.css`,** ligados até 900px. O
   computador não muda. O `celular.js` carrega antes do `script.js` e só desenha; salvar,
   concluir e sincronizar continuam nas funções que já existiam.
2. **Cinco abas:** Hoje, Tarefas, Agenda, Projetos e Mais. Criar saiu da barra e virou um
   botão flutuante, porque aba é lugar e não ação.
3. **Captura rápida:** título, dia e prioridade. O resto fica em "Mais detalhes", que abre
   o formulário completo com o que já foi digitado. Se o banco recusar, o texto fica.
4. **Todo gesto tem um botão equivalente.** Arrastar conclui ou adia (com Desfazer),
   segurar abre as ações, deslizar troca de coluna ou de mês, puxar atualiza.
5. **O voltar do aparelho anda dentro do app.** O app não troca de endereço, então uma
   entrada extra no histórico segura o gesto. `celVoltar()` devolve se havia para onde
   voltar: é o que o botão físico do Android vai chamar no app das lojas.
6. **Manifesto e ícones em PNG, sem service worker.** Dá para pôr na tela de início. Sem
   cache offline não há risco de alguém ficar preso numa versão antiga.
7. **A transição mostra de onde a tela veio.** Entrar num item anda para a frente, voltar
   anda para trás, trocar de aba só troca. A animação nunca segura o toque: a tela nova já
   responde embaixo dela, e abrir uma folha pula o que faltava. Quem pede menos movimento
   no aparelho não vê deslocamento.
8. **Nada digitado some calado.** A captura fechada sem salvar guarda o rascunho, as folhas
   com mudança perguntam antes de fechar, e a nota que não salvou avisa e tenta de novo.
9. **O gesto grava só o que mudou.** Adiar envia a data, concluir envia o status. Antes ia
   a tarefa inteira, e o Desfazer apagava o que outra pessoa do projeto tinha editado. As
   gravações de uma mesma tarefa andam em fila, então vale o último toque.
10. **Perfil que não carregou não é conta nova.** Sem resposta do servidor aparece "sem
    conexão", e não o primeiro uso, que regravava nome e tema.
11. **A página do projeto usa as peças de Tarefas e da Agenda.** O quadro mostra uma coluna
    por vez e move pelos três pontos ou pelo toque longo, e o calendário mostra o mês
    inteiro. Convidar, configurar e mexer nas colunas ficam nos três pontos do topo.
12. **A Saúde começa pelo que se olha e se registra todo dia.** Primeiro o que falta de
    calorias, proteína e passos, depois a comida. Sono, coração e movimento são linhas que
    abrem, os gráficos aparecem um por vez, e o + registra foto, comida, peso e cintura. As
    contas e os cartões de dentro continuam os do computador.
    Enquanto carrega, a tela já mostra as abas e o formato do que vem.

## Riscos aceitos

- Hoje, Tarefas, Agenda e Saúde têm dois desenhos, um por tamanho de tela. Mudança numa delas
  precisa ser olhada nos dois.
- Vibração só existe no Android; o iPhone ignora.
