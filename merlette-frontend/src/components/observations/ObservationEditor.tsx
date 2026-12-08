import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getCategories } from '../../api/categories'
import { addPhotos, deletePhoto, updateObservation } from '../../api/observations'
import { errorMessage, extractFieldErrors } from '../../api/client'
import { useToast } from '../../context/toast'
import type { Observation } from '../../types'
import { localToday } from '../../utils/format'
import { validateImageFile, validateObservationFields } from '../../utils/validation'
import type { FieldErrors } from '../../utils/validation'
import { ErrorState } from '../common/Feedback'
import Icon from '../common/Icon'
import Photo from '../common/Photo'

export default function ObservationEditor({ observation: o, onClose }: { observation: Observation; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const cache = useQueryClient()
  const toast = useToast()
  const categories = useQuery({ queryKey: ['categories'], queryFn: getCategories })

  const [title, setTitle] = useState(o.title || '')
  const [categoryId, setCategoryId] = useState(String(o.category.id))
  const [observedAt, setObservedAt] = useState(o.observedAt)
  const [locationName, setLocationName] = useState(o.locationName || '')
  const [description, setDescription] = useState(o.description || '')
  const [latitude, setLatitude] = useState(o.latitude != null ? String(o.latitude) : '')
  const [longitude, setLongitude] = useState(o.longitude != null ? String(o.longitude) : '')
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
      toast.show('Observation mise à jour !', 'success')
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
      if (files.length + (o.photos?.length || 0) > 5) {
        throw new Error('Maximum 5 photos au total par observation.')
      }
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
      if (res === 'added') toast.show('Photo(s) ajoutée(s) !', 'success')
      if (res === 'deleted') toast.show('Photo supprimée.', 'info')
    },
  })

  const busy = save.isPending || photoAction.isPending
  useEffect(() => { dialog.current?.showModal() }, [])

  function clearField(name: string) {
    setErrors(prev => {
      if (!prev[name]) return prev
      const next = { ...prev }
      delete next[name]
      return next
    })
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
    })
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors)
      return
    }
    setErrors({})
    const payload: Record<string, string | number | null> = {
      title: title.trim(),
      description: description.trim(),
      locationName: locationName.trim(),
      categoryId: Number(categoryId),
      observedAt,
    }
    if (latitude.trim() && longitude.trim()) {
      payload.latitude = Number(latitude)
      payload.longitude = Number(longitude)
    }
    save.mutate(payload)
  }

  return (
    <dialog
      className="modal-dialog"
      ref={dialog}
      onCancel={e => { if (busy) e.preventDefault(); else onClose() }}
      aria-labelledby="edit-title"
    >
      <div className="modal-header">
        <div>
          <span className="eyebrow">Édition</span>
          <h2 id="edit-title">Modifier l’observation</h2>
        </div>
        <button type="button" className="icon-button" disabled={busy} onClick={onClose} aria-label="Fermer">
          <Icon name="close" />
        </button>
      </div>

      {formError && (
        <div role="alert" className="feedback feedback-error" style={{ marginBottom: 14 }}>
          <Icon name="info" size={18} />
          <p>{formError}</p>
        </div>
      )}
      {photoAction.isError && <ErrorState error={photoAction.error} />}

      <form className="form-stack" onSubmit={submit} noValidate>
        <label className={`field ${errors.title ? 'field-invalid' : ''}`}>
          <span className="field-label-row">
            <span>Titre</span>
            <span className="char-counter">{title.length} / 120</span>
          </span>
          <input value={title} onChange={e => { setTitle(e.target.value); clearField('title') }} maxLength={130} />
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

        <label className={`field ${errors.locationName ? 'field-invalid' : ''}`}>
          <span className="field-label-row">
            <span>Lieu</span>
            <span className="char-counter">{locationName.length} / 200</span>
          </span>
          <input value={locationName} onChange={e => { setLocationName(e.target.value); clearField('locationName') }} maxLength={210} />
          {errors.locationName && <span className="field-error" role="alert">{errors.locationName}</span>}
        </label>

        <label className={`field ${errors.description ? 'field-invalid' : ''}`}>
          <span className="field-label-row">
            <span>Description</span>
            <span className="char-counter">{description.length} / 10 000</span>
          </span>
          <textarea value={description} onChange={e => { setDescription(e.target.value); clearField('description') }} rows={3} />
          {errors.description && <span className="field-error" role="alert">{errors.description}</span>}
        </label>

        <div className="field-grid">
          <label className={`field ${errors.latitude ? 'field-invalid' : ''}`}>
            <span>Latitude</span>
            <input type="number" step="0.00001" value={latitude} onChange={e => { setLatitude(e.target.value); clearField('latitude'); clearField('longitude') }} placeholder="Ex. 45.7640" />
            {errors.latitude && <span className="field-error" role="alert">{errors.latitude}</span>}
          </label>
          <label className={`field ${errors.longitude ? 'field-invalid' : ''}`}>
            <span>Longitude</span>
            <input type="number" step="0.00001" value={longitude} onChange={e => { setLongitude(e.target.value); clearField('longitude'); clearField('latitude') }} placeholder="Ex. 4.8357" />
            {errors.longitude && <span className="field-error" role="alert">{errors.longitude}</span>}
          </label>
        </div>

        <div className="field">
          <span>Photos ({o.photos?.length || 0} / 5)</span>
          <div className="upload-previews">
            {o.photos?.map(photo => (
              <div className="upload-preview" key={photo.id}>
                <Photo path={photo.url} alt="Photo de l’observation" />
                <button
                  type="button"
                  className="upload-remove"
                  aria-label="Supprimer cette photo"
                  disabled={busy || (o.photos?.length || 0) <= 1}
                  onClick={() => photoAction.mutate({ id: photo.id })}
                >
                  <Icon name="close" size={13} />
                </button>
              </div>
            ))}
          </div>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            disabled={busy || (o.photos?.length || 0) >= 5}
            onChange={e => { if (e.target.files?.length) photoAction.mutate({ files: e.target.files }); e.target.value = '' }}
          />
          <small>De 1 à 5 photos au total (JPEG/PNG/WEBP, 5 Mo max). Au moins une photo doit être conservée.</small>
        </div>

        <div className="dialog-actions">
          <button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Annuler</button>
          <button type="submit" className="button" disabled={busy || !categories.data}>
            {save.isPending ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
