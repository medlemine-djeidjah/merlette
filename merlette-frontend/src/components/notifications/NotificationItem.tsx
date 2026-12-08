import type { Notification } from '../../types'
import { formatDate, relativeTime } from '../../utils/format'
import Avatar from '../common/Avatar'
import Icon from '../common/Icon'

export default function NotificationItem({
  notification: n,
  onOpen,
  pending,
}: {
  notification: Notification
  onOpen: () => void
  pending: boolean
}) {
  return (
    <button type="button" className={`list-row ${n.isRead ? '' : 'unread'}`} disabled={pending} onClick={onOpen}>
      {n.actor ? (
        <Avatar name={n.actor.username} url={n.actor.avatarUrl} size="md" />
      ) : (
        <span className="notification-symbol">
          <Icon name={n.type === 'NEW_COMMENT' ? 'chat' : n.type === 'OBSERVATION_IDENTIFIED' ? 'checkCircle' : 'leaf'} />
        </span>
      )}
      <div className="list-text">
        <p className="notification-message" style={{ color: 'var(--ink)', fontWeight: n.isRead ? 400 : 600 }}>
          {n.message}
        </p>
        <p className="notification-time">
          {n.actor?.username ? `@${n.actor.username} · ` : ''}
          <time dateTime={n.createdAt} title={formatDate(n.createdAt)}>
            {relativeTime(n.createdAt) || formatDate(n.createdAt, { day: 'numeric', month: 'short' })}
          </time>
          {!n.isRead && <span className="unread-dot-label"> · Non lue</span>}
        </p>
      </div>
      <Icon name="arrow" size={16} />
    </button>
  )
}
