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

## Como funciona

- `scripts/catalog.ts` lista as séries, com unidade, fonte e ressalvas. Para adicionar uma, inclua-a ali e, se quiser um gráfico, em `GROUPS` no `src/App.tsx`.
- O workflow `Atualizar dados` roda todo dia às 17h17 de Buenos Aires e grava as mudanças no repositório. O histórico do Git guarda as versões anteriores de cada série.
- Se uma fonte falhar, ou devolver uma série vazia ou truncada, o arquivo anterior é mantido, o site avisa no gráfico e o workflow termina com erro.
- O site lê só os próprios JSON, então uma API fora do ar não quebra a página.

## Regras dos dados

- Valores em pesos (crédito e base monetária) são descontados da inflação.
- As reservas são as **brutas**. As líquidas ainda não estão no site.
- A comparação em base 100 aceita só preços e índices, nunca taxas, saldos ou fluxos.
- Não há gráficos com dois eixos Y.

## Publicar no Cloudflare Pages

Conecte o repositório e use `npm run build` como comando de build e `dist` como pasta de saída. Defina a variável `NODE_VERSION` como `24`.
