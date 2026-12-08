import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { getProfile } from '../api/users'
import { getObservations } from '../api/observations'
import { features } from '../config/features'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../context/toast'
import { formatDate } from '../utils/format'
import SocialRail from '../components/layout/SocialRail'
import Avatar from '../components/common/Avatar'
import Icon from '../components/common/Icon'
import ObservationCard from '../components/observations/ObservationCard'
import Pagination from '../components/common/Pagination'
import ProfileEditModal from '../components/profile/ProfileEditModal'
import { EmptyState, ErrorState, Loading } from '../components/common/Feedback'

export default function ProfilePage() {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const { user } = useAuth()
  const toast = useToast()
  const [editing, setEditing] = useState(false)

  const valid = /^\d+$/.test(id) && Number.isSafeInteger(Number(id)) && Number(id) > 0
  const own = user?.id === Number(id)
  const status = ['NEEDS_ID', 'IDENTIFIED'].includes(params.get('status') || '') ? params.get('status')! : ''
  const rawPage = Number(params.get('page') || 1)
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1

  const profile = useQuery({
    queryKey: ['profile', id],
    queryFn: () => getProfile(Number(id)),
    enabled: valid && features.profiles,
  })

  const observations = useQuery({
    queryKey: ['profile-observations', id, status, page],
    queryFn: () =>
      getObservations({
        userId: Number(id),
        page,
        limit: 10,
        ...(status && { status }),
      }),
    enabled: valid,
  })

  async function shareProfile() {
    const url = window.location.href
    try {
      await navigator.clipboard.writeText(url)
      toast.show('Lien du profil copié !', 'info')
    } catch {
      toast.show(url, 'info')
    }
  }

  function changeStatus(nextStatus: string) {
    setParams(prev => {
      const next = new URLSearchParams(prev)
      if (nextStatus) next.set('status', nextStatus)
      else next.delete('status')
      next.delete('page')
      return next
    })
  }

  function changePage(nextPage: number) {
    setParams(prev => {
      const next = new URLSearchParams(prev)
      next.set('page', String(nextPage))
      return next
    })
  }

  if (!valid) {
    return (
      <div className="social-shell">
        <SocialRail />
        <div className="social-main-wide">
          <EmptyState title="Profil introuvable" action={<Link className="button" to="/">Retour au fil</Link>}>
            Vérifiez l’adresse du profil ou retournez aux observations.
          </EmptyState>
        </div>
      </div>
    )
  }

  if (profile.isLoading) {
    return (
      <div className="social-shell">
        <SocialRail />
        <div className="social-main-wide"><Loading /></div>
      </div>
    )
  }

  if (profile.isError) {
    return (
      <div className="social-shell">
        <SocialRail />
        <div className="social-main-wide">
          <ErrorState error={profile.error} retry={() => profile.refetch()} />
        </div>
      </div>
    )
  }

  const data = profile.data
  const username = data?.username || (own ? user?.username : observations.data?.data[0]?.author.username) || 'Membre Merlette'
  const bio = data?.bio ?? (own ? user?.bio : null)
  const avatarUrl = data?.avatarUrl ?? (own ? user?.avatarUrl : null)
  const joined = data?.createdAt || (own ? user?.createdAt : undefined)

  return (
    <div className="social-shell">
      <SocialRail />

      <div className="social-main-wide profile-page">
        <section className="profile-card">
          <div className="profile-cover" aria-hidden="true" />

          <div className="profile-card-body">
            <div className="profile-top-row">
              <div className="profile-avatar-wrap">
                <Avatar name={username} url={avatarUrl} size="xl" />
              </div>
              <div className="profile-top-actions">
                <button type="button" className="button button-quiet button-small" onClick={shareProfile}>
                  <Icon name="share" size={15} />
                  Partager
                </button>
                {own && features.profiles && (
                  <button type="button" className="button button-secondary button-small" onClick={() => setEditing(true)}>
                    <Icon name="edit" size={15} />
                    Modifier le profil
                  </button>
                )}
              </div>
            </div>

            <div className="profile-identity">
              <div className="profile-name-line">
                <h1>{username}</h1>
                {own && user?.role === 'ADMIN' && <span className="pill pill-green">Admin</span>}
              </div>
              <p className="profile-handle">
                @{username}
                {joined && ` · Membre depuis ${formatDate(joined, { month: 'long', year: 'numeric' })}`}
              </p>
              <p className="profile-bio">
                {bio || (own ? 'Ajoutez quelques mots sur vous pour vous présenter à la communauté.' : 'Naturaliste sur Merlette.')}
              </p>
            </div>

            <div className="profile-stats">
              <button type="button" className="profile-stat" onClick={() => changeStatus('')}>
                <strong>{data?.stats.observations ?? observations.data?.pagination.total ?? 0}</strong>
                <span>Observations</span>
              </button>
              <button type="button" className="profile-stat" onClick={() => changeStatus('IDENTIFIED')}>
                <strong>{data?.stats.identifiedObservations ?? 0}</strong>
                <span>Identifiées</span>
              </button>
              <div className="profile-stat">
                <strong>{data?.stats.proposals ?? 0}</strong>
                <span>Propositions</span>
              </div>
            </div>
          </div>
        </section>

        <section className="profile-feed-section">
          <div className="profile-feed-bar">
            <div className="segmented-control" role="group" aria-label="Filtrer les observations du profil">
              {[
                ['', 'Toutes'],
                ['IDENTIFIED', 'Identifiées'],
                ['NEEDS_ID', 'À identifier'],
              ].map(([value, label]) => (
                <button
                  type="button"
                  key={value || 'all'}
                  className={status === value ? 'active' : ''}
                  aria-pressed={status === value}
                  onClick={() => changeStatus(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            {own && (
              <Link className="button button-small" to="/observations/new">
                <Icon name="plus" size={15} />
                Nouvelle observation
              </Link>
            )}
          </div>

          {observations.isPending && <Loading cards />}
          {observations.isError && <ErrorState error={observations.error} retry={() => observations.refetch()} />}

          {observations.data && (
            observations.data.data.length ? (
              <>
                <div className="post-stream">
                  {observations.data.data.map(o => (
                    <ObservationCard key={o.id} observation={o} />
                  ))}
                </div>
                <Pagination pagination={observations.data.pagination} onChange={changePage} />
              </>
            ) : (
              <EmptyState
                title={status ? 'Aucune observation dans cet onglet' : 'Aucune observation publiée'}
                action={own && !status && (
                  <Link className="button" to="/observations/new">
                    <Icon name="plus" size={16} />
                    Partager ma première observation
                  </Link>
                )}
              >
                {status
                  ? 'Essayez d’afficher toutes les observations de ce profil.'
                  : own
                    ? 'Vos photos et identifications apparaîtront ici.'
                    : 'Ce membre n’a pas encore publié d’observation.'}
              </EmptyState>
            )
          )}
        </section>

        {editing && own && (
          <ProfileEditModal
            profileId={id}
            initialBio={bio || ''}
            initialAvatarUrl={avatarUrl || ''}
            onClose={() => setEditing(false)}
          />
        )}
      </div>
    </div>
  )
}
