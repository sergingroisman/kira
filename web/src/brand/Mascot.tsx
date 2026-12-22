import { DuckPixel } from './DuckPixel'
import styles from './Mascot.module.css'

/** abaixo disso o olho e o chevron do bico somem: use o pixel 16 */
export const FLAT_MIN_HEIGHT = 24

export type MascotVariant = 'flat' | 'pixel' | 'pixel16' | 'silhouette'

const labels: Record<MascotVariant, string> = {
  flat: 'Patinho Kira, mascote do Kira',
  pixel: 'Patinho Kira em pixel art',
  pixel16: 'Patinho Kira em pixel art, 16 por 15',
  silhouette: 'Silhueta do patinho Kira',
}

type MascotProps = {
  variant?: MascotVariant
  /** altura em px. No pixel, arredonda para múltiplo inteiro da grade. */
  height?: number
  /** fecha o olho a cada 2,8 s (só nas grades de pixel) */
  animated?: boolean
  /** rótulo acessível; passe string vazia para desenho decorativo */
  label?: string
  className?: string
}

/**
 * O patinho do KIRA — a mesma arte em duas escalas.
 *
 * flat       arte aprovada, 158×177, contínua a partir de 24 px (app, site, docs)
 * pixel      32×30, escala só em múltiplo inteiro (app e favicon)
 * pixel16    16×15, desenho próprio para o terminal
 * silhouette união da grade em uma cor, sem olho (carimbo, impressão)
 *
 * A cor nunca muda: quem troca de tema é a superfície e o wordmark, não o pato.
 */
export function Mascot({
  variant = 'flat',
  height = 64,
  animated = false,
  label,
  className,
}: MascotProps) {
  const alt = label ?? labels[variant]

  if (variant === 'pixel' || variant === 'pixel16' || variant === 'silhouette') {
    return (
      <DuckPixel
        grid={variant === 'pixel16' ? 16 : 32}
        height={height}
        mono={variant === 'silhouette'}
        blink={animated && variant !== 'silhouette'}
        label={alt}
        className={className}
      />
    )
  }

  // o PNG aprovado ainda tem o cursor solto em x 159–181 de 190; a caixa da
  // marca é 158,5 × 177, e o corte acontece na largura do wrapper (ver CSS)
  return (
    <span
      className={`${styles.flat} ${className ?? ''}`.trim()}
      style={{ height: Math.max(FLAT_MIN_HEIGHT, height) }}
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
    >
      <img src="/brand/kira-duck.png" alt="" draggable={false} />
    </span>
  )
}
