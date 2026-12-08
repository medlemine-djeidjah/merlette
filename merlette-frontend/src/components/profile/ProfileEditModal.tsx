import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { updateProfile, uploadAvatar } from '../../api/users'
import { TOKEN_KEY, errorMessage, extractFieldErrors } from '../../api/client'
import { useAuth } from '../../hooks/useAuth'
import { useToast } from '../../context/toast'
import { validateAvatarUrl, validateBio, validateImageFile } from '../../utils/validation'
import type { FieldErrors } from '../../utils/validation'
import type { User } from '../../types'
import Avatar from '../common/Avatar'
import Icon from '../common/Icon'

interface Props {
  profileId: string
  initialBio: string
  initialAvatarUrl: string
  onClose: () => void
}

type AvatarTab = 'upload' | 'url'

export default function ProfileEditModal({ profileId, initialBio, initialAvatarUrl, onClose }: Props) {
  const { user, accept } = useAuth()
  const toast = useToast()
  const cache = useQueryClient()
  const dialog = useRef<HTMLDialogElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const [avatarTab, setAvatarTab] = useState<AvatarTab>('upload')
  const [bio, setBio] = useState(initialBio)
  const [avatarUrl, setAvatarUrl] = useState(initialAvatarUrl)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [previewObjectUrl, setPreviewObjectUrl] = useState<string | null>(null)
  const [removeRequested, setRemoveRequested] = useState(false)
  const [urlBroken, setUrlBroken] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [generalError, setGeneralError] = useState('')

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  useEffect(() => {
    return () => {
      if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl)
    }
  }, [previewObjectUrl])

  const saveMutation = useMutation({
    mutationFn: async (): Promise<User> => {
      let latest: User | null = null
      if (selectedFile) {
        latest = await uploadAvatar(selectedFile)
        if (bio.trim() !== initialBio.trim()) {
          latest = await updateProfile({ bio: bio.trim() })
        }
        return latest
      }
      const nextAvatar = removeRequested ? '' : avatarUrl.trim()
      return updateProfile({
        bio: bio.trim(),
        avatarUrl: nextAvatar,
      })
    },
    onSuccess: async updated => {
      const token = localStorage.getItem(TOKEN_KEY)
      if (token) accept({ token, user: updated })
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['profile', profileId] }),
        cache.invalidateQueries({ queryKey: ['observations'] }),
        cache.invalidateQueries({ queryKey: ['profile-observations'] }),
        cache.invalidateQueries({ queryKey: ['comments'] }),
      ])
      toast.show('Profil mis à jour !', 'success')
      onClose()
    },
    onError: err => {
      const fields = extractFieldErrors(err)
      if (Object.keys(fields).length) setErrors(fields)
      setGeneralError(errorMessage(err))
    },
  })

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const fileError = validateImageFile(file)
    if (fileError) {
      setErrors(prev => ({ ...prev, avatar: fileError }))
      return
    }
    if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl)
    const nextUrl = URL.createObjectURL(file)
    setPreviewObjectUrl(nextUrl)
    setSelectedFile(file)
    setRemoveRequested(false)
    setUrlBroken(false)
    setErrors(prev => {
      const next = { ...prev }
      delete next.avatar
      delete next.avatarUrl
      return next
    })
  }

  function handleUrlChange(value: string) {
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl)
      setPreviewObjectUrl(null)
    }
    setSelectedFile(null)
    setRemoveRequested(false)
    setUrlBroken(false)
    setAvatarUrl(value)
    const err = validateAvatarUrl(value)
    setErrors(prev => {
      const next = { ...prev }
      if (err) next.avatarUrl = err
      else delete next.avatarUrl
      delete next.avatar
      return next
    })
  }

  function handleRemoveAvatar() {
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl)
      setPreviewObjectUrl(null)
    }
    setSelectedFile(null)
    setAvatarUrl('')
    setRemoveRequested(true)
    setUrlBroken(false)
    setErrors(prev => {
      const next = { ...prev }
      delete next.avatar
      delete next.avatarUrl
      return next
    })
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setGeneralError('')
    const nextErrors: FieldErrors = {}
    const bioErr = validateBio(bio)
    if (bioErr) nextErrors.bio = bioErr
    if (!selectedFile && !removeRequested) {
      const urlErr = validateAvatarUrl(avatarUrl)
      if (urlErr) nextErrors.avatarUrl = urlErr
      else if (avatarUrl.trim() && urlBroken) {
        nextErrors.avatarUrl = 'Impossible de charger cette image. Vérifiez l’adresse ou importez un fichier.'
      }
    }
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors)
      return
    }
    setErrors({})
    saveMutation.mutate()
  }

  const busy = saveMutation.isPending
  const activePreviewUrl = removeRequested ? null : previewObjectUrl || avatarUrl.trim() || null
  const hasAvatar = Boolean(activePreviewUrl)

  return (
    <dialog
      className="modal-dialog"
      ref={dialog}
      onClick={e => { if (e.target === dialog.current && !busy) onClose() }}
      onCancel={e => { if (busy) e.preventDefault(); else onClose() }}
      aria-labelledby="profile-edit-title"
    >
      <div className="modal-header">
        <div>
          <span className="eyebrow">Profil</span>
          <h2 id="profile-edit-title">Modifier mon profil</h2>
        </div>
        <button type="button" className="icon-button" disabled={busy} onClick={onClose} aria-label="Fermer">
          <Icon name="close" />
        </button>
      </div>

      <form id="profile-edit-form" className="modal-form" onSubmit={handleSubmit} noValidate>
        <div className="modal-body">
          {generalError && (
            <div role="alert" className="feedback feedback-error">
              <Icon name="info" size={18} />
              <p>{generalError}</p>
            </div>
          )}

          <div className="avatar-editor-centered">
            <div className="avatar-editor-ring">
              {previewObjectUrl ? (
                <span className="avatar-circle avatar-xl">
                  <img src={previewObjectUrl} alt="Aperçu du nouvel avatar" />
                </span>
              ) : (
                <Avatar name={user?.username || 'M'} url={activePreviewUrl} size="xl" />
              )}
              {!previewObjectUrl && avatarUrl.trim() && !errors.avatarUrl && (
                <img
                  src={avatarUrl.trim()}
                  alt=""
                  className="sr-only"
                  onLoad={() => setUrlBroken(false)}
                  onError={() => setUrlBroken(true)}
                />
              )}
            </div>

            <div className="segmented-control" role="tablist" aria-label="Source de la photo de profil">
              <button type="button" role="tab" aria-selected={avatarTab === 'upload'} className={avatarTab === 'upload' ? 'active' : ''} onClick={() => setAvatarTab('upload')}>
                <Icon name="upload" size={14} /> Importer
              </button>
              <button type="button" role="tab" aria-selected={avatarTab === 'url'} className={avatarTab === 'url' ? 'active' : ''} onClick={() => setAvatarTab('url')}>
                Lien URL
              </button>
            </div>

            {avatarTab === 'upload' ? (
              <div className="avatar-upload-row">
                <button
                  type="button"
                  className="button button-secondary button-small"
                  disabled={busy}
                  onClick={() => fileInput.current?.click()}
                >
                  <Icon name="camera" size={15} />
                  {selectedFile ? 'Changer le fichier' : 'Choisir une photo'}
                </button>
                {hasAvatar && (
                  <button type="button" className="text-link danger-link" disabled={busy} onClick={handleRemoveAvatar}>
                    Retirer
                  </button>
                )}
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={handleFileChange}
                />
              </div>
            ) : (
              <div className="avatar-url-wrap">
                <label className={`field ${errors.avatarUrl ? 'field-invalid' : ''}`}>
                  <span className="sr-only">Adresse URL de l’avatar</span>
                  <input
                    type="url"
                    value={selectedFile ? '' : avatarUrl}
                    onChange={e => handleUrlChange(e.target.value)}
                    placeholder="https://exemple.fr/mon-avatar.jpg"
                    maxLength={500}
                    disabled={busy}
                    aria-invalid={Boolean(errors.avatarUrl)}
                  />
                  {errors.avatarUrl ? (
                    <span className="field-error" role="alert">{errors.avatarUrl}</span>
                  ) : urlBroken && avatarUrl.trim() ? (
                    <span className="field-error" role="alert">Cette adresse ne charge pas d’image valide.</span>
                  ) : null}
                </label>
                {hasAvatar && (
                  <button type="button" className="text-link danger-link" disabled={busy} onClick={handleRemoveAvatar}>
                    Retirer la photo
                  </button>
                )}
              </div>
            )}

            {selectedFile && (
              <span className="file-chip">
                <Icon name="check" size={13} />
                {selectedFile.name}
              </span>
            )}
            {errors.avatar && <p className="field-error" role="alert">{errors.avatar}</p>}
          </div>

          <label className={`field ${errors.bio ? 'field-invalid' : ''}`}>
            <span className="field-label-row">
              <span>Biographie</span>
              <span className={`char-counter ${bio.length > 450 ? 'near-limit' : ''}`}>{bio.length} / 500</span>
            </span>
            <textarea
              value={bio}
              onChange={e => {
                setBio(e.target.value)
                const err = validateBio(e.target.value)
                setErrors(prev => {
                  const next = { ...prev }
                  if (err) next.bio = err
                  else delete next.bio
                  return next
                })
              }}
              rows={3}
              maxLength={520}
              disabled={busy}
              placeholder="Parlez de vos sorties nature, de vos espèces préférées…"
              aria-invalid={Boolean(errors.bio)}
            />
            {errors.bio && <span className="field-error" role="alert">{errors.bio}</span>}
          </label>

          {user && (
            <div className="account-readonly-box">
              <div>
                <span className="readonly-label">Identifiant</span>
                <strong>@{user.username}</strong>
              </div>
              <div>
                <span className="readonly-label">E-mail</span>
                <strong>{user.email}</strong>
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>
            Annuler
          </button>
          <button type="submit" className="button" disabled={busy}>
            {busy ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
