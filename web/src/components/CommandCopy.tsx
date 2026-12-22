import { useEffect, useRef, useState } from 'react'
import { Button } from './Button'
import styles from './CommandCopy.module.css'

/**
 * Mostra o comando em vez de executá-lo.
 * A tela é read-only: o KIRA só roda comando quando o dono digita no terminal.
 */
export function CommandCopy({ command }: { command: string }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(command)
      setCopied(true)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // clipboard bloqueado pelo navegador: o comando continua visível para copiar à mão
      setCopied(false)
    }
  }

  return (
    <div className={styles.wrap}>
      <code className={styles.code}>{command}</code>
      <Button
        variant="secondary"
        size="sm"
        iconLeft={copied ? 'check' : 'copy'}
        onClick={copy}
      >
        {copied ? 'copiado' : 'copiar'}
      </Button>
      <span className="visually-hidden" role="status">
        {copied ? 'comando copiado' : ''}
      </span>
    </div>
  )
}
