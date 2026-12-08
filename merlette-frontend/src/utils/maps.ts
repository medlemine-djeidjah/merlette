export interface ParsedMapLink {
  validUrl: boolean
  provider: string
  latitude: number | null
  longitude: number | null
  needsResolve: boolean
  normalizedUrl: string
}

function validCoords(lat: number, lng: number): boolean {
  return !Number.isNaN(lat) && !Number.isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180
}

function detectProvider(host: string): string {
  const h = host.toLowerCase()
  if (h.includes('google.') || h.includes('goo.gl') || h === 'g.co') return 'Google Maps'
  if (h.includes('apple.com') || h === 'apple.co') return 'Apple Plans'
  if (h.includes('openstreetmap.org') || h === 'osm.org') return 'OpenStreetMap'
  if (h.includes('bing.com') || h === 'binged.it') return 'Bing Maps'
  if (h.includes('waze.com')) return 'Waze'
  if (h.includes('here.com')) return 'HERE WeGo'
  if (h.includes('yandex.')) return 'Yandex Maps'
  if (h.includes('mapy.')) return 'Mapy.cz'
  if (h.includes('geoportail.gouv.fr')) return 'Géoportail'
  return host.replace(/^www\./, '')
}

function extractPair(url: string, host: string): [number, number] | null {
  const decoded = (() => {
    try { return decodeURIComponent(url) } catch { return url }
  })()

  // Yandex uses ll=lon,lat
  if (host.toLowerCase().includes('yandex.')) {
    const ym = decoded.match(/[?&](?:ll|pt)=(-?\d+\.\d+),(-?\d+\.\d+)/)
    if (ym) {
      const lng = Number(ym[1])
      const lat = Number(ym[2])
      if (validCoords(lat, lng)) return [lat, lng]
    }
  }

  const patterns: RegExp[] = [
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/, // Google Maps exact pin
    /@(-?\d+\.\d+),(-?\d+\.\d+)/, // Google Maps viewport
    /#map=\d+\/(-?\d+\.\d+)\/(-?\d+\.\d+)/, // OpenStreetMap hash
    /[?&]mlat=(-?\d+\.\d+).*?[&]mlon=(-?\d+\.\d+)/, // OpenStreetMap marker
    /[?&]lat=(-?\d+\.\d+).*?[&](?:lon|lng)=(-?\d+\.\d+)/, // Generic lat/lon
    /[?&]latitude=(-?\d+\.\d+).*?[&]longitude=(-?\d+\.\d+)/, // Generic latitude/longitude
    /[?&]cp=(-?\d+\.\d+)~(-?\d+\.\d+)/, // Bing Maps center
    /point\.(-?\d+\.\d+)_(-?\d+\.\d+)/, // Bing Maps pin
    /[?&]map=(-?\d+\.\d+),(-?\d+\.\d+)/, // HERE WeGo
    /(?:[?&](?:q|query|ll|sll|center|destination|daddr)=|\/search\/)(-?\d+\.\d+)[,\s+]+(-?\d+\.\d+)/, // Google/Apple/Waze query
  ]

  for (const re of patterns) {
    const match = decoded.match(re)
    if (match) {
      const lat = Number(match[1])
      const lng = Number(match[2])
      if (validCoords(lat, lng)) return [lat, lng]
    }
  }
  return null
}

export function parseMapsUrl(raw: string): ParsedMapLink {
  const trimmed = raw.trim()
  if (!trimmed) {
    return { validUrl: false, provider: '', latitude: null, longitude: null, needsResolve: false, normalizedUrl: '' }
  }

  // Support geo:lat,lng URIs
  const geoMatch = trimmed.match(/^geo:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i)
  if (geoMatch) {
    const lat = Number(geoMatch[1])
    const lng = Number(geoMatch[2])
    if (validCoords(lat, lng)) {
      return { validUrl: true, provider: 'Lien géo', latitude: lat, longitude: lng, needsResolve: false, normalizedUrl: trimmed }
    }
  }

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return { validUrl: false, provider: '', latitude: null, longitude: null, needsResolve: false, normalizedUrl: trimmed }
  }

  if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname.includes('.')) {
    return { validUrl: false, provider: '', latitude: null, longitude: null, needsResolve: false, normalizedUrl: trimmed }
  }

  const provider = detectProvider(parsed.hostname)
  const pair = extractPair(trimmed, parsed.hostname)
  if (pair) {
    return {
      validUrl: true,
      provider,
      latitude: pair[0],
      longitude: pair[1],
      needsResolve: false,
      normalizedUrl: trimmed,
    }
  }

  // Known redirect/short-link map URLs can be resolved via backend
  const host = parsed.hostname.toLowerCase()
  const needsResolve =
    host.includes('goo.gl') ||
    host === 'g.co' ||
    host === 'osm.org' ||
    host === 'apple.co' ||
    host === 'binged.it' ||
    host.includes('waze.com') ||
    host.includes('google.')

  return {
    validUrl: true,
    provider,
    latitude: null,
    longitude: null,
    needsResolve,
    normalizedUrl: trimmed,
  }
}

export function isHttpUrl(value?: string | null): boolean {
  if (!value) return false
  try {
    const u = new URL(value.trim())
    return ['http:', 'https:'].includes(u.protocol)
  } catch {
    return false
  }
}

export function extractPlaceFromMapsUrl(raw: string): string | null {
  const m = raw.match(/\/maps\/place\/([^/@?]+)/)
  if (!m) return null
  try {
    const name = decodeURIComponent(m[1].replace(/\+/g, ' ')).trim()
    if (!name || /^[-+]?\d+\.\d+/.test(name)) return null
    return name.slice(0, 180)
  } catch {
    return null
  }
}

export function mapLinkForCoords(latitude: number, longitude: number): string {
  return `https://www.google.com/maps?q=${latitude},${longitude}`
}
