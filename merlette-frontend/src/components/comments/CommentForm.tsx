import type { FormEvent, KeyboardEvent } from 'react'

export default function CommentForm({
  content,
  error,
  onChange,
  onSubmit,
  pending,
}: {
  content: string
  error?: string
  onChange: (value: string) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  pending: boolean
}) {
  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && content.trim() && !pending) {
      e.currentTarget.form?.requestSubmit()
    }
  }

  return (
    <form className="comment-form" onSubmit={onSubmit} noValidate>
      <label className={`field ${error ? 'field-invalid' : ''}`}>
        <span className="field-label-row">
          <span>Ajouter un commentaire</span>
          <span className={`char-counter ${content.length > 900 ? 'near-limit' : ''}`}>{content.length} / 1 000</span>
        </span>
        <textarea
          value={content}
          onChange={e => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          maxLength={1050}
          placeholder="Partagez un indice, une question ou un détail observé… (Ctrl+Entrée pour envoyer)"
          rows={3}
          aria-invalid={Boolean(error)}
        />
        {error && <span className="field-error" role="alert">{error}</span>}
      </label>
      <div className="comment-form-footer">
        <span className="field-help">Soyez bienveillant et constructif.</span>
        <button type="submit" className="button button-small" disabled={pending || !content.trim()}>
          {pending ? 'Envoi…' : 'Publier'}
        </button>
      </div>
    </form>
  )
}
