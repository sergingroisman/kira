# ADR-0002 · Stack do server: Bun + Hono

## Contexto

API local leve, REST/JSON, 3 serviços no compose (instalação via Docker dentro da pasta
do projeto-alvo). O dono codifica junto e quer entender tudo (persona: "meu DNA no
código"). Evidência de RE: o produto mais rico analisado (Hatch/Muse) roda sobre TanStack
Query + REST/JSON sem stream persistente — `staleTime: 0`, `refetchOnMount: "always"`,
`retry: false`, errorSurface por domínio. Honestidade: o REA valida o FORMATO de
comunicação (REST/JSON + invalidação), não o runtime — a escolha de Bun+Hono é de DNA
do dono, apoiada nos fatos abaixo.

## Alternativas

a) NestJS: roda em Bun só pela camada de compatibilidade node/http; o PR da plataforma
   nativa (#18124) foi fechado SEM MERGE (verificado no GitHub, 13/10/2026); decorators
   e DI são a magia que o dono não quer.
b) Node + Fastify: maduro, mas exige Node separado do runtime do monorepo — Bun já é
   runtime, test runner (bun:test) e package manager do v3; adotar Node duplica
   toolchain e obriga outro runner de teste.
c) Go + chi: binário estático excelente, mas é stack fora do DNA do dono — código que
   ele não consegue ler de ponta a ponta contradiz o objetivo do rewrite.

## Decisão

Bun + Hono. Rotas REST/JSON explícitas, sem decorators, zero deps do Hono (<14 kB),
bun:test nos testes herméticos. No front, TanStack Query com o quarteto do Hatch —
padrão validado por quem você quer imitar.

## Consequências

- Um runtime só para server + web (Bun), CI TS = lint + test em bun.
- Bun evolui rápido: versão LOCKADA no package.json (persona §8: versões protegidas
  são confiança imediata).
- LLM e Ollama entram por HTTP quando chegarem (bloco 20 do trilho: LLM atrás de ACL);
  nenhum deles muda a stack.
- WSL/container: Bun roda em linux-x64 sem ajuste; imagem oven/bun.
