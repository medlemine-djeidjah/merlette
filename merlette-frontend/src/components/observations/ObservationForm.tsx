import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router'
import { getCategories } from '../../api/categories'
import { createObservation, resolveMapsUrl, reverseGeocode } from '../../api/observations'
import { errorMessage, extractFieldErrors } from '../../api/client'
import { useToast } from '../../context/toast'
import { localToday } from '../../utils/format'
import { extractPlaceFromMapsUrl, mapLinkForCoords, parseMapsUrl } from '../../utils/maps'
import { validateImageFile, validateObservationFields } from '../../utils/validation'
import type { FieldErrors } from '../../utils/validation'
import SocialRail from '../layout/SocialRail'
import { ErrorState } from '../common/Feedback'
import Icon from '../common/Icon'

type LocationMode = 'gps' | 'url'
type GpsState = 'idle' | 'requesting' | 'granted' | 'denied' | 'unavailable'

export default function ObservationForm() {
  const categories = useQuery({ queryKey: ['categories'], queryFn: getCategories })
  const toast = useToast()
  const [photos, setPhotos] = useState<{ file: File; url: string }[]>([])
  const urls = useRef(new Set<string>())
  const [title, setTitle] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [today] = useState(localToday)
  const [observedAt, setObservedAt] = useState(today)
  const [locationName, setLocationName] = useState('')
  const [editingLocationName, setEditingLocationName] = useState(false)
  const locationEditedByUser = useRef(false)
  const [geocoding, setGeocoding] = useState(false)
  const [description, setDescription] = useState('')

  const [locationMode, setLocationMode] = useState<LocationMode>(() => (typeof navigator !== 'undefined' && 'geolocation' in navigator ? 'gps' : 'url'))
  const [gpsState, setGpsState] = useState<GpsState>(() => (typeof navigator !== 'undefined' && 'geolocation' in navigator ? 'requesting' : 'unavailable'))
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
  const [mapsUrl, setMapsUrl] = useState('')
  const [resolvingMap, setResolvingMap] = useState(false)

  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState('')
  const [dragging, setDragging] = useState(false)
  const cache = useQueryClient()
  const navigate = useNavigate()
  const mutation = useMutation({ mutationFn: createObservation })
  const didAutoRequest = useRef(false)

  const parsedMapLink = mapsUrl.trim() ? parseMapsUrl(mapsUrl) : null
  const mapsProvider = parsedMapLink?.provider || ''

  useEffect(() => {
    const tracked = urls.current
    return () => tracked.forEach(url => URL.revokeObjectURL(url))
  }, [])

  const clearField = useCallback((name: string) => {
    setErrors(prev => {
      if (!prev[name]) return prev
      const next = { ...prev }
      delete next[name]
      return next
    })
  }, [])

  const fillPlaceFromCoords = useCallback(async (lat: number, lng: number, urlHint?: string) => {
    if (locationEditedByUser.current) return
    const fromUrl = urlHint ? extractPlaceFromMapsUrl(urlHint) : null
    if (fromUrl) {
      setLocationName(fromUrl)
      return
    }
    setGeocoding(true)
    try {
      const res = await reverseGeocode(lat, lng)
      if (!locationEditedByUser.current && res.placeName) {
        setLocationName(res.placeName)
      }
    } catch {
      // Optional best-effort geocoding
    } finally {
      setGeocoding(false)
    }
  }, [])

  const requestGps = useCallback((silentError = false) => {
    if (!navigator.geolocation) {
      setGpsState('unavailable')
      setLocationMode('url')
      return
    }
    setGpsState('requesting')
    navigator.geolocation.getCurrentPosition(
      pos => {
        const lat = pos.coords.latitude
        const lng = pos.coords.longitude
        setLatitude(lat.toFixed(6))
        setLongitude(lng.toFixed(6))
        setGpsState('granted')
        setLocationMode('gps')
        clearField('location')
        clearField('latitude')
        clearField('longitude')
        void fillPlaceFromCoords(lat, lng)
        if (!silentError) toast.show('Position GPS détectée', 'success')
      },
      err => {
        setGpsState(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable')
        setLocationMode('url')
        if (!silentError) toast.show('GPS indisponible — collez un lien de carte', 'info')
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    )
  }, [clearField, fillPlaceFromCoords, toast])

  useEffect(() => {
    if (didAutoRequest.current || !navigator.geolocation) return
    didAutoRequest.current = true
    navigator.geolocation.getCurrentPosition(
      pos => {
        const lat = pos.coords.latitude
        const lng = pos.coords.longitude
        setLatitude(lat.toFixed(6))
        setLongitude(lng.toFixed(6))
        setGpsState('granted')
        setLocationMode('gps')
        clearField('location')
        void fillPlaceFromCoords(lat, lng)
      },
      err => {
        setGpsState(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable')
        setLocationMode('url')
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    )
  }, [clearField, fillPlaceFromCoords])

  useEffect(() => {
    if (locationMode !== 'url') return
    const trimmed = mapsUrl.trim()
    const parsed = trimmed ? parseMapsUrl(trimmed) : null
    if (!parsed?.validUrl || !parsed.needsResolve || parsed.latitude != null) return

    let cancelled = false
    const timer = setTimeout(async () => {
      setResolvingMap(true)
      try {
        const resolved = await resolveMapsUrl(trimmed)
        if (cancelled) return
        if (resolved.latitude != null && resolved.longitude != null) {
          setLatitude(resolved.latitude.toFixed(6))
          setLongitude(resolved.longitude.toFixed(6))
        } else {
          setLatitude('')
          setLongitude('')
        }
        if (resolved.placeName && !locationEditedByUser.current) {
          setLocationName(resolved.placeName)
        }
      } catch {
        if (!cancelled) {
          setLatitude('')
          setLongitude('')
        }
      } finally {
        if (!cancelled) setResolvingMap(false)
      }
    }, 350)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [mapsUrl, locationMode])

  function handleMapsUrlChange(value: string) {
    setMapsUrl(value)
    clearField('mapsUrl')
    clearField('location')
    const parsed = parseMapsUrl(value)
    if (parsed.validUrl && parsed.latitude != null && parsed.longitude != null) {
      setLatitude(parsed.latitude.toFixed(6))
      setLongitude(parsed.longitude.toFixed(6))
      setResolvingMap(false)
      void fillPlaceFromCoords(parsed.latitude, parsed.longitude, value)
    } else if (!parsed.needsResolve) {
      setLatitude('')
      setLongitude('')
      setResolvingMap(false)
    }
  }

  function selectFiles(selected: File[]) {
    if (mutation.isPending) return
    const unique = selected.filter(
      file => !photos.some(p => p.file.name === file.name && p.file.size === file.size && p.file.lastModified === file.lastModified),
    )
    for (const file of unique) {
      const err = validateImageFile(file)
      if (err) {
        setErrors(prev => ({ ...prev, photos: err }))
        return
      }
    }
    if (photos.length + unique.length > 5) {
      setErrors(prev => ({ ...prev, photos: '5 photos maximum.' }))
      return
    }
    clearField('photos')
    setPhotos([
      ...photos,
      ...unique.map(file => {
        const url = URL.createObjectURL(file)
        urls.current.add(url)
        return { file, url }
      }),
    ])
  }

  function removePhoto(index: number) {
    const photo = photos[index]
    URL.revokeObjectURL(photo.url)
    urls.current.delete(photo.url)
    setPhotos(photos.filter((_, i) => i !== index))
  }

  function makeCover(index: number) {
    if (index === 0) return
    const next = [...photos]
    const [picked] = next.splice(index, 1)
    next.unshift(picked)
    setPhotos(next)
  }

  const hasValidGps =
    latitude.trim() !== '' &&
    longitude.trim() !== '' &&
    !Number.isNaN(Number(latitude)) &&
    !Number.isNaN(Number(longitude))
  const locationReady = hasValidGps || Boolean(locationMode === 'url' && parsedMapLink?.validUrl)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')

    const activeMapsUrl = locationMode === 'url' ? mapsUrl.trim() : ''
    const nextErrors = validateObservationFields({
      title,
      categoryId,
      observedAt,
      locationName,
      description,
      latitude,
      longitude,
      mapsUrl: activeMapsUrl,
      requireLocation: true,
    })
    if (!photos.length) nextErrors.photos = 'Ajoutez au moins une photo.'
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors)
      if (nextErrors.photos) document.getElementById('photo-input')?.focus()
      else if (nextErrors.location || nextErrors.mapsUrl) document.getElementById('location-panel')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }

    setErrors({})
    const form = new FormData()
    photos.forEach(photo => form.append('photos', photo.file))
    form.append('categoryId', categoryId)
    form.append('observedAt', observedAt)
    if (title.trim()) form.append('title', title.trim())
    if (description.trim()) form.append('description', description.trim())
    if (latitude.trim() && longitude.trim()) {
      form.append('latitude', latitude.trim())
      form.append('longitude', longitude.trim())
    }
    const effectiveLocation = locationName.trim() || (!hasValidGps && activeMapsUrl ? activeMapsUrl.slice(0, 200) : '')
    if (effectiveLocation) form.append('locationName', effectiveLocation)

    try {
      const observation = await mutation.mutateAsync(form)
      await cache.invalidateQueries({ queryKey: ['observations'] })
      toast.show('Observation publiée !', 'success')
      navigate(`/observations/${observation.id}`, { state: { published: true } })
    } catch (err) {
      const fieldErrs = extractFieldErrors(err)
      if (Object.keys(fieldErrs).length) setErrors(fieldErrs)
      setFormError(errorMessage(err))
    }
  }

  const placeDisplay = locationName.trim() || (hasValidGps ? `${Number(latitude).toFixed(4)}, ${Number(longitude).toFixed(4)}` : mapsProvider)

  return (
    <div className="social-shell">
      <SocialRail />

      <div className="social-main-narrow">
        <header className="page-heading">
          <Link className="back-link" to="/"><Icon name="back" size={15} />Fil</Link>
          <h1>Nouvelle observation</h1>
        </header>

        <form id="observation-create" className="form-stack" onSubmit={submit} noValidate>
          {formError && (
            <div role="alert" className="feedback feedback-error">
              <Icon name="info" size={18} />
              <p>{formError}</p>
            </div>
          )}

          {/* Photos */}
          <section className={`panel ${errors.photos ? 'panel-invalid' : ''}`}>
            <div className="panel-heading">
              <h2>Photos *</h2>
              <span className="pill" style={{ marginLeft: 'auto' }}>{photos.length} / 5</span>
            </div>

            <div
              className={`upload-zone ${dragging ? 'is-dragging' : ''}`}
              onDragOver={e => { e.preventDefault(); setDragging(true) }}
              onDragLeave={() => setDragging(false)}
              onDrop={e => { e.preventDefault(); setDragging(false); selectFiles(Array.from(e.dataTransfer.files)) }}
            >
              <Icon name="upload" size={24} />
              <label className="button button-secondary button-small" htmlFor="photo-input">
                Choisir des photos
              </label>
              <input
                id="photo-input"
                className="sr-only"
                type="file"
                name="photos"
                accept="image/jpeg,image/png,image/webp"
                multiple
                disabled={mutation.isPending}
                onChange={e => { selectFiles(Array.from(e.target.files || [])); e.target.value = '' }}
              />
              <span className="field-help">JPEG, PNG, WEBP · 5 Mo max</span>
            </div>

            {errors.photos && <p className="field-error" role="alert" style={{ marginTop: 10 }}>{errors.photos}</p>}

            {photos.length > 0 && (
              <div className="upload-previews" style={{ marginTop: 14 }}>
                {photos.map((photo, i) => (
                  <div className="upload-preview" key={photo.url}>
                    <img src={photo.url} alt={`Aperçu ${i + 1}`} />
                    <button
                      type="button"
                      className="upload-remove"
                      disabled={mutation.isPending}
                      aria-label="Retirer"
                      onClick={() => removePhoto(i)}
                    >
                      <Icon name="close" size={13} />
                    </button>
                    {i === 0 ? (
                      <span className="upload-caption">Couverture</span>
                    ) : (
                      <button type="button" className="upload-cover-btn" disabled={mutation.isPending} onClick={() => makeCover(i)}>
                        Couverture
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Localisation (GPS auto + reverse geocoding OR Maps URL) */}
          <section id="location-panel" className={`panel ${errors.location || errors.mapsUrl ? 'panel-invalid' : ''}`}>
            <div className="panel-heading">
              <h2>Localisation *</h2>
              <div className="segmented-control" role="tablist" style={{ marginLeft: 'auto' }}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={locationMode === 'gps'}
                  className={locationMode === 'gps' ? 'active' : ''}
                  onClick={() => {
                    setLocationMode('gps')
                    if (gpsState !== 'granted') requestGps(false)
                  }}
                >
                  <Icon name="locate" size={14} /> GPS
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={locationMode === 'url'}
                  className={locationMode === 'url' ? 'active' : ''}
                  onClick={() => setLocationMode('url')}
                >
                  <Icon name="pin" size={14} /> Lien carte
                </button>
              </div>
            </div>

            <div className="form-stack">
              {locationMode === 'gps' ? (
                <div className={`location-status-box ${gpsState === 'granted' ? 'is-ok' : ''}`}>
                  {gpsState === 'requesting' ? (
                    <div className="location-status-row">
                      <Icon name="locate" size={18} />
                      <span>Autorisation GPS…</span>
                    </div>
                  ) : gpsState === 'granted' && hasValidGps ? (
                    <div className="location-status-row">
                      <Icon name="checkCircle" size={18} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <strong>{geocoding ? 'Détection du lieu…' : placeDisplay}</strong>
                        <p className="field-help">
                          <a className="inline-user-link" href={mapLinkForCoords(Number(latitude), Number(longitude))} target="_blank" rel="noreferrer">
                            {Number(latitude).toFixed(4)}, {Number(longitude).toFixed(4)} ↗
                          </a>
                        </p>
                      </div>
                      <button type="button" className="icon-button" title="Modifier le nom du lieu" aria-label="Modifier le nom du lieu" onClick={() => setEditingLocationName(v => !v)}>
                        <Icon name="edit" size={16} />
                      </button>
                    </div>
                  ) : (
                    <div className="location-status-row">
                      <Icon name="locate" size={18} />
                      <span style={{ flex: 1 }}>GPS non autorisé</span>
                      <button type="button" className="button button-small" onClick={() => requestGps(false)}>
                        Autoriser
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="form-stack">
                  <label className={`field ${errors.mapsUrl ? 'field-invalid' : ''}`}>
                    <span className="sr-only">Lien de carte</span>
                    <input
                      type="url"
                      name="mapsUrl"
                      value={mapsUrl}
                      onChange={e => handleMapsUrlChange(e.target.value)}
                      placeholder="Coller un lien Google Maps, Apple Plans, OSM, Waze…"
                      maxLength={1000}
                      aria-invalid={Boolean(errors.mapsUrl)}
                    />
                    {errors.mapsUrl && <span className="field-error" role="alert">{errors.mapsUrl}</span>}
                  </label>

                  {(resolvingMap || geocoding) && <span className="field-help" role="status">Détection du lieu…</span>}

                  {!resolvingMap && parsedMapLink?.validUrl && (
                    <div className="location-status-box is-ok">
                      <div className="location-status-row">
                        <Icon name="checkCircle" size={18} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <strong>{placeDisplay}</strong>
                          {hasValidGps && (
                            <p className="field-help">
                              {mapsProvider} ·{' '}
                              <a className="inline-user-link" href={mapLinkForCoords(Number(latitude), Number(longitude))} target="_blank" rel="noreferrer">
                                {Number(latitude).toFixed(4)}, {Number(longitude).toFixed(4)} ↗
                              </a>
                            </p>
                          )}
                        </div>
                        <button type="button" className="icon-button" title="Modifier le nom du lieu" aria-label="Modifier le nom du lieu" onClick={() => setEditingLocationName(v => !v)}>
                          <Icon name="edit" size={16} />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {(editingLocationName || (locationReady && !geocoding && !resolvingMap && !locationName.trim())) && (
                <label className={`field ${errors.locationName ? 'field-invalid' : ''}`}>
                  <span className="field-label-row">
                    <span>Nom du lieu <span className="optional">Optionnel</span></span>
                    <span className="char-counter">{locationName.length} / 200</span>
                  </span>
                  <input
                    name="locationName"
                    value={locationName}
                    onChange={e => {
                      locationEditedByUser.current = true
                      setLocationName(e.target.value)
                      clearField('locationName')
                    }}
                    placeholder="Ex. Parc de la Tête d’Or, Lyon"
                    maxLength={210}
                  />
                  {errors.locationName && <span className="field-error" role="alert">{errors.locationName}</span>}
                </label>
              )}

              {errors.location && <p className="field-error" role="alert">{errors.location}</p>}
            </div>
          </section>

          {/* Détails */}
          <section className="panel">
            <div className="panel-heading">
              <h2>Détails</h2>
            </div>

            <div className="form-stack">
              {categories.isError && <ErrorState error={categories.error} retry={() => categories.refetch()} />}

              <div className="field-grid">
                <label className={`field ${errors.categoryId ? 'field-invalid' : ''}`}>
                  <span>Catégorie *</span>
                  <select
                    name="categoryId"
                    value={categoryId}
                    onChange={e => { setCategoryId(e.target.value); clearField('categoryId') }}
                    disabled={categories.isPending}
                    aria-invalid={Boolean(errors.categoryId)}
                  >
                    <option value="" disabled>{categories.isPending ? 'Chargement…' : 'Choisir…'}</option>
                    {categories.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  {errors.categoryId && <span className="field-error" role="alert">{errors.categoryId}</span>}
                </label>

                <label className={`field ${errors.observedAt ? 'field-invalid' : ''}`}>
                  <span>Date *</span>
                  <input
                    name="observedAt"
                    type="date"
                    max={today}
                    value={observedAt}
                    onChange={e => { setObservedAt(e.target.value); clearField('observedAt') }}
                    aria-invalid={Boolean(errors.observedAt)}
                  />
                  {errors.observedAt && <span className="field-error" role="alert">{errors.observedAt}</span>}
                </label>
              </div>

              <label className={`field ${errors.title ? 'field-invalid' : ''}`}>
                <span className="field-label-row">
                  <span>Titre</span>
                  <span className="char-counter">{title.length} / 120</span>
                </span>
                <input
                  name="title"
                  value={title}
                  onChange={e => { setTitle(e.target.value); clearField('title') }}
                  placeholder="Ex. Passereau bleu dans le jardin"
                  maxLength={130}
                />
                {errors.title && <span className="field-error" role="alert">{errors.title}</span>}
              </label>

              <label className={`field ${errors.description ? 'field-invalid' : ''}`}>
                <span className="field-label-row">
                  <span>Description</span>
                  <span className="char-counter">{description.length} / 10 000</span>
                </span>
                <textarea
                  name="description"
                  value={description}
                  onChange={e => { setDescription(e.target.value); clearField('description') }}
                  placeholder="Couleur, taille, comportement…"
                  rows={3}
                />
                {errors.description && <span className="field-error" role="alert">{errors.description}</span>}
              </label>
            </div>
          </section>

          <div className="composer-submit-bar">
            <button
              type="submit"
              className="button button-full"
              disabled={mutation.isPending || resolvingMap || !categories.data?.length}
            >
              {mutation.isPending ? 'Publication…' : resolvingMap ? 'Lecture du lien…' : 'Publier'}
              <Icon name="arrow" size={16} />
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
