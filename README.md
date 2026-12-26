# Prisma Macro

Dashboard para acompanhar a economia argentina e comparar indicadores.

## Rodar localmente

Requer Node 24 ou mais recente.

```sh
npm install
npm run dev
```

| Comando | O que faz |
|---|---|
| `npm run data` | Coleta todas as séries e grava os JSON em `public/data` |
| `npm test` | Testa os cálculos da coleta |
| `npm run build` | Verifica os tipos e gera o site em `dist` |

## Páginas

- `/`: **A Argentina melhorou com Milei?** Uma pergunta por tela: voto, resposta em uma frase, quatro temas e os dois lados. As regras de comparação e os vereditos ficam em `src/veredito.ts`, com testes.
- `/painel/`: todos os gráficos e a comparação entre séries. Por enquanto a página inicial não tem links para ele (`SHOW_PANEL` em `src/Melhorou.tsx`).

O pior momento de cada indicador não é um ponto de partida normal: aparece só em "Mas tem um truque...", com a data e exemplos com fonte dos dois lados.

O voto fica só no navegador de quem responde.

## Como funciona

- `scripts/catalog.ts` lista as séries, com unidade, fonte e ressalvas. Para adicionar uma, inclua-a ali e, se quiser um gráfico, em `GROUPS` no `src/App.tsx`.
- O workflow `Atualizar dados` roda todo dia às 17h17 de Buenos Aires e grava as mudanças no repositório. O histórico do Git guarda as versões anteriores de cada série.
- Se uma fonte falhar, ou devolver uma série vazia ou truncada, o arquivo anterior é mantido, o site avisa no gráfico e o workflow termina com erro.
- O site lê só os próprios JSON, então uma API fora do ar não quebra a página.

## Dados atualizados à mão

Ficam em `scripts/manual.ts`, porque não encontramos uma API para eles. Atualize quando sair um número novo:

- **PIB e investimento** (INDEC, trimestral). Próxima divulgação: 18/03/2027.
- **Pobreza da UCA** (anual, em dezembro).
- **Desemprego:** só se o INDEC publicar um trimestre antes do datos.gob.ar.

## Regras dos dados

- O veredito segue a fonte oficial. Quando outra medição séria mostra uma mudança clara que a oficial não mostra, a página diz que as fontes divergem. Se a oficial está parada e uma estimativa mais recente confirma a outra medição, o veredito acompanha as duas. Hoje isso vale para a pobreza "Há um ano" (`POVERTY_RECENT`), até sair a taxa oficial do 2º semestre de 2026, em 31/03/2027.
- O índice de salários dos informais sai com cinco meses de atraso. O site leva cada valor ao trimestre em que foi medido e desconta a inflação desse trimestre.
- Valores em pesos (crédito e base monetária) são descontados da inflação.
- O datos.gob.ar data a pobreza pelo dia seguinte ao fim do semestre. A coleta corrige e falha se a fonte mudar esse padrão.
- As reservas são as **brutas**. As líquidas ainda não estão no site.
- A comparação em base 100 aceita só preços e índices, nunca taxas, saldos ou fluxos.
- Não há gráficos com dois eixos Y.

## Publicar no Cloudflare Pages

Conecte o repositório e use `npm run build` como comando de build e `dist` como pasta de saída. A versão do Node vem do arquivo `.node-version`.
