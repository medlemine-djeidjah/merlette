import type { CSSProperties } from 'react'

const paths = {
  leaf: 'M20 4C10 2 3 7 5 14c2 7 13 7 15-10ZM5 21 16 10M9 17v-5m4 1h5',
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  compass: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm4.2-14.2-2.1 6.3-6.3 2.1 2.1-6.3z',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  camera: 'M4 7h4l2-3h4l2 3h4v13H4zM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  image: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm1 12 4.5-5 3.5 3.5 2.5-2.5L19 17M9 9.5a1 1 0 1 1-2 0 1 1 0 0 1 2 0',
  plus: 'M12 5v14M5 12h14',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  back: 'M19 12H5m6-6-6 6 6 6',
  search: 'M21 21l-6-6M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0',
  bell: 'M5 17h14l-2-4V9A5 5 0 0 0 7 9v4zM10 21h4',
  chat: 'M4 4h16v12H9l-5 4z',
  user: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-3a8 8 0 0 1 16 0v3',
  check: 'm5 12 4 4L19 6',
  checkCircle: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM8.5 12.5 11 15l4.8-5.5',
  close: 'm6 6 12 12M6 18 18 6',
  menu: 'M4 6h16M4 12h16M4 18h16',
  pin: 'M12 22s7-7 7-14A7 7 0 0 0 5 8c0 7 7 14 7 14ZM15 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  locate: 'M12 2v3m0 14v3M2 12h3m14 0h3m-5 0a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z',
  calendar: 'M4 5h16v16H4zM8 2v6m8-6v6M4 11h16',
  upload: 'M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  eyeOff: 'M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A10 10 0 0 1 12 5c6 0 10 7 10 7a18 18 0 0 1-3.3 4.3M6.5 6.6A17 17 0 0 0 2 12s4 7 10 7a10 10 0 0 0 4.5-1.1',
  share: 'M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13',
  sparkles: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Zm6 12 .9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9L18 15Z',
  logout: 'M10 4H4v16h6M10 12h11m-5-5 5 5-5 5',
  settings: 'M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  info: 'M12 11v6m0-10v1M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0',
  trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  edit: 'm15 4 5 5M4 20l5-1L21 7l-5-5L4 14z',
  heart: 'M12 21 3 12a5 5 0 0 1 9-6 5 5 0 0 1 9 6z',
} as const

export type IconName = keyof typeof paths

export default function Icon({ name, size = 20, className = '', style }: { name: IconName; size?: number; className?: string; style?: CSSProperties }) {
  return (
    <svg className={className} style={style} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  )
}
