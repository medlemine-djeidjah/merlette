import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { updateProfile, uploadAvatar } from '../../api/users'
import { TOKEN_KEY, errorMessage, extractFieldErrors } from '../../api/client'
import { useAuth } from '../../hooks/useAuth'
import { useToast } from '../../context/toast'
import { validateBio, validateImageFile } from '../../utils/validation'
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

export default function ProfileEditModal({ profileId, initialBio, initialAvatarUrl, onClose }: Props) {
  const { user, accept } = useAuth()
  const toast = useToast()
  const cache = useQueryClient()
  const dialog = useRef<HTMLDialogElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const [bio, setBio] = useState(initialBio)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [previewObjectUrl, setPreviewObjectUrl] = useState<string | null>(null)
  const [removeRequested, setRemoveRequested] = useState(false)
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
      if (selectedFile) {
        const uploaded = await uploadAvatar(selectedFile)
        if (bio.trim() !== initialBio.trim()) {
          return updateProfile({ bio: bio.trim() })
        }
        return uploaded
      }
      return updateProfile({
        bio: bio.trim(),
        ...(removeRequested ? { avatarUrl: '' } : {}),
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
      toast.show('Profil mis à jour', 'success')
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
    setPreviewObjectUrl(URL.createObjectURL(file))
    setSelectedFile(file)
    setRemoveRequested(false)
    setErrors(prev => {
      const next = { ...prev }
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
    setRemoveRequested(true)
    setErrors(prev => {
      const next = { ...prev }
      delete next.avatar
      return next
    })
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setGeneralError('')
    const bioErr = validateBio(bio)
    if (bioErr) {
      setErrors({ bio: bioErr })
      return
    }
    setErrors({})
    saveMutation.mutate()
  }

  const busy = saveMutation.isPending
  const activePreviewUrl = removeRequested ? null : previewObjectUrl || initialAvatarUrl || null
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
        <h2 id="profile-edit-title">Modifier le profil</h2>
        <button type="button" className="icon-button" disabled={busy} onClick={onClose} aria-label="Fermer">
          <Icon name="close" />
        </button>
      </div>

      <form className="modal-form" onSubmit={handleSubmit} noValidate>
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
            </div>

            <div className="avatar-upload-row">
              <button
                type="button"
                className="button button-secondary button-small"
                disabled={busy}
                onClick={() => fileInput.current?.click()}
              >
                <Icon name="camera" size={15} />
                {hasAvatar ? 'Changer la photo' : 'Ajouter une photo'}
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
              placeholder="Quelques mots sur vous…"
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
