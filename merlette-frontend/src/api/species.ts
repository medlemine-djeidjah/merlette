import { api } from './client'
import type { Species } from '../types'

export interface SpeciesCard {
  localId: number | null
  externalId: number | null
  commonName: string
  scientificName: string
  categorySlug: string
  categoryName: string
  photoUrl: string | null
  photoAttribution: string | null
  wikipediaUrl: string | null
  observationsCount: number | null
  conservationStatus: string | null
}

export interface SpeciesDetail extends SpeciesCard {
  summary: string | null
  rank: string | null
  taxonomy: string[]
}

export async function getSpeciesObservations(scientificName: string) {
  return (await api.get<{ count: number; latestObservationId: number | null }>('/species/observations', {
    params: { scientificName },
  })).data
}

export async function searchSpecies(q: string, category?: string) {
  return (await api.get<Species[]>('/species', { params: { q, category, limit: 10 } })).data
}

export async function exploreSpecies(q?: string, category?: string, limit = 24) {
  return (await api.get<SpeciesCard[]>('/species/explore', {
    params: {
      ...(q && q.trim().length >= 2 ? { q: q.trim() } : {}),
      ...(category ? { category } : {}),
      limit,
    },
  })).data
}

export async function getSpeciesInfo(scientificName: string, commonName?: string, category?: string) {
  return (await api.get<SpeciesDetail>('/species/info', {
    params: { scientificName, commonName, category },
  })).data
}

export async function ensureSpecies(input: { commonName: string; scientificName: string; categorySlug?: string }) {
  return (await api.post<Species>('/species/ensure', input)).data
}

export async function createSpecies(input: { commonName: string; scientificName: string; categoryId: number }) {
  return (await api.post<Species>('/species', input)).data
}
