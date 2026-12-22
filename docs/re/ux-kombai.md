# UX RE → design do KIRA v3 (para o Kombai)

**Para quem**: o agente de design (Kombai) construindo o front do KIRA v3.
**O que é**: os achados de UX da engenharia reversa (Muse/Hatch, Claude,
Grok/sand) cruzados com os rascunhos reais do dono — o que os rascunhos já
acertam, o que falta, e a direção por fatia — mais a proposta nova de
navegação (§9, A Trilha).
**Fontes**: `docs/re/muse-ai.md`, `docs/re/claude-desktop.md`,
`docs/re/grok-bot.md`, `docs/re/kira-v3-synthesis.md` + os rascunhos
(**lidos de verdade em 22/12**):

- `Feed V1 — fila por exigência com fita marginal.png`
- `Feed V2 — dossiê por artefato com trilho e faixas.png`
- `Feed V3 — eixo de tempo com severidade dentro da janela.png`
- `Z — Pixel art_ variantes do patinho.png`
- `AA — Regras da marca (logo + mascote).png`

## 0 · Leitura real dos rascunhos (inventário)

**Cards — a unidade do sistema (idênticos nas 3 variantes):**
- `ACHADOS`: lista de pacotes com severidade colorida (crítico/alto) +
  transitive/direto + contagem "8 críticos de 42" + "ver os 42 →".
- `CORREÇÃO`: radio de opções de correção com **SUGERIDO** destacado +
  "registrar voto" + confiança (0,72) no rodapé.
- `ESCRITA`: **o card de aprovação** — comando `kira approve 4821`
  copiável, checkboxes de efeitos declarados (**DISCO** → `.kira/wiki/bugs/
  4821.md`, **REDE** → nenhuma, **LLM** → nenhuma), "exige humano",
  "copiar comando", status "aguarda aprovação".
- `RESPOSTA`: fala do Motor (qwen3.5:4b · 8,4 mil tokens · **chamada 3 de
  50**) com as 3 fontes ancoradas (repositório · 14 linhas / wiki · 12 dias /
  livro · 2 trechos) + "abrir no Motor" + curtir/conversar.
- `RASCUNHO`: PR draft com diff stats (+12/-4 …) e barras ascii de diff,
  "sem push, sem rede · base main", "ver diff".
- `META`: "zerar críticos em 7 de 11" com barras por severidade (alto 4 de
  5, médio 3 de 3, baixo 0 de 3) + "fecha em 29/12 · no prazo".
- `STAGING`: páginas de wiki-staging com "promover" (promoção é humana).
- Footer comum: ♥ curtir · 💬 conversar · status laranja ("aguarda você",
  "aguarda aprovação").

**Os 3 agrupamentos:**
- **V1 (fita marginal)**: coluna única com fita vertical à esquerda e
  timestamps na margem; seções "aguardando você" (4) / "sem pendência" (3) /
  "registro" (3). O pendente vem primeiro — a fila é de EXIGÊNCIA.
- **V2 (dossiê por artefato)**: sidebar com artefatos ("item 4821 · 3
  artefatos · espera", "42 pacotes", "PR #128", "wiki-staging", "meta
  críticos", "Refactoring", "registro") + coluna principal com o dossiê do
  item (header `item 4821 · AWAITING_APPROVAL`) e linhas compactas para os
  demais (título + meta + hora + chevron).
- **V3 (eixo de tempo)**: coluna única com cabeçalhos AGORA / ÚLTIMA HORA /
  HOJE MAIS CEDO / ONTEM e timestamps à direita — a rodada como diário.

**Marca (AA) e mascote (Z):**
- Paleta de marca, 4 cores em token, contrastes JÁ medidos: `--color-yellow
  #FFC531` (corpo; 1,5:1 sobre creme, 11,9:1 sobre #111),
  `--color-yellow-deep #E9A50F` (asa/sombra; 2,0:1 / 9,8:1),
  `--color-orange #FF7A1A` (bico, pés e **sublinhado do wordmark**; 2,5:1 /
  7,1:1), `--color-ink #111111` (olho/chevron; 18,0:1 / 11,9:1); creme
  `#FFF9EF`, fundo escuro `#111111`.
- Pato: **flat no app** (h ≥ 24 px), **pixel no terminal** (32 é o mestre
  do pixel; 16 é desenho próprio, não redução; favicon 16/32 desenhado na
  grade); uma cor para carimbo/impressão; negativo: o pato NÃO troca de cor
  no escuro, só o texto vira creme; mínimos 20 px (lockup) / 24 px (símbolo);
  proibições: esticar/achatar, girar/inclinar, trocar cores, sombra/brilho/
  contorno.
- Wordmark `kira_` com **sublinhado laranja como cursor**; 3 opções de
  fonte (Inter 700 recomendada / Poppins 700 / JetBrains Mono 700 — esta
  CLI/terminal).
- No app o patinho aparece no bubble "Olá, dev. O que vamos debugar hoje?"
  e no header do terminal ("kira 0.1 · LOCAL · READ-ONLY").

**Observação-chave (validada pelo RE):** os 3 layouts compartilham o mesmo
vocabulário de cards e ações — o design JÁ é um design system; a escolha
não é "V1 vs V2 vs V3", é **qual agrupamento serve qual fatia** (§3).
E o vocabulário amável do ADR-6 já está escrito nos rascunhos (§4).

## 1 · Princípios "roubados com honra" — e o estado de cada um nos rascunhos

1. **Estado antes de conteúdo** (Hatch: Skeleton 372/suspense 249/erro por
   domínio). ☑️ Rascunhos: **NÃO desenhado** — só estado feliz. → trabalho
   principal do start (§8).
2. **Progresso de agente = transcrição + machine-activity + chips + pills**
   (Grok). ☑️ Rascunhos: machine-activity = seção **"registro"** (doctor,
   scan, Refactoring indexado); custo visível = **"chamada 3 de 50"** no
   card RESPOSTA; artefato-output = **pill do RASCUNHO** com diff bars. Já
   inventado com estilo próprio — manter e estender (chips de passos da
   rodada ainda não existem).
3. **Aprovação = efeitos declarados + timer + "sempre permitir"** (Grok
   card 10 min; Hatch "Sempre permitir para este conector"). ☑️ Rascunhos:
   efeitos declarados **já estão** (DISCO/REDE/LLM com alvo). ◻ Faltam:
   **idade** ("aguardando desde 14:06") e "sempre permitir este tipo"
   (→ allowlist).
4. **Resumo de tarefa em 1 linha** (Hatch `BrowserTaskSummaryText`).
   ☑️ Presente implicitamente nas sub-linhas mono de cada card
   (`.kira/findings.json · dotnet · 3 transitivos`) — o padrão já é esse.
5. **Segredo com nome e rosto, nunca valor** (Grok vault). ◻ Nos rascunhos
   ainda não há tela de credenciais; quando houver: presença (✓/—), nunca
   valor.
6. **Altura do composer reservada no primeiro paint** (Hatch 96px).
   ◻ O Feed dos rascunhos não tem composer visível — decidir se o input
   de comando/pergunta entra no Feed (reservar a altura desde o dia 1).
7. **Vazio com promessa de valor; erro com título + ação** (Hatch pt_BR).
   ◻ Não desenhado; o tom já está dado ("Olá, dev. O que vamos debugar
   hoje?" é a voz certa).
8. **Tokens desde o dia 1** (Hatch `--hatch-*`; Grok Stylex sem CSS avulso).
   ☑️ AA já define os tokens de MARCA com contraste medido. ◻ Faltam os
   tokens de UI (superfícies, severidade, raios) — §5.
9. **Custo visível como cidadão** (Grok `usage-review`). ☑️ "chamada 3 de
   50" já está no card; falta o total do dia em lugar fixo (header).

## 2 · O que evitar (com a razão)

- **Canvas 3D espacial** (Muse): conhecimento do KIRA é lista + grafo
  pequeno; os rascunhos já são lista — não abandone a direção.
- **Multi-window** (Claude): V2 vira página, não janela; folha/modal para o
  dossiê.
- **Jargão de produto** ("teach/warm-up/leasing"): os rascunhos estão
  limpos ("exige humano", "aguarda você") — manter esse nível.
- **Feature flags soltas na UI sem default** (~130 gates no Hatch).

## 3 · As três variantes × as fatias (proposta)

| Variante | Leitura | Fatia onde brilha | Apoio |
|---|---|---|---|
| **V1** fila por exigência + fita marginal | pendentes primeiro, timestamps na margem | **F4** curadoria rápida (salvar/descartar/curtir) | dashboard atual (lista+sparkline); pills de severidade do Grok |
| **V2** dossiê por artefato + trilho e faixas | sidebar de artefatos, dossiê aberto à direita | **F3** Feed ↔ casos/wiki | Claude frames/artifacts (dossiê vivo); approval deck do Hatch |
| **V3** eixo de tempo + severidade na janela | AGORA/ÚLTIMA HORA/HOJE MAIS CEDO/ONTEM | **F2** rodada diária com custo | machine-activity do Grok; `flowing-transcript`; usage-review |

Proposta de partida (RE): **V3 como padrão da rodada (F2), V1 como padrão
da fila de pendências (F4), V2 como folha/dossiê que abre de qualquer item
(F3)** — os três coexistem porque são o mesmo sistema de cards. Decisão
final: dono + Kombai.

## 4 · Vocabulário em 2 camadas (ADR-6) — já materializado nos rascunhos

| UI (dos rascunhos — manter) | Código/API (técnico) | Observação |
|---|---|---|
| aguardando você / aguarda aprovação | `awaiting_approval` | estado laranja no footer do card |
| exige humano | `write requires human` | header do card ESCRITA |
| registrar voto | `POST /correction/vote` | card CORREÇÃO |
| abrir no Motor | `open llm detail` | o "Motor" é o LLM local (qwen3.5:4b) |
| chamada 3 de 50 | `llm_calls_used/max_per_day` | custo visível (F2) ✓ |
| ver os 42 → | `GET /findings?limit=all` | card ACHADOS |
| promover | `wiki promote` | card STAGING (promoção humana) ✓ |
| SUGERIDO / GERADA / STAGING | `suggested` / `generated` / `staged` | badges pequenos |
| salvar / descartar / curtir | `POST /feed/:id/{save,discard,like}` | F4 |
| Olá, dev. | greeting | voz do mascote |

## 5 · Tokens — os de marca já existem; faltam os de UI

**Tokens de marca (AA, contrastes medidos — NÃO reinventar):**
`--color-yellow #FFC531`, `--color-yellow-deep #E9A50F`,
`--color-orange #FF7A1A`, `--color-ink #111111`; creme `#FFF9EF`; escuro
`#111111`. Regras: pato amarelo não inverte no escuro; sublinhado = cursor
do wordmark; mínimos 20/24 px.

**Tokens de UI a batizar (esqueleto; nomes por papel, valores por tema):**

```css
:root {
  /* superfícies — mapear para creme/tinta do AA por tema */
  --kira-surface:            /* creme claro / #111 escuro */;
  --kira-surface-raised:     /* card */;
  --kira-surface-inset:      /* poço de código/diff */;
  --kira-border-soft:        /* hairline dos cards */;
  /* severidade — a "fita" da V1/V3; 4 valores, do ACHADOS e da META */
  --kira-sev-critical: ; --kira-sev-high: ; --kira-sev-medium: ; --kira-sev-low: ;
  --kira-sev-ok:             /* verde das barras da META */;
  /* acento de ação/estado vivo — derivar do --color-orange, não copiar o pato */
  --kira-accent:             /* "aguarda você", links, sublinhado */;
  /* texto de agente */
  --kira-agent-bubble-bg:    /* card RESPOSTA */;
  --kira-diff-add: ; --kira-diff-del: ;   /* barras do RASCUNHO (verde/vermelho) */
  /* layout */
  --kira-composer-reserved-height: /* só se houver composer no Feed */;
  --kira-radius-card: ; --kira-radius-pill: ;
  --kira-font-mono:          /* caminho, comando, diff — já usado nos rascunhos */;
}
```

Nota do RE: o laranja da marca (bico/cursor) e o laranja de "aguarda você"
nos cards parecem ser o MESMO tom nos rascunhos — decidir conscientemente
se acento de UI = laranja da marca (eco forte) ou tom próprio (a marca fica
exclusiva do pato/wordmark). Os contrastes do AA (2,5:1 no creme) mostram
que laranja é para FORMA/acento, não para texto corrido — severidade em
texto precisa de tokens próprios com contraste ≥ 4,5:1.

## 6 · Mascote — papéis de estado (arte Z/AA já define o visual)

AA/Z definem: flat no app, pixel no terminal, mínimos, proibições. O RE
adiciona os **papéis** (cada um = 1 frame pixel/flat, sem animação):

- **idle** — "Olá, dev." (já desenhado no bubble);
- **trabalhando** — rodada ativa (aparece junto ao machine-activity andando);
- **aguardando você** — pendência de aprovação (olha para o card ESCRITA);
- **dormindo** — budget do dia esgotado / stale (comunica idade do último
  sucesso — regra `stale` do KIRA atual).

Regra do AA que ajuda: no escuro o pato não troca de cor — os papéis de
estado NÃO podem depender de recolorir o pato; use pose/olho/marcador ao
lado (rótulo, como o AA já exige: "em UI ele nunca aparece sozinho — sempre
com rótulo").

## 7 · Checklist de estados por tela (o RE garante: é o que separa produto de demo)

Para CADA tela/componente: carregando (skeleton da forma final) · vazio
(promessa de valor + próxima ação) · erro (título + ação; causa técnica em
`<details>`) · parcial/fail-open (fonte falhou + nota) · sem dado (`—` +
causa) · offline/budget (stale + idade). Telas mínimas F0/F1: Feed,
Diagnostics, folha de aprovação.

## 8 · Gaps concretos detectados nos rascunhos (o trabalho do start)

1. **Estados ausentes** — os 3 feeds desenham só o estado feliz; aplicar o
   checklist §7 aos cards (especialmente: ACHADOS com scan falhado,
   RESPOSTA com Motor offline, card sem fonte nenhuma).
2. **Card ESCRITA sem tempo** — o Grok usa timer (10 min); o KIRA espera
   para sempre: então mostrar **idade** ("aguardando desde 14:06 · 48 min")
   — quem espera muito vira destaque na fila V1.
3. **"Sempre permitir este tipo" ausente** — no card ESCRITA; escreve na
   allowlist (o Hatch e o Grok provam o padrão).
4. **Feed escuro não composto** — AA resolve os contrastes (patinho 11,9:1,
   texto creme 18:1); falta o layout escuro dos cards (superfícies, hairline,
   badges de severidade no escuro).
5. **Total do dia** — "chamada 3 de 50" está no card; falta o agregado fixo
   (header do Feed: "hoje: 11 de 50 · 3 rodadas").
6. **Mascote sem papéis** — só o bubble idle existe; desenhar os 4 frames
   (§6) respeitando os mínimos do AA.
7. **Chips de passos da rodada** — o RE propôs (do Grok); os rascunhos têm
   o "registro" (machine-activity) mas a RODADA ainda não mostra seus
   passos como chips clicáveis dentro do card.
8. **Wordmark**: fechar a fonte (Inter recomendada no AA) — o sublinhado
   cursor é assinatura; garantir que ele sobrevive ao mínimo de 20 px.

## 9 · Ideia nova (síntese do RE): A Trilha — o dia do KIRA como waypoints

### 9.1 O que os três apps têm EM COMUM (invariantes, com evidência)

1. **Agente em background + interrupção humana**: Muse (approval card deck
   no meio do feed), Claude (janela `local_exec_consent` dedicada), Grok
   (permission card com timer de 10 min). Todos: a máquina pede, o humano
   decide — e a pendência é um ESTADO visível, não uma notificação perdida.
2. **Duas camadas de narrativa**: fala fluida + log discreto de eventos.
   Muse (chat + `BrowserTaskSummaryText`), Grok (`flowing-transcript` +
   `machine-activity`), Claude (transcript + worker de busca). A fala
   NARRA; o log PROVA — nunca misturam.
3. **Artefato como objeto nomeado**: PR draft/artifact/dossiê/página wiki
   com endereço próprio (Grok `task-pr-pills`, Claude artifacts, Muse
   wiki-staging). Output não é texto perdido no chat.
4. **Ação ancorada em evidência**: fontes, diff, comando visível em toda
   decisão (regra do KIRA já nasce aí).
5. **Custo observável**: Grok `usage-review`, contagem no rascunho do dono
   ("chamada 3 de 50").
6. **Memória curada com promoção humana**: Muse wiki-staging + "promover",
   Grok `memory-learned-day`, Claude frames/comments — permanente só com
   curadoria.
7. **UM personagem com voz** (não marca fria): "Olá, dev." (Hatch), bot
   persona (Grok), buddy (Claude).

### 9.2 O que NENHUM dos três faz (o espaço aberto)

- **Terminal e feed no mesmo fluxo** — Claude separa terminal (pty-host);
  Grok tem slash commands efêmeros; Muse não tem CLI. O KIRA é CLI-first:
  o comando digitado no web pode VOLTAR COMO CARD no feed.
- **A pendência como parada na rota** — todos interrompem; ninguém mostra
  "a trilha parou AQUI há 48 min" como sinal físico.
- **O mascote como marcador de estado da rota** — os três têm mascote
  estático (ou nenhum); nenhum usa o personagem para dizer ONDE o trabalho
  parou.
- **Futuro visível** — os três mostram só o passado; a rodada agendada de
  amanhã não aparece em lugar nenhum.

### 9.3 A ideia: TRILHA DE WAYPOINTS (o dia do KIRA como expedição)

Um FEED não é lista, nem timeline, nem fila: é uma **trilha vertical com
marcadores de estado**. O patinho (flat, ≥24 px) está PARADO no waypoint
atual — **a trilha não anda sem o humano** (invariante 1 invertido em
identidade: "o patinho não anda sem você").

- **Waypoint** = marco do dia (rodada executada, achado, pendência,
  artefato, comando rodado). Cor do marcador = severidade (herda a fita da
  V1); dobras do dia = AGORA / ÚLTIMA HORA / HOJE MAIS CEDO / ONTEM (herda
  V3); dossiê abre como folha (herda V2).
- **Estados de waypoint**: `✔` concluído · `●` aguardando você (o patinho
  sentou AQUI, com idade: "desde 14:06 · 48 min") · `○` agendado (amanhã,
  com custo reservado).
- **Os 7 cards do Kombai NÃO morrem**: cada waypoint EXPANDE no card
  correspondente (ACHADOS/CORREÇÃO/ESCRITA/RESPOSTA/RASCUNHO/META/STAGING).
  A trilha é a navegação; os cards são o conteúdo.
- **O terminal vive no fim da trilha**: composer aceita `kira ...` (mono)
  e o resultado entra como waypoint NOVO, ancorado — a CLI dentro do feed.
  F0/F1: `kira triage --file` → waypoint Diagnostics.
- **Custo e destino no header**: "hoje: 11 de 50 · 3 rodadas" + a META como
  destino da trilha ("zerar críticos · 7 de 11 · faltam 4 · no prazo").

### 9.4 Wireframe (ASCII, papel de parede do start)

```text
┌────────────────────────────────────────────────────────────────┐
│  🦆 kira_   trilha de hoje                 hoje: 11 de 50 · 3 rodadas │
│  meta "zerar críticos" · 7 de 11 · faltam 4 · no prazo         │
├────────────────────────────────────────────────────────────────┤
│  AGORA                                                         │
│  │                                                             │
│  ●🦆─ sentou aqui · aguardando você · desde 14:06 (48 min)     │
│  │  ┌────────────────────────────────────────────────────┐    │
│  │  │ ESCRITA · exige humano                             │    │
│  │  │ kira approve 4821                        [copiar]  │    │
│  │  │ ☐ DISCO .kira/wiki/bugs/4821.md                    │    │
│  │  │ ☐ REDE  nenhuma          ☐ LLM  nenhuma            │    │
│  │  │ [sempre permitir este tipo]                        │    │
│  │  └────────────────────────────────────────────────────┘    │
│  │                                                             │
│  ●── 8 achados críticos em 42 pacotes      sev ●● crítico      │
│  │   (dobrado — clique expande o card ACHADOS)                 │
│  │                                                             │
│  ÚLTIMA HORA                                                   │
│  ●── rascunho PR #128 pronto · sem push · base main            │
│  ●── causa do 4821, com 3 fontes · chamada 3 de 50             │
│  ●── meta avançou: 7 de 11 · faltam 4                          │
│                                                                │
│  HOJE MAIS CEDO                                                │
│  ●── wiki-staging +2 páginas · aguardando promover             │
│  ●── doctor · ollama 0.17.1 · azure conectado · read-only      │
│                                                                │
│  ONTEM                                                         │
│  ○── rodada agendada · amanhã 06:00 · 1 chamada reservada      │
│                                                                │
│  ▼ digite um comando — ele entra na trilha                     │
│  ┌────────────────────────────────────────────────────┐       │
│  │ kira doctor_                                        │       │
│  └────────────────────────────────────────────────────┘       │
└────────────────────────────────────────────────────────────────┘
```

### 9.5 Por que é nova (e onde os 3 falham nela)

- Terminal→card no mesmo fluxo: nenhum dos três tem (§9.2).
- Pendência como PARADA física com idade: o Grok tem timer de card; ninguém
  mostra a idade como sinal de fila.
- Futuro (rodada agendada + custo reservado) visível: ausente nos três.
- Mascote como ponteiro de estado: nenhum.

### 9.6 Mapeamento nas fatias

- **F0**: trilha estática, 3 waypoints fake, header sem custo real.
- **F1**: waypoint Diagnostics (`kira triage --file`) expansível.
- **F2**: waypoint de rodada com custo + dobras de tempo.
- **F3**: folha/dossiê (V2) abre do waypoint; wiki-staging com "promover".
- **F4**: footer do card (salvar/descartar/curtir) + "sempre permitir" na
  ESCRITA.

### 9.7 Riscos honestos

- Trilha longa vira scroll infinito (o Grok tem um gate exatamente para
  isso) → mitigar com dobras por dia + filtro de severidade na fita.
- O agrupamento por artefato (V2) precisa continuar alcançável: folha +
  busca na sidebar.
- Waypoints demais por rodada: agrupar eventos do agente em UM waypoint de
  rodada com chips de passos (não 1 waypoint por evento).

## 10 · Decisões fechadas (form do Kombai, 22/12) — o contrato que server/ e web/ consomem

Estas três foram decididas pelo dono no primeiro form de design. A
implementação é do Kombai; os contratos abaixo são lei para o v3.

**01 · Navegação — Trilha como padrão único.** Um só agrupamento: a trilha
de waypoints (§9), com o patinho parado na pendência. As três variantes
viram **densidades da mesma trilha**:
- modo padrão = dobras de tempo (AGORA / ÚLTIMA HORA / HOJE MAIS CEDO /
  ONTEM) — herda V3;
- modo pendências = trilha filtrada por `state=awaiting`, pendências
  primeiro — herda V1 (é a fila de curadoria do F4);
- folha do item = dossiê que abre de qualquer waypoint — herda V2.
Os 7 cards e o design system ficam intactos — muda só a amarração. A
pendência continua sendo waypoint onde o patinho senta, com idade visível.

**02 · Acento de UI — forma com a marca, texto com tom próprio.**
- Formas (dot/barra/anel): laranja da marca `#FF7A1A`. No tema escuro
  (`#111111`, contraste 7,1:1) serve para tudo; **no tema creme (2,5:1) o
  dot ganha anel/traço de tinta `#111111`** — a mesma lógica do olho do
  pato no AA ("a forma carrega a leitura, e o olho em tinta é o que
  sustenta") para atingir o 3:1 de forma do WCAG;
- Rótulo de estado em texto ("aguarda você"): âmbar escuro próprio com
  **≥ 4,5:1** sobre creme e sobre tinta;
- Os números medidos são publicados no quadro de tokens (§5) junto com os
  contrastes do AA.

**03 · Composer — sim, com altura reservada.** Fixo no rodapé,
**96px reservados desde o primeiro paint** (uma linha de CSS no primeiro
commit; evita o reflow do feed). Escopo F1: aceita **só comandos
`kira ...`** (mono, sem chat livre); o resultado entra como **waypoint novo
ancorado** na trilha (é onde a F1 inteira acontece: `kira triage --file` →
waypoint Diagnostics). Estados do composer (digitando / rodando / falhou /
vazio) entram no checklist de estados (§7) junto com os dos cards.

