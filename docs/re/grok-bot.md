# Grok Bot (xAI/Anysphere) — Electron `sand`

**Alvo**: `%LOCALAPPDATA%\Programs\Grok Bot\` — `Grok Bot.exe` 238,6 MB,
`resources\app.asar` 77,4 MB (+ `app.asar.unpacked`), `elevate.exe` 123 KB.
Configs do agente: `%USERPROFILE%\.grokbot\`. Dados: `%APPDATA%\Grok Bot`.
Fato curioso: AppID do Start Menu `com.anysphere.sand` — confirmado pelo
`package.json` (name `sand`).

## Diagrama

```mermaid
flowchart TB
    subgraph asar["app.asar 77,4 MB · package sand 1.14.0"]
        MAIN["dist/electron-main/main.cjs<br/>→ main-core.cjs → main-app.cjs"]
        PROTO["proto.cjs (protobuf)<br/>canal com a nuvem"]
        SUPPORT["oauth-page · onepassword-connection-service<br/>plugin-zip-archive · local-meeting-recorder<br/>screen-recording-probe · undici"]
        subgraph renderer["renderer Vite · 922 módulos"]
            STAGES["stages por domínio<br/>travel · shopping · places · site<br/>finance · library · canvas-design"]
            PROG["progresso de agente<br/>flowing-transcript · machine-activity<br/>task-chips · task-pr-pills"]
            APPROVE["aprovação<br/>auto-review-approval · external-approval-card<br/>always-allow · usage-review"]
            CUAUI["computer-use UI<br/>screen-preview · element-pick<br/>local-computer-viewer-modal"]
            VAULT["vault de segredos<br/>cards · env-secret-dialogs<br/>(nome + rosto, nunca valor)"]
        end
    end

    CLOUD["Nuvem xAI — agent loop<br/>(o cérebro NÃO está no asar)"]
    ED["exec daemon local (vivo)<br/>pid · servingAt · inflightCount<br/>filesKeyId · generation"]
    CUAS["CUA sidecar Windows<br/>BAIXADO sob demanda<br/>manifestFetch → artifactFetch<br/>→ signerCheck → icacls → sidLookup"]
    ELEV["elevate.exe (PE x86, 123 KB)<br/>única ação: ShellExecuteExW 'runas'<br/>telemetria ETW própria"]
    VENC["@anysphere/auth-win32 .node<br/>sand-webauthn-signer.exe<br/>sand-window-capture · cursor-proclist<br/>tree-sitter(-bash) · jpeg-napi"]

    subgraph grokbot["~/.grokbot — orçamento e permissão"]
        CFG["local-cua-config.json<br/>batchMaxSteps 24 · batchTimeoutMs 90s<br/>permissionCardTimeoutMs 600s<br/>autoReviewSkipTools (leitura sem revisão)"]
        GATES["~20 gates JSON<br/>computer-use-* · host-shell<br/>unified-permission"]
        EDSTATE["local-exec-daemon.json"]
    end

    MAIN --> PROTO --> CLOUD
    MAIN --> ED
    MAIN -.-> CUAS
    ELEV -.-> MAIN
    CFG --> MAIN
    GATES --> MAIN
    EDSTATE --> ED
    MAIN --> renderer
    VENC -.-> asar
```

## Trilha B — backend/binário

- ☑️ `package.json`: **`name: "sand"`, `1.14.0`, main
  `dist/electron-main/main.cjs`** (`ev_5246bb57`; sha do asar `2a87287b…`).
- ☑️ Main process: `main.cjs → main-core.cjs → main-app.cjs`; suporte:
  **`proto.cjs` (protobuf — protocolo com o backend)**, `oauth-page.cjs`,
  `onepassword-connection-service.cjs`, `plugin-zip-archive.cjs`,
  `local-meeting-recorder.cjs`, `screen-recording-probe.cjs`,
  `linux-x11-wiring.cjs`, `undici.cjs`; `kit-locales/` + `locales/*/messages.cjs`
  (inventário `ev_9534e253`/parent `ev_2a4a96f5`).
- ☑️ Nativos (unpacked, assinados pós-build): **`@anysphere/auth-win32`**
  (auth nativa), `@anysphere/jpeg-napi`, `cursor-proclist`,
  `sand-notification-settings`, **`sand-window-capture`**, `tree-sitter` +
  `tree-sitter-bash`, **`dist/native/sand-webauthn-signer.exe`**.
- ☑️ **Modelo de orçamento/permissão em `~\.grokbot`** (leitura direta):
  - `local-cua-config.json`: `batchMaxSteps: 24`, `batchTimeoutMs: 90000`,
    `waitUntilMaxMs: 10000` (poll 250 ms),
    **`permissionCardTimeoutMs: 600000`** (card espera humano 10 min),
    `autoReviewSkipTools: [computer_screenshot, computer_app_state,
    computer_apps, computer_wait, computer_scroll, computer_move,
    computer_check_permissions]` (leitura pula revisão),
    `computerAllowIdleTtlMs: 7200000`, lifecycle `idleExitMs: 120000`,
    overlay grace/passthrough, preview (poll, cap 1280×800),
    **`windowsSidecarInstall`**: `manifestFetch → artifactFetch → signerCheck
    → icacls → sidLookup` com backoffs.
  - `local-exec-daemon.json` (daemon VIVO): `{pid, servingAt, inflightCount,
    filesKeyId, generation}`; `local-exec-supervisor.json`;
  - ~20 gates: `computer-use(-element-recovery/-harness-tools/-live-view/
    -overlay/-windows)`, `exec-last-good-address-off`, `host-shell`,
    `unified-permission`, `mac-mail-tools`.
- ☑️ `exec-daemon`: 18 matches / 21 nós / 36 fatos nos `.cjs` do main
  (trace `ev_9e011f47`) — menção estrutural; harness local.
- ☑️ `elevate.exe` (PE **x86**, 123 KB, sha `eac073f4…`): 586 procs / 319
  strings / 8 segmentos; imports: **única import de ação =
  `SHELL32.DLL::ShellExecuteExW`**; `ADVAPI32::SystemFunction036`
  (RtlGenRandom); ETW manual ("Main Invoked."/"Main Returned." →
  `EventRegister`/`EventWriteTransfer`) — `ev_017e0830` (overview),
  `ev_18ba2003` (strings), decompile `ev_e2f5c05d`
  (`FUN_00402372`/`FUN_0040240e` = wrappers de log ETW).
- ☑️ String **`"runas"` referenciada em `FUN_004013f0` (157 B)** e
  `ShellExecuteExW` é chamado **somente de lá** — `ev_5fe193b2` (trace
  "runas") + `ev_eb458478` (procedure_callers).
- 🔶 `elevate.exe` = helper de elevação UAC (instalação/update de serviço
  Windows) com telemetria ETW; x86 para compatibilidade máxima.
- 🔶 O runtime CUA de computer-use no Windows é **sidecar baixado sob
  demanda** (manifest + artifact + signer check + icacls) — o executor não
  está no asar. Consistente com "computer_screenshot" ausente nos graphs
  analisados (`ev_adc5adcc`/`ev_920a9334`, coverage `no-match`; grafo
  parcial — não é prova de ausência).
- ❓ Interior do agent loop: roda na **nuvem xAI** via `proto.cjs` — o
  desktop é client + harness local. O loop em si não é observável
  estaticamente aqui.

## Trilha U — UX (922 módulos renderer)

- ☑️ **Stages por domínio de tarefa**: travel/hotels/flights/car-rentals,
  shopping/cart, places, site, event-listing, portfolio, finance, library,
  canvas-design, widget-results — cada domínio de tarefa vira um "palco".
- ☑️ **Progresso de agente**: `chunk-flowing-transcript` (transcrição
  fluida), `chunk-machine-activity` (log de eventos), `chunk-task-chips`,
  **`chunk-task-pr-pills`**, `chunk-progress`, `chunk-teach-elapsed`,
  `chunk-teach-recording-controls`, `chunk-turn-skill-changes-card`.
- ☑️ **Aprovação**: `chunk-auto-approve-ask`, `chunk-auto-review-approval`,
  `chunk-auto-review-rule-notice`, `chunk-external-approval-card`,
  `chunk-send-imessage-approval`, `chunk-unrequested-meeting-approval`,
  `chunk-always-allow`, `chunk-usage-review-*` — card + regra de auto-revisão
  + revisão de USO (custo visível).
- ☑️ Computer-use na tela: `computer-screen-preview`, `computer-stage-screen`,
  `computer-top-bar`, `local-computer-viewer-modal`,
  `user-computer-row-active`, `element-pick(-overlay/-cursor-geometry)`,
  `demo-pointer`, `exit-shortcut-gesture`.
- ☑️ Segredos: família `grok-bot-vault-*` (cards, list, site-icon,
  **env-secret-dialogs**), `team-setup-new-secret-dialog` — segredo com nome
  e rosto, nunca valor.
- ☑️ Ecosistema: connectors + `mcp-server-connector` + `custom-mcp-form` +
  `cursor-hosted-connectors` + 1Password; team-bots (memories, skills,
  service-accounts, plugins, share, warm-up); `memory-learned-day`.
- ☑️ Infra de UI: Sentry + Braze; **tokens via Stylex
  (`chunk-tokens.stylex`) — zero arquivo .css avulso no renderer**;
  visualizações `d3-runtime.gen` / `leaflet-runtime.gen` /
  `three-runtime.gen`; math KaTeX; workers docx/pdf/stl/xlsx.
- 🔶 Padrão de progresso = transcrição + activity + chips + pills;
  aprovação = card com regra de auto-review e "always allow" por escopo.
