# Kira — web

Interface local do KIRA. Roda em loopback, servida pelo próprio binário Rust.

## Stack

Vite + React + TypeScript. Bun serve como gerenciador e runner (`bun install`,
`bun run dev`); o projeto também roda com npm, sem diferença no artefato.

## Comandos

```bash
npm run dev      # servidor de desenvolvimento
npm run build    # tsc -b + vite build -> dist/
npm run lint     # oxlint
npm run preview  # serve o dist local
```

## Estrutura

```
src/
  brand/          mascote (flat, pixel, silhueta) e a regra de escala
  components/     botão, chip, card, sidebar, campo de prompt, tag, skeleton
  lib/            cliente da API local e hook do feed
  pages/          uma tela por fase
  styles/         tokens.css (fonte de verdade) e global.css
public/brand/     arte aprovada do patinho e sprites
```

## Regras que o código respeita

- **Nenhuma cor, espaço ou duração fora de `styles/tokens.css`.** Componente usa
  custom property, nunca HEX solto.
- **Mascote por variante**, não por arquivo solto: `flat` no app, `pixel` no
  terminal, `silhouette` para glifo. Regras completas da marca — cor, geometria,
  grades e mínimos — em [`../docs/marca/README.md`](../docs/marca/README.md).
- **Pixel escala só em múltiplo inteiro** (`image-rendering: pixelated`).
- **`prefers-reduced-motion`** desliga o pisca e o shimmer.
- **Dados têm origem visível**: o feed mostra `dados locais` quando a API ainda
  não respondeu, em vez de fingir que veio do motor.

## Integração com o binário (pendente)

`dist/` será embutido no crate e servido por `kira dashboard --web`. Enquanto o
endpoint não existe, `GET /api/feed` responde 404 e `lib/api.ts` cai no conjunto
local — o mesmo formato que a API vai devolver.
