import { Link } from 'react-router'
import type { Observation } from '../../types'
import { formatDate, relativeTime } from '../../utils/format'
import { isHttpUrl } from '../../utils/maps'
import { useToast } from '../../context/toast'
import Avatar from '../common/Avatar'
import Icon from '../common/Icon'
import Photo from '../common/Photo'
import StatusBadge from './StatusBadge'

export default function ObservationCard({
  observation: o,
  compact = false,
}: {
  observation: Observation
  compact?: boolean
}) {
  const toast = useToast()

  async function sharePost() {
    const url = `${window.location.origin}/observations/${o.id}`
    try {
      await navigator.clipboard.writeText(url)
      toast.show('Lien de l’observation copié !', 'info')
    } catch {
      toast.show(url, 'info')
    }
  }

  const displayTitle = o.title || o.identifiedSpecies?.commonName || 'Observation naturaliste'

  return (
    <article className={`post-card ${compact ? 'post-card-compact' : ''}`}>
      <header className="post-header">
        <Link to={`/users/${o.author.id}`} className="post-author">
          <Avatar name={o.author.username} url={o.author.avatarUrl} size="md" />
          <div className="post-author-meta">
            <span className="post-author-name">{o.author.username}</span>
            <span className="post-submeta">
              <span>@{o.author.username}</span>
              <span>·</span>
              <time dateTime={o.createdAt} title={formatDate(o.createdAt)}>
                {relativeTime(o.createdAt) || formatDate(o.observedAt, { day: 'numeric', month: 'short' })}
              </time>
              {o.locationName && (
                <>
                  <span>·</span>
                  <span className="post-location">
                    <Icon name="pin" size={12} />
                    {isHttpUrl(o.locationName) ? 'Position sur carte' : o.locationName}
                  </span>
                </>
              )}
            </span>
          </div>
        </Link>
        <div className="post-badges">
          <span className="pill pill-subtle">{o.category.name}</span>
          <StatusBadge status={o.status} />
        </div>
      </header>

      <div className="post-copy">
        <Link to={`/observations/${o.id}`} className="post-title-link">
          <h3>{displayTitle}</h3>
        </Link>
        {o.description && <p className="post-caption">{o.description}</p>}
      </div>

      <Link to={`/observations/${o.id}`} className="post-media" aria-label={`Voir ${displayTitle}`}>
        <Photo path={o.coverUrl} alt={displayTitle} />
        {o.status === 'IDENTIFIED' && o.identifiedSpecies && (
          <div className="post-species-chip">
            <Icon name="checkCircle" size={15} />
            <span>
              <strong>{o.identifiedSpecies.commonName}</strong>
              <em>{o.identifiedSpecies.scientificName}</em>
            </span>
          </div>
        )}
      </Link>

      <footer className="post-actions">
        <Link to={`/observations/${o.id}#proposals`} className="post-action-btn" title="Propositions d’espèces">
          <Icon name="leaf" size={17} />
          <span>{o.proposalCount ?? 0}</span>
          <span className="post-action-label">
            {o.status === 'IDENTIFIED' ? 'Propositions' : 'Identifier'}
          </span>
        </Link>

        <Link to={`/observations/${o.id}#comments`} className="post-action-btn" title="Commentaires">
          <Icon name="chat" size={17} />
          <span>{o.commentCount ?? 0}</span>
          <span className="post-action-label">Commenter</span>
        </Link>

        <button type="button" className="post-action-btn" onClick={sharePost} title="Partager le lien">
          <Icon name="share" size={16} />
          <span className="post-action-label">Partager</span>
        </button>

        <span className="post-observed-date" title={`Observée le ${formatDate(o.observedAt)}`}>
          <Icon name="calendar" size={13} />
          {formatDate(o.observedAt, { day: 'numeric', month: 'short' })}
        </span>
      </footer>
    </article>
  )
}
