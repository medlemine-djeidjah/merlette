import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router'
import { getCategories } from '../../api/categories'
import { createObservation } from '../../api/observations'
import { errorMessage, extractFieldErrors } from '../../api/client'
import { useToast } from '../../context/toast'
import { localToday } from '../../utils/format'
import { validateImageFile, validateObservationFields } from '../../utils/validation'
import type { FieldErrors } from '../../utils/validation'
import { ErrorState } from '../common/Feedback'
import Icon from '../common/Icon'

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
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
  const [locating, setLocating] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState('')
  const [dragging, setDragging] = useState(false)
  const cache = useQueryClient()
  const navigate = useNavigate()
  const mutation = useMutation({ mutationFn: createObservation })

  useEffect(() => {
    const tracked = urls.current
    return () => tracked.forEach(url => URL.revokeObjectURL(url))
  }, [])

  function clearField(name: string) {
    setErrors(prev => {
      if (!prev[name]) return prev
      const next = { ...prev }
      delete next[name]
      return next
    })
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

  function detectLocation() {
    if (!navigator.geolocation) {
      toast.show('La géolocalisation n’est pas disponible sur ce navigateur.', 'error')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      pos => {
        setLatitude(pos.coords.latitude.toFixed(5))
        setLongitude(pos.coords.longitude.toFixed(5))
        clearField('latitude')
        clearField('longitude')
        setLocating(false)
        toast.show('Coordonnées ajoutées !', 'success')
      },
      () => {
        setLocating(false)
        toast.show('Impossible de récupérer votre position.', 'error')
      },
      { enableHighAccuracy: false, timeout: 8000 },
    )
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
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
    if (!photos.length) {
      nextErrors.photos = 'Ajoutez au moins une photo pour publier votre observation.'
    }
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors)
      if (nextErrors.photos) document.getElementById('photo-input')?.focus()
      return
    }

    setErrors({})
    const form = new FormData()
    photos.forEach(photo => form.append('photos', photo.file))
    form.append('categoryId', categoryId)
    form.append('observedAt', observedAt)
    if (title.trim()) form.append('title', title.trim())
    if (locationName.trim()) form.append('locationName', locationName.trim())
    if (description.trim()) form.append('description', description.trim())
    if (latitude.trim() && longitude.trim()) {
      form.append('latitude', latitude.trim())
      form.append('longitude', longitude.trim())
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
        <p>Importez vos photos et quelques indices pour que la communauté puisse identifier l’espèce.</p>
      </header>

      <div className="form-layout">
        <form id="observation-create" className="form-stack" onSubmit={submit} noValidate>
          {formError && (
            <div role="alert" className="feedback feedback-error">
              <Icon name="info" size={18} />
              <p>{formError}</p>
            </div>
          )}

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

          <section className="panel">
            <div className="panel-heading">
              <span className="step-number">2</span>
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

              <label className={`field ${errors.locationName ? 'field-invalid' : ''}`}>
                <span className="field-label-row">
                  <span>Lieu <span className="optional">Facultatif</span></span>
                  <span className={`char-counter ${locationName.length > 180 ? 'near-limit' : ''}`}>{locationName.length} / 200</span>
                </span>
                <input
                  name="locationName"
                  value={locationName}
                  onChange={e => { setLocationName(e.target.value); clearField('locationName') }}
                  placeholder="Un parc, un sentier, une forêt…"
                  maxLength={210}
                  aria-invalid={Boolean(errors.locationName)}
                />
                {errors.locationName ? (
                  <span className="field-error" role="alert">{errors.locationName}</span>
                ) : (
                  <small>Un lieu approximatif suffit — évitez votre adresse personnelle.</small>
                )}
              </label>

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

              <details className="coordinates-toggle" open={Boolean(errors.latitude || errors.longitude || latitude || longitude)}>
                <summary>Coordonnées GPS <span className="optional">Facultatif</span></summary>
                <div className="coords-body">
                  <button
                    type="button"
                    className="button button-secondary button-small"
                    disabled={locating}
                    onClick={detectLocation}
                  >
                    <Icon name="locate" size={15} />
                    {locating ? 'Localisation…' : 'Utiliser ma position'}
                  </button>
                  <div className="field-grid">
                    <label className={`field ${errors.latitude ? 'field-invalid' : ''}`}>
                      <span>Latitude</span>
                      <input
                        name="latitude"
                        type="number"
                        step="0.00001"
                        value={latitude}
                        onChange={e => { setLatitude(e.target.value); clearField('latitude'); clearField('longitude') }}
                        placeholder="Ex. 45.7640"
                        aria-invalid={Boolean(errors.latitude)}
                      />
                      {errors.latitude && <span className="field-error" role="alert">{errors.latitude}</span>}
                    </label>
                    <label className={`field ${errors.longitude ? 'field-invalid' : ''}`}>
                      <span>Longitude</span>
                      <input
                        name="longitude"
                        type="number"
                        step="0.00001"
                        value={longitude}
                        onChange={e => { setLongitude(e.target.value); clearField('longitude'); clearField('latitude') }}
                        placeholder="Ex. 4.8357"
                        aria-invalid={Boolean(errors.longitude)}
                      />
                      {errors.longitude && <span className="field-error" role="alert">{errors.longitude}</span>}
                    </label>
                  </div>
                </div>
              </details>
            </div>
          </section>
        </form>

        <aside className="form-sidebar">
          <span className="eyebrow">Conseils photo</span>
          <h2 style={{ marginTop: 8 }}>Avant de publier</h2>
          <p>Des détails nets aident la communauté à trouver l’espèce rapidement.</p>
          <ul className="checklist">
            <li className={photos.length > 0 ? 'done' : ''}><Icon name="check" size={16} />Au moins 1 photo nette ({photos.length}/5)</li>
            <li className={categoryId ? 'done' : ''}><Icon name="check" size={16} />Catégorie sélectionnée</li>
            <li className={observedAt && observedAt <= today ? 'done' : ''}><Icon name="check" size={16} />Date d’observation valide</li>
            <li className={locationName.trim() || description.trim() ? 'done' : ''}><Icon name="check" size={16} />Lieu ou indices (conseillé)</li>
          </ul>
          <button
            form="observation-create"
            type="submit"
            className="button button-full"
            disabled={mutation.isPending || !categories.data?.length}
          >
            {mutation.isPending ? 'Publication en cours…' : 'Publier l’observation'}
            <Icon name="arrow" size={16} />
          </button>
          <p className="draft-note">* Champs obligatoires</p>
        </aside>
      </div>
    </div>
  )
}
