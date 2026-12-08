import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createComment, deleteComment, getComments, updateComment } from '../../api/comments'
import { features } from '../../config/features'
import { useAuth } from '../../hooks/useAuth'
import { useToast } from '../../context/toast'
import { formatDate, relativeTime } from '../../utils/format'
import { validateComment } from '../../utils/validation'
import Avatar from '../common/Avatar'
import { ErrorState } from '../common/Feedback'
import ConfirmDialog from '../common/ConfirmDialog'
import CommentForm from './CommentForm'

export default function CommentList({ observationId }: { observationId: number }) {
  const { user } = useAuth()
  const toast = useToast()
  const location = useLocation()
  const cache = useQueryClient()

  const [content, setContent] = useState('')
  const [contentError, setContentError] = useState('')
  const [editing, setEditing] = useState<number | null>(null)
  const [edited, setEdited] = useState('')
  const [editError, setEditError] = useState('')
  const [deleting, setDeleting] = useState<number | null>(null)

  const query = useQuery({
    queryKey: ['comments', observationId],
    queryFn: () => getComments(observationId),
    enabled: features.comments,
  })

  const action = useMutation({
    mutationFn: async ({ kind, id, text }: { kind: 'create' | 'update' | 'delete'; id?: number; text?: string }) => {
      if (kind === 'delete') await deleteComment(id!)
      else if (kind === 'update') await updateComment(id!, text!)
      else await createComment(observationId, text!)
    },
    onSuccess: async (_, input) => {
      if (input.kind === 'create') {
        setContent('')
        setContentError('')
        toast.show('Commentaire publié !', 'success')
      } else if (input.kind === 'update') {
        setEditError('')
        toast.show('Commentaire modifié.', 'success')
      } else {
        toast.show('Commentaire supprimé.', 'info')
      }
      setEditing(null)
      setDeleting(null)
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['comments', observationId] }),
        cache.invalidateQueries({ queryKey: ['observation', String(observationId)] }),
        cache.invalidateQueries({ queryKey: ['observations'] }),
      ])
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const err = validateComment(content)
    if (err) {
      setContentError(err)
      return
    }
    setContentError('')
    action.mutate({ kind: 'create', text: content.trim() })
  }

  function submitEdit(event: FormEvent<HTMLFormElement>, id: number) {
    event.preventDefault()
    const err = validateComment(edited)
    if (err) {
      setEditError(err)
      return
    }
    setEditError('')
    action.mutate({ kind: 'update', id, text: edited.trim() })
  }

  return (
    <section className="panel detail-section">
      <h2>Discussion{query.data ? ` · ${query.data.length}` : ''}</h2>

      {!features.comments ? (
        <p className="soft-note" style={{ marginTop: 14 }}>Les commentaires ne sont pas activés.</p>
      ) : (
        <>
          {query.isLoading && <p role="status" className="section-subtitle">Chargement de la discussion…</p>}
          {query.isError && <ErrorState error={query.error} retry={() => query.refetch()} />}
          {action.isError && !deleting && <ErrorState error={action.error} />}
          {query.data?.length === 0 && (
            <p className="section-subtitle">Aucun commentaire pour le moment. Ouvrez la discussion !</p>
          )}

          <div className="comments-stack">
            {query.data?.map(comment => (
              <article className="comment" key={comment.id}>
                <div className="comment-header">
                  <Link to={`/users/${comment.author.id}`} className="comment-author-link">
                    <Avatar name={comment.author.username} url={comment.author.avatarUrl} size="sm" />
                    <strong>{comment.author.username}</strong>
                  </Link>
                  <time dateTime={comment.createdAt} title={formatDate(comment.createdAt)}>
                    {relativeTime(comment.createdAt) || formatDate(comment.createdAt, { day: 'numeric', month: 'short' })}
                    {comment.edited ? ' · modifié' : ''}
                  </time>
                </div>

                {editing === comment.id ? (
                  <form className="form-stack" onSubmit={e => submitEdit(e, comment.id)} noValidate>
                    <label className={`field ${editError ? 'field-invalid' : ''}`}>
                      <span className="field-label-row">
                        <span className="sr-only">Modifier votre commentaire</span>
                        <span className="char-counter">{edited.length} / 1 000</span>
                      </span>
                      <textarea
                        value={edited}
                        onChange={e => { setEdited(e.target.value); setEditError('') }}
                        rows={3}
                        maxLength={1050}
                      />
                      {editError && <span className="field-error" role="alert">{editError}</span>}
                    </label>
                    <div className="page-actions">
                      <button type="submit" className="button button-small" disabled={action.isPending || !edited.trim()}>Enregistrer</button>
                      <button type="button" className="button button-quiet button-small" onClick={() => { setEditing(null); setEditError('') }}>Annuler</button>
                    </div>
                  </form>
                ) : (
                  <p className="comment-body">{comment.content}</p>
                )}

                {(user?.id === comment.author.id || user?.role === 'ADMIN') && editing !== comment.id && (
                  <div className="comment-actions">
                    {user?.id === comment.author.id && (
                      <button type="button" onClick={() => { setEditing(comment.id); setEdited(comment.content); setEditError('') }}>
                        Modifier
                      </button>
                    )}
                    <button type="button" disabled={action.isPending} onClick={() => setDeleting(comment.id)}>
                      Supprimer
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>

          {user ? (
            <CommentForm
              content={content}
              error={contentError}
              onChange={v => { setContent(v); if (contentError) setContentError('') }}
              onSubmit={submit}
              pending={action.isPending}
            />
          ) : (
            <p className="soft-note" style={{ marginTop: 16 }}>
              <Link className="text-link" to="/login" state={{ from: location.pathname }}>Connectez-vous</Link> pour participer à la discussion.
            </p>
          )}

          {deleting && (
            <ConfirmDialog
              title="Supprimer ce commentaire ?"
              pending={action.isPending}
              onClose={() => { setDeleting(null); action.reset() }}
              onConfirm={() => action.mutate({ kind: 'delete', id: deleting })}
            >
              <p>Cette action est définitive.</p>
              {action.isError && <ErrorState error={action.error} />}
            </ConfirmDialog>
          )}
        </>
      )}
    </section>
  )
}
