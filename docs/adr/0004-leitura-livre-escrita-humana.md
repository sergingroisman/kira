# ADR-0004 · Leitura é livre, escrita pede humano — zero execução na web

## Contexto

O design congelado decidiu (`docs/design/README.md` §3): card nenhum executa — ele
copia comando; a conversa com o KIRA é inline no card de achados (PromptField); e
ADR-0049 da main (dono, 22/Dez) decidiu que pendência é FILTRO, não tela. O composer
de comandos (ux-kombai §10-03, evidência REA) foi SUPERSEDido pela regra do design —
que é mais forte: read-only de verdade. O REA mostrou os três apps com execução local
(sandbox do Muse, cli-spawn-host do Claude, exec daemon do Grok); o v3 vai ALÉM deles
na restrição de propósito: a web não executa nada.

## Alternativas

a) Composer que executa (rascunho v3): uma superfície de escrita na UI — contra a
   regra "escrita pede humano" e contra o mandato read-only.
b) Modo pendências como tela (rascunho V1 do REA): ADR-0049 já decidiu — pendência é
   FILTRO do Feed (?filter=awaiting), pendências primeiro.

## Decisão

1. Nenhum card executa. Ações = copiar comando / abrir na fonte / registrar voto /
   promover / salvar-descartar-curtir — todas leitura ou voto, nunca escrita no repo.
2. A escrita acontece no terminal: `kira approve <id>` colado pelo dev.
3. Conversa com o KIRA: inline no card de achados (PromptField), não composer global.
4. A coluna de estado (coluna 3) abre o dossiê do item; estado persiste entre telas
   (persistência exata = pendência §8.7 do ux.md, registrada).
5. `suggestion` do payload antigo fica sem uso (pendência §8.4): a conversa inline
   venceu — o campo morre.

## Consequências

- O web/ fica 100% read-only: nenhuma rota de escrita além de voto/curtir/salvar.
- AGENTS Estética atualizada; o "96px reservados do composer" morre junto com ele.
- Pendências de produto abertas (registradas, não resolvidas): expiração do card de
  aprovação (hoje espera para sempre), teto de waypoints/rodada, teto de posts de
  fonte por rodada, tema claro/escuro (telas separadas hoje).
