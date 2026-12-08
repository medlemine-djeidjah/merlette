import { useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { useAuth } from '../../hooks/useAuth'
import BrandLogo from '../common/BrandLogo'
import Icon from '../common/Icon'
import Avatar from '../common/Avatar'
import NotificationBell from '../notifications/NotificationBell'

export default function Navbar() {
  const { user, logout } = useAuth()
  const [menuAt, setMenuAt] = useState<string | null>(null)
  const location = useLocation()
  const mobileOpen = menuAt === location.key
  function closeMenu() { setMenuAt(null) }

  return (
    <header className="site-header">
      <div className="header-inner">
        <Link to="/" className="brand" aria-label="Merlette, accueil">
          <span className="brand-mark"><BrandLogo size={34} /></span>
          <span className="brand-wordmark">
            <span className="brand-name">merlette</span>
            <span className="brand-tagline">Le vivant se reconnaît ensemble</span>
          </span>
        </Link>

        <nav className="top-nav" aria-label="Navigation principale">
          <NavLink to="/" end><Icon name="home" size={16} />Fil</NavLink>
          <NavLink to="/especes"><Icon name="compass" size={16} />Espèces</NavLink>
          <NavLink to="/comment-ca-marche"><Icon name="info" size={16} />Guide</NavLink>
        </nav>

        <div className="header-actions">
          <Link to="/observations/new" className="button button-small header-cta">
            <Icon name="plus" size={16} />
            <span>Publier</span>
          </Link>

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
              <Link to="/register" className="button button-secondary button-small">S’inscrire</Link>
            </div>
          )}

          <button
            type="button"
            className="icon-button mobile-menu-button"
            aria-label={mobileOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
            aria-expanded={mobileOpen}
            aria-controls="mobile-menu"
            onClick={() => setMenuAt(mobileOpen ? null : location.key)}
          >
            <Icon name={mobileOpen ? 'close' : 'menu'} />
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav id="mobile-menu" className="mobile-menu" aria-label="Navigation mobile">
          <Link onClick={closeMenu} to="/"><Icon name="home" size={18} />Fil d’actualité</Link>
          <Link onClick={closeMenu} to="/especes"><Icon name="compass" size={18} />Rechercher une espèce</Link>
          <Link onClick={closeMenu} to="/comment-ca-marche"><Icon name="info" size={18} />Comment ça marche</Link>
          {user ? (
            <>
              <Link onClick={closeMenu} to={`/users/${user.id}`}><Icon name="user" size={18} />Mon profil</Link>
              <Link onClick={closeMenu} to="/me/observations"><Icon name="camera" size={18} />Mes observations</Link>
              <Link onClick={closeMenu} to="/me/conversations"><Icon name="chat" size={18} />Mes discussions</Link>
              <Link onClick={closeMenu} to="/notifications"><Icon name="bell" size={18} />Notifications</Link>
              {user.role === 'ADMIN' && <Link onClick={closeMenu} to="/admin"><Icon name="settings" size={18} />Administration</Link>}
            </>
          ) : (
            <div className="mobile-auth-row">
              <Link onClick={closeMenu} className="button button-secondary" to="/login">Connexion</Link>
              <Link onClick={closeMenu} className="button" to="/register">Créer un compte</Link>
            </div>
          )}
        </nav>
      )}
    </header>
  )
}
