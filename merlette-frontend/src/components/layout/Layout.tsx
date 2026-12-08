import { useEffect, useRef } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useAuth } from '../../hooks/useAuth'
import { useNotifications } from '../../hooks/useNotifications'
import Navbar from './Navbar'
import BrandLogo from '../common/BrandLogo'
import Icon from '../common/Icon'

export default function Layout() {
  const { pathname } = useLocation()
  const { user } = useAuth()
  const unread = useNotifications().data?.count || 0
  const main = useRef<HTMLElement>(null)
  const previous = useRef(pathname)

  useEffect(() => {
    if (previous.current !== pathname) {
      window.scrollTo({ top: 0, behavior: 'instant' })
      main.current?.focus({ preventScroll: true })
      previous.current = pathname
    }
  }, [pathname])

  return (
    <>
      <a className="skip-link" href="#main-content">Aller au contenu</a>
      <Navbar />
      <main className="main-content" id="main-content" ref={main} tabIndex={-1}>
        <Outlet />
      </main>
      <footer className="site-footer">
        <span className="footer-brand">
          <BrandLogo size={20} />
          Merlette · Science participative
        </span>
        <nav aria-label="Pied de page">
          <Link to="/comment-ca-marche">Comment ça marche</Link>
          <Link to="/especes">Référentiel</Link>
          <Link to="/observations/new">Publier</Link>
        </nav>
      </footer>
      <nav className="mobile-tabbar" aria-label="Navigation rapide">
        <NavLink to="/" end><Icon name="home" size={20} /><span>Fil</span></NavLink>
        <NavLink to="/especes"><Icon name="compass" size={20} /><span>Espèces</span></NavLink>
        <Link to="/observations/new" className="tabbar-fab" aria-label="Publier une observation">
          <Icon name="plus" size={22} />
        </Link>
        {user ? (
          <>
            <NavLink to="/notifications" className="tabbar-notif">
              <Icon name="bell" size={20} />
              {unread > 0 && <span className="tabbar-dot">{unread > 9 ? '9+' : unread}</span>}
              <span>Alertes</span>
            </NavLink>
            <NavLink to={`/users/${user.id}`}><Icon name="user" size={20} /><span>Profil</span></NavLink>
          </>
        ) : (
          <>
            <NavLink to="/comment-ca-marche"><Icon name="info" size={20} /><span>Guide</span></NavLink>
            <NavLink to="/login"><Icon name="user" size={20} /><span>Connexion</span></NavLink>
          </>
        )}
      </nav>
    </>
  )
}
