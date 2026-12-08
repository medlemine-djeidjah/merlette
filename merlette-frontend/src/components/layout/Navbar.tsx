import { Link, useLocation } from 'react-router'
import { useAuth } from '../../hooks/useAuth'
import BrandLogo from '../common/BrandLogo'
import Icon from '../common/Icon'
import Avatar from '../common/Avatar'
import NotificationBell from '../notifications/NotificationBell'

export default function Navbar() {
  const { user, logout } = useAuth()
  const location = useLocation()

  return (
    <header className="site-header">
      <div className="header-inner">
        <Link to="/" className="brand" aria-label="Merlette, accueil">
          <span className="brand-mark"><BrandLogo size={32} /></span>
          <span className="brand-name">merlette</span>
        </Link>

        <div className="header-actions">
          {user ? (
            <>
              <NotificationBell />
              <details className="profile-menu" key={location.key}>
                <summary aria-label="Menu de mon compte">
                  <Avatar name={user.username} url={user.avatarUrl} size="sm" />
                  <span className="username">{user.username}</span>
                </summary>
                <div className="profile-dropdown">
                  <div className="dropdown-header">
                    <strong>{user.username}</strong>
                    <span>@{user.username}</span>
                  </div>
                  <Link to={`/users/${user.id}`}><Icon name="user" size={17} />Mon profil</Link>
                  <Link to="/me/observations"><Icon name="camera" size={17} />Mes observations</Link>
                  <Link to="/me/conversations"><Icon name="chat" size={17} />Mes discussions</Link>
                  <Link to="/notifications"><Icon name="bell" size={17} />Notifications</Link>
                  {user.role === 'ADMIN' && <Link to="/admin"><Icon name="settings" size={17} />Administration</Link>}
                  <hr className="dropdown-sep" />
                  <button type="button" onClick={logout}><Icon name="logout" size={17} />Se déconnecter</button>
                </div>
              </details>
            </>
          ) : (
            <div className="guest-nav-actions">
              <Link to="/login" className="button button-quiet button-small">Connexion</Link>
              <Link to="/register" className="button button-small">S’inscrire</Link>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
