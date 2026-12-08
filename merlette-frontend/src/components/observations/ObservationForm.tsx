import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router'
import { getCategories } from '../../api/categories'
import { createObservation, resolveMapsUrl } from '../../api/observations'
import { errorMessage, extractFieldErrors } from '../../api/client'
import { useToast } from '../../context/toast'
import { localToday } from '../../utils/format'
import { mapLinkForCoords, parseMapsUrl } from '../../utils/maps'
import { validateImageFile, validateObservationFields } from '../../utils/validation'
import type { FieldErrors } from '../../utils/validation'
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
  const [description, setDescription] = useState('')

  const [locationMode, setLocationMode] = useState<LocationMode>(() => (typeof navigator !== 'undefined' && 'geolocation' in navigator ? 'gps' : 'url'))
  const [gpsState, setGpsState] = useState<GpsState>(() => (typeof navigator !== 'undefined' && 'geolocation' in navigator ? 'requesting' : 'unavailable'))
  const [gpsReason, setGpsReason] = useState('')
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

  const requestGps = useCallback((silentError = false) => {
    if (!navigator.geolocation) {
      setGpsState('unavailable')
      setGpsReason('La géolocalisation n’est pas supportée par ce navigateur.')
      setLocationMode('url')
      return
    }
    setGpsState('requesting')
    setGpsReason('')
    navigator.geolocation.getCurrentPosition(
      pos => {
        setLatitude(pos.coords.latitude.toFixed(6))
        setLongitude(pos.coords.longitude.toFixed(6))
        setGpsState('granted')
        setLocationMode('gps')
        clearField('location')
        clearField('latitude')
        clearField('longitude')
        if (!silentError) toast.show('Position GPS détectée !', 'success')
      },
      err => {
        const denied = err.code === err.PERMISSION_DENIED
        setGpsState(denied ? 'denied' : 'unavailable')
        setGpsReason(
          denied
            ? 'Autorisation GPS refusée ou bloquée par le navigateur. Collez un lien de carte (Google Maps, Apple Plans, OpenStreetMap, Waze…) ci-dessous.'
            : 'Position GPS indisponible pour le moment. Collez un lien de carte ci-dessous ou réessayez.',
        )
        setLocationMode('url')
        if (!silentError) toast.show('GPS non autorisé — utilisez un lien de carte à la place.', 'info')
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    )
  }, [clearField, toast])

  // Request GPS permission automatically on mount (callbacks update state asynchronously)
  useEffect(() => {
    if (didAutoRequest.current || !navigator.geolocation) return
    didAutoRequest.current = true
    navigator.geolocation.getCurrentPosition(
      pos => {
        setLatitude(pos.coords.latitude.toFixed(6))
        setLongitude(pos.coords.longitude.toFixed(6))
        setGpsState('granted')
        setLocationMode('gps')
        clearField('location')
        clearField('latitude')
        clearField('longitude')
      },
      err => {
        const denied = err.code === err.PERMISSION_DENIED
        setGpsState(denied ? 'denied' : 'unavailable')
        setGpsReason(
          denied
            ? 'Autorisation GPS refusée ou bloquée par le navigateur. Collez un lien de carte (Google Maps, Apple Plans, OpenStreetMap, Waze…) ci-dessous.'
            : 'Position GPS indisponible pour le moment. Collez un lien de carte ci-dessous ou réessayez.',
        )
        setLocationMode('url')
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    )
  }, [clearField])

  // Resolve short map links (e.g. maps.app.goo.gl) asynchronously via backend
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
      setErrors(prev => ({ ...prev, photos: 'Maximum 5 photos par observation. Retirez-en une avant d’en ajouter.' }))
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
    if (!photos.length) {
      nextErrors.photos = 'Ajoutez au moins une photo pour publier votre observation.'
    }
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

    // Send resolved/GPS coordinates when available
    if (latitude.trim() && longitude.trim()) {
      form.append('latitude', latitude.trim())
      form.append('longitude', longitude.trim())
    }
    // Preserve human location name, or fallback to the provided Maps URL when coordinates weren't embedded
    const effectiveLocation = locationName.trim() || (!hasValidGps && activeMapsUrl ? activeMapsUrl.slice(0, 200) : '')
    if (effectiveLocation) {
      form.append('locationName', effectiveLocation)
    }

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

  return (
    <div className="composer-page">
      <header className="page-heading">
        <Link className="back-link" to="/"><Icon name="back" size={15} />Retour au fil</Link>
        <h1>Partager une observation</h1>
        <p>Importez vos photos, indiquez la localisation (GPS ou lien de carte) et partagez vos indices.</p>
      </header>

      <div className="form-layout">
        <form id="observation-create" className="form-stack" onSubmit={submit} noValidate>
          {formError && (
            <div role="alert" className="feedback feedback-error">
              <Icon name="info" size={18} />
              <p>{formError}</p>
            </div>
          )}

          {/* Step 1: Photos */}
          <section className={`panel ${errors.photos ? 'panel-invalid' : ''}`}>
            <div className="panel-heading">
              <span className="step-number">1</span>
              <h2>Photos *</h2>
              <span className="pill" style={{ marginLeft: 'auto' }}>{photos.length} / 5</span>
            </div>

            <div
              className={`upload-zone ${dragging ? 'is-dragging' : ''}`}
              onDragOver={e => { e.preventDefault(); setDragging(true) }}
              onDragLeave={() => setDragging(false)}
              onDrop={e => { e.preventDefault(); setDragging(false); selectFiles(Array.from(e.dataTransfer.files)) }}
            >
              <Icon name="upload" size={28} />
              <strong>Glissez vos photos ici</strong>
              <p>JPEG, PNG ou WEBP · 5 Mo max par photo</p>
              <label className="button button-secondary button-small" htmlFor="photo-input">
                Choisir depuis l’appareil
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
            </div>

            {errors.photos && <p className="field-error" role="alert" style={{ marginTop: 10 }}>{errors.photos}</p>}

            {photos.length > 0 && (
              <div className="upload-previews" style={{ marginTop: 16 }}>
                {photos.map((photo, i) => (
                  <div className="upload-preview" key={photo.url}>
                    <img src={photo.url} alt={`Aperçu de ${photo.file.name}`} />
                    <button
                      type="button"
                      className="upload-remove"
                      disabled={mutation.isPending}
                      aria-label={`Retirer ${photo.file.name}`}
                      onClick={() => removePhoto(i)}
                    >
                      <Icon name="close" size={13} />
                    </button>
                    {i === 0 ? (
                      <span className="upload-caption">Couverture</span>
                    ) : (
                      <button
                        type="button"
                        className="upload-cover-btn"
                        disabled={mutation.isPending}
                        onClick={() => makeCover(i)}
                      >
                        Couverture
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Step 2: Required Location (GPS permission OR Maps URL) */}
          <section id="location-panel" className={`panel ${errors.location || errors.mapsUrl ? 'panel-invalid' : ''}`}>
            <div className="panel-heading">
              <span className="step-number">2</span>
              <h2>Localisation *</h2>
              {locationReady && (
                <span className="status-badge identified" style={{ marginLeft: 'auto' }}>
                  <Icon name="check" size={13} />Localisée
                </span>
              )}
            </div>

            <div className="form-stack">
              <div className="segmented-control" role="tablist" aria-label="Méthode de localisation">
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
                  <Icon name="locate" size={14} /> Position GPS
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={locationMode === 'url'}
                  className={locationMode === 'url' ? 'active' : ''}
                  onClick={() => setLocationMode('url')}
                >
                  <Icon name="pin" size={14} /> Lien de carte
                </button>
              </div>

              {locationMode === 'gps' ? (
                <div className={`location-status-box ${gpsState === 'granted' ? 'is-ok' : ''}`}>
                  {gpsState === 'requesting' && (
                    <div className="location-status-row">
                      <Icon name="locate" size={20} />
                      <div>
                        <strong>Demande d’autorisation GPS en cours…</strong>
                        <p className="field-help">Acceptez l’accès à votre position dans la fenêtre du navigateur.</p>
                      </div>
                    </div>
                  )}

                  {gpsState === 'granted' && hasValidGps && (
                    <div className="location-status-row">
                      <Icon name="checkCircle" size={20} />
                      <div style={{ flex: 1 }}>
                        <strong>Position GPS autorisée</strong>
                        <p className="field-help">
                          Coordonnées : {Number(latitude).toFixed(5)}, {Number(longitude).toFixed(5)} ·{' '}
                          <a className="inline-user-link" href={mapLinkForCoords(Number(latitude), Number(longitude))} target="_blank" rel="noreferrer">
                            Voir sur la carte ↗
                          </a>
                        </p>
                      </div>
                      <button type="button" className="button button-secondary button-small" onClick={() => requestGps(false)}>
                        Actualiser
                      </button>
                    </div>
                  )}

                  {(gpsState === 'idle' || gpsState === 'denied' || gpsState === 'unavailable') && (
                    <div className="location-status-row">
                      <Icon name="locate" size={20} />
                      <div style={{ flex: 1 }}>
                        <strong>Autorisation GPS requise</strong>
                        <p className="field-help">
                          {gpsReason || 'Autorisez le GPS pour localiser automatiquement votre observation, ou utilisez un lien de carte.'}
                        </p>
                      </div>
                      <button type="button" className="button button-small" onClick={() => requestGps(false)}>
                        Autoriser le GPS
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="form-stack">
                  {gpsReason && (
                    <div className="soft-note location-fallback-note">
                      <Icon name="info" size={16} />
                      <span>{gpsReason}</span>
                      <button type="button" className="text-link" onClick={() => requestGps(false)}>
                        Réessayer le GPS
                      </button>
                    </div>
                  )}

                  <label className={`field ${errors.mapsUrl ? 'field-invalid' : ''}`}>
                    <span>Lien de carte (Google Maps, Apple Plans, OpenStreetMap, Waze, Bing…) *</span>
                    <input
                      type="url"
                      name="mapsUrl"
                      value={mapsUrl}
                      onChange={e => handleMapsUrlChange(e.target.value)}
                      placeholder="https://maps.app.goo.gl/… ou https://www.google.com/maps/@45.77,4.85,15z"
                      maxLength={1000}
                      aria-invalid={Boolean(errors.mapsUrl)}
                    />
                    {errors.mapsUrl ? (
                      <span className="field-error" role="alert">{errors.mapsUrl}</span>
                    ) : (
                      <small>Accepte les liens de partage de n’importe quel service de cartographie.</small>
                    )}
                  </label>

                  {resolvingMap && (
                    <p className="field-help" role="status">Extraction des coordonnées depuis le lien…</p>
                  )}

                  {!resolvingMap && parsedMapLink?.validUrl && (
                    <div className="location-status-box is-ok">
                      <div className="location-status-row">
                        <Icon name="checkCircle" size={18} />
                        <div>
                          <strong>
                            {hasValidGps
                              ? `Coordonnées extraites (${mapsProvider})`
                              : `Lien de carte reconnu (${mapsProvider})`}
                          </strong>
                          <p className="field-help">
                            {hasValidGps ? (
                              <>
                                {Number(latitude).toFixed(5)}, {Number(longitude).toFixed(5)} ·{' '}
                                <a className="inline-user-link" href={mapLinkForCoords(Number(latitude), Number(longitude))} target="_blank" rel="noreferrer">
                                  Vérifier sur la carte ↗
                                </a>
                              </>
                            ) : (
                              'Le lien sera associé directement à votre observation.'
                            )}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {errors.location && <p className="field-error" role="alert">{errors.location}</p>}

              <label className={`field ${errors.locationName ? 'field-invalid' : ''}`}>
                <span className="field-label-row">
                  <span>Nom du lieu <span className="optional">Facultatif</span></span>
                  <span className={`char-counter ${locationName.length > 180 ? 'near-limit' : ''}`}>{locationName.length} / 200</span>
                </span>
                <input
                  name="locationName"
                  value={locationName}
                  onChange={e => { setLocationName(e.target.value); clearField('locationName') }}
                  placeholder="Ex. Parc de la Tête d’Or, Lyon…"
                  maxLength={210}
                  aria-invalid={Boolean(errors.locationName)}
                />
                {errors.locationName ? (
                  <span className="field-error" role="alert">{errors.locationName}</span>
                ) : (
                  <small>Nom affiché sur votre publication (un lieu approximatif suffit).</small>
                )}
              </label>
            </div>
          </section>

          {/* Step 3: Details */}
          <section className="panel">
            <div className="panel-heading">
              <span className="step-number">3</span>
              <h2>Détails de la rencontre</h2>
            </div>

            <div className="form-stack">
              <label className={`field ${errors.title ? 'field-invalid' : ''}`}>
                <span className="field-label-row">
                  <span>Titre <span className="optional">Facultatif</span></span>
                  <span className={`char-counter ${title.length > 105 ? 'near-limit' : ''}`}>{title.length} / 120</span>
                </span>
                <input
                  name="title"
                  value={title}
                  onChange={e => { setTitle(e.target.value); clearField('title') }}
                  placeholder="Ex. Petit passereau bleu sur la branche"
                  maxLength={130}
                  aria-invalid={Boolean(errors.title)}
                />
                {errors.title && <span className="field-error" role="alert">{errors.title}</span>}
              </label>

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
                    <option value="" disabled>{categories.isPending ? 'Chargement…' : 'Choisir une catégorie'}</option>
                    {categories.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  {errors.categoryId && <span className="field-error" role="alert">{errors.categoryId}</span>}
                </label>

                <label className={`field ${errors.observedAt ? 'field-invalid' : ''}`}>
                  <span>Date d’observation *</span>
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

              <label className={`field ${errors.description ? 'field-invalid' : ''}`}>
                <span className="field-label-row">
                  <span>Description & indices <span className="optional">Facultatif</span></span>
                  <span className={`char-counter ${description.length > 9000 ? 'near-limit' : ''}`}>{description.length} / 10 000</span>
                </span>
                <textarea
                  name="description"
                  value={description}
                  onChange={e => { setDescription(e.target.value); clearField('description') }}
                  placeholder="Couleur, taille, comportement, habitat…"
                  rows={4}
                  aria-invalid={Boolean(errors.description)}
                />
                {errors.description && <span className="field-error" role="alert">{errors.description}</span>}
              </label>
            </div>
          </section>
        </form>

        <aside className="form-sidebar">
          <span className="eyebrow">Vérification</span>
          <h2 style={{ marginTop: 8 }}>Avant de publier</h2>
          <p>La localisation et des photos nettes permettent une identification rapide.</p>
          <ul className="checklist">
            <li className={photos.length > 0 ? 'done' : ''}><Icon name="check" size={16} />Au moins 1 photo ({photos.length}/5)</li>
            <li className={locationReady ? 'done' : ''}><Icon name="check" size={16} />GPS autorisé ou lien de carte</li>
            <li className={categoryId ? 'done' : ''}><Icon name="check" size={16} />Catégorie sélectionnée</li>
            <li className={observedAt && observedAt <= today ? 'done' : ''}><Icon name="check" size={16} />Date d’observation valide</li>
          </ul>
          <button
            form="observation-create"
            type="submit"
            className="button button-full"
            disabled={mutation.isPending || resolvingMap || !categories.data?.length}
          >
            {mutation.isPending ? 'Publication en cours…' : resolvingMap ? 'Lecture du lien…' : 'Publier l’observation'}
            <Icon name="arrow" size={16} />
          </button>
          <p className="draft-note">* Champs obligatoires</p>
        </aside>
      </div>
    </div>
  )
}
