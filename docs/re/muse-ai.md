# Muse AI (Meta) — WinUI 3 + WebView2, UI "Hatch"

**Alvo**: MSIX `Facebook.Muse` 6.36.100.0 x64 em
`C:\Program Files\WindowsApps\Facebook.Muse_6.36.100.0_x64__8xx8rvfyw5nnt`
(cópia de trabalho: `C:\Users\Serginho\Downloads\muse-re-target`).
Dados: `%LOCALAPPDATA%\Packages\Facebook.Muse_8xx8rvfyw5nnt\LocalState\`.

## Diagrama

```mermaid
flowchart TB
    subgraph shell["Muse.Root.exe — shell WinUI 3 (.NET 10, ReadyToRun)"]
        UI[XAML + tray H.NotifyIcon]
        WV2[WebView2]
    end

    subgraph dotnet["Assemblies de produto (il-library, sem entry)"]
        CORE["Muse.Core.dll · 10,6 MB<br/>3.046 tipos / 21.574 métodos<br/>transporte: tigon_noise_core_c (Noise)"]
        ROOT["Muse.Root.dll · 5,1 MB<br/>1.393 tipos / 8.959 métodos · 147 P/Invoke"]
        AUTH["Muse.Auth.dll · 7,0 MB<br/>2.288 tipos / 18.031 métodos · 0 P/Invoke"]
        AUTO["Muse.Automation.dll · 1,5 MB<br/>417 tipos / 3.190 métodos · 299 P/Invoke<br/>harness de computer-use"]
    end

    subgraph hatch["Hatch — UI embutida (Embed/hatch/index.html, 46 MB)"]
        REACT["React + rolldown + TanStack Query<br/>989 chunks inline · i18n 59 línguas"]
        CANVAS["canvas espacial three.js<br/>zoom / pan / graph / drag"]
    end

    GATEWAY["Noise gateway (RPC)<br/>ex.: browser.lease_overrides.get/set/release"]
    VMCVM["VM Confidencial / browser lease<br/>egress default|residential · 10 localizações"]

    SANDBOX["sandbox.exe (PE x64, 7,3 MB)<br/>contrato: --request request.json<br/>--report report.json<br/>perfil default|strict · rede none|corp"]

    CHROME["Muse.ChromeHost.exe<br/>native messaging stdio<br/>pipe muse-chrome-* + secret DPAPI"]
    EXT["Extensão Chrome<br/>3 origens permitidas"]

    subgraph localstate["LocalState (estado em arquivos soltos)"]
        RUN[run.json · heartbeat duplo]
        PREFS[embed-preferences.json]
        CACHE[HatchEmbedDurableCache/*.bin]
        TOKENS[auth/ · muse.auth.tokens<br/>device-id · transaction.lock]
    end

    WV2 --> REACT
    REACT --> GATEWAY
    GATEWAY --> VMCVM
    CORE --- AUTO
    AUTO -- "request/report JSON" --> SANDBOX
    AUTO -- "input sintético · screenshot ·<br/>WinVerifyTrust · DPAPI" --> SANDBOX
    AUTO --> CHROME
    CHROME <--> EXT
    ROOT --> localstate
    GATEWAY --> localstate
```

## Trilha B — backend/binário

### Identidade dos assemblies (rota managed do REA)

| Assembly | Tipos | Métodos | P/Invoke | Evidence |
|---|---|---|---|---|
| Muse.Core.dll | 3.046 | 21.574 | 45 (ImplMap) | ☑️ `ev_98c9b868` (summary), parent `ev_90220491` |
| Muse.Root.dll | 1.393 | 8.959 | 147 | ☑️ `ev_e469415e` |
| Muse.Auth.dll | 2.288 | 18.031 | 0 | ☑️ `ev_de045ad5` |
| Muse.Automation.dll | 417 | 3.190 | 299 | ☑️ `ev_4cda4f1a` |

- ☑️ Todos: PE/CLI x86_64, **.NETCoreApp v10.0**, ReadyToRun, strong-name none.
- ☑️ Muse.Core: único ModuleRef nativo = **`tigon_noise_core_c`** (`ev_3e32a39d`)
  — transporte Noise/Tigon da Meta; o CSP do Hatch menciona "the Noise socket".
- ☑️ Muse.Root: entry point metadata-token `0x0600084a` (exe host).

### Muse.Automation = harness de computer-use (o módulo que importa)

- ☑️ 18 ModuleRefs: user32, shell32, gdi32, kernel32, version, shlwapi,
  **wintrust**, dwmapi, **ntdll**, advapi32, netapi32, shcore, ole32, icu,
  oleaut32, **crypt32**, **wtsapi32**… (`ev_3bdebd08`)
- ☑️ 214 P/Invokes únicos (`native_implementations`), agrupados por função:
  - **Input sintético**: `SendInput`, `SetWindowsHookEx`/`CallNextHookEx`,
    `GetAsyncKeyState`, `MapVirtualKey`, `ToUnicodeEx`, `VkKeyScanEx`,
    `GetKeyNameText`, `GetCursorPos`
  - **Screenshot**: `GetDC`/`CreateCompatibleDC`/`CreateDIBSection`/`BitBlt`/
    `GetDIBits`/`PrintWindow`/`GdiFlush`
  - **Acessibilidade/janelas**: `SetWinEventHook`, `EnumWindows`/
    `EnumChildWindows`, `GetWindowRect`, `SetForegroundWindow`,
    `AttachThreadInput`, `DwmGetWindowAttribute`, `SetWindowDisplayAffinity`
  - **Processo/sandbox**: `CreateProcessW` + `InitializeProcThreadAttributeList`
    + `CreateJobObjectW`/`SetInformationJobObject`, `OpenProcess`,
    `NtQueryInformationProcess`
  - **Segurança**: `WinVerifyTrust` + `WTHelper*`, `CryptProtectData`/
    `CryptUnprotectData` (DPAPI), `AccessCheck`, `OpenProcessToken`,
    `DuplicateToken`, `GetKernelObjectSecurity`
  - **Clipboard, pipes, sessão, rede**: clipboard inteiro, `CreatePipe`,
    `GetNamedPipeClientProcessId`, `WTSQuerySessionInformationW`,
    `GetExtendedTcpTable`, `NetGetAadJoinInformation`, `RegisterHotKey`
- ☑️ Namespaces (`ev_50077c76` + pages): `Meta.Sandbox` (SandboxClient/Host/
  Request/Report/Profile/Status/Error — 14 tipos), `Muse.Automation` (73:
  Clipboard 72m, FileWriter 75m, FileSystemProbe 37m, ChromeExtensionPlatform
  49m, ForegroundWatcher 24m, AppLauncher, **Authenticode**, **CaptureShield**,
  AudioGraphMicrophone, Camera, ContactsDirectory, AppointmentCalendars,
  DesktopBackdrop, ChromeBridgePipe), `Muse.Automation.Sandbox` (6),
  `Muse.Automation.BrowserNode` (3).
- ☑️ User strings (`ev_72ca66c4` + pages, 551 no total): contrato do sandbox —
  `request.json`, `report.json`, `--request`, `--report`, `meta-sandbox-`;
  `NetworkMode: none|corp`; `Profile: default|strict`; códigos
  `runtime_missing / runtime_broken / runtime_blocked / windows_update_required
  / launch_failed / timed_out / refused`; `SandboxError` com campo
  **`Remediation`** e mensagens acionáveis ("install the app again, or build
  and stage sandbox.exe", "Windows refused to start sandbox.exe; a security
  policy, an antivirus or the file's permissions may block it").

### Sandbox.exe (o runtime de execução)

- ☑️ PE x64, 7.302.656 B, sha256 `1022b87d…` (open_binary ok).
- ❓ Interior desconhecido: importação Ghidra excedeu 330 s
  (`provider_timeout`); Rizin indisponível (`ERR_REA_WINDOWS_NATIVE`).
  O contrato de uso está documentado acima; o miúdo, não.

### Fronteiras com o sistema (leitura direta de configs)

- ☑️ ChromeBridge: host `com.meta.muse.endo` (stdio) via `Muse.ChromeHost.exe`,
  `allowed_origins` = 3 extensões Chrome, pipe nomeado `muse-chrome-<hash>`
  + secret **DPAPI** (valor não reproduzido).
- ☑️ LocalState: `run.json` (heartbeat duplo `alive_at`/`main_alive_at`,
  `agent_activity: idle`, `on_confidential_vm: false`, `restart_registered`);
  `auth/` (`muse.auth.tokens`, `device-id`, `transaction.lock`,
  `metaconfig-switches.json` 17 KB, `onboarding-funnel.json`);
  `HatchEmbedDurableCache/` (`avatar-image.bin` 1 MB, `chat-main-transcript.bin`
  54 KB); `computer-use.bin` 262 B; `WebView2Spaces/EBWebView`.

### Limitações declaradas

- ❓ Tipos internos de Core/Root/Auth não paginados: `inspect_managed_members`
  recusou assemblies ≥ ~5 MB ("CLI metadata could not be admitted") —
  `ev_85f65276` (Root), `ev_5263a2d0` (Auth), `ev_2501eef0` (Core).
- 🔶 O computer-use executa **fora do processo de UI**: o .NET monta request
  JSON, o `sandbox.exe` executa com perfil de rede e devolve report;
  `CaptureShield` + `SetWindowDisplayAffinity` sugerem anti-capture para a
  "VM Confidencial".

## Trilha U — UX (Hatch)

- ☑️ UI inteira = **um `index.html` embutido de 45.987.914 B** com 989 chunks
  inline (`<script type="text/plain" data-endo-chunks>`) — React + rolldown +
  TanStack Query; i18n em 59 línguas (pt_BR: 10.211 strings); CSP
  `object-src 'none'; base-uri 'self'; form-action 'none'`; dark default.
- ☑️ Telas por chunk: `HatchChatRoute`, `HatchFeedRoute`, `HatchArtifactsRoute`,
  `HatchConnectionsRoute`, `HatchConnectionSpaceRoute`, `HatchGamesRoute`;
  **approval deck**: `HatchApprovalCardDeck`, `HatchBackgroundApprovalsPanel`;
  `Cvm*` (PIN/upgrade/reset/waitlist), `BrowserSessionSidePanel`,
  `BrowserLeaseOverridesControls`, `BrowserTaskSummaryText`, voice
  (`EmbedWebVoiceCallRuntime`, `DictationRecordingStrip`), Travel/Wallet/
  MetaPay/AiMemory, `HatchDeveloperToolbar`, `HatchBugReportDialog`.
- ☑️ Padrão de client (chunk `BrowserLeaseOverridesControls` lido direto):
  TanStack Query com `queryKey`, `noiseFn` = `sendRequest` ao gateway
  (`browser.lease_overrides.get/set/release`, `expectedGatewayTargetKey`),
  **`staleTime: 0`, `refetchOnMount: "always"`, `retry: false`**,
  `errorSurface` por domínio (ex.: SETTINGS_INTERNAL), mutation invalida e
  refetcha — sem stream persistente.
- ☑️ Browser "em lease": egress `default|residential`, 10 localizações fixas
  (incl. Brasil), timezone/locale; UI: "Fazendo leasing…".
- ☑️ Design system: tokens `--hatch-*` (accent, agent-bubble-bg,
  destructive-action-*, chat-scrollbar-thumb, md-code-*) e
  **`--hatch-composer-reserved-height: 96px`** no primeiro paint para o feed
  não reflowar quando o inset real chega (comentário explícito no CSS).
- ☑️ Canvas espacial: webgl 108, `PerspectiveCamera` (three.js), zoom 1747,
  pan 3362, graph 1426, draggable 95; estados: Skeleton 372, suspense 249,
  ErrorBoundary 20; **zero react-router** (navegação interna do shell).
- ☑️ Vocabulário pt_BR (amostra, insumo de ADR-6): "VM Confidencial",
  "Fazendo leasing…", "Sempre permitir para este conector", "Salvar
  credenciais e continuar", "Destaca suposições frágeis, riscos, modos de
  falha e proteções ausentes", "Convite aceito. Abrindo o espaço assim que ele
  chegar…", "Mostrando as primeiras {count} linhas", "Não foi possível
  iniciar a tarefa. Tente novamente."
- ☑️ ~130 feature gates no `metaconfig.json` embutido (`hatch_web:*`): voice,
  spaces, browser extension, meeting bot, channels (whatsapp/telegram/
  messenger/texting), subscription/metapay, map vector styles, CVM
  upgrade/reset, feed infinite scroll, passkey/one-tap login (sessionless).
- 🔶 Estados vazios com promessa de valor ("Estou sempre pensando em maneiras
  novas e diferentes de ajudar você. Minhas ideias favoritas aparecerão
  aqui.") — vazio tratado como produto, não como bug.
