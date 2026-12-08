import { Link, NavLink } from 'react-router'
import { useAuth } from '../../hooks/useAuth'
import { useNotifications } from '../../hooks/useNotifications'
import Avatar from '../common/Avatar'
import Icon from '../common/Icon'

export default function SocialRail() {
  const { user } = useAuth()
  const unread = useNotifications().data?.count || 0

  return (
    <aside className="social-rail" aria-label="Navigation communautaire">
      <nav className="rail-nav">
        <NavLink to="/" end className="rail-link">
          <Icon name="home" size={20} />
          <span>Fil d’actualité</span>
        </NavLink>
        <NavLink to="/especes" className="rail-link">
          <Icon name="compass" size={20} />
          <span>Espèces</span>
        </NavLink>
        {user && (
          <>
            <NavLink to="/me/observations" className="rail-link">
              <Icon name="camera" size={20} />
              <span>Mes observations</span>
            </NavLink>
            <NavLink to="/me/conversations" className="rail-link">
              <Icon name="chat" size={20} />
              <span>Discussions</span>
            </NavLink>
            <NavLink to="/notifications" className="rail-link">
              <Icon name="bell" size={20} />
              <span>Notifications</span>
              {unread > 0 && <span className="rail-badge">{unread > 99 ? '99+' : unread}</span>}
            </NavLink>
            <NavLink to={`/users/${user.id}`} className="rail-link">
              <Icon name="user" size={20} />
              <span>Mon profil</span>
            </NavLink>
            {user.role === 'ADMIN' && (
              <NavLink to="/admin" className="rail-link">
                <Icon name="settings" size={20} />
                <span>Administration</span>
              </NavLink>
            )}
          </>
        )}
        <NavLink to="/comment-ca-marche" className="rail-link">
          <Icon name="info" size={20} />
          <span>Comment ça marche</span>
        </NavLink>
      </nav>

      <Link className="button button-full rail-publish" to="/observations/new">
        <Icon name="plus" size={17} />
        Partager une observation
      </Link>

      {user ? (
        <Link to={`/users/${user.id}`} className="rail-user-card">
          <Avatar name={user.username} url={user.avatarUrl} size="md" />
          <div className="rail-user-meta">
            <strong>{user.username}</strong>
            <span>@{user.username}</span>
          </div>
        </Link>
      ) : (
        <div className="rail-guest-card">
          <strong>Rejoignez Merlette</strong>
          <p>Partagez vos photos, proposez des espèces et votez avec la communauté.</p>
          <div className="rail-guest-actions">
            <Link to="/register" className="button button-small button-full">Créer un compte</Link>
            <Link to="/login" className="button button-secondary button-small button-full">Se connecter</Link>
          </div>
        </div>
      )}
    </aside>
  )
}
