# AGENTS.md — KIRA v3 (branch v3/ground-up)

KIRA é o patinho de borracha do teu projeto — só que vivo: o da velha guarda só escuta
enquanto você explica o código em voz alta; o teu explica, pesquisa, reflete e responde,
sempre com evidência arquivo:linha.
Para o dev com TDAH, o truque é esse: você senta e o projeto já pensou por você.
O Feed é onde esse pensamento aparece — a rede social do projeto.
Read-only por padrão. Nada é aplicado sem aprovação humana. Tudo nesta branch nasce do zero.
O patinho deste texto é o conceito (rubber duck debugging) — e, de propósito, também é o
mascote; a identidade visual mora em docs/marca/README.md.

## Onde está a verdade

1. Decisões: `docs/adr/` — ledger zerado nesta branch, começa em 0001 (os 49 ADRs do v1 ficam na main).
2. Design vivo: `docs/design/` (README = decidido + ordem das telas; ux.md = spec com nomenclatura tela↔código).
3. Marca: `docs/marca/README.md` — quem batiza é o design; código divergindo é bug em um dos dois.
4. Evidência de RE: `docs/re/` — todo achado citado por Evidence ID ou "leitura direta".
5. Plano e fatias: `docs/plans/`.
6. Ideias da semana: Notion — revisar sempre antes de abrir fatia. Ideia nova → lista de depois, nunca tarefa.

## Método (caderno Context Engineering)

1. Spec lean com critérios numerados ANTES de código. Uma sessão = um PR. PR por onda.
2. O dono vê cada arquivo e o porquê dele antes de existir.
3. Merge é humano, sempre. IA nunca aprova.
4. Commit atômico, ≤100 palavras, conventional commits, branch prefixo `v3/` (ex.: `v3/f1-ponte-triage`).

## Lei do domínio

1. Invariante do Caso: um caso só existe com evidência arquivo:linha. Toda afirmação do produto carrega evidência.
2. Determinismo: mesma entrada → mesmo output byte a byte. Findings sem timestamp, sem relógio, sem aleatoriedade; repo snapshot é entrada (gate M1 — provado pelo `tests/golden.rs` do R0b1, não pela sonda).
3. Spawn por arquivos: `request.json` + `report.json` em caminho declarado. stdout é log, nunca contrato (cicatriz: PR #136).
4. Estado nasce completo em F1: `awaiting_approval` + `generation`. Migrar estado depois é dívida que não criamos.
5. LLM é o último recurso: `// LLM porque: <razão>` em toda chamada. O determinístico vem antes.
6. Escada de comunicação: local → direta → rede. O degrau mais simples que resolve.
7. F3 (RAG) começa em FTS5; embeddings só depois de medido.
8. v3 = escopo mínimo, NÃO paridade com o motor v1 (aviso Frank Mega). O que não entra → lista de depois.
9. Orçamento por rodada, custo medido e visível no card (usage-review).

## Código

1. Identificadores em EN; comentários e tudo que o humano lê em PT-BR — o comentário carrega o porquê, com contexto e história.
2. TDD. Cobertura ≥70%. Testes herméticos: sem rede, sem relógio de parede, SEM keyring do OS (cicatriz: fix/tests-keyring-hermetic).
3. Erro nunca cru: Rust sem `unwrap`/`expect` em runtime; TS com erro tagado acionável, campo `remediation`.
4. Dependência nova só se economiza 100+ linhas (persona §2).
5. Gates de PR: fmt + lint -D warnings + test + build, nas linguagens do PR (Rust e/ou TS).

## Segurança

1. Segredo fora de log, DB e prompt. Segredo identificado, nunca exposto.
2. Dev local Windows: keyring. Container: secret file 0600. Credencial nunca embutida no processo de UI.
3. Escrita fora de `.kira/` e do DB da API: só com `--apply` + aprovação humana.

## Estética

1. Zero superfície de execução na web: card nenhum executa — copia comando. Leitura é livre, escrita pede humano.
2. UI fala humano, código fala técnico — vocabulário canônico em `docs/design/ux.md` §7.
3. Estados reais: skeleton, não spinner eterno; erro com título + ação; vazio com promessa de valor.
4. Tokens `--kira-*` batizados pelo design (`docs/design/` + `docs/marca/`); implementação viva em `web/src/styles/tokens.css`.

## Auditoria antes de commit

segredo fora de log/DB/prompt · determinismo · contrato por arquivos · LLM-last com `// LLM porque:`
· testes herméticos · schema com estado · nomenclatura de domínio · PT nos porquês, EN no código
· ADR com as duas opções.
