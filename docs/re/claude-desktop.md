# Claude (Anthropic) — Electron `@ant/desktop`

**Alvo**: MSIX `Claude_19.39161.7.0_x64__pzs8sxrjxfjjc\app\` em
`C:\Program Files\WindowsApps\`.
`claude.exe` 250,9 MB (shell Chromium), `resources\app.asar` 144 MB,
`resources\ion-dist.asar` 211 MB, + nativos de apoio.

## Diagrama

```mermaid
flowchart TB
    subgraph asar["app.asar 144 MB · package @ant/desktop 19.39161.7"]
        LAUNCH[".vite/build/launcher.js (main)"]
        MW["mainWindow / mainView<br/>clawdQuestEngine"]
        subgraph workers["utilityProcess — um worker por domínio"]
            PTY["pty-host<br/>node-pty + conpty"]
            MCP["mcp-runtime<br/>nodeHost · directMcpHost<br/>github-mcp-server.exe<br/>office365-mcp + msalruntime.dll"]
            MSAL["msal-broker-worker<br/>auth Microsoft"]
            CLISP["cli-spawn-host<br/>cliSpawnHostWorker"]
            IDX["file-index-worker<br/>transcript-search-worker"]
            HEAVY["heavy-work-worker<br/>emulator-grpc-worker<br/>shell-path-worker · frame-local-worker"]
        end
        subgraph renderer["renderer — multi-window (Vite por janela)"]
            MAINW["main_window<br/>MainWindowPage → impl-*"]
            WINS["about · buddy · quick · design<br/>find_in_page · file_viewer<br/>local_exec_consent · config_template<br/>artifactAppWindow"]
        end
        FRAMES["resources/frame/runtime<br/>presence · comments · drafts<br/>server_capture/computed · kernel-0.1.x · db"]
    end

    ION["ion-dist.asar 211 MB<br/>dist versionado assets/v1/*.js<br/>(budget REA esgotado — interior ❓)"]
    SSH["claude-ssh-broker.exe<br/>claude-ssh-proxy.exe<br/>claude-ssh-askpass.exe"]
    COWORK["cowork-svc.exe 12,6 MB<br/>smol-bin.x64.vhdx 37 MB<br/>(runtime leve de VM)"]
    NAT["@ant/claude-native-binding.node<br/>office365-mcp/msal-node-runtime.node<br/>(assinados pós-build)"]

    LAUNCH --> MW
    MW --> PTY & MCP & MSAL & CLISP & IDX & HEAVY
    MW --> renderer
    FRAMES --- MAINW
    MW -.-> SSH
    MW -.-> COWORK
    asar -.-> ION
    asar -.-> NAT
```

## Trilha B — backend/binário

- ☑️ `package.json`: **`@ant/desktop` 19.39161.7, main `.vite/build/launcher.js`**
  (`ev_76f3690d` summary, parent `ev_ada6b45a`; facts `ev_d5b6407c`/parent
  `ev_0729729a`). app.asar sha `96e1545e…`; 8.101 módulos inventariados,
  2.573 fontes analisadas; constraint honesto: semântica não iniciada nos
  chunks `index.chunk-*` (resource constraint).
- ☑️ Arquitetura **orquestrador + utilityProcess por domínio** (modules pages
  `ev_4b27808a`): `pty-host/ptyHostWorker`, `cli-spawn-host/cliSpawnHostWorker`,
  `mcp-runtime/{directMcpHost,nodeHost}`, `msal-broker-worker`,
  `file-index-worker`, `transcript-search-worker`, `emulator-grpc-worker`,
  `heavy-work-worker`, `shell-path-worker`, `frame-local-worker` — o main
  process delega; não faz trabalho pesado.
- ☑️ Embutidos (unpacked, assinados pós-build — integrity mismatch tratado
  como untrusted): **node-pty/conpty** (+ `OpenConsole.exe`, `conpty.dll`),
  **`github-mcp-server.exe`**, **`office365-mcp`** com `msal-node-runtime.node`
  + `msalruntime.dll`, `@ant/claude-native/claude-native-binding.node`.
  → PTY, MCP servers e auth Microsoft vêm NO pacote.
- ☑️ Nativos de apoio em `resources\`: `claude-ssh-broker/proxy/askpass.exe`
  (daemon SSH com askpass), `cowork-svc.exe` 12,6 MB,
  `chrome-native-host.exe`, `claude-make-data-folder.exe`,
  **`smol-bin.x64.vhdx`** 37 MB (runtime leve de VM).
- ☑️ `resources/frame/runtime/_runtime/*`: framework de artifacts
  colaborativos — `_presence`, `_comments`, `_draft-view`,
  `_server_capture/_server_computed/_server_digest/_server_files/_server_text`,
  `_shader_wait`, `kernel-0.1.x`, `db`, `endpoints`, `desktop`, `dictation`,
  `downloads`, `embed`.
- ❓ **`ion-dist.asar` (211 MB)**: dist versionado `assets/v1/<hash>.js`; a
  análise esgotou o budget de resultado da sessão REA (~1,58 GB) logo após
  `assets/v1/c49d37e5f-Bca5Fo2r.js` — interior maioritariamente desconhecido.
  (Esse evento derrubou os parents retidos do Grok/Claude; reanálises com
  `source_paths` cirúrgicos foram feitas depois.)
- 🔶 Padrão de isolamento: cada risco tem processo próprio — terminal (pty),
  auth (msal broker + claude-native), SSH (broker com askpass), execução
  isolada (smol-bin VHDX + cowork-svc). Nada de segredo ou shell no main.

## Trilha U — UX

- ☑️ **Multi-window por função** (modules pages): `main_window`, `about`,
  `buddy`, `quick`, `design`, `find_in_page`, `file_viewer`,
  **`local_exec_consent`**, `config_template_window`, `artifactAppWindow` —
  cada janela com bundle Vite próprio + `Tooltip` compartilhado; renderer
  total 1.590 paths (34 node_modules, 1.253 chunks vite).
- ☑️ Code-splitting por impl: `MainWindowPage-D-xEnU8R.js` (54 KB, vendor
  Vite) importa estático `shared-*`/`main-*` e dinâmico `impl-*`
  (`ev_08751f7a`).
- 🔶 Consentimento de execução local é **janela dedicada**
  (`.vite/build/localExecConsent.js` + renderer `local_exec_consent`), e
  computer-use tem fluxos de ensino/observação (`computerUseTeach`,
  `computerUseWatchRecord`) — aprovação por sessão, não checkbox global.
- 🔶 Frames = artifacts colaborativos vivos (presence, comments, drafts,
  server capture/computed) — o "documento" é um runtime, não um arquivo
  estático.
- ❓ Vocabulário exato da UI: locales não amostrados (chunks minificados;
  rendimento/custo baixo nesta rodada).
