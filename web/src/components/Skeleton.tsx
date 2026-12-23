import styles from './Skeleton.module.css'

export function Skeleton({
  height = 14,
  width = '100%',
}: {
  height?: number
  width?: string | number
}) {
  return <span className={styles.skeleton} style={{ height, width }} aria-hidden="true" />
}
