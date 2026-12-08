import { Outlet } from 'react-router'
import SocialRail from './SocialRail'

export default function WorkspaceLayout() {
  return (
    <div className="social-shell">
      <SocialRail />
      <div className="social-main-wide">
        <Outlet />
      </div>
    </div>
  )
}
