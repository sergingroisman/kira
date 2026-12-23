/**
 * Mock do Feed (v3) — 8 corpos + ItemDetail
 *
 * Origem:
 * - REA (Hatch): padrão "mock antes de UI" com contrato claro
 * - Design (ux.md §5): 8 corpos de card (achados, correção, escrita, resposta, rascunho, meta, staging, fonte)
 * - Design (ux.md §7.3): ItemDetail para dossiê (coluna 3)
 * - Legado: localFeed do api.ts antigo (6 kinds, desatualizado)
 *
 * Este mock cobre:
 * - Os 8 kinds (source, findings, correction, approval, answer, draft, goal, staging)
 * - Prova da queda: fonte COM capa OG image e fonte SEM capa
 * - Estados de espera (awaiting_human, awaiting_approval, awaiting_review)
 * - Sources ancoradas (arquivo:linhas, página:idade, chamada:modelo)
 * - Trilha de machine-activity (eventos timestamped)
 */

import type { FeedPayload, ItemDetail } from './api'

export const mockFeed: FeedPayload = {
  source: 'mock',
  devName: 'serginho',
  summary: {
    feed: 5,
    staging: 2,
  },
  status: {
    provider: {
      model: 'qwen3.5:4b',
      last_ok_at: '2026-12-23T14:46:00Z',
    },
    calls_used: 11,
    calls_max: 50,
    rounds_today: 3,
    next_round_at: '2026-12-24T06:00:00Z',
  },
  entries: [
    // 1. Fonte COM capa OG (prova de que funciona)
    {
      id: 'source-1',
      kind: 'source',
      title: 'REST 7.2 marca System.History como somente leitura em updates de work item',
      detail: 'learn.microsoft.com/azure/devops · gerada',
      time: '3 h',
      state: 'ok',
      awaiting_since: null,
      sources: [
        {
          url: 'https://learn.microsoft.com/azure/devops',
          title: 'REST 7.2 — Work Items',
          og_image: 'https://learn.microsoft.com/og-image.png',
          type: 'docs',
        },
      ],
    },
    // 2. Fonte SEM capa (prova da queda)
    {
      id: 'source-2',
      kind: 'source',
      title: 'Ollama 0.17.1 fecha o CVE-2026-7482 e assina o blob do modelo',
      detail: 'ollama.com/blog · gerada',
      time: '2 h',
      state: 'ok',
      awaiting_since: null,
      sources: [
        {
          url: 'https://ollama.com/blog/v0.17.1',
          title: 'Ollama v0.17.1',
          og_image: null, // SEM CAPA — prova da queda
          type: 'blog',
        },
      ],
    },
    // 3. Achados (com conversa inline PromptField)
    // DECIDIDO pelo dono (unidade do 42): total = achados — "8 de 42" mora no
    // título; "pacotes escaneados" é escopo do scan e mora na evidência, não aqui.
    {
      id: 'findings-1',
      kind: 'findings',
      title: '8 de 42 achados críticos',
      detail: '.kira/findings.json · dotnet · 3 transitivos',
      time: '3 h',
      state: 'awaiting_human',
      awaiting_since: '2026-12-23T14:46:00Z',
      sources: [],
      findings: {
        critical: 8,
        total: 42,
        items: [
          { pkg: 'Microsoft.Data.SqlClient', version: '5.1.1', severity: 'crit', scope: 'transitivo' },
          { pkg: 'Newtonsoft.Json', version: '13.0.1', severity: 'crit', scope: 'direto' },
          { pkg: 'System.Net.Http', version: '4.3.4', severity: 'high', scope: 'transitivo' },
        ],
      },
    },
    // 4. Correção (com rádio + sugerido)
    {
      id: 'correction-1',
      kind: 'correction',
      title: 'Causa raiz prevista no item 4821',
      detail: 'src/ado/client.rs · confiança 0,72 · 3 arquivos de contexto',
      time: '14 min',
      state: 'awaiting_approval',
      awaiting_since: '2026-12-23T14:39:00Z',
      sources: [],
      correction: {
        options: [
          { text: 'Renovar o token antes do retry', suggested: true },
          { text: 'Aumentar o backoff para 3 tentativas' },
          { text: 'Não alterar agora, só registrar no wiki' },
        ],
      },
    },
    // 5. Resposta (com selo "gerada")
    {
      id: 'answer-1',
      kind: 'answer',
      // P10: "3 fontes" saiu do título — o número já está no fato do rodapé
      title: 'Causa do 4821',
      detail: 'qwen3.5:4b · chamada 3 de 50',
      time: '2 min',
      state: 'ok',
      awaiting_since: null,
      sources: [
        { url: 'src/ado/client.rs:118', title: 'client.rs:118', og_image: null, type: 'repository' },
        { url: 'bugs/ado-timeout.md', title: 'bugs/ado-timeout.md · 12 dias', og_image: null, type: 'wiki' },
        { url: 'Refactoring · pág. 214', title: 'Refactoring · pág. 214', og_image: null, type: 'book' },
      ],
      answer: {
        tokens_used: 8400,
        text: 'O header é montado em client.rs:118 antes do refresh, então o retry reaproveita o token antigo. A correção fica no retry.',
        generated: true,
      },
    },
    // 6. Rascunho (com diff stats)
    {
      id: 'draft-1',
      kind: 'draft',
      title: 'Rascunho do PR #128 pronto',
      detail: 'sem push, sem rede · base main',
      time: '31 min',
      state: 'awaiting_review',
      awaiting_since: '2026-12-23T14:22:00Z',
      sources: [],
      draft: {
        files: [
          { path: 'src/ado/client.rs', additions: 12, deletions: 4 },
          { path: 'src/ado/retry.rs', additions: 6, deletions: 0 },
          { path: 'tests/ado_timeout.rs', additions: 38, deletions: 2 },
        ],
      },
    },
    // 7. Meta (com barras de progresso)
    {
      id: 'goal-1',
      kind: 'goal',
      title: 'Meta "zerar críticos"',
      detail: 'fecha em 29/12',
      time: '2 h',
      state: 'ok',
      awaiting_since: null,
      sources: [],
      goal: {
        progress: { done: 7, total: 11 },
        deadline: '2026-12-29',
      },
    },
    // 8. Staging (com selo "staging" + promover)
    // P10: título sem número, fato mostra paths
    {
      id: 'staging-1',
      kind: 'staging',
      title: 'Páginas novas em staging de wiki',
      detail: '.kira/wiki-staging/ · promoção é humana',
      time: '1 h',
      state: 'awaiting_human',
      awaiting_since: '2026-12-23T13:53:00Z',
      sources: [],
      staging: {
        // ADR-0008: trecho/âncoras opcionais preenchidos — ausente ficaria omitido
        pages: [
          {
            path: 'bugs/ado-timeout.md',
            trecho: 'O timeout do ADO acontece no retry porque o token é montado antes do refresh.',
            ancoras: ['src/ado/client.rs:118', 'chamada 11 de 50'],
          },
          {
            path: 'padroes.md',
            trecho: 'Erro acionável sempre carrega remediation — sem remediation não é acionável.',
            ancoras: ['src/report.rs'],
          },
        ],
      },
    },
    // 9. Escrita (comando + efeitos)
    {
      id: 'approval-1',
      kind: 'approval',
      title: 'Escrita pendente no item 4821',
      detail: 'o ciclo parou em awaiting_approval · 1 arquivo marcado',
      time: '48 min',
      state: 'awaiting_approval',
      awaiting_since: '2026-12-23T14:05:00Z',
      sources: [],
      // ADR-0008: dados da escrita no PRÓPRIO card (antes só no ItemDetail)
      approval: {
        command: 'kira approve 4821',
        effects: [
          { kind: 'disk', detail: '.kira/wiki/bugs/4821.md' },
          { kind: 'net', detail: 'nenhuma' },
          { kind: 'llm', detail: 'nenhuma' },
        ],
      },
    },
  ],
}

/**
 * Mock alternado (Pedra D) — estados fora do estado feliz, dev-only via ?mock=alt.
 * Prova dos estados de sistema e de espera: achados com scan FALHADO (dado
 * ausente é honesto: sem corpo, fact `—`), correção resolvida (ok), rascunho
 * em revisão e staging aguardando você (idade por extenso na pílula).
 */
export const mockFeedAlt: FeedPayload = {
  ...mockFeed,
  entries: [
    {
      id: 'findings-fail',
      kind: 'findings',
      title: 'Achados críticos em pacotes',
      detail: 'scan falhou: disco cheio · retry na próxima rodada',
      time: '5 min',
      state: 'failed',
      awaiting_since: null,
      sources: [],
    },
    {
      id: 'correction-ok',
      kind: 'correction',
      title: 'Causa raiz prevista no item 4821',
      detail: 'src/ado/client.rs · confiança 0,72 · 3 arquivos de contexto',
      time: '2 h',
      state: 'ok',
      awaiting_since: null,
      sources: [],
      correction: {
        options: [
          { text: 'Renovar o token antes do retry', suggested: true },
          { text: 'Aumentar o backoff para 3 tentativas' },
          { text: 'Não alterar agora, só registrar no wiki' },
        ],
      },
    },
    {
      id: 'draft-review',
      kind: 'draft',
      title: 'Rascunho do PR #128 pronto',
      detail: 'sem push, sem rede · base main',
      time: '31 min',
      state: 'awaiting_review',
      awaiting_since: '2026-12-23T14:22:00Z',
      sources: [],
      draft: {
        files: [
          { path: 'src/ado/client.rs', additions: 12, deletions: 4 },
          { path: 'src/ado/retry.rs', additions: 6, deletions: 0 },
          { path: 'tests/ado_timeout.rs', additions: 38, deletions: 2 },
        ],
      },
    },
    {
      id: 'staging-wait',
      kind: 'staging',
      title: 'Páginas novas em staging de wiki',
      detail: '.kira/wiki-staging/ · promoção é humana',
      time: '1 h',
      state: 'awaiting_human',
      awaiting_since: '2026-12-23T13:53:00Z',
      sources: [],
      staging: {
        pages: [
          {
            path: 'bugs/ado-timeout.md',
            trecho: 'O timeout do ADO acontece no retry porque o token é montado antes do refresh.',
            ancoras: ['src/ado/client.rs:118', 'chamada 11 de 50'],
          },
          {
            path: 'padroes.md',
            trecho: 'Erro acionável sempre carrega remediation — sem remediation não é acionável.',
            ancoras: ['src/report.rs'],
          },
        ],
      },
    },
    // 10. ADR-0010 (F1b): prova do corpo diagnostics — âncora existe/não existe
    {
      id: 'diagnostics-alt',
      kind: 'diagnostics',
      title: 'bug no src/main.rs:10 e src/lib.rs ausente no retry',
      detail: '.kira/spawn/1',
      time: '5 min',
      state: 'awaiting_approval',
      awaiting_since: '2026-12-23T14:22:00Z',
      sources: [
        { url: 'src/main.rs:10', title: 'src/main.rs:10', og_image: null },
        { url: 'src/lib.rs', title: 'src/lib.rs', og_image: null },
      ],
      diagnostics: {
        case_id: 9001,
        anchors: [
          { kind: 'evidence', path: 'src/main.rs', line: 10, exists: true, text: 'src/main.rs:10' },
          { kind: 'evidence', path: 'src/lib.rs', line: null, exists: false, text: 'src/lib.rs' },
        ],
        summary: { findings: 2, found: 1, not_found: 1 },
      },
    },
  ],
}

export const mockItemDetail: ItemDetail = {
  // ADR-0009: cabeçalho §3.3 com dado real (id composto na UI: "item 4821")
  item_id: '4821',
  domain: 'Azure.DevOps',
  command: 'kira approve 4821',
  effects: [
    { kind: 'disk', detail: '.kira/wiki/bugs/4821.md' },
    { kind: 'net', detail: 'nenhuma' },
    { kind: 'llm', detail: 'nenhuma' },
  ],
  sources: [
    { url: 'src/ado/client.rs:118', title: 'client.rs:118', og_image: null },
    { url: 'bugs/ado-timeout.md', title: 'bugs/ado-timeout.md · 12 dias', og_image: null },
    { url: 'chamada 11 de 50', title: 'qwen3.5:4b', og_image: null },
  ],
  trail: [
    { hora: '14:06', evento: 'scan' },
    { hora: '14:07', evento: 'triagem' },
    { hora: '14:08', evento: 'aguardando aprovação' },
  ],
}
