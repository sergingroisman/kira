# UX do KIRA — Feed

Especificação do desenho que está no canvas `kira-ux-2027`, nó “Feed — fechamento:
8 corpos com posts de fonte”. Escrito para quem vai implementar: descreve o que a
tela é e **como cada palavra na tela se chama no código**.

O que está decidido por trás: [README](README.md) · ADR-0049 · ADR-6 · marca em
[`docs/marca/README.md`](../marca/README.md).

---

## 1. Ponto de partida: o que existe no código hoje

A tela implementada (`web/src/pages/Feed.tsx`) é o **protótipo anterior** do feed,
não o desenho:

| Hoje no código | No desenho |
| --- | --- |
| `Olá, dev.` + campo de prompt + 3 cartões de resumo + lista “Atividade” em um `Card` | três colunas, sem saudação, sem cartões de resumo |
| sugestão em `aside` separada | a conversa com o KIRA é **inline** no card de achados |
| só 6 tipos de evento (`FeedKind`) | 8 corpos de card |
| menu com `Motor, Fontes, RAG, Drive, Livros, Projeto` + `Feed, PRs, Metas` | menu com `Feed, Diagnóstico, Projeto, Wiki, Fontes, Rotinas` + `Conexões, Configurações` |

O desenho **substitui** a `Feed.tsx`. O contrato de dados (`web/src/lib/api.ts`) é
o que sobrevive — e é ele que a §7 estende.

## 2. Grade

| Parte | Medida | Comportamento |
| --- | --- | --- |
| coluna 1 · menu | 216 px, fundo `--railbg` | fixa; régua de 1 px à direita |
| coluna 2 · feed | 664 px **TOTAL** centralizados — 600 px úteis com 32 px de padding em cada lado (leitura fixada no lote AA-Z de 23/12: a aritmética do §8.10, 216+664+440=1320, só fecha com 664 total) | rola; régua de 1 px à direita |
| coluna 3 · estado | **36 px** fechada · **440 px** aberta | régua de 1 px à esquerda |

Régua vertical é o que separa as colunas — não há sobreposição flutuante, nem véu,
nem sombra. O desenho é de 1.440 px; **comportamento abaixo disso não está
desenhado** (§8, item 10).

## 3. Navegação

### 3.1 Menu (coluna 1)

```
[pato 26px] kira_          ← marca: docs/marca/README.md
kira · main                ← projeto · branch
─────────────
Feed            5          ← 5 = eventos esperando pessoa
Diagnóstico
Projeto
Wiki            2          ← 2 = páginas em staging
Fontes
Rotinas
─────────────
Conexões
Configurações
─────────────
serginho  local            ← dev_name · modo
```

- Item ativo: fundo branco, tinta 600, contorno de 1 px. Altura 33, raio 8.
- **Rótulo sempre com ícone**; não existe versão só-ícone.
- Contagem só onde há número real — nunca `0` decorativo.
- Trocar de item troca a coluna 2; **a coluna 3 mantém o estado** (aberta/fechada).

### 3.2 Coluna 3 fechada (36 px — estado padrão)

Pato de 24 px no topo (**abre**), os três números no centro e o **ícone de painel**
no pé (retângulo com divisória vertical — também abre; `title="Abrir a coluna de
estado"`). Os números, de baixo para cima: `3` rodadas de hoje · `11/50` chamadas
de LLM · `06:00` próxima rodada.

### 3.3 Coluna 3 aberta (440 px — dossiê do item)

| Parte | Conteúdo |
| --- | --- |
| cabeçalho | losango laranja · `item 4821` · `escrita` · `Azure.DevOps` · idade · `×` |
| título | título do work item |
| comando | cerca pontilhada `kira approve 4821` + copiar |
| efeitos | `disco` · `rede` · `llm`, um por linha |
| Fontes | três linhas ancoradas (arquivo:linhas · página:idade · chamada:modelo) |
| Trilha | `14:06 scan` · `14:07 triagem` · `14:08 aguardando aprovação` |
| rodapé | `store · awaiting_approval` · `copiar comando →` |

**Trocas de estado:** pato ou ícone de painel abrem · `×` fecha · escolher um post
abre aquele item. Hover, teclado e persistência do estado entre telas **não estão
desenhados** (§8).

## 4. O post e o card

Post na coluna 2, de cima para baixo:

1. **ícone de tom** 24 px (crítico, espera, concluído, registro);
2. **título** Inter 600 15 (corpo `fonte`: 16, até 2 linhas);
3. **evidência** em `--fg-soft` 13,5 — campos reais separados por `·`, código em
   mono 12,5 (`src/ado/client.rs`, `qwen3.5:4b`);
4. **card**;
5. **ações**: coração e balão com contagem **só quando existe**; pílula de estado
   quando espera alguém (ponto laranja 5 px com anel de tinta + rótulo);
6. **hora** relativa à direita, em `--subtle`.

Grade do post: `26 px · 1fr · 74 px`, gap 14, 40 px entre posts.

**Card** — igual nos oito corpos:

| Parte | Regra |
| --- | --- |
| moldura | 1 px, raio 12, fundo `--sunken` |
| barra de tom | 2 px no topo, na cor do tom |
| conteúdo | 12–15 px de padding; réguas de 1 px entre linhas |
| rodapé | 30 px: **fato calculado à esquerda, o único verbo à direita** |

O rodapé nunca repete o que já está na evidência, e nunca tem duas ações.

## 5. Os oito corpos

A coluna 2 **não escreve o nome do corpo**: o conteúdo identifica.

| Corpo | Mostra | Fato no rodapé | Verbo |
| --- | --- | --- | --- |
| **Fonte** | tile do domínio (inicial em mono), título linkado, trecho `gerada`, capa 16:9 quando a origem tem OG image | `2 fontes · 1 link` / `1 fonte · sem capa na origem` | `abrir na fonte ↗` |
| **Achados** | três linhas `pacote · severidade · alcance` + conversa inline com o KIRA e campo “Perguntar sobre estes achados…” | `5 outros achados no arquivo` | `ver todos` |
| **Correção** | três opções com rádio; a primeira marcada `sugerido` | `3 opções` | `registrar voto` |
| **Escrita** | comando em cerca pontilhada + efeitos `disco · rede · llm` | — | `copiar comando` |
| **Resposta** | conclusão + três fontes ancoradas (repo, wiki, livro) | `3 fontes · 8,4 mil tokens` + selo `gerada` | `abrir no Motor` |
| **Rascunho** | arquivo por linha: caminho, `+`/`−`, barra de proporção | `3 arquivos · 56 linhas` | `ver diff` |
| **Meta** | severidade com trilho de progresso e `n de m` | `fecha em 29/12 · no prazo` | `ver meta` |
| **Staging** | página candidata: caminho, selo `staging`, trecho, âncoras | `padroes.md também em staging` | `promover` |

`fonte` aparece duas vezes de propósito no desenho (com capa e sem capa): é a
prova da queda quando a origem não tem OG image.

## 6. Tons e estados

| Tom | Forma | Uso |
| --- | --- | --- |
| `crit` | `--danger` | o que quebrou |
| `wait` | laranja | espera uma pessoa |
| `done` | `--ok` | já está no lugar |
| `neutral` | `--border-strong` | só registro |

Estados escritos no card, por corpo: `aguarda você` (achados, escrita, staging) ·
`aguarda aprovação` (correção) · `aguarda revisão` (rascunho) · idade por extenso
na escrita (`aguardando desde 14:06 · 48 min`).

Os seis estados do sistema (carregando, vazio com ação, erro com ação, parcial, sem
dado com `—` e causa, offline com idade do último sucesso) estão no nó “Estados” do
canvas. **O Feed só mostra os três de espera** — os outros são requisito de
implementação, não desenho novo.

## 7. Nomenclatura: tela ↔ código

Regra: **se o dev não fala a palavra sem ter lido o briefing, ela não entra na
tela** (ADR-6). A coluna “estado” diz o que já existe: `existe`, `parcial`
(existe o nome, falta a tela) ou `proposto` (não existe em lugar nenhum).

### 7.1 Casca e navegação

| Na tela | Id no frontend | Código / backend | Estado |
| --- | --- | --- | --- |
| Feed | `feed` | `GET /api/feed` → `FeedPayload` | existe |
| Diagnóstico | — (`diagnostico`) | `GET /api/diagnostics` (ADR-6) · `kira triage --file` | proposto |
| Projeto | `projeto` | `config.toml` (org/projeto) · `capabilities` | parcial |
| Wiki | — (`wiki`) | `wiki_page` · `.kira/wiki-staging/` · `kira wiki promote` | proposto |
| Fontes | `fontes` (+ `rag`, `livros`, `drive` como chips) | `.kira/rag/inbox` · `repo_file`/`repo_fts` | parcial |
| Rotinas | — (`rotinas`) | tabela `schedule` | proposto |
| Conexões | — (`conexoes`) | tabela `capabilities` · `kira connect <provider>` | proposto |
| Configurações | — (`configuracoes`) | `~/.config/kira/config.toml` (0600) · `kira setup` | proposto |
| PRs (sai do menu) | `prs` | `kira pr draft` | existe |
| Metas (sai do menu) | `metas` | `summary.goals` — **sem tabela** | parcial |
| Motor (vira o dossiê da Resposta) | `motor` | `llm_calls` · `provider_state` · `kira doctor` | parcial |

### 7.2 Corpo do card (`FeedKind`)

O código tem **6** kinds; o desenho tem **8** corpos. Dois corpos não têm kind e um
kind cobre dois corpos:

| Corpo | `FeedKind` hoje | Backend do corpo | Estado |
| --- | --- | --- | --- |
| Fonte | **—** | busca web + OG image (a definir) | proposto `fonte` |
| Achados | `scan` | `.kira/findings.json` · `findings_series` | existe |
| Correção | `triage` | `kira triage` · `POST /correction/vote` (ADR-6) | parcial |
| Escrita | **—** | tabela `approvals` (`state='pending'`) · `kira approve <id>` | proposto `approval` |
| Resposta | `triage` (dividido com Correção) | `llm_calls` | parcial |
| Rascunho | `pr` | `kira pr draft` | existe |
| Meta | `goal` | **sem tabela** — só `summary.goals` | parcial |
| Staging | `wiki` | `wiki_page` · `kira wiki promote` | existe |
| Livro RAG | `rag` | `.kira/rag/inbox` | existe, **fora do feed** |

### 7.3 Campos que a tela precisa

Hoje `web/src/lib/api.ts` entrega `FeedEntry { id, kind, title, detail, time, tag }`
e `FeedPayload { devName, summary, entries, suggestion, status, source }`. O desenho
precisa de mais:

| A tela mostra | Campo necessário | Hoje |
| --- | --- | --- |
| pílula `aguarda você` | `state` semântico por entrada (`awaiting_human`, `awaiting_approval`, `awaiting_review`, `ok`, `failed`) | só `tag.label` texto livre |
| idade da espera (`48 min`) | `awaiting_since` | não existe |
| coluna 3 aberta | detalhe do item: comando, efeitos, fontes, trilha | não existe |
| `11/50` e `3` no rail | `calls_used`, `calls_max`, `rounds_today`, `next_round_at` | `status.calls` é string |
| `online · há 19 min` | `provider_state.last_ok_at` | `status.online` booleano |
| contagem do menu (`Feed 5`, `Wiki 2`) | `summary.feed`, `summary.staging` | `summary.prs`/`goals` sem origem |
| `2 fontes · 1 link` | `sources: [{ url, title, og_image }]` | não existe |

### 7.4 Componentes que já existem

| Peça do desenho | Componente |
| --- | --- |
| moldura do card | `components/Card` |
| selo de estado / pílula | `components/Tag` (tom = `FeedTone`) |
| cerca com comando + copiar | `components/CommandCopy` |
| campo “Perguntar sobre estes achados…” | `components/PromptField` |
| vazio com ação · carregando | `components/EmptyState` · `components/Skeleton` |
| ícone do corpo | `components/Icon` (`kindIcon` em `Feed.tsx`) |
| menu | `components/Sidebar` (já tem rótulo, contagem e status) |
| marca | `brand/Logo`, `brand/Mascot`, `brand/DuckPixel` |

## 8. Pendências para o desenho casar com o código

1. **Três corpos sem `FeedKind`.** Decidir entre criar `fonte` e `approval` e
   separar `resposta` de `triage`, ou manter 6 kinds com um campo `body`. Sem essa
   decisão, o card não sabe qual moldura desenhar.
2. **`state` de card.** `tag.label` é texto livre; precisa de enum (ver §7.3), senão
   a pílula e o tom podem divergir entre telas.
3. **`summary` sem origem.** `prs` e `goals` não têm tabela no store; `staging` não
   existe no payload.
4. **Sugestão.** O desenho não tem mais o `aside` de sugestão: a conversa com o
   KIRA é inline no card de achados. O campo `suggestion` do payload fica sem uso —
   decidir se morre ou vira a mensagem do KIRA dentro do card.
5. **Servidor de estado.** A coluna 3 precisa de um endpoint de detalhe por item;
   hoje não há nada entre `GET /api/feed` e o store.
6. **Navegação sem teclado.** Nenhuma tecla está mapeada no desenho; se houver,
   precisa de contrato antes de implementar.
7. **Persistência da coluna 3** ao trocar de tela e **seleção do post** que está
   aberto: não desenhados.
8. **Rótulo dos três números do rail.** Em 36 px eles aparecem sem rótulo; a leitura
   é a da §3.2 e não está escrita na tela.
9. **Estados que faltam no catálogo.** O nó “Estados” cobre 7 corpos × 6 estados e
   não inclui `fonte`.
10. **Responsivo.** O desenho é de 1.440 px e não há versão estreita: a coluna 3 em
    440 px + feed de 664 px + menu de 216 px somam 1.320 px. Decidir o que cede
    primeiro é trabalho de implementação, não do desenho.

## 9. Respostas do lote AA-Z (aprovadas pelo dono em 23/12/2026)

Lote de 6 perguntas (`docs/plans/design-questions.md`) resolvido em uma rodada.
Registro da decisão e dos valores medidos:

1. **Tokens do rail**: provisórios confirmados como FINAIS — `--railbg: sunken`
   (#fffdf8) · `--rail-border: hairline` (#f0e6d4) · `--rail-number: fg-muted`
   (com o valor novo da resposta 4/6: #6d6458).
2. **Larguras do rail**: `--rail-width: 36px` / `--rail-width-open: 440px`
   confirmados (wireframe; a aritmética do §8.10 fecha com eles).
3. **664 = largura TOTAL da coluna do feed** (600 úteis com 32 px de padding por
   lado) — anotado no §2; código já operava nessa leitura desde a Pedra B.
4. **Zero real vs dado ausente (§8.8)**: zero REAL mostra **"0"** — medida honesta,
   não decorativa; dado AUSENTE mostra **"—" com a causa** (tooltip no rail).
   `next_round_at` ausente = "—" (ausência de agenda, não é zero). Rail fechado
   (36 px) SEM rótulo abreviado: a ordem §3.2 (rodadas · chamadas · próxima, de
   baixo para cima) é a legenda; o rail aberto (440 px) rotula completo.
5. **Fundo do item ativo**: branco puro literal (`--surface-card`) — elevação de
   superfície (contorno 1px + peso 600) sustenta a leitura; intencional.
6. **Contraste (4,5:1, WCAG 2.x, medidos e aprovados)**: `--warn` #a8761b →
   **#8a5f14** (5,12–5,38 nos piores fundos) · `--ok` #2e9e63 → **#1f7f4a**
   (4,54–4,78) · `--fg-muted` #8a8072 → **#6d6458** (5,55–5,81) · laranja de TEXTO
   (hover do verbo) → **#b6510a** como novo token de texto âmbar (5,04–4,81) —
   marca/fundos laranja (#ff7a1a) ficam: forma, não texto. Preço aceito pelo dono:
   o laranja vira âmbar queimado nos usos de TEXTO. Dívida de laranja/ícone no
   mesmo tom, COM NÚMEROS (judge, auditoria do lote, 23/12): `.stripNumber`
   (Feed.module.css) usa laranja como TEXTO sobre warn-bg = 2,43:1 (regra ≥4,5:1
   para rótulo de estado); `.cursor` da marca (Logo.module.css) = 2,49:1 —
   CLASSIFICADO como FORMA (glifo da marca, sustentado pela forma como os demais
   pares da marca) e NÃO entra na dívida de texto; ícones laranja de
   Chip.module.css, Feed.module.css e Sidebar.module.css ficam abaixo do 3:1 de
   contraste não-textual (WCAG 1.4.11). Ajuste desses pontos = mesmo lote futuro
   de contraste, quando o canvas AA-Z validar os valores.
