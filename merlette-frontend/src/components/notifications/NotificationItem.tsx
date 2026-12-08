import type { Notification } from '../../types'
import { formatDate, relativeTime } from '../../utils/format'
import Avatar from '../common/Avatar'
import Icon from '../common/Icon'

export default function NotificationItem({
  notification: n,
  onOpen,
  onMarkRead,
  pending,
}: {
  notification: Notification
  onOpen: () => void
  onMarkRead: () => void
  pending: boolean
}) {
  return (
    <div className={`list-row notif-row ${n.isRead ? '' : 'unread'}`}>
      <button type="button" className="notif-main" disabled={pending} onClick={onOpen}>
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
      </button>

      {!n.isRead && (
        <button
          type="button"
          className="icon-button"
          title="Marquer comme lue"
          aria-label="Marquer comme lue"
          disabled={pending}
          onClick={onMarkRead}
        >
          <Icon name="check" size={16} />
        </button>
      )}
    </div>
  )
}
