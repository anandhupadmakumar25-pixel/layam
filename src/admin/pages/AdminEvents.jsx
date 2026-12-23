import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import EventTable from '../components/EventTable.jsx'
import LiveEventHubModal from '../components/LiveEventHubModal.jsx'
import LocationPickerModal from '../components/LocationPickerModal.jsx'
import {
  createEvent,
  deleteEvent,
  fetchEvents,
  toggleEventGuestAccess,
  updateEvent,
  uploadCoverImageToCloud,
} from '../../services/api.js'
import { extractGoogleDriveFileId, normalizeImageUrl } from '../../utils/imageUrl.js'
import './AdminEvents.css'

const getTodayDateString = () => new Date().toISOString().split('T')[0]

const EMPTY_FORM = {
  name: '',
  description: '',
  event_date: getTodayDateString(),
  location: '',
  category: 'Weddings',
  cover_image: '',
  photo_count: 0,
  status: 'Active',
  guest_access_blocked: false,
  auto_expiry_enabled: false,
  guest_access_expires_at: '',
  guest_registration_mandatory: false,
}

function AdminEvents() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('All')
  const [searchQuery, setSearchQuery] = useState('')

  const [formOpen, setFormOpen] = useState(() => searchParams.get('action') === 'new')
  const [editingId, setEditingId] = useState(null)
  const [formData, setFormData] = useState(EMPTY_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [apiError, setApiError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [feedbackBanner, setFeedbackBanner] = useState('')

  const [viewingEvent, setViewingEvent] = useState(null)
  const [liveHubEvent, setLiveHubEvent] = useState(null)
  const [locationPickerOpen, setLocationPickerOpen] = useState(false)
  const [gpsLocating, setGpsLocating] = useState(false)

  // Cover Image Cloud Upload State
  const coverFileInputRef = useRef(null)
  const [coverUploading, setCoverUploading] = useState(false)
  const [coverUploadProgress, setCoverUploadProgress] = useState(0)
  const [coverUploadStatus, setCoverUploadStatus] = useState('')
  const [coverDragOver, setCoverDragOver] = useState(false)
  const [coverPreviewError, setCoverPreviewError] = useState(false)

  const loadEvents = async () => {
    setLoading(true)
    try {
      const data = await fetchEvents()
      setEvents(Array.isArray(data) ? data : [])
    } catch (err) {
      setApiError(err.message || 'Failed to load events from server.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadEvents()
  }, [])

  const openCreateForm = () => {
    setEditingId(null)
    setFormData(EMPTY_FORM)
    setApiError('')
    setFieldErrors({})
    setCoverPreviewError(false)
    setCoverUploadStatus('')
    setFormOpen(true)
  }

  const openEditForm = (event) => {
    setEditingId(event.id)
    setCoverPreviewError(false)
    setCoverUploadStatus('')
    setFormData({
      name: event.name || '',
      description: event.description || '',
      event_date: event.event_date || '',
      location: event.location || '',
      category: event.category || 'Weddings',
      cover_image: event.cover_image || '',
      photo_count: event.photo_count ?? 0,
      status: event.status || 'Upcoming',
      guest_access_blocked: Boolean(event.guest_access_blocked),
      auto_expiry_enabled: Boolean(event.auto_expiry_enabled),
      guest_access_expires_at: event.guest_access_expires_at
        ? event.guest_access_expires_at.slice(0, 16)
        : '',
      guest_registration_mandatory: Boolean(event.guest_registration_mandatory),
    })
    setApiError('')
    setFieldErrors({})
    setFormOpen(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const closeForm = () => {
    setFormOpen(false)
    setEditingId(null)
    setFormData(EMPTY_FORM)
    setApiError('')
    setFieldErrors({})
    setCoverUploading(false)
    setCoverUploadProgress(0)
    setCoverUploadStatus('')
    if (searchParams.has('action')) {
      setSearchParams({})
    }
  }

  const handleCoverFileSelect = async (file) => {
    if (!file) return
    if (!file.type || !file.type.startsWith('image/')) {
      setFieldErrors((prev) => ({
        ...prev,
        cover_image: 'Please select a valid image file (JPG, PNG, or WEBP).',
      }))
      return
    }

    setFieldErrors((prev) => ({ ...prev, cover_image: '' }))
    setCoverUploading(true)
    setCoverUploadProgress(10)
    setCoverUploadStatus('Uploading image to cloud...')

    try {
      const uploadedUrl = await uploadCoverImageToCloud(file, (pct) => {
        setCoverUploadProgress(pct)
      })
      setFormData((prev) => ({ ...prev, cover_image: uploadedUrl }))
      setCoverUploadStatus('✓ Uploaded to cloud & URL loaded')
    } catch (err) {
      setFieldErrors((prev) => ({
        ...prev,
        cover_image: err.message || 'Failed to upload cover image to cloud.',
      }))
      setCoverUploadStatus('')
    } finally {
      setCoverUploading(false)
      if (coverFileInputRef.current) {
        coverFileInputRef.current.value = ''
      }
    }
  }

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({
      ...prev,
      [name]: name === 'photo_count' ? Math.max(0, Number(value) || 0) : value,
    }))
  }

  const handleDirectCurrentLocation = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser.')
      return
    }
    setGpsLocating(true)
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const lat = pos.coords.latitude
          const lng = pos.coords.longitude
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
            { headers: { 'Accept-Language': 'en' } }
          )
          if (!res.ok) throw new Error('Geocoding unavailable')
          const data = await res.json()
          const addr = data.address || {}
          const venue = addr.amenity || addr.building || addr.tourism || addr.hotel || ''
          const road = addr.road || addr.suburb || ''
          const city = addr.city || addr.town || addr.village || addr.county || ''
          const country = addr.country || ''
          const parts = [venue, road, city, country].filter(Boolean)
          const loc = [...new Set(parts)].slice(0, 3).join(', ') || data.display_name || `${lat.toFixed(4)}, ${lng.toFixed(4)}`
          setFormData((prev) => ({ ...prev, location: loc.slice(0, 190) }))
        } catch {
          setFormData((prev) => ({
            ...prev,
            location: `Coordinates (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`,
          }))
        } finally {
          setGpsLocating(false)
        }
      },
      (err) => {
        setGpsLocating(false)
        alert('Could not detect GPS coordinates. Click "Pick from Map" to choose your location.')
      },
      { enableHighAccuracy: true, timeout: 10000 }
    )
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setApiError('')
    setFieldErrors({})
    setFeedbackBanner('')
    setSubmitting(true)

    try {
      const payload = {
        ...formData,
        guest_access_expires_at:
          formData.auto_expiry_enabled && formData.guest_access_expires_at
            ? formData.guest_access_expires_at
            : null,
      }
      if (editingId) {
        const updated = await updateEvent(editingId, payload)
        setEvents((prev) => prev.map((ev) => (ev.id === editingId ? updated : ev)))
        setFeedbackBanner(`Updated event "${updated.name}" in database.`)
      } else {
        const created = await createEvent(payload)
        setEvents((prev) => [created, ...prev])
        setFeedbackBanner(`Created "${created.name}". Live QR pass generated and AI face indexing initialized!`)
        closeForm()
        setLiveHubEvent(created)
        return
      }
      closeForm()
    } catch (err) {
      setApiError(err.message || 'Please review the highlighted form fields.')
      if (err.fieldErrors && typeof err.fieldErrors === 'object') {
        setFieldErrors(err.fieldErrors)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (event) => {
    const confirmed = window.confirm(
      `Are you sure you want to permanently delete "${event.name}"?`
    )
    if (!confirmed) return

    setFeedbackBanner('')
    setApiError('')
    try {
      await deleteEvent(event.id)
      setEvents((prev) => prev.filter((item) => item.id !== event.id))
      setFeedbackBanner(`Deleted event "${event.name}".`)
      if (viewingEvent?.id === event.id) {
        setViewingEvent(null)
      }
    } catch (err) {
      setApiError(err.message || 'Unable to delete event.')
    }
  }

  const handleToggleGuestAccess = async (event) => {
    try {
      const res = await toggleEventGuestAccess(event.id)
      const isBlocked = res.guest_access_blocked
      setFeedbackBanner(
        `Guest access for "${event.name}" is now ${
          isBlocked ? '🚫 BLOCKED (Guests cannot view or search photos)' : '🟢 ACTIVE (Guests can scan & view)'
        }.`
      )
      setEvents((prev) =>
        prev.map((e) =>
          e.id === event.id ? { ...e, ...(res.event || {}), guest_access_blocked: isBlocked } : e
        )
      )
    } catch (err) {
      setApiError(err.message || 'Unable to update guest access.')
    }
  }

  const filteredEvents = events.filter((ev) => {
    const matchesStatus = statusFilter === 'All' || ev.status === statusFilter
    const q = searchQuery.trim().toLowerCase()
    const matchesSearch =
      !q ||
      ev.name.toLowerCase().includes(q) ||
      ev.location.toLowerCase().includes(q) ||
      ev.category.toLowerCase().includes(q)
    return matchesStatus && matchesSearch
  })

  const renderFieldError = (field) => {
    const msg = fieldErrors[field]
    if (!msg) return null
    return (
      <span className="admin-form-field__error">
        {Array.isArray(msg) ? msg[0] : String(msg)}
      </span>
    )
  }

  return (
    <div className="admin-events-page">
      {/* Top Toolbar */}
      <div className="admin-events__toolbar">
        <div>
          <span className="admin-events__eyebrow">Live Station Management</span>
          <h2 className="admin-events__heading">Studio Event Archives ({events.length})</h2>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => (formOpen ? closeForm() : openCreateForm())}
        >
          {formOpen ? 'Close Form' : '+ Quick Event & Live Station'}
        </button>
      </div>

      {feedbackBanner && (
        <div className="admin-events__feedback" role="status">
          <span>{feedbackBanner}</span>
          <button type="button" onClick={() => setFeedbackBanner('')}>
            &times;
          </button>
        </div>
      )}

      {apiError && !formOpen && (
        <div className="admin-events__error" role="alert">
          {apiError}
        </div>
      )}

      {/* Add / Edit Event Form */}
      {formOpen && (
        <section className="admin-event-form-card fade-up">
          <div className="admin-event-form-card__head">
            <div>
              <span className="admin-events__eyebrow">
                {editingId ? 'Update Existing Record' : 'New Commission Dossier'}
              </span>
              <h3>{editingId ? 'Edit Studio Event' : 'Add New Studio Event'}</h3>
            </div>
            <button type="button" className="admin-event-form-card__close" onClick={closeForm}>
              Cancel
            </button>
          </div>

          {apiError && (
            <div className="admin-events__error" role="alert">
              {apiError}
            </div>
          )}

          <form className="admin-event-form" onSubmit={handleSubmit} noValidate>
            <div className="admin-event-form__grid">
              <div className="admin-form-field">
                <label htmlFor="ev-name">Event Name *</label>
                <input
                  id="ev-name"
                  name="name"
                  type="text"
                  required
                  placeholder="e.g. The Laurent & Vance Lake Como Soirée"
                  value={formData.name}
                  onChange={handleChange}
                />
                {renderFieldError('name')}
              </div>

              <div className="admin-form-field">
                <label htmlFor="ev-date">Event Date *</label>
                <input
                  id="ev-date"
                  name="event_date"
                  type="date"
                  required
                  value={formData.event_date}
                  onChange={handleChange}
                />
                {renderFieldError('event_date')}
              </div>

              <div className="admin-form-field">
                <div className="admin-form-field__label-row">
                  <label htmlFor="ev-location">Event Location *</label>
                  <div className="admin-form-field__actions">
                    <button
                      type="button"
                      className="btn-text-action"
                      onClick={handleDirectCurrentLocation}
                      disabled={gpsLocating}
                      title="Auto-detect current GPS coordinates"
                    >
                      {gpsLocating ? '📍 Detecting GPS...' : '📍 Use Current Location'}
                    </button>
                    <button
                      type="button"
                      className="btn-text-action btn-text-action--gold"
                      onClick={() => setLocationPickerOpen(true)}
                      title="Open interactive map to search or pin location"
                    >
                      🗺️ Pick from Map
                    </button>
                  </div>
                </div>
                <div className="admin-form-field__input-with-tools">
                  <input
                    id="ev-location"
                    name="location"
                    type="text"
                    required
                    placeholder="e.g. Villa Balbiano, Lake Como or use map"
                    value={formData.location}
                    onChange={handleChange}
                  />
                  <button
                    type="button"
                    className="admin-input-map-btn"
                    onClick={() => setLocationPickerOpen(true)}
                    title="Open interactive map picker"
                  >
                    🗺️ Map
                  </button>
                </div>
                {renderFieldError('location')}
              </div>

              <div className="admin-form-field">
                <label htmlFor="ev-category">Event Category *</label>
                <select
                  id="ev-category"
                  name="category"
                  value={formData.category}
                  onChange={handleChange}
                >
                  <option value="Weddings">Weddings (Matrimony &amp; Celebration)</option>
                  <option value="Galas">Corporate Events &amp; Galas</option>
                  <option value="Brand">Brand Concept Shoots</option>
                  <option value="Portraits">Moments &amp; Celebrations (Portraits)</option>
                  <option value="Editorial">Editorial</option>
                </select>
                {renderFieldError('category')}
              </div>

              <div className="admin-form-field">
                <label htmlFor="ev-status">Event Status *</label>
                <select
                  id="ev-status"
                  name="status"
                  value={formData.status}
                  onChange={handleChange}
                >
                  <option value="Upcoming">Upcoming</option>
                  <option value="Active">Active</option>
                  <option value="Archived">Archived</option>
                  <option value="Draft">Draft</option>
                </select>
                {renderFieldError('status')}
              </div>

              <div className="admin-form-field">
                <label htmlFor="ev-photos">Cataloged Photographs</label>
                <input
                  id="ev-photos"
                  name="photo_count"
                  type="number"
                  min="0"
                  value={formData.photo_count}
                  onChange={handleChange}
                />
                {renderFieldError('photo_count')}
              </div>
            </div>

            <div className="admin-form-field">
              <div className="admin-form-field__label-row">
                <label htmlFor="ev-cover">Event Cover Image (Upload to Cloud or Paste URL)</label>
                <div className="admin-form-field__actions">
                  {coverUploadStatus && !coverUploading && (
                    <span className="admin-cover-upload__badge">{coverUploadStatus}</span>
                  )}
                  <button
                    type="button"
                    className="btn-text-action btn-text-action--gold"
                    disabled={coverUploading}
                    onClick={() => coverFileInputRef.current?.click()}
                  >
                    {coverUploading
                      ? `☁️ Uploading (${coverUploadProgress}%)...`
                      : '☁️ Upload Image from Device'}
                  </button>
                  {formData.cover_image && (
                    <button
                      type="button"
                      className="btn-text-action"
                      onClick={() => {
                        setFormData((prev) => ({ ...prev, cover_image: '' }))
                        setCoverUploadStatus('')
                      }}
                    >
                      ✕ Clear
                    </button>
                  )}
                </div>
              </div>

              <input
                ref={coverFileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) handleCoverFileSelect(file)
                }}
              />

              <div
                className={`admin-cover-upload-zone ${coverDragOver ? 'is-dragover' : ''} ${
                  coverUploading ? 'is-uploading' : ''
                }`}
                onDragOver={(e) => {
                  e.preventDefault()
                  setCoverDragOver(true)
                }}
                onDragLeave={() => setCoverDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setCoverDragOver(false)
                  const file = e.dataTransfer?.files?.[0]
                  if (file) handleCoverFileSelect(file)
                }}
              >
                <div className="admin-cover-upload-zone__controls">
                  <div className="admin-form-field__input-with-tools admin-cover-upload-zone__input-wrap">
                    <input
                      id="ev-cover"
                      name="cover_image"
                      type="url"
                      placeholder="Upload an image to auto-fill cloud URL, or paste https://... URL"
                      value={formData.cover_image}
                      onChange={(e) => {
                        const rawValue = e.target.value
                        const driveId = extractGoogleDriveFileId(rawValue)
                        const nextValue = driveId ? normalizeImageUrl(rawValue) : rawValue
                        setCoverPreviewError(false)
                        setCoverUploadStatus(
                          driveId ? '✓ Google Drive link converted for image display' : ''
                        )
                        setFormData((prev) => ({ ...prev, cover_image: nextValue }))
                        setFieldErrors((prev) => ({ ...prev, cover_image: '' }))
                      }}
                    />
                    <button
                      type="button"
                      className="admin-input-map-btn"
                      disabled={coverUploading}
                      onClick={() => coverFileInputRef.current?.click()}
                      title="Select cover photo from device to instantly upload to cloud"
                    >
                      {coverUploading ? `${coverUploadProgress}%` : '☁️ Upload'}
                    </button>
                  </div>

                  {coverUploading && (
                    <div className="admin-cover-upload__progress">
                      <div
                        className="admin-cover-upload__progress-bar"
                        style={{ width: `${coverUploadProgress}%` }}
                      />
                    </div>
                  )}

                  <span className="admin-cover-upload__hint">
                    Drag &amp; drop a cover photo here or click <strong>Upload</strong> — it will
                    instantly upload to the cloud and load the URL automatically.
                  </span>
                </div>

                {formData.cover_image && (
                  <div className="admin-cover-upload__preview">
                    {coverPreviewError ? (
                      <div className="admin-cover-upload__preview-error">
                        <span>Preview failed</span>
                        <small>Check URL / Drive sharing</small>
                      </div>
                    ) : (
                      <img
                        src={normalizeImageUrl(formData.cover_image)}
                        alt="Event cover preview"
                        referrerPolicy="no-referrer"
                        onError={() => setCoverPreviewError(true)}
                        onLoad={() => setCoverPreviewError(false)}
                      />
                    )}
                  </div>
                )}
              </div>
              {renderFieldError('cover_image')}
            </div>

            <div className="admin-form-field">
              <label htmlFor="ev-desc">Event Description</label>
              <textarea
                id="ev-desc"
                name="description"
                rows="3"
                placeholder="Editorial notes, lighting setup, or schedule overview..."
                value={formData.description}
                onChange={handleChange}
              />
              {renderFieldError('description')}
            </div>

            {/* Guest Access & Auto-Expiry Controls */}
            <div className="admin-form-section admin-form-section--highlight">
              <h4 className="admin-form-section__title">🛡️ Guest QR Access &amp; Auto-Expiry Controls</h4>
              <p className="admin-form-section__desc">
                Control whether guests scanning the QR code can access and search the photo gallery, or set an automated expiry schedule.
              </p>

              <div className="admin-form-checkboxes">
                <label className="admin-form-checkbox-label">
                  <input
                    type="checkbox"
                    name="guest_access_blocked"
                    checked={formData.guest_access_blocked}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, guest_access_blocked: e.target.checked }))
                    }
                  />
                  <span>
                    <strong>Block Guest Access</strong> — Restrict guests from viewing/searching photos (archival / internal review mode).
                  </span>
                </label>

                <label className="admin-form-checkbox-label">
                  <input
                    type="checkbox"
                    name="auto_expiry_enabled"
                    checked={formData.auto_expiry_enabled}
                    onChange={(e) => {
                      const checked = e.target.checked
                      setFormData((prev) => {
                        let expiresAt = prev.guest_access_expires_at
                        if (checked && !expiresAt) {
                          const base = prev.event_date ? new Date(prev.event_date) : new Date()
                          base.setDate(base.getDate() + 14)
                          expiresAt = base.toISOString().slice(0, 16)
                        }
                        return {
                          ...prev,
                          auto_expiry_enabled: checked,
                          guest_access_expires_at: expiresAt,
                        }
                      })
                    }}
                  />
                  <span>
                    <strong>Enable Auto-Expiry for Guest Access</strong> — Automatically conclude guest access after a set time.
                  </span>
                </label>

                <label className="admin-form-checkbox-label">
                  <input
                    type="checkbox"
                    name="guest_registration_mandatory"
                    checked={formData.guest_registration_mandatory}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        guest_registration_mandatory: e.target.checked,
                      }))
                    }
                  />
                  <span>
                    <strong>Mandatory Guest Registration</strong> — Require guests to enter their Name &amp; Email before photo matching (if unchecked, registration is optional for email alerts).
                  </span>
                </label>
              </div>

              {formData.auto_expiry_enabled && (
                <div className="admin-form-expiry-config">
                  <label htmlFor="ev-guest-expires">Guest Access Concludes On:</label>
                  <div className="admin-form-expiry-inputs">
                    <input
                      id="ev-guest-expires"
                      name="guest_access_expires_at"
                      type="datetime-local"
                      value={formData.guest_access_expires_at || ''}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          guest_access_expires_at: e.target.value,
                        }))
                      }
                    />
                    <div className="admin-form-expiry-presets">
                      <button
                        type="button"
                        className="btn-preset"
                        onClick={() => {
                          const d = new Date(formData.event_date || new Date())
                          d.setDate(d.getDate() + 7)
                          setFormData((prev) => ({
                            ...prev,
                            guest_access_expires_at: d.toISOString().slice(0, 16),
                          }))
                        }}
                      >
                        +7 Days
                      </button>
                      <button
                        type="button"
                        className="btn-preset"
                        onClick={() => {
                          const d = new Date(formData.event_date || new Date())
                          d.setDate(d.getDate() + 14)
                          setFormData((prev) => ({
                            ...prev,
                            guest_access_expires_at: d.toISOString().slice(0, 16),
                          }))
                        }}
                      >
                        +14 Days
                      </button>
                      <button
                        type="button"
                        className="btn-preset"
                        onClick={() => {
                          const d = new Date(formData.event_date || new Date())
                          d.setDate(d.getDate() + 30)
                          setFormData((prev) => ({
                            ...prev,
                            guest_access_expires_at: d.toISOString().slice(0, 16),
                          }))
                        }}
                      >
                        +30 Days (1 Month)
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="admin-event-form__actions">
              <button type="button" className="btn btn-outline" onClick={closeForm}>
                Cancel
              </button>
              <button type="submit" className="btn btn-gold" disabled={submitting}>
                {submitting
                  ? 'Saving to Database...'
                  : editingId
                    ? 'Save Event Changes'
                    : '⚡ Create & Launch Live Station'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Search & Status Filters */}
      <div className="admin-events__filters">
        <input
          type="search"
          className="admin-events__search"
          placeholder="Search events by name, location, or category..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />

        <div className="admin-events__status-tabs">
          {['All', 'Active', 'Upcoming', 'Archived', 'Draft'].map((st) => (
            <button
              key={st}
              type="button"
              className={`admin-events__tab ${statusFilter === st ? 'is-active' : ''}`}
              onClick={() => setStatusFilter(st)}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Event Listing Table */}
      {loading ? (
        <div className="admin-event-empty">
          <p>Loading studio events from Django API...</p>
        </div>
      ) : (
        <EventTable
          events={filteredEvents}
          onOpenLiveHub={(ev) => setLiveHubEvent(ev)}
          onView={setViewingEvent}
          onEdit={openEditForm}
          onDelete={handleDelete}
          onToggleGuestAccess={handleToggleGuestAccess}
        />
      )}

      {/* Event Detail Modal (View Action) */}
      {viewingEvent && (
        <div className="admin-event-modal" role="dialog" aria-modal="true">
          <div className="admin-event-modal__backdrop" onClick={() => setViewingEvent(null)} />
          <div className="admin-event-modal__dialog">
            <div className="admin-event-modal__media">
              <img
                src={
                  normalizeImageUrl(viewingEvent.cover_image) ||
                  'https://images.unsplash.com/photo-1519225421980-715cb0215aed?auto=format&fit=crop&w=1200&q=85'
                }
                alt={viewingEvent.name}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  e.currentTarget.onerror = null
                  e.currentTarget.src =
                    'https://images.unsplash.com/photo-1519225421980-715cb0215aed?auto=format&fit=crop&w=1200&q=85'
                }}
              />
              <span
                className={`admin-event-status status--${(
                  viewingEvent.status || 'upcoming'
                ).toLowerCase()}`}
              >
                {viewingEvent.status}
              </span>
            </div>
            <div className="admin-event-modal__body">
              <span className="admin-events__eyebrow">
                {viewingEvent.category} &bull; {viewingEvent.event_date}
              </span>
              <h3>{viewingEvent.name}</h3>
              <p className="admin-event-modal__loc">{viewingEvent.location}</p>
              <p className="admin-event-modal__desc">
                {viewingEvent.description || 'No additional description recorded for this event.'}
              </p>
              <div className="admin-event-modal__meta">
                <div>
                  <strong>{viewingEvent.photo_count}</strong>
                  <span>Photographs</span>
                </div>
                <div>
                  <strong>/{viewingEvent.slug}</strong>
                  <span>Archive Slug</span>
                </div>
              </div>
              <div className="admin-event-modal__actions">
                <Link
                  to={`/admin/gallery?event=${viewingEvent.id}`}
                  className="btn btn-gold"
                >
                  Manage Photos ({viewingEvent.photo_count ?? 0})
                </Link>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => {
                    const ev = viewingEvent
                    setViewingEvent(null)
                    openEditForm(ev)
                  }}
                >
                  Edit Event
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setViewingEvent(null)}
                >
                  Close Preview
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Live Station Hub Modal (One-Click QR & Live Photo Dropzone) */}
      {liveHubEvent && (
        <LiveEventHubModal
          event={liveHubEvent}
          onClose={() => setLiveHubEvent(null)}
          onEventUpdated={(count) => {
            if (typeof count === 'number' && liveHubEvent) {
              setEvents((prev) =>
                prev.map((ev) => (ev.id === liveHubEvent.id ? { ...ev, photo_count: count } : ev))
              )
              setLiveHubEvent((prev) => (prev ? { ...prev, photo_count: count } : null))
            }
          }}
        />
      )}

      {/* Interactive Map & Geolocation Location Picker Modal */}
      <LocationPickerModal
        isOpen={locationPickerOpen}
        onClose={() => setLocationPickerOpen(false)}
        initialLocation={formData.location}
        onSelectLocation={(pickedLocation) => {
          setFormData((prev) => ({ ...prev, location: pickedLocation }))
        }}
      />
    </div>
  )
}

export default AdminEvents

