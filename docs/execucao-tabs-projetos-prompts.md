# Execucao das Tabs de Projetos com prompts economicos

Objetivo: reduzir gasto de creditos ao pedir a mudanca de layout/fluxo das tabs, com comandos curtos e claros.

## Principios para gastar menos

- Diga o que mudar e onde, em uma frase.
- Evite contexto extra se ja existe no repo.
- Fixe o escopo: "sem redesign", "reaproveitar componentes", "sem backend".
- Liste resultados esperados em 2-4 bullets.
- Evite perguntas abertas; ja diga a decisao.

## Prompt base (recomendado)

"Remover a aba Projecao do nivel principal do admin. Em Projetos, criar tabs internas: Gestao (conteudo atual), Projecao (mover o conteudo atual), Breakdown (novo). Reaproveitar UI existente, sem redesign."

## Prompt com requisitos de conteudo do Breakdown

"Dentro de Projetos, nova tab Breakdown com pergunta guia: 'Quais projetos estao gerando mais horas extras?' e bloco de questionamento: 'Por que o Projeto X concentra tanto esforco?'. Sem dados novos, so estrutura UI."

## Prompt de implementacao completa (curto)

"Tirar Projecao das tabs principais e mover para tabs internas de Projetos. Tabs internas: Gestao (atual), Projecao, Breakdown. Breakdown com titulo e perguntas guia. Sem alteracoes no backend."

## Prompt para implementacao com dados (quando existir endpoint)

"Projetos > Breakdown: consumir endpoint existente e listar projetos por horas extras. Usar tabela atual, sem redesign."

## Checklist de saida esperada

- Aba Projecao removida do nivel principal.
- Aba Projetos com tabs internas: Gestao, Projecao, Breakdown.
- Conteudo antigo de Projecao dentro de Projetos.
- Breakdown com UI basica e textos guia.

## Dicas de seguimento

- Se quiser validacao visual: "rodar app local".
- Se quiser so as mudancas: "nao rodar testes".
