import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { deleteObservation, getObservation } from '../api/observations'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../context/toast'
import { features } from '../config/features'
import { formatDate, relativeTime } from '../utils/format'
import { isHttpUrl, mapLinkForCoords } from '../utils/maps'
import SocialRail from '../components/layout/SocialRail'
import Icon from '../components/common/Icon'
import Avatar from '../components/common/Avatar'
import { EmptyState, ErrorState, Loading } from '../components/common/Feedback'
import ConfirmDialog from '../components/common/ConfirmDialog'
import PhotoGallery from '../components/observations/PhotoGallery'
import StatusBadge from '../components/observations/StatusBadge'
import ObservationEditor from '../components/observations/ObservationEditor'
import ProposalList from '../components/identification/ProposalList'
import CommentList from '../components/comments/CommentList'

export default function ObservationDetailPage() {
  const { id = '' } = useParams()
  const { user } = useAuth()
  const toast = useToast()
  const location = useLocation()
  const navigate = useNavigate()
  const cache = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const valid = /^\d+$/.test(id)

  const query = useQuery({
    queryKey: ['observation', id],
    queryFn: () => getObservation(id),
    enabled: valid,
  })

  const deletion = useMutation({
    mutationFn: () => deleteObservation(Number(id)),
    onSuccess: async () => {
      await Promise.all(
        ['observations', 'profile', 'profile-observations', 'profile-identified', 'conversations', 'notifications', 'notification-count', 'moderation-observations'].map(
          key => cache.invalidateQueries({ queryKey: [key] }),
        ),
      )
      toast.show('Observation supprimée.', 'info')
      navigate('/me/observations', { replace: true })
    },
  })

  async function share() {
    const url = window.location.href
    try {
      await navigator.clipboard.writeText(url)
      toast.show('Lien copié dans le presse-papiers !', 'info')
    } catch {
      toast.show(url, 'info')
    }
  }

  if (!valid) {
    return (
      <div className="social-shell">
        <SocialRail />
        <div className="social-main-wide">
          <EmptyState title="Observation introuvable" action={<Link className="button" to="/">Retour au fil</Link>}>
            Ce lien ne correspond pas à une observation.
          </EmptyState>
        </div>
      </div>
    )
  }

  if (query.isPending) {
    return (
      <div className="social-shell">
        <SocialRail />
        <div className="social-main-wide"><Loading /></div>
      </div>
    )
  }

  if (query.isError) {
    return (
      <div className="social-shell">
        <SocialRail />
        <div className="social-main-wide">
          <Link className="back-link" to="/"><Icon name="back" size={15} />Retour au fil</Link>
          <ErrorState error={query.error} retry={() => query.refetch()} />
        </div>
      </div>
    )
  }

  const o = query.data
  const owner = user?.id === o.author.id

  return (
    <div className="social-shell">
      <SocialRail />

      <article className="social-main-wide detail-page">
        <div className="detail-topbar">
          <Link className="back-link" to="/"><Icon name="back" size={15} />Retour au fil</Link>
          <div className="detail-topbar-actions">
            <button type="button" className="button button-quiet button-small" onClick={share}>
              <Icon name="share" size={15} />Partager
            </button>
            {(owner || user?.role === 'ADMIN') && (features.management || features.deletion) && (
              <>
                {features.management && owner && (
                  <button type="button" className="button button-secondary button-small" onClick={() => setEditing(true)}>
                    <Icon name="edit" size={14} />Modifier
                  </button>
                )}
                {features.deletion && (
                  <button type="button" className="button button-danger-soft button-small" onClick={() => setDeleting(true)}>
                    <Icon name="trash" size={14} />Supprimer
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {location.state?.published && !dismissed && (
          <div role="status" className="feedback feedback-success success-banner">
            <Icon name="check" />
            <div>
              <strong>Votre observation est en ligne !</strong>
              <p>La communauté peut maintenant proposer une espèce et voter.</p>
            </div>
            <button type="button" className="icon-button" style={{ marginLeft: 'auto' }} aria-label="Masquer" onClick={() => setDismissed(true)}>
              <Icon name="close" size={16} />
            </button>
          </div>
        )}

        <div className="detail-card">
          <header className="post-header detail-post-header">
            <Link className="post-author" to={`/users/${o.author.id}`}>
              <Avatar name={o.author.username} url={o.author.avatarUrl} size="md" />
              <div className="post-author-meta">
                <span className="post-author-name">{o.author.username}</span>
                <span className="post-submeta">
                  <span>@{o.author.username}</span>
                  <span>·</span>
                  <time dateTime={o.createdAt} title={formatDate(o.createdAt)}>
                    {relativeTime(o.createdAt) || formatDate(o.createdAt, { day: 'numeric', month: 'short' })}
                  </time>
                </span>
              </div>
            </Link>
            <div className="post-badges">
              <span className="pill">{o.category.name}</span>
              <StatusBadge status={o.status} />
            </div>
          </header>

          <div className="detail-layout">
            <PhotoGallery key={o.id} observation={o} />

            <div className="detail-info">
              <h1>{o.title || o.identifiedSpecies?.commonName || 'Observation naturaliste'}</h1>

              {o.status === 'IDENTIFIED' && o.identifiedSpecies && (
                <section className="consensus-banner" aria-label="Espèce retenue">
                  <Icon name="checkCircle" size={20} />
                  <div>
                    <span className="eyebrow">Consensus communautaire</span>
                    <h2>{o.identifiedSpecies.commonName}</h2>
                    <p className="species-latin">{o.identifiedSpecies.scientificName}</p>
                  </div>
                </section>
              )}

              {o.description && <p className="observation-description">{o.description}</p>}

              <div className="meta-chips">
                <span className="meta-chip"><Icon name="calendar" size={14} />Observée le {formatDate(o.observedAt)}</span>
                {o.locationName && (
                  isHttpUrl(o.locationName) ? (
                    <a className="meta-chip meta-chip-link" href={o.locationName} target="_blank" rel="noreferrer">
                      <Icon name="pin" size={14} />Ouvrir sur la carte ↗
                    </a>
                  ) : (
                    <span className="meta-chip"><Icon name="pin" size={14} />{o.locationName}</span>
                  )
                )}
                {o.latitude != null && o.longitude != null && (
                  <a
                    className="meta-chip meta-chip-link"
                    href={mapLinkForCoords(o.latitude, o.longitude)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Icon name="locate" size={14} />
                    {o.latitude.toFixed(4)}, {o.longitude.toFixed(4)} · Carte ↗
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="detail-columns">
          <div id="proposals">
            <ProposalList key={`proposals-${o.id}`} observation={o} />
          </div>
          <div id="comments">
            <CommentList key={`comments-${o.id}`} observationId={o.id} />
          </div>
        </div>

        {editing && <ObservationEditor observation={o} onClose={() => setEditing(false)} />}
        {deleting && (
          <ConfirmDialog
            title="Supprimer cette observation ?"
            pending={deletion.isPending}
            onClose={() => { setDeleting(false); deletion.reset() }}
            onConfirm={() => deletion.mutate()}
          >
            <p>Les photos, propositions et commentaires associés seront définitivement supprimés.</p>
            {deletion.isError && <ErrorState error={deletion.error} />}
          </ConfirmDialog>
        )}
      </article>
    </div>
  )
}
