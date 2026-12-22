import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

// fontes empacotadas localmente: o app roda offline, sem CDN
// duas famílias só: Inter (interface, display e wordmark) e JetBrains Mono (código)
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
// 700 faz o papel de display: título, wordmark e número grande
import '@fontsource/inter/latin-700.css'
import '@fontsource/jetbrains-mono/latin-400.css'
import '@fontsource/jetbrains-mono/latin-500.css'

import './styles/tokens.css'
import './styles/global.css'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
