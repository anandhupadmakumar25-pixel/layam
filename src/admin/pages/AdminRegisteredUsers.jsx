import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  createRegisteredUser,
  deleteRegisteredUser,
  downloadRegisteredUsersCsv,
  fetchEvents,
  fetchRegisteredUserDetail,
  fetchRegisteredUsers,
  updateRegisteredUser,
} from '../../services/api.js'
import './AdminRegisteredUsers.css'

function formatDate(isoString) {
  if (!isoString) return '—'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return isoString
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function AdminRegisteredUsers() {
  const [users, setUsers] = useState([])
  const [stats, setStats] = useState({
    total_registered: 0,
    face_indexed_count: 0,
    total_matched_portraits: 0,
    events_with_registrations: 0,
  })
  const [eventsList, setEventsList] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notification, setNotification] = useState('')

  // Filter state
  const [search, setSearch] = useState('')
  const [filterEventId, setFilterEventId] = useState('')
  const [filterBiometric, setFilterBiometric] = useState('all') // 'all' | 'with_face' | 'no_face'

  // Modals state
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [createForm, setCreateForm] = useState({
    name: '',
    email: '',
    phone: '',
    event_id: '',
  })
  const [createSubmitting, setCreateSubmitting] = useState(false)
  const [createError, setCreateError] = useState('')

  const [editingUser, setEditingUser] = useState(null)
  const [editForm, setEditForm] = useState({
    name: '',
    email: '',
    phone: '',
    event_id: '',
  })
  const [editSubmitting, setEditSubmitting] = useState(false)
  const [editError, setEditError] = useState('')

  const [deletingUser, setDeletingUser] = useState(null)
  const [deleteSubmitting, setDeleteSubmitting] = useState(false)

  const [viewingUser, setViewingUser] = useState(null)
  const [viewingDetail, setViewingDetail] = useState(null)
  const [viewingLoading, setViewingLoading] = useState(false)

  // Show temporary notification
  const showNotification = (msg) => {
    setNotification(msg)
    window.setTimeout(() => setNotification(''), 4500)
  }

  // Load events for selection
  const loadEvents = useCallback(async () => {
    try {
      const data = await fetchEvents()
      const list = Array.isArray(data) ? data : (data?.results || [])
      setEventsList(list)
    } catch {
      // Non-blocking
    }
  }, [])

  // Load registered users with filters
  const loadUsers = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params = {}
      if (search.trim()) params.search = search.trim()
      if (filterEventId) params.event_id = filterEventId
      if (filterBiometric === 'with_face') params.has_embedding = 'true'
      if (filterBiometric === 'no_face') params.has_embedding = 'false'

      const data = await fetchRegisteredUsers(params)
      setUsers(data?.results || [])
      if (data?.stats) {
        setStats(data.stats)
      }
    } catch (err) {
      setError(err.message || 'Failed to load registered users.')
    } finally {
      setLoading(false)
    }
  }, [search, filterEventId, filterBiometric])

  useEffect(() => {
    loadEvents()
  }, [loadEvents])

  useEffect(() => {
    const timer = setTimeout(() => {
      loadUsers()
    }, 250)
    return () => clearTimeout(timer)
  }, [loadUsers])

  // Create User Handlers
  const openCreateModal = () => {
    setCreateForm({
      name: '',
      email: '',
      phone: '',
      event_id: eventsList[0]?.id ? String(eventsList[0].id) : '',
    })
    setCreateError('')
    setShowCreateModal(true)
  }

  const handleCreateSubmit = async (e) => {
    e.preventDefault()
    setCreateError('')
    if (!createForm.name.trim()) {
      setCreateError('Full name is required.')
      return
    }
    if (!createForm.email.trim()) {
      setCreateError('Email address is required.')
      return
    }
    if (!createForm.event_id) {
      setCreateError('Please select an event.')
      return
    }

    setCreateSubmitting(true)
    try {
      const payload = {
        name: createForm.name.trim(),
        email: createForm.email.trim(),
        phone: createForm.phone.trim(),
        event_id: Number(createForm.event_id),
      }
      const res = await createRegisteredUser(payload)
      setShowCreateModal(false)
      showNotification(res.detail || `User "${payload.name}" registered successfully.`)
      loadUsers()
    } catch (err) {
      setCreateError(err.message || 'Failed to register user.')
    } finally {
      setCreateSubmitting(false)
    }
  }

  // Edit User Handlers
  const openEditModal = (user) => {
    setEditingUser(user)
    setEditForm({
      name: user.name || '',
      email: user.email || '',
      phone: user.phone || '',
      event_id: String(user.event_id || user.event?.id || user.event || ''),
    })
    setEditError('')
  }

  const handleEditSubmit = async (e) => {
    e.preventDefault()
    if (!editingUser) return
    setEditError('')
    if (!editForm.name.trim()) {
      setEditError('Full name is required.')
      return
    }
    if (!editForm.email.trim()) {
      setEditError('Email address is required.')
      return
    }

    setEditSubmitting(true)
    try {
      const payload = {
        name: editForm.name.trim(),
        email: editForm.email.trim(),
        phone: editForm.phone.trim(),
      }
      if (editForm.event_id) {
        payload.event_id = Number(editForm.event_id)
      }
      const res = await updateRegisteredUser(editingUser.id, payload)
      setEditingUser(null)
      showNotification(res.detail || `Updated registration for "${payload.name}".`)
      loadUsers()
    } catch (err) {
      setEditError(err.message || 'Failed to update registration details.')
    } finally {
      setEditSubmitting(false)
    }
  }

  // Delete User Handlers
  const openDeleteModal = (user) => {
    setDeletingUser(user)
  }

  const handleDeleteConfirm = async () => {
    if (!deletingUser) return
    setDeleteSubmitting(true)
    try {
      const res = await deleteRegisteredUser(deletingUser.id)
      showNotification(res.detail || `Deleted registration for "${deletingUser.name}".`)
      setDeletingUser(null)
      loadUsers()
    } catch (err) {
      setError(err.message || 'Failed to delete registration record.')
    } finally {
      setDeleteSubmitting(false)
    }
  }

  // View User Details
  const openViewModal = async (user) => {
    setViewingUser(user)
    setViewingDetail(null)
    setViewingLoading(true)
    try {
      const detail = await fetchRegisteredUserDetail(user.id)
      setViewingDetail(detail)
    } catch {
      // Fallback to list item data
      setViewingDetail(user)
    } finally {
      setViewingLoading(false)
    }
  }

  // Export CSV
  const handleExportCsv = async () => {
    try {
      const params = {}
      if (search.trim()) params.search = search.trim()
      if (filterEventId) params.event_id = filterEventId
      await downloadRegisteredUsersCsv(params)
    } catch (err) {
      setError(err.message || 'Failed to download registered users CSV.')
    }
  }

  return (
    <div className="admin-reg-users">
      {/* Header Card */}
      <div className="admin-reg-users__header-card">
        <div className="admin-reg-users__header-top">
          <div>
            <span className="admin-reg-users__eyebrow">Super Administrator Console</span>
            <h2 className="admin-reg-users__title">Registered Users &amp; Biometrics</h2>
            <p className="admin-reg-users__subtitle">
              Inspect user registration details, face biometric indexing status, matched portrait
              galleries, and perform CRUD management across all studio events.
            </p>
          </div>
          <div className="admin-reg-users__actions">
            <button
              type="button"
              className="admin-reg-users__btn admin-reg-users__btn--secondary"
              onClick={handleExportCsv}
              title="Export filtered registrations to CSV"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              className="admin-reg-users__btn admin-reg-users__btn--secondary"
              onClick={loadUsers}
              title="Refresh list"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="23 4 23 10 17 10" />
                <polyline points="1 20 1 14 7 14" />
                <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
              </svg>
              <span>Refresh</span>
            </button>
            <button
              type="button"
              className="admin-reg-users__btn admin-reg-users__btn--primary"
              onClick={openCreateModal}
            >
              <span className="admin-reg-users__plus">+</span>
              <span>Register User</span>
            </button>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="admin-reg-users__stats-grid">
          <div className="admin-reg-users__stat-box">
            <span className="admin-reg-users__stat-label">Total Registered</span>
            <strong className="admin-reg-users__stat-val">{stats.total_registered}</strong>
            <span className="admin-reg-users__stat-sub">Across all events</span>
          </div>
          <div className="admin-reg-users__stat-box">
            <span className="admin-reg-users__stat-label">Face Biometrics Indexed</span>
            <strong className="admin-reg-users__stat-val is-accent">{stats.face_indexed_count}</strong>
            <span className="admin-reg-users__stat-sub">128-D vectors ready</span>
          </div>
          <div className="admin-reg-users__stat-box">
            <span className="admin-reg-users__stat-label">Matched Portraits</span>
            <strong className="admin-reg-users__stat-val">{stats.total_matched_portraits}</strong>
            <span className="admin-reg-users__stat-sub">AI photo links</span>
          </div>
          <div className="admin-reg-users__stat-box">
            <span className="admin-reg-users__stat-label">Active Events</span>
            <strong className="admin-reg-users__stat-val">{stats.events_with_registrations}</strong>
            <span className="admin-reg-users__stat-sub">With guest activity</span>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="admin-reg-users__toolbar">
          <div className="admin-reg-users__search-box">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              type="text"
              placeholder="Search by name, email, phone, or event..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="admin-reg-users__search-input"
            />
            {search && (
              <button
                type="button"
                className="admin-reg-users__search-clear"
                onClick={() => setSearch('')}
                title="Clear search"
              >
                &times;
              </button>
            )}
          </div>

          <div className="admin-reg-users__filter-group">
            <label htmlFor="reg-event-select" className="admin-reg-users__filter-label">
              Event:
            </label>
            <select
              id="reg-event-select"
              className="admin-reg-users__select"
              value={filterEventId}
              onChange={(e) => setFilterEventId(e.target.value)}
            >
              <option value="">All Events ({eventsList.length})</option>
              {eventsList.map((evt) => (
                <option key={evt.id} value={evt.id}>
                  {evt.name} ({evt.date || 'No Date'})
                </option>
              ))}
            </select>
          </div>

          <div className="admin-reg-users__filter-group">
            <label htmlFor="reg-biometric-select" className="admin-reg-users__filter-label">
              Biometrics:
            </label>
            <select
              id="reg-biometric-select"
              className="admin-reg-users__select"
              value={filterBiometric}
              onChange={(e) => setFilterBiometric(e.target.value)}
            >
              <option value="all">All Registrations</option>
              <option value="with_face">Face Indexed Only</option>
              <option value="no_face">Details Only (No Face)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Alerts */}
      {notification && (
        <div className="admin-reg-users__alert is-success">
          <span className="admin-reg-users__alert-icon">&#10003;</span>
          <span>{notification}</span>
        </div>
      )}

      {error && (
        <div className="admin-reg-users__alert is-error">
          <span className="admin-reg-users__alert-icon">!</span>
          <span>{error}</span>
          <button type="button" className="admin-reg-users__alert-close" onClick={() => setError('')}>
            &times;
          </button>
        </div>
      )}

      {/* Users Table */}
      <div className="admin-reg-users__table-wrap">
        {loading ? (
          <div className="admin-reg-users__loading">
            <div className="admin-reg-users__spinner" />
            <p>Loading registered users data...</p>
          </div>
        ) : users.length === 0 ? (
          <div className="admin-reg-users__empty">
            <div className="admin-reg-users__empty-icon">&#128101;</div>
            <h3>No Registered Users Found</h3>
            <p>
              {search || filterEventId || filterBiometric !== 'all'
                ? 'No registered users match your active search filters.'
                : 'Guests who register their details at events will appear here.'}
            </p>
            <button
              type="button"
              className="admin-reg-users__btn admin-reg-users__btn--primary"
              onClick={openCreateModal}
            >
              + Register New User
            </button>
          </div>
        ) : (
          <table className="admin-reg-users__table">
            <thead>
              <tr>
                <th>User / Registration Details</th>
                <th>Event Details</th>
                <th>Biometrics</th>
                <th>Matched Portraits</th>
                <th>Registration Date</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const hasFace = Boolean(u.has_face_embedding)
                const matchedCount = u.matched_photos_count || 0
                return (
                  <tr key={u.id}>
                    <td>
                      <div className="admin-reg-users__user-cell">
                        <div className="admin-reg-users__avatar">
                          {u.name ? u.name.charAt(0).toUpperCase() : '?'}
                        </div>
                        <div className="admin-reg-users__user-info">
                          <strong className="admin-reg-users__user-name">{u.name}</strong>
                          <span className="admin-reg-users__user-email">{u.email}</span>
                          {u.phone ? (
                            <span className="admin-reg-users__user-phone">{u.phone}</span>
                          ) : (
                            <span className="admin-reg-users__user-phone is-muted">No phone</span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="admin-reg-users__event-cell">
                        <strong className="admin-reg-users__event-name">
                          {u.event_name || 'Event #' + (u.event_id || u.event)}
                        </strong>
                        <div className="admin-reg-users__event-meta">
                          {u.event_date && (
                            <span className="admin-reg-users__event-date">{u.event_date}</span>
                          )}
                          {u.event_location && (
                            <span className="admin-reg-users__event-loc">{u.event_location}</span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td>
                      {hasFace ? (
                        <span className="admin-reg-badge is-face-indexed" title="128-D Biometric Embedding active">
                          <span className="admin-reg-badge__dot" />
                          <span>Face Indexed</span>
                        </span>
                      ) : (
                        <span className="admin-reg-badge is-details-only" title="Name and contact details registered without selfie">
                          <span>Details Only</span>
                        </span>
                      )}
                    </td>
                    <td>
                      <div className="admin-reg-users__matched-cell">
                        <span className={`admin-reg-badge ${matchedCount > 0 ? 'is-matched' : 'is-none'}`}>
                          {matchedCount} {matchedCount === 1 ? 'Photo' : 'Photos'}
                        </span>
                        {u.notified_photos_count > 0 && (
                          <span className="admin-reg-users__notified-tag">
                            {u.notified_photos_count} alerted
                          </span>
                        )}
                      </div>
                    </td>
                    <td>
                      <div className="admin-reg-users__date-cell">
                        <span>{formatDate(u.created_at)}</span>
                        {u.last_active_at && u.last_active_at !== u.created_at && (
                          <small className="admin-reg-users__last-active">
                            Active: {formatDate(u.last_active_at)}
                          </small>
                        )}
                      </div>
                    </td>
                    <td>
                      <div className="admin-reg-users__row-actions">
                        <button
                          type="button"
                          className="admin-reg-btn is-view"
                          onClick={() => openViewModal(u)}
                          title="View complete registration details & matched photos"
                        >
                          View
                        </button>
                        <button
                          type="button"
                          className="admin-reg-btn is-edit"
                          onClick={() => openEditModal(u)}
                          title="Edit user registration details"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="admin-reg-btn is-delete"
                          onClick={() => openDeleteModal(u)}
                          title="Delete user registration permanently"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* CREATE MODAL */}
      {showCreateModal && (
        <div className="admin-modal-backdrop" onClick={() => !createSubmitting && setShowCreateModal(false)}>
          <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal__header">
              <h3>Register New User</h3>
              <button
                type="button"
                className="admin-modal__close"
                onClick={() => setShowCreateModal(false)}
                disabled={createSubmitting}
              >
                &times;
              </button>
            </div>
            <form onSubmit={handleCreateSubmit} className="admin-modal__form">
              {createError && <div className="admin-modal__error">{createError}</div>}

              <div className="admin-modal__field">
                <label htmlFor="create-event-select">
                  Select Event <span className="is-required">*</span>
                </label>
                <select
                  id="create-event-select"
                  value={createForm.event_id}
                  onChange={(e) => setCreateForm({ ...createForm, event_id: e.target.value })}
                  required
                >
                  <option value="" disabled>-- Select an Event --</option>
                  {eventsList.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.name} ({ev.date || 'No Date'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="admin-modal__field">
                <label htmlFor="create-name">
                  Full Name <span className="is-required">*</span>
                </label>
                <input
                  id="create-name"
                  type="text"
                  placeholder="e.g. John Doe"
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  required
                />
              </div>

              <div className="admin-modal__field">
                <label htmlFor="create-email">
                  Email Address <span className="is-required">*</span>
                </label>
                <input
                  id="create-email"
                  type="email"
                  placeholder="e.g. guest@example.com"
                  value={createForm.email}
                  onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                  required
                />
              </div>

              <div className="admin-modal__field">
                <label htmlFor="create-phone">Phone / WhatsApp (Optional)</label>
                <input
                  id="create-phone"
                  type="tel"
                  placeholder="e.g. +91 98765 43210"
                  value={createForm.phone}
                  onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                />
              </div>

              <div className="admin-modal__footer">
                <button
                  type="button"
                  className="admin-reg-btn is-secondary"
                  onClick={() => setShowCreateModal(false)}
                  disabled={createSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="admin-reg-btn is-primary"
                  disabled={createSubmitting}
                >
                  {createSubmitting ? 'Registering...' : 'Register User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT MODAL */}
      {editingUser && (
        <div className="admin-modal-backdrop" onClick={() => !editSubmitting && setEditingUser(null)}>
          <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal__header">
              <h3>Edit User Registration</h3>
              <button
                type="button"
                className="admin-modal__close"
                onClick={() => setEditingUser(null)}
                disabled={editSubmitting}
              >
                &times;
              </button>
            </div>
            <form onSubmit={handleEditSubmit} className="admin-modal__form">
              {editError && <div className="admin-modal__error">{editError}</div>}

              <div className="admin-modal__field">
                <label htmlFor="edit-event-select">Associated Event</label>
                <select
                  id="edit-event-select"
                  value={editForm.event_id}
                  onChange={(e) => setEditForm({ ...editForm, event_id: e.target.value })}
                >
                  {eventsList.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.name} ({ev.date || 'No Date'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="admin-modal__field">
                <label htmlFor="edit-name">
                  Full Name <span className="is-required">*</span>
                </label>
                <input
                  id="edit-name"
                  type="text"
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  required
                />
              </div>

              <div className="admin-modal__field">
                <label htmlFor="edit-email">
                  Email Address <span className="is-required">*</span>
                </label>
                <input
                  id="edit-email"
                  type="email"
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  required
                />
              </div>

              <div className="admin-modal__field">
                <label htmlFor="edit-phone">Phone / WhatsApp</label>
                <input
                  id="edit-phone"
                  type="tel"
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                />
              </div>

              <div className="admin-modal__footer">
                <button
                  type="button"
                  className="admin-reg-btn is-secondary"
                  onClick={() => setEditingUser(null)}
                  disabled={editSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="admin-reg-btn is-primary"
                  disabled={editSubmitting}
                >
                  {editSubmitting ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deletingUser && (
        <div className="admin-modal-backdrop" onClick={() => !deleteSubmitting && setDeletingUser(null)}>
          <div className="admin-modal admin-modal--danger" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal__header">
              <h3>Delete User Registration</h3>
              <button
                type="button"
                className="admin-modal__close"
                onClick={() => setDeletingUser(null)}
                disabled={deleteSubmitting}
              >
                &times;
              </button>
            </div>
            <div className="admin-modal__body">
              <p>
                Are you sure you want to permanently delete registration details for{' '}
                <strong>{deletingUser.name}</strong> ({deletingUser.email})?
              </p>
              <p className="admin-modal__warning">
                This will remove their biometric face profile and matched portrait associations for this event.
                This action is immediate and cannot be undone.
              </p>
            </div>
            <div className="admin-modal__footer">
              <button
                type="button"
                className="admin-reg-btn is-secondary"
                onClick={() => setDeletingUser(null)}
                disabled={deleteSubmitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-reg-btn is-danger"
                onClick={handleDeleteConfirm}
                disabled={deleteSubmitting}
              >
                {deleteSubmitting ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW DETAILS MODAL */}
      {viewingUser && (
        <div className="admin-modal-backdrop" onClick={() => setViewingUser(null)}>
          <div className="admin-modal admin-modal--large" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal__header">
              <div>
                <span className="admin-reg-users__eyebrow">Registration Details</span>
                <h3>{viewingUser.name}</h3>
              </div>
              <button
                type="button"
                className="admin-modal__close"
                onClick={() => setViewingUser(null)}
              >
                &times;
              </button>
            </div>

            <div className="admin-modal__body">
              {viewingLoading ? (
                <div className="admin-reg-users__loading">Loading full registration details...</div>
              ) : (
                <div className="admin-reg-details">
                  {/* Summary Grid */}
                  <div className="admin-reg-details__grid">
                    <div className="admin-reg-details__item">
                      <span className="admin-reg-details__label">Email</span>
                      <strong className="admin-reg-details__val">{viewingUser.email}</strong>
                    </div>
                    <div className="admin-reg-details__item">
                      <span className="admin-reg-details__label">Phone / WhatsApp</span>
                      <strong className="admin-reg-details__val">{viewingUser.phone || 'None provided'}</strong>
                    </div>
                    <div className="admin-reg-details__item">
                      <span className="admin-reg-details__label">Event</span>
                      <strong className="admin-reg-details__val">{viewingUser.event_name || viewingDetail?.event_name}</strong>
                    </div>
                    <div className="admin-reg-details__item">
                      <span className="admin-reg-details__label">Registered At</span>
                      <strong className="admin-reg-details__val">{formatDate(viewingUser.created_at)}</strong>
                    </div>
                    <div className="admin-reg-details__item">
                      <span className="admin-reg-details__label">Last Active</span>
                      <strong className="admin-reg-details__val">{formatDate(viewingUser.last_active_at)}</strong>
                    </div>
                    <div className="admin-reg-details__item">
                      <span className="admin-reg-details__label">Last Notification</span>
                      <strong className="admin-reg-details__val">{formatDate(viewingUser.last_notified_at)}</strong>
                    </div>
                    <div className="admin-reg-details__item">
                      <span className="admin-reg-details__label">Face Biometrics</span>
                      <span className="admin-reg-details__val">
                        {viewingUser.has_face_embedding ? (
                          <span className="admin-reg-badge is-face-indexed">128-D Vector Indexed</span>
                        ) : (
                          <span className="admin-reg-badge is-details-only">Details Only</span>
                        )}
                      </span>
                    </div>
                    <div className="admin-reg-details__item">
                      <span className="admin-reg-details__label">Matched Portraits</span>
                      <strong className="admin-reg-details__val is-accent">
                        {viewingUser.matched_photos_count || 0} portraits
                      </strong>
                    </div>
                  </div>

                  {/* Matched Photos Gallery Preview */}
                  <div className="admin-reg-details__section">
                    <h4 className="admin-reg-details__section-title">
                      Matched Portraits ({viewingDetail?.matched_photos?.length || 0})
                    </h4>
                    {viewingDetail?.matched_photos && viewingDetail.matched_photos.length > 0 ? (
                      <div className="admin-reg-details__photo-grid">
                        {viewingDetail.matched_photos.map((photo) => (
                          <div key={photo.id} className="admin-reg-details__photo-card">
                            <img
                              src={photo.thumbnail_url || photo.image_url}
                              alt={photo.original_filename}
                              className="admin-reg-details__photo-img"
                              loading="lazy"
                            />
                            <span className="admin-reg-details__photo-name">
                              {photo.original_filename}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="admin-reg-details__no-photos">
                        No indexed photos match this user yet. Once photos are uploaded and indexed for this event,
                        matching portraits will appear here automatically.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="admin-modal__footer">
              <button
                type="button"
                className="admin-reg-btn is-edit"
                onClick={() => {
                  const u = viewingUser
                  setViewingUser(null)
                  openEditModal(u)
                }}
              >
                Edit User
              </button>
              <button
                type="button"
                className="admin-reg-btn is-secondary"
                onClick={() => setViewingUser(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default AdminRegisteredUsers

