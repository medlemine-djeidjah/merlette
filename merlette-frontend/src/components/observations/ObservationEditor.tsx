import { useEffect, useRef, useState } from 'react'
import { getCurrentLocation } from '../../utils/geolocation'
import type { FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getCategories } from '../../api/categories'
import { addPhotos, deletePhoto, resolveMapsUrl, reverseGeocode, updateObservation } from '../../api/observations'
import { errorMessage, extractFieldErrors } from '../../api/client'
import { useToast } from '../../context/toast'
import type { Observation } from '../../types'
import { localToday } from '../../utils/format'
import { extractPlaceFromMapsUrl, isHttpUrl, mapLinkForCoords, parseMapsUrl } from '../../utils/maps'
import { validateImageFile, validateObservationFields } from '../../utils/validation'
import type { FieldErrors } from '../../utils/validation'
import { ErrorState } from '../common/Feedback'
import Icon from '../common/Icon'
import Photo from '../common/Photo'

export default function ObservationEditor({ observation: o, onClose }: { observation: Observation; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const photoInput = useRef<HTMLInputElement>(null)
  const cache = useQueryClient()
  const toast = useToast()
  const categories = useQuery({ queryKey: ['categories'], queryFn: getCategories })

  const [title, setTitle] = useState(o.title || '')
  const [categoryId, setCategoryId] = useState(String(o.category.id))
  const [observedAt, setObservedAt] = useState(o.observedAt)
  const [locationName, setLocationName] = useState(isHttpUrl(o.locationName) ? '' : o.locationName || '')
  const [editingLocationName, setEditingLocationName] = useState(false)
  const [mapsUrl, setMapsUrl] = useState(isHttpUrl(o.locationName) ? o.locationName || '' : '')
  const [description, setDescription] = useState(o.description || '')
  const [latitude, setLatitude] = useState(o.latitude != null ? String(o.latitude) : '')
  const [longitude, setLongitude] = useState(o.longitude != null ? String(o.longitude) : '')
  const [locating, setLocating] = useState(false)
  const [gpsError, setGpsError] = useState('')
  const gpsRequest = useRef(0)
  const [resolvingMap, setResolvingMap] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState('')

  async function refresh() {
    await Promise.all([
      cache.invalidateQueries({ queryKey: ['observation', String(o.id)] }),
      cache.invalidateQueries({ queryKey: ['observations'] }),
      cache.invalidateQueries({ queryKey: ['profile-observations'] }),
    ])
  }

  const save = useMutation({
    mutationFn: (input: Record<string, string | number | null>) => updateObservation(o.id, input),
    onSuccess: async () => {
      await refresh()
      toast.show('Observation mise à jour', 'success')
      onClose()
    },
    onError: err => {
      const fields = extractFieldErrors(err)
      if (Object.keys(fields).length) setErrors(fields)
      setFormError(errorMessage(err))
    },
  })

  const photoAction = useMutation({
    mutationFn: async (input: { id?: number; files?: FileList }) => {
      if (input.id !== undefined) {
        await deletePhoto(o.id, input.id)
        return 'deleted'
      }
      const files = Array.from(input.files || [])
      if (!files.length) return 'noop'
      if (files.length + (o.photos?.length || 0) > 5) throw new Error('5 photos maximum.')
      for (const file of files) {
        const err = validateImageFile(file)
        if (err) throw new Error(err)
      }
      const form = new FormData()
      files.forEach(file => form.append('photos', file))
      await addPhotos(o.id, form)
      return 'added'
    },
    onSuccess: async res => {
      await refresh()
      if (res === 'added') toast.show('Photo ajoutée', 'success')
      if (res === 'deleted') toast.show('Photo supprimée', 'info')
    },
  })

  const busy = save.isPending || photoAction.isPending || resolvingMap
  useEffect(() => {
    dialog.current?.showModal()
    const requestTracker = gpsRequest
    return () => { requestTracker.current++ }
  }, [])

  function clearField(name: string) {
    setErrors(prev => {
      if (!prev[name]) return prev
      const next = { ...prev }
      delete next[name]
      return next
    })
  }

  async function autoFillPlace(lat: number, lng: number, urlHint?: string) {
    const fromUrl = urlHint ? extractPlaceFromMapsUrl(urlHint) : null
    if (fromUrl) {
      setLocationName(fromUrl)
      return
    }
    try {
      const res = await reverseGeocode(lat, lng)
      if (res.placeName) setLocationName(res.placeName)
    } catch {
      // Best-effort
    }
  }

  async function detectGps() {
    if (locating) return
    const request = ++gpsRequest.current
    setLocating(true)
    setGpsError('')
    try {
      const pos = await getCurrentLocation()
      if (request !== gpsRequest.current) return
      const { latitude: lat, longitude: lng } = pos.coords
      setLatitude(lat.toFixed(6))
      setLongitude(lng.toFixed(6))
      setMapsUrl('')
      clearField('location')
      clearField('mapsUrl')
      void autoFillPlace(lat, lng)
      toast.show('Position GPS mise à jour', 'success')
    } catch (error) {
      if (request !== gpsRequest.current) return
      setGpsError(error instanceof Error ? error.message : 'Localisation indisponible. Collez un lien de carte.')
    } finally {
      if (request === gpsRequest.current) setLocating(false)
    }
  }

  async function handleMapsUrlChange(value: string) {
    gpsRequest.current++
    setLocating(false)
    setGpsError('')
    setMapsUrl(value)
    clearField('mapsUrl')
    clearField('location')
    const parsed = parseMapsUrl(value)
    if (!parsed.validUrl) return
    if (parsed.latitude != null && parsed.longitude != null) {
      setLatitude(parsed.latitude.toFixed(6))
      setLongitude(parsed.longitude.toFixed(6))
      void autoFillPlace(parsed.latitude, parsed.longitude, value)
      return
    }
    if (parsed.needsResolve) {
      setResolvingMap(true)
      try {
        const resolved = await resolveMapsUrl(value.trim())
        if (resolved.latitude != null && resolved.longitude != null) {
          setLatitude(resolved.latitude.toFixed(6))
          setLongitude(resolved.longitude.toFixed(6))
        }
        if (resolved.placeName) setLocationName(resolved.placeName)
      } catch {
        // Fallback: valid URL still accepted
      } finally {
        setResolvingMap(false)
      }
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    const nextErrors = validateObservationFields({
      title,
      categoryId,
      observedAt,
      locationName,
      description,
      latitude,
      longitude,
      mapsUrl,
      requireLocation: true,
    })
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors)
      return
    }
    setErrors({})
    const hasCoords = latitude.trim() !== '' && longitude.trim() !== ''
    const effectiveLocation = locationName.trim() || (!hasCoords && mapsUrl.trim() ? mapsUrl.trim().slice(0, 200) : '')
    const payload: Record<string, string | number | null> = {
      title: title.trim(),
      description: description.trim(),
      locationName: effectiveLocation,
      categoryId: Number(categoryId),
      observedAt,
    }
    if (hasCoords) {
      payload.latitude = Number(latitude)
      payload.longitude = Number(longitude)
    }
    save.mutate(payload)
  }

  const photoCount = o.photos?.length || 0

  return (
    <dialog
      className="modal-dialog modal-wide"
      ref={dialog}
      onClick={e => { if (e.target === dialog.current && !busy) onClose() }}
      onCancel={e => { if (busy) e.preventDefault(); else onClose() }}
      aria-labelledby="edit-title"
    >
      <div className="modal-header">
        <h2 id="edit-title">Modifier l’observation</h2>
        <button type="button" className="icon-button" disabled={busy} onClick={onClose} aria-label="Fermer">
          <Icon name="close" />
        </button>
      </div>

      <form className="modal-form" onSubmit={submit} noValidate>
        <div className="modal-body">
          {formError && (
            <div role="alert" className="feedback feedback-error">
              <Icon name="info" size={18} />
              <p>{formError}</p>
            </div>
          )}
          {photoAction.isError && <ErrorState error={photoAction.error} />}

          <div className="modal-section">
            <label className={`field ${errors.title ? 'field-invalid' : ''}`}>
              <span className="field-label-row">
                <span>Titre</span>
                <span className="char-counter">{title.length} / 120</span>
              </span>
              <input value={title} onChange={e => { setTitle(e.target.value); clearField('title') }} maxLength={130} placeholder="Titre…" />
              {errors.title && <span className="field-error" role="alert">{errors.title}</span>}
            </label>

            <div className="field-grid">
              <label className={`field ${errors.categoryId ? 'field-invalid' : ''}`}>
                <span>Catégorie *</span>
                <select value={categoryId} onChange={e => { setCategoryId(e.target.value); clearField('categoryId') }}>
                  {categories.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                {errors.categoryId && <span className="field-error" role="alert">{errors.categoryId}</span>}
              </label>

              <label className={`field ${errors.observedAt ? 'field-invalid' : ''}`}>
                <span>Date *</span>
                <input type="date" max={localToday()} value={observedAt} onChange={e => { setObservedAt(e.target.value); clearField('observedAt') }} />
                {errors.observedAt && <span className="field-error" role="alert">{errors.observedAt}</span>}
              </label>
            </div>

            <label className={`field ${errors.description ? 'field-invalid' : ''}`}>
              <span className="field-label-row">
                <span>Description</span>
                <span className="char-counter">{description.length} / 10 000</span>
              </span>
              <textarea value={description} onChange={e => { setDescription(e.target.value); clearField('description') }} rows={3} placeholder="Détails…" />
              {errors.description && <span className="field-error" role="alert">{errors.description}</span>}
            </label>
          </div>

          <div className="modal-section">
            <div className="modal-section-head">
              <span className="modal-section-label">Localisation *</span>
              <button type="button" className="button button-secondary button-small" disabled={busy || locating} onClick={detectGps}>
                <Icon name="locate" size={14} />
                {locating ? 'GPS…' : 'GPS'}
              </button>
            </div>

            {(locationName || (latitude && longitude)) && (
              <div className="location-status-box is-ok">
                <div className="location-status-row">
                  <Icon name="pin" size={16} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong>{locationName || `${Number(latitude).toFixed(4)}, ${Number(longitude).toFixed(4)}`}</strong>
                    {latitude && longitude && (
                      <p className="field-help">
                        <a className="inline-user-link" href={mapLinkForCoords(Number(latitude), Number(longitude))} target="_blank" rel="noreferrer">
                          {Number(latitude).toFixed(4)}, {Number(longitude).toFixed(4)} ↗
                        </a>
                      </p>
                    )}
                  </div>
                  <button type="button" className="icon-button" aria-label="Modifier le nom du lieu" onClick={() => setEditingLocationName(v => !v)}>
                    <Icon name="edit" size={15} />
                  </button>
                </div>
              </div>
            )}

            <label className={`field ${errors.mapsUrl ? 'field-invalid' : ''}`}>
              <span className="sr-only">Lien de carte</span>
              <input
                type="url"
                value={mapsUrl}
                onChange={e => void handleMapsUrlChange(e.target.value)}
                placeholder="Coller un lien de carte (Google, Apple, OSM, Waze…)"
                maxLength={1000}
              />
              {errors.mapsUrl && <span className="field-error" role="alert">{errors.mapsUrl}</span>}
            </label>

            {editingLocationName && (
              <label className={`field ${errors.locationName ? 'field-invalid' : ''}`}>
                <span>Nom du lieu</span>
                <input value={locationName} onChange={e => { setLocationName(e.target.value); clearField('locationName') }} maxLength={210} placeholder="Ville, parc…" />
                {errors.locationName && <span className="field-error" role="alert">{errors.locationName}</span>}
              </label>
            )}
            {gpsError && <p className="field-help" role="alert">{gpsError}</p>}
            {errors.location && <p className="field-error" role="alert">{errors.location}</p>}
          </div>

          <div className="modal-section">
            <div className="modal-section-head">
              <span className="modal-section-label">Photos ({photoCount} / 5)</span>
              <button
                type="button"
                className="button button-secondary button-small"
                disabled={busy || photoCount >= 5}
                onClick={() => photoInput.current?.click()}
              >
                <Icon name="upload" size={14} />
                Ajouter
              </button>
              <input
                ref={photoInput}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="sr-only"
                disabled={busy || photoCount >= 5}
                onChange={e => { if (e.target.files?.length) photoAction.mutate({ files: e.target.files }); e.target.value = '' }}
              />
            </div>

            <div className="upload-previews">
              {o.photos?.map(photo => (
                <div className="upload-preview" key={photo.id}>
                  <Photo path={photo.url} alt="Photo" />
                  <button
                    type="button"
                    className="upload-remove"
                    aria-label="Supprimer cette photo"
                    disabled={busy || photoCount <= 1}
                    onClick={() => photoAction.mutate({ id: photo.id })}
                  >
                    <Icon name="close" size={13} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Annuler</button>
          <button type="submit" className="button" disabled={busy || !categories.data}>
            {save.isPending ? 'Enregistrement…' : resolvingMap ? 'Lecture…' : 'Enregistrer'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
