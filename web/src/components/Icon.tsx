import type { ReactNode, SVGProps } from 'react'

export type IconName =
  | 'motor'
  | 'sources'
  | 'rag'
  | 'drive'
  | 'books'
  | 'project'
  | 'feed'
  | 'pullRequests'
  | 'goals'
  | 'plus'
  | 'arrowRight'
  | 'alert'
  | 'clock'
  | 'file'
  | 'branch'
  | 'target'
  | 'check'
  | 'copy'
  | 'magnifier'
  | 'panel'

const paths: Record<IconName, ReactNode> = {
  motor: (
    <>
      <rect x="4" y="4" width="8" height="8" rx="2" />
      <path d="M6 1v3M10 1v3M6 12v3M10 12v3M1 6h3M1 10h3M12 6h3M12 10h3" />
    </>
  ),
  sources: (
    <>
      <path d="M8 2 14 5 8 8 2 5z" />
      <path d="M2 8l6 3 6-3" />
    </>
  ),
  rag: (
    <>
      <ellipse cx="8" cy="4" rx="5" ry="2" />
      <path d="M3 4v8c0 1 2 2 5 2s5-1 5-2V4" />
      <path d="M3 8c0 1 2 2 5 2s5-1 5-2" />
    </>
  ),
  drive: <path d="M2 5h4l2 2h6v7H2z" />,
  books: (
    <>
      <path d="M8 4C6 2 3 2 2 3v9c1-1 4-1 6 1 2-2 5-2 6-1V3c-1-1-4-1-6 1z" />
      <path d="M8 4v9" />
    </>
  ),
  project: <path d="M6 4 2 8l4 4M10 4l4 4-4 4" />,
  feed: <path d="M6 4h8M6 8h8M6 12h8M2 4h1M2 8h1M2 12h1" />,
  pullRequests: (
    <>
      <circle cx="4" cy="3" r="1.6" />
      <circle cx="4" cy="13" r="1.6" />
      <circle cx="12" cy="5" r="1.6" />
      <path d="M4 5v6M12 7c0 3-2 4-5 4" />
    </>
  ),
  goals: (
    <>
      <circle cx="8" cy="8" r="6" />
      <circle cx="8" cy="8" r="2.5" />
    </>
  ),
  plus: <path d="M8 3v10M3 8h10" />,
  arrowRight: <path d="M2 8h11M9 4l4 4-4 4" />,
  alert: <path d="M8 2 15 14H1zM8 6v4M8 11.5v.5" />,
  clock: (
    <>
      <circle cx="8" cy="8" r="6" />
      <path d="M8 5v3l2 2" />
    </>
  ),
  file: <path d="M3 2h7l4 4v8H3zM10 2v4h4" />,
  branch: (
    <>
      <circle cx="4" cy="3" r="1.6" />
      <circle cx="4" cy="13" r="1.6" />
      <circle cx="12" cy="5" r="1.6" />
      <path d="M4 5v6M12 7c0 3-2 4-5 4" />
    </>
  ),
  target: (
    <>
      <circle cx="8" cy="8" r="6" />
      <circle cx="8" cy="8" r="2.5" />
    </>
  ),
  check: <path d="M3 8.5 6.5 12 13 4.5" />,
  copy: (
    <>
      <rect x="5" y="5" width="9" height="9" rx="2" />
      <path d="M11 5V3.6A1.6 1.6 0 0 0 9.4 2H3.6A1.6 1.6 0 0 0 2 3.6v5.8A1.6 1.6 0 0 0 3.6 11H5" />
    </>
  ),
  magnifier: (
    <>
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.5 10.5 14 14" />
    </>
  ),
  panel: (
    <>
      <rect x="2" y="2" width="12" height="12" rx="2" />
      <path d="M9 2v12" />
    </>
  ),
}

type IconProps = {
  name: IconName
  size?: number
  label?: string
} & Omit<SVGProps<SVGSVGElement>, 'name'>

export function Icon({ name, size = 16, label, ...rest }: IconProps) {
  const decorative = !label
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={decorative}
      role={decorative ? undefined : 'img'}
      {...rest}
    >
      {label ? <title>{label}</title> : null}
      {paths[name]}
    </svg>
  )
}
