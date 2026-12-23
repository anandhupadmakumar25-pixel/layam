import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import PhotoUploader from '../components/PhotoUploader.jsx'
import PhotoGrid from '../components/PhotoGrid.jsx'
import PhotoLightboxModal from '../components/PhotoLightboxModal.jsx'
import {
  deletePhoto,
  exportEventFavorites,
  fetchEventPhotos,
  fetchEvents,
  shiftEventPhotos,
} from '../../services/api.js'
import { useAuth } from '../../hooks/useAuth.jsx'
import { useGallerySocket } from '../../hooks/useGallerySocket.js'
import './AdminGallery.css'

const PAGE_SIZE = 24

function AdminGallery() {
  const { isSuperAdmin } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [events, setEvents] = useState([])
  const [eventsLoading, setEventsLoading] = useState(true)
  const [selectedEventId, setSelectedEventId] = useState(() => {
    const param = searchParams.get('event')
    return param ? Number(param) : null
  })

  const [photos, setPhotos] = useState([])
  const [photosLoading, setPhotosLoading] = useState(false)
  const [totalCount, setTotalCount] = useState(0)
  const [totalEventPhotos, setTotalEventPhotos] = useState(0)
  const [filterFavorites, setFilterFavorites] = useState(false)
  const [totalFavorites, setTotalFavorites] = useState(0)
  const [exportingFavorites, setExportingFavorites] = useState(false)
  const [page, setPage] = useState(1)
  const [searchQuery, setSearchQuery] = useState('')
  const [ordering, setOrdering] = useState('-uploaded_at')

  const [selectedPhoto, setSelectedPhoto] = useState(null)
  const [feedback, setFeedback] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [liveToast, setLiveToast] = useState(null)

  // Super Admin Photo Shifting State
  const [selectedPhotoIds, setSelectedPhotoIds] = useState([])
  const [targetShiftEventId, setTargetShiftEventId] = useState('')
  const [shifting, setShifting] = useState(false)
  const [shiftConfirmModal, setShiftConfirmModal] = useState(null)

  // Real-time WebSocket connection: Ingested camera photos appear automatically!
  const { isConnected: isLiveConnected } = useGallerySocket(selectedEventId, {
    onPhotoIngested: (newPhoto, meta) => {
      if (!newPhoto) return
      setPhotos((prev) => {
        if (prev.some((p) => p.id === newPhoto.id)) return prev
        return [newPhoto, ...prev]
      })
      setTotalCount((prev) => prev + 1)
      setTotalEventPhotos((prev) => {
        const next = typeof meta?.photo_count === 'number' ? meta.photo_count : prev + 1
        setEvents((prevEvents) =>
          prevEvents.map((ev) =>
            ev.id === selectedEventId ? { ...ev, photo_count: next } : ev
          )
        )
        return next
      })
      setLiveToast(`New photo uploaded: ${newPhoto.original_filename}`)
      setTimeout(() => setLiveToast(null), 4500)
    },
    onPhotoDeleted: (photoId, meta) => {
      setPhotos((prev) => prev.filter((p) => p.id !== photoId))
      setTotalCount((prev) => Math.max(0, prev - 1))
      setTotalEventPhotos((prev) => {
        const next = typeof meta?.photo_count === 'number' ? meta.photo_count : Math.max(0, prev - 1)
        setEvents((prevEvents) =>
          prevEvents.map((ev) =>
            ev.id === selectedEventId ? { ...ev, photo_count: next } : ev
          )
        )
        return next
      })
    },
  })

  // 1. Load Events list
  const loadEventsList = useCallback(async () => {
    setEventsLoading(true)
    try {
      const data = await fetchEvents()
      const list = Array.isArray(data) ? data : []
      setEvents(list)

      if (list.length > 0) {
        const paramId = Number(searchParams.get('event'))
        const matching = list.find((ev) => ev.id === paramId)
        if (matching) {
          setSelectedEventId(matching.id)
        } else if (!selectedEventId || !list.some((ev) => ev.id === selectedEventId)) {
          setSelectedEventId(list[0].id)
        }
      }
    } catch (err) {
      setErrorMsg(err.message || 'Unable to load studio events.')
    } finally {
      setEventsLoading(false)
    }
  }, [searchParams, selectedEventId])

  useEffect(() => {
    loadEventsList()
  }, [loadEventsList])

  // 2. Load Photographs for selected Event
  const loadEventPhotos = useCallback(async () => {
    if (!selectedEventId) return
    setPhotosLoading(true)
    setErrorMsg('')
    try {
      const data = await fetchEventPhotos(selectedEventId, {
        page,
        pageSize: PAGE_SIZE,
        search: searchQuery,
        ordering,
        favorited: filterFavorites,
      })
      setPhotos(data.results || [])
      setTotalCount(data.count || 0)
      setTotalFavorites(data.total_favorites ?? 0)
      const eventTotal =
        typeof data.total_event_photos === 'number' ? data.total_event_photos : data.count || 0
      setTotalEventPhotos(eventTotal)

      // Keep local event dropdown count synchronized
      setEvents((prev) =>
        prev.map((ev) =>
          ev.id === selectedEventId ? { ...ev, photo_count: eventTotal } : ev
        )
      )
    } catch (err) {
      setErrorMsg(err.message || 'Unable to load photographs for this event.')
    } finally {
      setPhotosLoading(false)
    }
  }, [selectedEventId, page, searchQuery, ordering, filterFavorites])

  useEffect(() => {
    loadEventPhotos()
  }, [loadEventPhotos])

  const handleExportLightroom = async () => {
    if (!selectedEventId) return
    setExportingFavorites(true)
    setErrorMsg('')
    try {
      const textContent = await exportEventFavorites(selectedEventId, 'txt')
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(textContent)
      }
      const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8' })
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = `lightroom_favorites_${activeEvent?.slug || 'event'}.txt`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      setFeedback(
        '📥 Exported album favorites and copied filenames to clipboard! Ready to paste into Adobe Lightroom.'
      )
    } catch (err) {
      setErrorMsg(err.message || 'Failed to export favorite filenames.')
    } finally {
      setExportingFavorites(false)
    }
  }

  const handleSelectEvent = (e) => {
    const nextId = Number(e.target.value)
    setSelectedEventId(nextId)
    setSelectedPhotoIds([])
    setTargetShiftEventId('')
    setShiftConfirmModal(null)
    setPage(1)
    setFeedback('')
    setSearchParams({ event: String(nextId) })
  }

  // Super Admin Photo Selection Handlers
  const pagePhotoIds = photos.map((p) => p.id)
  const isAllPageSelected =
    pagePhotoIds.length > 0 &&
    pagePhotoIds.every((id) => selectedPhotoIds.includes(id))

  const handleToggleSelectPhoto = (photoId) => {
    setSelectedPhotoIds((prev) =>
      prev.includes(photoId)
        ? prev.filter((id) => id !== photoId)
        : [...prev, photoId]
    )
  }

  const handleToggleSelectAllPage = () => {
    if (isAllPageSelected) {
      setSelectedPhotoIds((prev) =>
        prev.filter((id) => !pagePhotoIds.includes(id))
      )
    } else {
      setSelectedPhotoIds((prev) =>
        Array.from(new Set([...prev, ...pagePhotoIds]))
      )
    }
  }

  const handleInitiateShift = (shiftAll = false) => {
    if (!targetShiftEventId) {
      setErrorMsg('Please select a destination event from the dropdown to shift photographs.')
      return
    }
    if (Number(targetShiftEventId) === selectedEventId) {
      setErrorMsg('Destination event must be different from the active event.')
      return
    }
    const count = shiftAll ? totalCount : selectedPhotoIds.length
    if (count === 0) {
      setErrorMsg(
        shiftAll
          ? 'This event gallery has no photographs to shift.'
          : 'Please select at least one photograph to shift using the photo checkboxes below.'
      )
      return
    }
    const targetEventObj = events.find((ev) => ev.id === Number(targetShiftEventId))
    setShiftConfirmModal({
      shiftAll,
      count,
      targetEvent: targetEventObj,
    })
  }

  const handleConfirmShift = async () => {
    if (!shiftConfirmModal || !selectedEventId) return
    const { shiftAll, count, targetEvent } = shiftConfirmModal
    setShifting(true)
    setErrorMsg('')
    setFeedback('')
    try {
      const res = await shiftEventPhotos(selectedEventId, {
        target_event_id: targetEvent.id,
        photo_ids: shiftAll ? [] : selectedPhotoIds,
        shift_all: shiftAll,
      })
      setShiftConfirmModal(null)
      setSelectedPhotoIds([])
      setTargetShiftEventId('')
      setFeedback(
        res.message ||
          `✓ Successfully shifted ${res.shifted_count || count} photograph(s) from "${activeEvent?.name}" to "${targetEvent.name}".`
      )
      loadEventPhotos()
      loadEventsList()
    } catch (err) {
      setErrorMsg(err.message || 'Failed to shift photographs to destination event.')
    } finally {
      setShifting(false)
    }
  }

  const handleUploadComplete = (result) => {
    setPage(1)
    loadEventPhotos()
    if (result?.uploaded_count > 0) {
      setFeedback(
        `Ingested ${result.uploaded_count} photograph${
          result.uploaded_count === 1 ? '' : 's'
        } into the event gallery.`
      )
    }
  }

  const handleDeletePhoto = async (photo) => {
    const confirmed = window.confirm(
      `Permanently delete photograph "${photo.original_filename}" and its stored files?`
    )
    if (!confirmed) return

    setFeedback('')
    setErrorMsg('')
    try {
      await deletePhoto(photo.id)
      if (selectedPhoto?.id === photo.id) {
        setSelectedPhoto(null)
      }
      setFeedback(`Deleted photograph "${photo.original_filename}".`)
      loadEventPhotos()
    } catch (err) {
      setErrorMsg(err.message || 'Unable to delete photograph.')
    }
  }

  const activeEvent = events.find((ev) => ev.id === selectedEventId) || null
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))

  if (eventsLoading) {
    return (
      <div className="admin-gallery-page">
        <div className="photo-grid-empty">
          <p>Loading studio events and gallery engine...</p>
        </div>
      </div>
    )
  }

  if (events.length === 0) {
    return (
      <div className="admin-gallery-page">
        <div className="photo-grid-empty">
          <h3>No Studio Events Available</h3>
          <p>Create an event first before uploading photographs to its archive.</p>
          <div style={{ marginTop: '1.5rem' }}>
            <Link to="/admin/events?action=new" className="btn btn-primary">
              + Create First Event
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="admin-gallery-page">
      {/* 1. Event Selector Bar */}
      <section className="admin-gallery__selector-card">
        <div className="admin-gallery__selector-info">
          <span className="admin-gallery__eyebrow">Active Event Archive</span>
          <h2>{activeEvent ? activeEvent.name : 'Select an Event'}</h2>
          {activeEvent && (
            <p className="admin-gallery__event-meta">
              {activeEvent.event_date} &bull; {activeEvent.location} &bull;{' '}
              <strong>{totalEventPhotos}</strong> cataloged photographs
              {isLiveConnected && (
                <span className="admin-gallery__live-badge" title="Real-time WebSocket connected">
                  <span className="live-dot" /> Live Sync Active
                </span>
              )}
            </p>
          )}
        </div>

        <div className="admin-gallery__selector-controls">
          <label htmlFor="gallery-event-select">Switch Studio Event</label>
          <select
            id="gallery-event-select"
            value={selectedEventId || ''}
            onChange={handleSelectEvent}
            className="admin-gallery__select"
          >
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.name} ({ev.event_date}) — {ev.photo_count ?? 0} frames
              </option>
            ))}
          </select>
        </div>
      </section>

      {feedback && (
        <div className="admin-gallery__feedback" role="status">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback('')}>
            &times;
          </button>
        </div>
      )}

      {liveToast && (
        <div className="admin-gallery__live-toast" role="status">
          <span>⚡ {liveToast}</span>
        </div>
      )}

      {errorMsg && (
        <div className="admin-gallery__error" role="alert">
          {errorMsg}
        </div>
      )}

      {/* 2. Upload Section */}
      <PhotoUploader
        eventId={selectedEventId}
        eventName={activeEvent?.name}
        onUploadComplete={handleUploadComplete}
      />

      {/* 2.5 Super Admin Shift Photos Toolbar */}
      {isSuperAdmin && (
        <section className="admin-gallery__shift-card">
          <div className="admin-gallery__shift-header">
            <div className="admin-gallery__shift-badge">
              <span className="shift-shield-icon">🛡️</span>
              <div>
                <strong className="shift-title">Super Admin: Shift Photographs Between Galleries</strong>
                <p className="admin-gallery__shift-sub">
                  Select destination event to move selected frames or entire gallery archive.
                </p>
              </div>
            </div>

            {selectedPhotoIds.length > 0 && (
              <span className="admin-gallery__shift-selection-pill">
                ✓ {selectedPhotoIds.length} frame{selectedPhotoIds.length === 1 ? '' : 's'} selected
              </span>
            )}
          </div>

          <div className="admin-gallery__shift-controls">
            <div className="admin-gallery__shift-select-group">
              <label htmlFor="shift-target-event">Destination Event</label>
              <select
                id="shift-target-event"
                className="admin-gallery__select admin-gallery__shift-select"
                value={targetShiftEventId}
                onChange={(e) => {
                  setTargetShiftEventId(e.target.value ? Number(e.target.value) : '')
                  setErrorMsg('')
                }}
                disabled={shifting}
              >
                <option value="">-- Choose Destination Event --</option>
                {events
                  .filter((ev) => ev.id !== selectedEventId)
                  .map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.name} ({ev.event_date}) — {ev.photo_count ?? 0} frames
                    </option>
                  ))}
              </select>
            </div>

            <div className="admin-gallery__shift-buttons">
              <button
                type="button"
                className="btn btn-primary admin-gallery__shift-btn"
                disabled={
                  shifting ||
                  !targetShiftEventId ||
                  selectedPhotoIds.length === 0
                }
                onClick={() => handleInitiateShift(false)}
                title={
                  selectedPhotoIds.length === 0
                    ? 'Check boxes on photos in the grid below to shift selected frames'
                    : `Shift ${selectedPhotoIds.length} selected photograph(s) to destination event`
                }
              >
                {shifting ? 'Shifting...' : `⇄ Shift Selected (${selectedPhotoIds.length})`}
              </button>

              <button
                type="button"
                className="btn btn-outline admin-gallery__shift-btn-all"
                disabled={shifting || !targetShiftEventId || totalCount === 0}
                onClick={() => handleInitiateShift(true)}
                title={`Shift all ${totalCount} photographs from "${activeEvent?.name}" to destination event`}
              >
                {shifting ? 'Shifting...' : `⇄ Shift All Gallery (${totalCount})`}
              </button>
            </div>
          </div>

          <div className="admin-gallery__shift-quick-actions">
            <button
              type="button"
              className="admin-gallery__quick-btn"
              onClick={handleToggleSelectAllPage}
              disabled={photos.length === 0}
            >
              {isAllPageSelected ? '✕ Deselect Page' : '✓ Select All on Page'}
            </button>
            {selectedPhotoIds.length > 0 && (
              <button
                type="button"
                className="admin-gallery__quick-btn admin-gallery__quick-btn--clear"
                onClick={() => setSelectedPhotoIds([])}
              >
                ✕ Clear Selection
              </button>
            )}
            <span className="admin-gallery__quick-hint">
              💡 Check individual photos on the grid below to shift specific frames, or use "Shift All Gallery".
            </span>
          </div>
        </section>
      )}

      {/* 3. Gallery Controls */}
      <section className="admin-gallery__controls">
        <div className="admin-gallery__controls-left">
          <h3>
            Event Photographs{' '}
            <span className="admin-gallery__count-pill">{totalCount} shown</span>
          </h3>

          <div className="admin-gallery__filter-buttons">
            <button
              type="button"
              className={`admin-gallery__filter-btn ${!filterFavorites ? 'is-active' : ''}`}
              onClick={() => {
                setFilterFavorites(false)
                setPage(1)
              }}
            >
              All Frames ({totalEventPhotos})
            </button>
            <button
              type="button"
              className={`admin-gallery__filter-btn admin-gallery__filter-btn--fav ${
                filterFavorites ? 'is-active' : ''
              }`}
              onClick={() => {
                setFilterFavorites((prev) => !prev)
                setPage(1)
              }}
              title="Filter photos selected for album print by clients/guests"
            >
              ❤️ Favorited for Album ({totalFavorites})
            </button>
          </div>
        </div>

        <div className="admin-gallery__controls-right">
          <button
            type="button"
            className="btn btn-outline admin-gallery__export-lr-btn"
            onClick={handleExportLightroom}
            disabled={exportingFavorites || totalFavorites === 0}
            title="Download .txt file and copy filenames to clipboard for Adobe Lightroom"
          >
            {exportingFavorites
              ? 'Exporting...'
              : `📥 Export Lightroom List (${totalFavorites})`}
          </button>

          <input
            type="search"
            className="admin-gallery__search"
            placeholder="Search by filename..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value)
              setPage(1)
            }}
          />

          <select
            className="admin-gallery__sort"
            value={ordering}
            onChange={(e) => {
              setOrdering(e.target.value)
              setPage(1)
            }}
            aria-label="Sort photographs"
          >
            <option value="-uploaded_at">Newest Uploaded First</option>
            <option value="uploaded_at">Oldest Uploaded First</option>
            <option value="original_filename">Filename (A &ndash; Z)</option>
            <option value="-original_filename">Filename (Z &ndash; A)</option>
            <option value="-file_size">Largest File Size</option>
          </select>

          <button
            type="button"
            className="btn btn-outline admin-gallery__refresh-btn"
            onClick={loadEventPhotos}
          >
            Refresh
          </button>
        </div>
      </section>

      {/* 4. Photo Gallery Grid */}
      <PhotoGrid
        photos={photos}
        loading={photosLoading}
        onSelectPhoto={setSelectedPhoto}
        onDeletePhoto={handleDeletePhoto}
        page={page}
        totalPages={totalPages}
        onPageChange={setPage}
        selectable={isSuperAdmin}
        selectedPhotoIds={selectedPhotoIds}
        onToggleSelectPhoto={handleToggleSelectPhoto}
      />

      {/* 5. High-Res Lightbox Preview */}
      <PhotoLightboxModal
        photo={selectedPhoto}
        onClose={() => setSelectedPhoto(null)}
        onDelete={handleDeletePhoto}
      />

      {/* 6. Super Admin Photo Shift Confirmation Modal */}
      {shiftConfirmModal && (
        <div className="admin-gallery-modal-overlay" role="dialog" aria-modal="true">
          <div className="admin-gallery-modal">
            <div className="admin-gallery-modal__header">
              <span className="admin-gallery-modal__icon">⇄</span>
              <h3>Confirm Photo Shift</h3>
            </div>
            <div className="admin-gallery-modal__body">
              <p>
                Are you sure you want to shift{' '}
                <strong>
                  {shiftConfirmModal.shiftAll
                    ? `all ${shiftConfirmModal.count} photographs`
                    : `${shiftConfirmModal.count} selected photograph${
                        shiftConfirmModal.count === 1 ? '' : 's'
                      }`}
                </strong>{' '}
                from this event?
              </p>
              <div className="admin-gallery-modal__route">
                <div className="admin-gallery-modal__route-from">
                  <span className="route-tag">FROM</span>
                  <strong>{activeEvent?.name}</strong>
                  <small>{activeEvent?.event_date}</small>
                </div>
                <span className="admin-gallery-modal__route-arrow">&rarr;</span>
                <div className="admin-gallery-modal__route-to">
                  <span className="route-tag route-tag--to">TO</span>
                  <strong>{shiftConfirmModal.targetEvent?.name}</strong>
                  <small>{shiftConfirmModal.targetEvent?.event_date}</small>
                </div>
              </div>
              <p className="admin-gallery-modal__note">
                ⚠️ All biometric indexing, facial recognition associations, and stored files will be safely updated to the destination event.
              </p>
            </div>
            <div className="admin-gallery-modal__footer">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setShiftConfirmModal(null)}
                disabled={shifting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary admin-gallery-modal__confirm-btn"
                onClick={handleConfirmShift}
                disabled={shifting}
              >
                {shifting ? 'Shifting Photos...' : 'Confirm & Shift Now'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default AdminGallery
