# ADR-0049 — A trilha é o agrupamento; acento em duas camadas; composer no fim da trilha

- **Status**: proposto — aguarda aceite do dono · **Data**: 22/dez/2026
- **Relaciona**: `docs/re/ux-kombai.md` §3/§5/§9 · ADR-6 (vocabulário) · canvas
  `kira-ux-2027` (DS 1–3, V1–V3, AA, Z) · ADR-0033 (dashboard executa só com confirmação)

## Contexto

Os três rascunhos do Feed (V1 fila por exigência com fita marginal, V2 dossiê por
artefato, V3 eixo de tempo) compartilham o MESMO vocabulário de cards — ACHADOS,
CORREÇÃO, ESCRITA, RESPOSTA, RASCUNHO, META, STAGING — e diferem só no
agrupamento. O documento de RE (§3) propôs os três convivendo, um por fatia.
O dono decidiu em 22/dez/2026 que conviver como três "modos de app" custa
identidade: o dev teria de saber em qual modo está para achar a pendência.

## Decisão

1. **Um agrupamento: a trilha vertical de waypoints do dia.** Cada waypoint é um
   marco e expande num dos sete corpos. As dobras **AGORA / ÚLTIMA HORA / HOJE
   MAIS CEDO / ONTEM** são o eixo de tempo (o que a V3 desenhava) dentro da trilha.
2. **A fila de pendências não é um segundo layout**: é a mesma trilha filtrada por
   `state=awaiting_approval`, pendências primeiro (o que a V1 desenhava). A fita
   marginal vira a **cor do marcador** na linha da trilha.
3. **O dossiê não é um segundo layout**: é a **folha lateral** que abre do waypoint
   selecionado (o que a V2 desenhava).
4. **Estado da pendência é uma parada física**: o patinho (flat, ≥ 24 px) senta no
   waypoint atual, e a espera é um campo — `aguardando desde 14:06 · 48 min` — não
   uma notificação perdida.
5. **Composer no fim da trilha, 96 px reservados desde o primeiro paint**, aceitando
   só `kira ...` em mono (F1; chat livre fica fora). O comando digitado entra como
   waypoint novo, ancorado: terminal e feed no mesmo fluxo.

### Acento de UI — duas camadas, medidas

O laranja da marca (`#FF7A1A`) mede **2,49:1 sobre creme** e **7,24:1 sobre
`#111`**. Logo: no creme ele **reprova até o 3:1 exigido para forma** e não pode
ser texto; no escuro ele serve para tudo.

- **Forma** (dot, barra de tom, anel de foco): `#FF7A1A`, e no tema creme o dot
  carrega **anel de tinta de 1 px** — o anel mede 7,24:1 contra o laranja e
  18,03:1 contra o creme. É a mesma lógica que sustenta a marca ("a forma carrega
  a leitura").
- **Texto de estado**: token próprio de texto — `#A6440A` (5,81:1 no creme) — e no
  escuro o próprio `#FF7A1A` (7,24:1).

### Correções de token que a medição impôs

| Token atual | Medido | Veredito |
| --- | --- | --- |
| `--fg-muted` `#8A8072` | 3,70:1 no creme | **não é texto**; vira régua/ícone. Texto secundário é `--fg-soft` (7,21:1) |
| `--danger` `#C2503A` | 4,45:1 no creme | forma ok, **texto reprova AA** por um fio; rótulo "crítico" usa `#A9402C` (5,80:1) |
| `--warn` `#A8761B` | 3,80:1 | idem: rótulo usa `#8A5E0F` (5,44:1) |
| `--ok` `#2E9E63` | 3,24:1 | idem: rótulo usa `#1F7A4A` (5,09:1) |

## Alternativas rejeitadas

- **Três agrupamentos por fatia** (§3 do RE): mantém três modos e obriga o dev a
  saber onde está. Rejeitada pelo dono.
- **V1 como padrão em todo lugar**: perde o tempo como eixo. O RE mostrou
  (observado) que tempo + machine-activity é o coração do progresso de agente.
- **Laranja da marca em todo texto de estado**: ilegível para baixa visão e
  reprova WCAG — produto sério não faz.

## Consequências

- **Positivas**: uma navegação e três leituras; fila e dossiê deixam de ser telas;
  o custo do dia vira campo fixo do header (`hoje: 11 de 50 · 3 rodadas`).
- **Negativas**: trilha longa vira scroll infinito → mitigar com dobras por dia,
  filtro de estado e **agrupamento dos eventos de uma rodada em UM waypoint** com
  chips de passos (não um waypoint por evento).
- **Pendente de medição** (❓): o teto de waypoints por rodada antes de virar
  ruído; a expiração do card de aprovação (o KIRA hoje espera para sempre — o
  referencial do Grok expira em 10 min, e essa é uma escolha de produto, não de UI).

## Evidência

- ☑️ **observado**: os três apps interrompem com pendência visível (card de
  permissão, janela de consentimento, deck de aprovação); tempo e
  machine-activity são camadas distintas; custo é cidadão de primeira classe.
- 🔶 **inferido**: "fila = trilha filtrada" preserva a V1 sem segundo layout.
- ❓ **desconhecido**: teto de waypoints; expiração do card.
