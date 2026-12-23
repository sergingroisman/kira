# Spec — Feed.tsx redesenhado (pedras, F0 fecha com a última)

> Aprovada pelo dono em 23/12/2026 com 2 ajustes. Design congelado = fonte de forma
> (docs/design/ux.md); mock só no front — o `/api/feed` real é da F1/F2 ("Kombai =
> front com mock"). 1 pedra = 1 commit atômico; judge no diff de cada uma; veto do dono.

## Regras transversais (valem em todas as pedras)

1. Zero HEX fora de `tokens.css`; token faltante se PEDE ao design, nunca inventa.
2. Vocabulário canônico: ux.md §7 — UI fala humano, código fala técnico.
3. Leitura é livre, escrita pede humano (ADR-0004): nenhum card executa.
4. Dado ausente é `—` com a causa.
5. **Regra do diff <400 linhas (ajuste do dono):** pedra que estourar quebra em
   C1/C2 (C1 = post+card genéricos + achados + resposta; C2 = os 6 corpos restantes).
   *Exceção registrada 23/12: o dono ACEITOU POR ESCRITO a C2 em pedra única
   (530 linhas de código+CSS > 400) — partir de novo em C2a/C2b é burocracia sem
   benefício; a lição vale para as próximas pedras (medir o diff ANTES de commitar).*
6. Testes visuais: o mock alterna estados (dev-only) — nada de fixture escondido.
7. Responsivo <1440 px NÃO desenhado: overflow horizontal + pendência §8.10 registrada.

## Pedra A — Contrato de dados §7.3 + mock

Muda: `web/src/lib/api.ts` + novo `feed-mock.ts`. Fora: componentes.
1. Tipos §7.3 completos: `state` (awaiting_human/awaiting_approval/awaiting_review/ok/failed)
   · `awaiting_since` · `calls_used`/`calls_max` INTEIROS (o `status.calls` string morre)
   · `rounds_today` · `next_round_at` · `provider_state.last_ok_at` ·
   `summary.feed`/`summary.staging` · `sources[{url,title,og_image}]`.
2. `FeedKind` = source · findings · correction · approval · answer · draft · goal · staging.
3. `ItemDetail` (dossiê): comando, efeitos[], fontes[], trilha[].
4. Mock com os 8 corpos (fonte com capa E a prova da queda sem capa).
DoD: tsc --noEmit verde · tipos §7.3 completos campo a campo · mock com 8 kinds ·
zero mudança de UI.

## Pedra B — Casca: 3 colunas + menu + rail

Base: ux.md §2/§3. Muda: `Feed.tsx` (casca) + `Sidebar` (contagens).
1. Grade 1440 px: menu 216 · feed 664 · coluna 3 fechada 36 / aberta 440 · réguas 1 px
   (sem véu, sem sombra, sem sobreposição).
2. Menu: 8 itens rotulados COM ícone sempre; contagem só com número real (Feed 5,
   Wiki 2 — nunca `0` decorativo); item ativo = fundo branco, tinta 600, contorno 1 px,
   altura 33, raio 8.
3. Rail fechado (36 px): pato 24 px no topo (ABRE) · `06:00 · 11/50 · 3` no centro ·
   ícone de painel no pé (TAMBÉM abre).
4. Coluna 3 mantém aberto/fechado ao trocar de item — persistência §8.7 decidida:
   em memória por sessão.
DoD: layout §2 exato · menu conforme · coluna 3 abre/fecha pelos 2 gatilhos ·
zero HEX fora de tokens · tokens faltantes pedidos ao design.

## Pedra C — O post, o card e os 8 corpos (quebra em C1/C2 se diff >400 linhas)

**Decisões do dono (23/12, audit C1 do judge):**
- **P5:** fato de achados = "N outros achados no arquivo" com `N = total − itens
  mostrados`; N=0 (todos mostrados) → fato NÃO aparece (contagem só com número real).
- **P6:** rascunho soma **SÓ ADIÇÕES** (56 = 12+6+38 — o desenho); remoções existem
  no contrato mas não entram no fato do rodapé.
- P11 (contraste AA nos tokens — medido) e P12 (PromptField digita) → **ressalva
  para a Pedra D, aceita por escrito pelo dono**; P11 sobe para o lote do design.

Base: ux.md §4/§5. Muda: componentes do post/card/corpos.
1. Grade do post `26 · 1fr · 74`, gap 14, 40 px entre posts; ícone de tom 24 px;
   título 15/600 (16 no corpo fonte, 2 linhas); evidência 13,5 em `--fg-soft`,
   código mono 12,5; hora relativa à direita.
2. Card: moldura 1 px raio 12 fundo `--sunken` · barra de tom 2 px no topo ·
   padding 12–15 · rodapé 30 px = fato calculado à esquerda + O ÚNICO verbo à direita.
3. Os 8 corpos do §5 do mock — PromptField inline no achados; rádio com `sugerido`
   na correção; cerca pontilhada + efeitos na escrita; selo `gerada` na resposta/fonte.
4. Pílula de espera: dot laranja 5 px com anel de tinta + rótulo âmbar ≥4,5:1.
5. Duras: rodapé nunca repete a evidência nem tem 2 ações · sem nome do corpo em
   maiúsculas no card · sem `···` · contagem de coração/balão só quando existe.
DoD: 8 corpos do mock · rodapé fato+um verbo · card nenhum executa · zero HEX.

## Pedra D — Estados + idade de espera

Base: ux.md §6 (tons e estados) + ux-kombai §7/§10 (checklist e contrato de
estados; a referência original "ui.md §6" era morta — corrigida em 23/12 antes
de codar). Muda: `lib/states.ts` + pílula de espera.
1. Os 6 estados do sistema (carregando, vazio com ação, erro com ação, parcial,
   sem dado `—` com causa, **offline com idade — ADIADO PARA F1 (ajuste do dono):
   o mock assume SEMPRE online**) via convenção única de `lib/states.ts`.
2. Os 3 estados de espera nos 5 corpos de espera, com idade por extenso derivada
   de `awaiting_since` ("aguardando desde 14:06 · 48 min").
3. Dois papéis por estado: forma ≥3:1, texto ≥4,5:1 — nunca laranja em texto
   corrido sobre creme.
4. Skeleton no lugar de spinner; erro sempre título + ação.
DoD: 5 estados do sistema + 3 estados de espera com idade · skeleton nunca spinner
eterno · mock alternável (dev-only).

## Pedra E — Dossiê (coluna 3 aberta, 440 px)

Base: ux.md §3.3 + §7.3 (detalhe via mock). Muda: componente do dossiê.
1. Cabeçalho: losango laranja · `item 4821` · tipo · domínio · idade · `×` (fecha).
2. Título do work item · comando em cerca pontilhada + copiar · efeitos
   `disco · rede · llm` (um por linha) · Fontes (3 linhas ancoradas:
   arquivo:linhas · página:idade · chamada:modelo) · **Trilha** (machine-activity:
   `14:06 scan · 14:07 triagem · 14:08 aguardando aprovação`) · rodapé
   `store · awaiting_approval` + `copiar comando →`.
3. Abre ao escolher qualquer post; fecha por `×`; dados via `ItemDetail` do mock;
   copiar funcional (CommandCopy existente).
DoD: abre de qualquer post · dados do mock · copiar funcional · trilha com
timestamps · estado mantém ao trocar de item.

## Fila

A → B → C (ou C1+C2) → D → E → **F0 FECHA** → F1 (ponte offline).
Cada pedra: tsc verde + CI verde + judge no diff + veto do dono.
