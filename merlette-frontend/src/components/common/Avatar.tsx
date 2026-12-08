import { useState } from 'react'
import { imageUrl } from '../../api/client'
import { initials } from '../../utils/format'

const PALETTE = ['#34583d', '#4f6d52', '#7c6a46', '#9a583b', '#3b5c58', '#5c5346']

function toneFor(name: string) {
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0
  return PALETTE[hash % PALETTE.length]
}

export default function Avatar({
  name,
  url,
  large = false,
  size,
}: {
  name: string
  url?: string | null
  large?: boolean
  size?: 'sm' | 'md' | 'lg' | 'xl'
}) {
  const src = imageUrl(url)
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const showImage = Boolean(src && failedSrc !== src)
  const sizeClass = size ? `avatar-${size}` : large ? 'avatar-large' : ''

  return (
    <span
      className={`avatar-circle ${sizeClass}`}
      style={showImage ? undefined : { background: toneFor(name) }}
      aria-label={name}
    >
      {showImage ? (
        <img src={src} alt="" onError={() => setFailedSrc(src || null)} />
      ) : (
        initials(name)
      )}
    </span>
  )
}
