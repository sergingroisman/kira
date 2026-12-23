# Perguntas do Hermes para o design (canvas AA-Z) — lote de 23/12/2026

> Acumuladas nas auditorias das Pedras A/B/C1. Todas são decisão de FORMA —
> nenhum dos 4 agentes (judge/researcher/developer/writer) as resolve.
> Respostas destrocam Pedras D e E. Valores provisórios que o código usa hoje
> estão marcados — a troca é 3 linhas de token.

1. **Valores dos tokens do rail.** `--railbg` · `--rail-border` · `--rail-number`
   — ux.md §2/§3.1 dá os NOMES, não os valores. Provisórios em tokens.css:
   `var(--surface-sunken)` / `var(--border-hairline)` / `var(--fg-muted)`.

2. **Larguras do rail.** Confirmar `--rail-width: 36px` e `--rail-width-open: 440px`
   (ux.md §3.2/§3.3 — os nomes são do design, os valores são os do wireframe).

3. **664: total ou conteúdo?** ux.md §2 diz "feed | 664 px centralizados, 32 px de
   padding" e a aritmética do §8.10 (216+664+440=1320) trata 664 como largura TOTAL
   da coluna. Hoje o código usa 664 total (conteúdo 600). Fixar a leitura.

4. **Zero real vs dado ausente.** `rounds_today = 0` REAL mostra "0" ou "—"? A regra
   atual ("nunca 0 decorativo") colapsa zero real e ausência — §8.8 nota que em 36px
   os números aparecem SEM rótulo; a leitura §3.2 não está escrita na tela. Decidir
   (e se vale um rótulo abreviado no rail fechado).

5. **Fundo do item ativo.** ux.md §3.1: "fundo branco" — é BRANCO PURO
   (`--surface-card #ffffff`) literal no tema creme? Contraste do fundo sobre creme
   é 1,05:1 — a leitura vem só do contorno 1px + peso 600. Confirmar que é intencional.

6. **CONTRASTE falhando 4,5:1 nos tokens (medido pelo judge, 23/12):** sevhigh
   #a8761b sobre #fff6e3 = 3,71 · sevmedium/low #2e9e63 sobre #eaf7ef = 3,08 ·
   fg-muted sobre sunken = 3,82 · selo gerada sobre surface-tint = 3,53 · hover
   do verbo em laranja = 2,57. É decisão da AA-Z (valores dos tokens), não do
   código — o código aplica os tokens corretamente.
