import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchEventPhotos, fetchEvents, uploadEventPhotos } from '../../services/api.js'
import './AdminAlbumViewer.css'

const PAGE_SIZE = 32

/* ─── Utility ─────────────────────────────────────────────── */
function formatEventDate(dateStr) {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  if (isNaN(d)) return dateStr
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
}

function fmtSize(bytes) {
  if (!bytes) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/* ─── Lightbox ─────────────────────────────────────────────── */
function Lightbox({ photos, index, onClose, onNavigate, slideshowActive }) {
  const photo = photos[index]

  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = '' }
  }, [])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') onNavigate(1)
      if (e.key === 'ArrowLeft') onNavigate(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, onNavigate])

  if (!photo) return null

  return (
    <div className="av-lightbox" onClick={onClose} role="dialog" aria-modal="true">
      <div className="av-lightbox__inner" onClick={(e) => e.stopPropagation()}>
        <div className="av-lightbox__topbar">
          <span className="av-lightbox__counter">
            {index + 1} <span className="av-lightbox__of">of</span> {photos.length}
            {slideshowActive && <span className="av-lightbox__ss-badge">▶ Slideshow</span>}
          </span>
          <div className="av-lightbox__actions">
            <a
              href={photo.image}
              download={photo.original_filename || 'photo.jpg'}
              className="av-lightbox__btn"
              title="Download full resolution"
              onClick={(e) => e.stopPropagation()}
              target="_blank"
              rel="noreferrer"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              Download
            </a>
            <button className="av-lightbox__btn av-lightbox__close" onClick={onClose} title="Close (Esc)">
              ✕
            </button>
          </div>
        </div>

        <div className="av-lightbox__img-wrap">
          {index > 0 && (
            <button className="av-lightbox__nav av-lightbox__nav--prev" onClick={() => onNavigate(-1)} title="Previous (←)">
              ‹
            </button>
          )}
          <img
            src={photo.image}
            alt={photo.original_filename || 'Photo'}
            className="av-lightbox__img"
            draggable={false}
            key={photo.id}
          />
          {index < photos.length - 1 && (
            <button className="av-lightbox__nav av-lightbox__nav--next" onClick={() => onNavigate(1)} title="Next (→)">
              ›
            </button>
          )}
        </div>

        <div className="av-lightbox__meta">
          {photo.original_filename && <span>{photo.original_filename}</span>}
          {photo.file_size && <span>{fmtSize(photo.file_size)}</span>}
          {(photo.image_width && photo.image_height) && (
            <span>{photo.image_width} × {photo.image_height}</span>
          )}
        </div>
      </div>
    </div>
  )
}

/* ─── Photo Card ───────────────────────────────────────────── */
function PhotoCard({ photo, index, onOpen }) {
  const thumb = photo.thumbnail || photo.image
  return (
    <div className="av-photo-card" onClick={() => onOpen(index)}>
      <div className="av-photo-card__img-wrap">
        <img
          src={thumb}
          alt={photo.original_filename || 'Photo'}
          className="av-photo-card__img"
          loading="lazy"
          decoding="async"
        />
        <div className="av-photo-card__overlay">
          <span className="av-photo-card__zoom-icon">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          </span>
          <a
            href={photo.image}
            download={photo.original_filename || 'photo.jpg'}
            className="av-photo-card__dl-btn"
            title="Download"
            onClick={(e) => e.stopPropagation()}
            target="_blank"
            rel="noreferrer"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          </a>
        </div>
      </div>
    </div>
  )
}

/* ─── Skeleton ─────────────────────────────────────────────── */
function SkeletonGrid() {
  return (
    <div className="av-grid">
      {Array.from({ length: 16 }).map((_, i) => (
        <div key={i} className="av-photo-card av-photo-card--skeleton">
          <div className="av-photo-card__img-wrap av-skeleton-pulse" style={{ paddingBottom: `${[75, 60, 90, 66, 80][i % 5]}%` }} />
        </div>
      ))}
    </div>
  )
}

/* ─── Folder Upload Panel ──────────────────────────────────── */
function FolderUploadPanel({ eventId, eventName, onUploadComplete }) {
  const folderInputRef = useRef(null)
  const fileInputRef = useRef(null)
  const [files, setFiles] = useState([])
  const [dragActive, setDragActive] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [report, setReport] = useState(null)
  const [error, setError] = useState('')

  const addFiles = (fileList) => {
    if (!fileList?.length) return
    setReport(null)
    setError('')
    const imgs = Array.from(fileList).filter(
      (f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|tiff?)$/i.test(f.name)
    )
    setFiles((prev) => {
      const existing = new Set(prev.map((f) => f.name + f.size))
      return [...prev, ...imgs.filter((f) => !existing.has(f.name + f.size))]
    })
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setDragActive(false)
    if (uploading) return
    addFiles(e.dataTransfer?.files)
  }

  const handleUpload = async () => {
    if (!eventId || files.length === 0 || uploading) return
    setUploading(true)
    setProgress(5)
    setError('')
    setReport(null)
    try {
      const result = await uploadEventPhotos(eventId, files, (pct) => setProgress(pct))
      setReport({
        ok: result.uploaded_count ?? 0,
        fail: result.failed_count ?? 0,
        failed: result.failed ?? [],
      })
      setFiles([])
      if ((result.uploaded_count ?? 0) > 0) onUploadComplete?.()
    } catch (err) {
      setError(err?.message || 'Upload failed. Please try again.')
    } finally {
      setUploading(false)
      setProgress(0)
    }
  }

  const totalSize = files.reduce((s, f) => s + f.size, 0)

  return (
    <div className="av-upload-panel">
      <div className="av-upload-panel__header">
        <svg className="av-upload-panel__icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/><line x1="12" y1="11" x2="12" y2="17"/><polyline points="9 14 12 11 15 14"/></svg>
        <span className="av-upload-panel__title">Upload Photos</span>
        {eventName && <span className="av-upload-panel__event">→ {eventName}</span>}
      </div>

      {/* Drop zone */}
      <div
        className={`av-dropzone ${dragActive ? 'av-dropzone--active' : ''} ${uploading ? 'av-dropzone--disabled' : ''}`}
        onDragOver={(e) => { e.preventDefault(); if (!uploading) setDragActive(true) }}
        onDragLeave={(e) => { e.preventDefault(); setDragActive(false) }}
        onDrop={handleDrop}
        onClick={() => !uploading && fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter') fileInputRef.current?.click() }}
        aria-label="Drop photos or click to browse"
      >
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="av-dropzone__icon"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
        <p className="av-dropzone__label">
          {dragActive ? 'Release to add photos' : 'Drag & drop photos here, or click to browse'}
        </p>
        <p className="av-dropzone__sub">Supports JPEG, PNG, WEBP, HEIC</p>

        {/* hidden file inputs */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          style={{ display: 'none' }}
          onChange={(e) => addFiles(e.target.files)}
          onClick={(e) => e.stopPropagation()}
        />
        <input
          ref={folderInputRef}
          type="file"
          accept="image/*"
          multiple
          // @ts-ignore – non-standard but widely supported
          webkitdirectory="true"
          style={{ display: 'none' }}
          onChange={(e) => addFiles(e.target.files)}
          onClick={(e) => e.stopPropagation()}
        />
      </div>

      {/* Folder button */}
      <button
        className="av-folder-btn"
        onClick={() => folderInputRef.current?.click()}
        disabled={uploading}
        type="button"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
        Upload Entire Folder
      </button>

      {/* Queue */}
      {files.length > 0 && (
        <div className="av-queue">
          <div className="av-queue__header">
            <span>{files.length} photo{files.length !== 1 ? 's' : ''} queued · {fmtSize(totalSize)}</span>
            <button className="av-queue__clear" onClick={() => setFiles([])} disabled={uploading}>Clear all</button>
          </div>
          <div className="av-queue__list">
            {files.slice(0, 8).map((f, i) => (
              <div key={i} className="av-queue__item">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
                <span className="av-queue__name">{f.name}</span>
                <span className="av-queue__size">{fmtSize(f.size)}</span>
              </div>
            ))}
            {files.length > 8 && (
              <div className="av-queue__more">+{files.length - 8} more files</div>
            )}
          </div>

          {/* Progress */}
          {uploading && (
            <div className="av-upload-progress">
              <div className="av-upload-progress__bar" style={{ width: `${progress}%` }} />
              <span className="av-upload-progress__label">{progress}%</span>
            </div>
          )}

          <button
            className="av-upload-btn"
            onClick={handleUpload}
            disabled={uploading || !eventId}
          >
            {uploading ? `Uploading… ${progress}%` : `Upload ${files.length} Photo${files.length !== 1 ? 's' : ''}`}
          </button>
        </div>
      )}

      {/* Error */}
      {error && <p className="av-upload-error">{error}</p>}

      {/* Report */}
      {report && (
        <div className={`av-upload-report ${report.fail > 0 ? 'av-upload-report--warn' : 'av-upload-report--ok'}`}>
          <span>✓ {report.ok} uploaded successfully</span>
          {report.fail > 0 && <span>✕ {report.fail} failed</span>}
        </div>
      )}
    </div>
  )
}

/* ─── Main Component ───────────────────────────────────────── */
export default function AdminAlbumViewer() {
  const [events, setEvents] = useState([])
  const [eventsLoading, setEventsLoading] = useState(true)
  const [selectedEventId, setSelectedEventId] = useState(null)
  const selectedEvent = events.find((e) => e.id === selectedEventId) || null

  const [photos, setPhotos] = useState([])
  const [photosLoading, setPhotosLoading] = useState(false)
  const [totalCount, setTotalCount] = useState(0)
  const [page, setPage] = useState(1)
  const [filterFav, setFilterFav] = useState(false)
  const [search, setSearch] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [showUpload, setShowUpload] = useState(false)

  const [lightboxIndex, setLightboxIndex] = useState(null)
  const [slideshowActive, setSlideshowActive] = useState(false)
  const slideshowRef = useRef(null)
  const [refreshTick, setRefreshTick] = useState(0)

  const hasMore = photos.length < totalCount

  /* ── Load events ── */
  useEffect(() => {
    setEventsLoading(true)
    fetchEvents({ forSelector: true })
      .then((data) => {
        const list = Array.isArray(data) ? data : data.results ?? []
        setEvents(list)
        if (list.length > 0) setSelectedEventId((prev) => prev ?? list[0].id)
      })
      .catch(() => {})
      .finally(() => setEventsLoading(false))
  }, []) // eslint-disable-line

  /* ── Load photos ── */
  const loadPhotos = useCallback(
    async (pg = 1, append = false) => {
      if (!selectedEventId) return
      setPhotosLoading(true)
      try {
        const data = await fetchEventPhotos(selectedEventId, {
          page: pg,
          pageSize: PAGE_SIZE,
          search,
          ordering: '-uploaded_at',
          favorited: filterFav,
        })
        const results = data.results ?? []
        setPhotos((prev) => (append ? [...prev, ...results] : results))
        setTotalCount(data.count ?? results.length)
        setPage(pg)
      } catch { /* silent */ }
      finally { setPhotosLoading(false) }
    },
    [selectedEventId, search, filterFav, refreshTick] // eslint-disable-line
  )

  useEffect(() => {
    setPhotos([])
    setTotalCount(0)
    setPage(1)
    loadPhotos(1, false)
  }, [loadPhotos])

  /* ── Slideshow ── */
  useEffect(() => {
    if (slideshowActive && photos.length > 0) {
      slideshowRef.current = setInterval(() => {
        setLightboxIndex((prev) => (prev === null ? 0 : (prev + 1) % photos.length))
      }, 3500)
    } else {
      clearInterval(slideshowRef.current)
    }
    return () => clearInterval(slideshowRef.current)
  }, [slideshowActive, photos.length])

  const handleLightboxNav = useCallback(
    (dir) => setLightboxIndex((prev) => {
      if (prev === null) return 0
      const next = prev + dir
      return (next < 0 || next >= photos.length) ? prev : next
    }),
    [photos.length]
  )

  const handleCloseLightbox = useCallback(() => {
    setLightboxIndex(null)
    setSlideshowActive(false)
  }, [])

  const handleUploadComplete = () => {
    setShowUpload(false)
    setRefreshTick((t) => t + 1)
  }

  const coverUrl = selectedEvent?.cover_image || null

  /* ── Render ── */
  return (
    <div className="av-root">

      {/* ══ TOP NAV BAR ══ */}
      <div className="av-topbar">
        <div className="av-topbar__brand">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
          Album Viewer
        </div>

        <div className="av-topbar__center">
          {eventsLoading ? (
            <div className="av-skeleton-pulse av-skeleton-select" />
          ) : (
            <select
              className="av-event-select"
              value={selectedEventId ?? ''}
              onChange={(e) => {
                setSelectedEventId(Number(e.target.value))
                setFilterFav(false)
                setSearch('')
                setSearchInput('')
                setShowUpload(false)
              }}
            >
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>{ev.name}</option>
              ))}
            </select>
          )}
        </div>

        <div className="av-topbar__right">
          {selectedEvent && (
            <button
              className={`av-topbar__upload-btn ${showUpload ? 'av-topbar__upload-btn--active' : ''}`}
              onClick={() => setShowUpload((v) => !v)}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              {showUpload ? 'Close Upload' : 'Upload Photos'}
            </button>
          )}
        </div>
      </div>

      {/* ══ UPLOAD PANEL (slide down) ══ */}
      {showUpload && selectedEvent && (
        <FolderUploadPanel
          eventId={selectedEventId}
          eventName={selectedEvent.name}
          onUploadComplete={handleUploadComplete}
        />
      )}

      {/* ══ COVER HERO ══ */}
      {selectedEvent ? (
        <div
          className="av-cover"
          style={coverUrl ? { backgroundImage: `url('${coverUrl}')` } : {}}
        >
          <div className="av-cover__overlay" />
          <div className="av-cover__content">
            <p className="av-cover__studio">LAYAM WEDDING CINEMAS</p>
            <h1 className="av-cover__title">{selectedEvent.name}</h1>
            {selectedEvent.event_date && (
              <p className="av-cover__date">
                {formatEventDate(selectedEvent.event_date)}
                {selectedEvent.location && <> &nbsp;·&nbsp; {selectedEvent.location}</>}
              </p>
            )}
            {totalCount > 0 && (
              <div className="av-cover__meta-row">
                <span className="av-cover__badge">{totalCount.toLocaleString()} Photos</span>
              </div>
            )}
          </div>
        </div>
      ) : (
        !eventsLoading && (
          <div className="av-cover av-cover--empty">
            <div className="av-cover__content">
              <p className="av-cover__studio">LAYAM WEDDING CINEMAS</p>
              <h1 className="av-cover__title">Select an Event</h1>
              <p className="av-cover__date">Choose an event from the dropdown above</p>
            </div>
          </div>
        )
      )}

      {/* ══ FILTER BAR ══ */}
      {selectedEvent && (
        <div className="av-filterbar">
          <div className="av-filterbar__tabs">
            <button
              className={`av-pill ${!filterFav ? 'av-pill--active' : ''}`}
              onClick={() => setFilterFav(false)}
            >
              All Photos {!filterFav && totalCount > 0 && <span className="av-pill__count">{totalCount}</span>}
            </button>
            <button
              className={`av-pill ${filterFav ? 'av-pill--active' : ''}`}
              onClick={() => setFilterFav(true)}
            >
              ♥ Favorites
            </button>
          </div>

          <form className="av-filterbar__search" onSubmit={(e) => { e.preventDefault(); setSearch(searchInput) }}>
            <input
              className="av-search-input"
              type="text"
              placeholder="Search by filename…"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
            {searchInput && (
              <button type="button" className="av-search-clear" onClick={() => { setSearchInput(''); setSearch('') }}>✕</button>
            )}
          </form>

          {photos.length > 1 && (
            <button
              className={`av-pill av-pill--slideshow ${slideshowActive ? 'av-pill--ss-active' : ''}`}
              onClick={() => {
                if (slideshowActive) { setSlideshowActive(false); setLightboxIndex(null) }
                else { setSlideshowActive(true); setLightboxIndex(0) }
              }}
            >
              {slideshowActive ? '⏹ Stop' : '▶ Slideshow'}
            </button>
          )}
        </div>
      )}

      {/* ══ PHOTO GRID ══ */}
      <div className="av-body">
        {photosLoading && photos.length === 0 ? (
          <SkeletonGrid />
        ) : photos.length === 0 && !photosLoading ? (
          <div className="av-empty">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" opacity=".25"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
            <p className="av-empty__text">
              {filterFav ? 'No favorites marked for this event.' : 'No photos uploaded yet.'}
            </p>
            {!filterFav && selectedEvent && (
              <button className="av-pill av-pill--active" onClick={() => setShowUpload(true)}>
                Upload Photos
              </button>
            )}
            {filterFav && (
              <button className="av-pill" onClick={() => setFilterFav(false)}>View All Photos</button>
            )}
          </div>
        ) : (
          <>
            <div className="av-grid">
              {photos.map((photo, idx) => (
                <PhotoCard key={photo.id} photo={photo} index={idx} onOpen={setLightboxIndex} />
              ))}
            </div>

            {hasMore && (
              <div className="av-load-more">
                <button
                  className="av-load-more__btn"
                  disabled={photosLoading}
                  onClick={() => loadPhotos(page + 1, true)}
                >
                  {photosLoading ? (
                    <span className="av-spinner" />
                  ) : (
                    `Load more · ${totalCount - photos.length} remaining`
                  )}
                </button>
              </div>
            )}

            {photosLoading && photos.length > 0 && !hasMore && (
              <div className="av-load-more"><span className="av-spinner" /></div>
            )}
          </>
        )}
      </div>

      {/* ══ FOOTER ══ */}
      <div className="av-footer">
        <span>Powered by</span>
        <strong>Layam Wedding Cinemas</strong>
        {totalCount > 0 && <span>· {totalCount.toLocaleString()} photos</span>}
      </div>

      {/* ══ LIGHTBOX ══ */}
      {lightboxIndex !== null && (
        <Lightbox
          photos={photos}
          index={lightboxIndex}
          onClose={handleCloseLightbox}
          onNavigate={handleLightboxNav}
          slideshowActive={slideshowActive}
        />
      )}
    </div>
  )
}
