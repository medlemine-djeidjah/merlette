import { localToday } from './format'
import { parseMapsUrl } from './maps'

export type FieldErrors = Record<string, string>

const USERNAME_RE = /^[a-zA-Z0-9_]{3,30}$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024

export function validateUsername(value: string): string | null {
  const v = value.trim()
  if (!v) return 'Le nom d’utilisateur est obligatoire.'
  if (v.length < 3) return 'Au moins 3 caractères requis.'
  if (v.length > 30) return '30 caractères maximum.'
  if (!USERNAME_RE.test(v)) return 'Utilisez uniquement des lettres sans accents, chiffres ou tirets bas (_).'
  return null
}

export function validateEmail(value: string): string | null {
  const v = value.trim()
  if (!v) return 'L’adresse e-mail est obligatoire.'
  if (v.length > 255) return '255 caractères maximum.'
  if (!EMAIL_RE.test(v)) return 'Saisissez une adresse e-mail valide (ex. nom@domaine.fr).'
  return null
}

export function validatePassword(value: string, registration: boolean): string | null {
  if (!value) return 'Le mot de passe est obligatoire.'
  if (new TextEncoder().encode(value).length > 72) return 'Ce mot de passe dépasse la limite de 72 caractères.'
  if (registration && value.length < 8) return 'Le mot de passe doit contenir au moins 8 caractères.'
  return null
}

export function passwordStrength(value: string): { score: 0 | 1 | 2 | 3; label: string } {
  if (!value) return { score: 0, label: '' }
  let points = 0
  if (value.length >= 8) points++
  if (value.length >= 12) points++
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) points++
  if (/\d/.test(value)) points++
  if (/[^a-zA-Z0-9]/.test(value)) points++
  if (value.length < 8 || points <= 1) return { score: 1, label: 'Faible' }
  if (points <= 3) return { score: 2, label: 'Moyen' }
  return { score: 3, label: 'Fort' }
}

export function validateImageFile(file: File): string | null {
  if (file.size === 0) return `Le fichier « ${file.name} » est vide.`
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) return `« ${file.name} » n’est pas une image JPEG, PNG ou WEBP.`
  if (file.size > MAX_IMAGE_BYTES) return `« ${file.name} » dépasse 5 Mo.`
  return null
}

export function validateAvatarUrl(value: string): string | null {
  const v = value.trim()
  if (!v) return null
  if (v.length > 500) return 'L’URL ne doit pas dépasser 500 caractères.'
  if (v.startsWith('/uploads/')) return null
  try {
    const parsed = new URL(v)
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return 'L’adresse doit commencer par https:// ou http://.'
    }
    return null
  } catch {
    return 'Saisissez une URL d’image valide (ex. https://exemple.fr/photo.jpg).'
  }
}

export function validateBio(value: string): string | null {
  if (value.length > 500) return 'La biographie ne doit pas dépasser 500 caractères.'
  return null
}

export interface ObservationInput {
  title: string
  categoryId: string
  observedAt: string
  locationName: string
  description: string
  latitude: string
  longitude: string
  mapsUrl?: string
  requireLocation?: boolean
}

export function validateObservationFields(input: ObservationInput): FieldErrors {
  const errors: FieldErrors = {}
  if (!input.categoryId) errors.categoryId = 'Choisissez une catégorie.'
  if (!input.observedAt) {
    errors.observedAt = 'La date d’observation est obligatoire.'
  } else if (input.observedAt > localToday()) {
    errors.observedAt = 'La date ne peut pas être dans le futur.'
  }
  if (input.title.trim().length > 120) errors.title = '120 caractères maximum.'
  if (input.locationName.trim().length > 200) errors.locationName = '200 caractères maximum.'
  if (input.description.length > 10000) errors.description = '10 000 caractères maximum.'

  const hasLat = input.latitude.trim() !== ''
  const hasLng = input.longitude.trim() !== ''
  if (hasLat !== hasLng) {
    if (!hasLat) errors.latitude = 'Renseignez aussi la latitude.'
    if (!hasLng) errors.longitude = 'Renseignez aussi la longitude.'
  }
  if (hasLat) {
    const lat = Number(input.latitude)
    if (Number.isNaN(lat) || lat < -90 || lat > 90) errors.latitude = 'Latitude comprise entre -90 et 90.'
  }
  if (hasLng) {
    const lng = Number(input.longitude)
    if (Number.isNaN(lng) || lng < -180 || lng > 180) errors.longitude = 'Longitude comprise entre -180 et 180.'
  }

  const mapsUrl = (input.mapsUrl || '').trim()
  const parsedMap = mapsUrl ? parseMapsUrl(mapsUrl) : null
  if (mapsUrl && !parsedMap?.validUrl) {
    errors.mapsUrl = 'Saisissez un lien de carte valide commençant par https:// (Google Maps, Apple Plans, OpenStreetMap, Waze, etc.).'
  }

  if (input.requireLocation) {
    const hasValidGps = hasLat && hasLng && !errors.latitude && !errors.longitude
    const hasValidMapUrl = Boolean(parsedMap?.validUrl)
    if (!hasValidGps && !hasValidMapUrl) {
      errors.location = 'Autorisez la localisation GPS ou collez un lien de carte (Google Maps, Apple Plans, OpenStreetMap, etc.).'
    }
  }
  return errors
}

export function validateComment(value: string): string | null {
  const v = value.trim()
  if (!v) return 'Écrivez un message avant de publier.'
  if (v.length > 1000) return '1 000 caractères maximum.'
  return null
}

export function validateCategory(name: string, slug: string): FieldErrors {
  const errors: FieldErrors = {}
  const n = name.trim()
  const s = slug.trim()
  if (!n) errors.name = 'Le nom est obligatoire.'
  else if (n.length > 50) errors.name = '50 caractères maximum.'
  if (!s) errors.slug = 'L’identifiant est obligatoire.'
  else if (s.length > 50) errors.slug = '50 caractères maximum.'
  else if (!SLUG_RE.test(s)) errors.slug = 'Lettres minuscules sans accents, chiffres et tirets uniquement.'
  return errors
}

export function validateSpecies(commonName: string, scientificName: string, categoryId: string): FieldErrors {
  const errors: FieldErrors = {}
  if (!commonName.trim()) errors.commonName = 'Le nom commun est obligatoire.'
  else if (commonName.trim().length > 150) errors.commonName = '150 caractères maximum.'
  if (!scientificName.trim()) errors.scientificName = 'Le nom scientifique est obligatoire.'
  else if (scientificName.trim().length > 150) errors.scientificName = '150 caractères maximum.'
  if (!categoryId) errors.categoryId = 'Choisissez une catégorie.'
  return errors
}
