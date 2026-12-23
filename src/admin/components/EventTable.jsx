import { Link } from 'react-router-dom'
import { normalizeImageUrl } from '../../utils/imageUrl.js'
import './EventTable.css'

function EventTable({ events, onOpenLiveHub, onView, onEdit, onDelete, onToggleGuestAccess }) {
  if (!events || events.length === 0) {
    return (
      <div className="admin-event-empty">
        <h3>No Studio Events Found</h3>
        <p>Create your first photography event above to initialize its Smart Studio archive.</p>
      </div>
    )
  }

  return (
    <div className="admin-event-table-wrap">
      <table className="admin-event-table">
        <thead>
          <tr>
            <th>Event Name</th>
            <th>Date</th>
            <th>Location</th>
            <th>Category</th>
            <th>Photographs</th>
            <th>Status</th>
            <th>Guest Access</th>
            <th className="text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {events.map((event) => (
            <tr key={event.id}>
              <td data-label="Event Name">
                <div className="admin-event-table__primary">
                  <img
                    src={
                      normalizeImageUrl(event.cover_image, 400) ||
                      'https://images.unsplash.com/photo-1519225421980-715cb0215aed?auto=format&fit=crop&w=400&q=80'
                    }
                    alt={event.name}
                    className="admin-event-table__thumb"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.onerror = null
                      e.currentTarget.src =
                        'https://images.unsplash.com/photo-1519225421980-715cb0215aed?auto=format&fit=crop&w=400&q=80'
                    }}
                  />
                  <div>
                    <strong className="admin-event-table__name">{event.name}</strong>
                    <span className="admin-event-table__slug">/{event.slug}</span>
                  </div>
                </div>
              </td>
              <td data-label="Date">{event.event_date}</td>
              <td data-label="Location">{event.location}</td>
              <td data-label="Category">
                <span className="admin-event-table__cat">{event.category}</span>
              </td>
              <td data-label="Photographs">
                <strong>{event.photo_count ?? 0}</strong> frames
              </td>
              <td data-label="Status">
                <span
                  className={`admin-event-status status--${(
                    event.status || 'upcoming'
                  ).toLowerCase()}`}
                >
                  {event.status}
                </span>
              </td>
              <td data-label="Guest Access">
                <button
                  type="button"
                  className={`admin-guest-access-toggle ${
                    event.guest_access_blocked
                      ? 'admin-guest-access-toggle--blocked'
                      : 'admin-guest-access-toggle--active'
                  }`}
                  onClick={() => onToggleGuestAccess && onToggleGuestAccess(event)}
                  title={
                    event.guest_access_blocked
                      ? 'Guest access is BLOCKED. Click to unblock.'
                      : 'Guest access is ACTIVE. Click to block guests.'
                  }
                >
                  <span
                    className={`admin-guest-access-toggle__dot ${
                      event.guest_access_blocked
                        ? 'admin-guest-access-toggle__dot--red'
                        : 'admin-guest-access-toggle__dot--green'
                    }`}
                  />
                  <span>{event.guest_access_blocked ? '🚫 Blocked' : '🟢 Active'}</span>
                </button>
              </td>
              <td data-label="Actions" className="text-right">
                <div className="admin-event-table__actions">
                  <button
                    type="button"
                    className="admin-action-btn admin-action-btn--gold"
                    onClick={() => onOpenLiveHub && onOpenLiveHub(event)}
                    title="Open Live Station for instant QR placard & photo dropzone"
                  >
                    <span className="admin-action-btn__icon">⚡</span>
                    <span>Live Station</span>
                  </button>
                  <Link
                    to={`/admin/gallery?event=${event.id}`}
                    className="admin-action-btn"
                  >
                    <span className="admin-action-btn__icon">📸</span>
                    <span>Photos</span>
                  </Link>
                  <Link
                    to={`/admin/qr-codes?event=${event.id}`}
                    className="admin-action-btn"
                  >
                    <span className="admin-action-btn__icon">📱</span>
                    <span>QR Pass</span>
                  </Link>
                  <Link
                    to={`/admin/guest-activity?event=${event.id}`}
                    className="admin-action-btn"
                  >
                    <span className="admin-action-btn__icon">📊</span>
                    <span>Activity</span>
                  </Link>
                  <button
                    type="button"
                    className="admin-action-btn"
                    onClick={() => onEdit(event)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="admin-action-btn admin-action-btn--danger"
                    onClick={() => onDelete(event)}
                  >
                    Delete
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default EventTable
