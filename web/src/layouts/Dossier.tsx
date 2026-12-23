/**
 * Dossier — corpo do dossiê da coluna 3 aberta (440px).
 *
 * Origem:
 * - Design (ux.md §3.3): comando em cerca pontilhada + copiar · efeitos
 *   `disco · rede · llm` um por linha · Fontes (3 linhas ancoradas) ·
 *   Trilha (machine-activity timestamped) · rodapé `store · awaiting_approval`
 *   + `copiar comando →`.
 * - ADR-0004: copiar copia, nunca executa (CommandCopy).
 * - O FETCH mora no Column3 (o cabeçalho §3.3 usa o mesmo detail); este
 *   componente é só o render. Dados via ItemDetail do mock (F0); o endpoint
 *   real entra na F1.
 */

import { CommandCopy } from '../components/CommandCopy'
import { Skeleton } from '../components/Skeleton'
import type { ItemDetail } from '../lib/api'
import styles from './Dossier.module.css'

type DossierProps = {
  /** fetch em voo — skeleton da forma final (Pedra D: skeleton nunca spinner) */
  loading: boolean
  /** dossiê do item selecionado — já buscado pelo Column3; null carregado = "—" */
  detail: ItemDetail | null
}

export function Dossier({ loading, detail }: DossierProps) {
  if (loading) {
    // Skeleton da forma final enquanto o fetch voa — "—" só é verdade depois
    return (
      <div className={styles.body}>
        <Skeleton height={30} width="100%" />
        <Skeleton height={14} width="40%" />
        <Skeleton height={14} width="55%" />
        <Skeleton height={14} width="35%" />
      </div>
    )
  }

  if (!detail) {
    return (
      <div className={styles.body}>
        <p className={styles.semDado}>— sem dossiê para este item</p>
      </div>
    )
  }

  return (
    <div className={styles.body}>
      {/* Comando em cerca pontilhada + copiar — leitura livre (ADR-0004) */}
      <CommandCopy command={detail.command} />

      {/* Efeitos declarados: disco · rede · llm, um por linha (§3.3) */}
      <ul className={styles.effects}>
        {detail.effects.map((fx, idx) => (
          <li key={idx} className={styles.effect}>
            <span className={styles.effectKind}>{fx.kind}</span>
            <span className={styles.effectDetail}>{fx.detail}</span>
          </li>
        ))}
      </ul>

      {/* Fontes — 3 linhas ancoradas; sem type, rótulo omitido (nunca inventar) */}
      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>Fontes</h3>
        <ul className={styles.sources}>
          {detail.sources.map((source, idx) => (
            <li key={idx} className={styles.source}>
              <span className={styles.sourceTitle}>{source.title}</span>
              {source.type ? <span className={styles.sourceMeta}>{source.type}</span> : null}
            </li>
          ))}
        </ul>
      </section>

      {/* Trilha — machine-activity timestamped (§3.3) */}
      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>Trilha</h3>
        <ul className={styles.trail}>
          {detail.trail.map((evento, idx) => (
            <li key={idx} className={styles.trailRow}>
              <span className={styles.trailHora}>{evento.hora}</span>
              <span className={styles.trailEvento}>{evento.evento}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Rodapé: `store · awaiting_approval` + copiar comando (§3.3) */}
      <footer className={styles.footer}>
        <span className={styles.footerEstado}>store · awaiting_approval</span>
        <button
          type="button"
          className={styles.footerCopiar}
          onClick={() => {
            void navigator.clipboard.writeText(detail.command)
          }}
        >
          copiar comando →
        </button>
      </footer>
    </div>
  )
}
