import type { CSSProperties } from 'react'

/** Merlette brand bird emblem (optimized via LogoLoom MCP). */
export default function BrandLogo({
  size = 36,
  className = '',
  style,
}: {
  size?: number
  className?: string
  style?: CSSProperties
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="none"
      className={className}
      style={style}
      aria-hidden="true"
    >
      <path fill="#527558" d="M35.5 29.5C31.5 20.2 25.2 12.6 15.2 9.4C17.2 18.8 22.8 26.8 31.2 32.2Z" />
      <path
        fill="#34583d"
        d="M44.6 16.8C40.4 16.8 37.1 19.6 35.8 23.4C33.8 29 29.2 34.4 22.4 39L9.4 47.4C8.9 47.7 9.1 48.5 9.8 48.4L21.4 47L16.2 52.1C15.7 52.6 16.1 53.4 16.8 53.3C30.4 51.2 41.6 45.8 47.6 36.8C50.9 31.8 51.8 26.2 51 21.8C50.3 18.6 47.9 16.8 44.6 16.8Z"
      />
      <path
        fill="#263c30"
        d="M37.4 28.4C31.4 22.8 22.8 18.6 11.4 17.8C16.2 27.6 24.4 34.8 34.4 37C38.2 37.8 41.2 35.8 41.8 33.2C42.3 31 40.2 30.8 37.4 28.4Z"
      />
      <path fill="#b85e3c" d="M50.3 19.8L57.8 21.4L50.8 23.9C51 22.5 50.8 21.1 50.3 19.8Z" />
      <circle cx="45.6" cy="20.9" r="1.4" fill="#f7f7f2" />
    </svg>
  )
}
