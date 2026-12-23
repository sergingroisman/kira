import type { FormEvent, ReactNode, RefObject } from 'react'
import { Icon } from './Icon'
import styles from './PromptField.module.css'

type PromptFieldProps = {
  value: string
  onChange: (value: string) => void
  onSubmit: (value: string) => void
  placeholder: string
  chips?: ReactNode
  label?: string
  busy?: boolean
  /** permite que "Novo chat" e a sugestão levem o foco para o campo */
  inputRef?: RefObject<HTMLInputElement | null>
  /** resposta da tela ao que foi digitado; nunca promete um chat que não existe */
  notice?: ReactNode
}

export function PromptField({
  value,
  onChange,
  onSubmit,
  placeholder,
  chips,
  label = 'O que vamos debugar',
  busy = false,
  inputRef,
  notice,
}: PromptFieldProps) {
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const trimmed = value.trim()
    if (!trimmed || busy) return
    // o texto não é apagado: quem decide o destino dele é a tela
    onSubmit(trimmed)
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <div className={styles.field}>
        <label className="visually-hidden" htmlFor="prompt">
          {label}
        </label>
        <input
          id="prompt"
          ref={inputRef}
          className={styles.input}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          autoComplete="off"
        />
        <button
          type="submit"
          className={styles.send}
          aria-label="Enviar"
          disabled={busy || value.trim().length === 0}
        >
          <Icon name="arrowRight" size={15} />
        </button>
      </div>
      {chips ? <div className={styles.chips}>{chips}</div> : null}
      {notice ? (
        <p className={styles.notice} role="status">
          {notice}
        </p>
      ) : null}
    </form>
  )
}
