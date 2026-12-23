import { useEffect, useState } from 'react'
import {
  downloadAllGuestMatchedPhotosZip,
  downloadGuestMatchedPhoto,
  togglePhotoFavorite,
} from '../services/api.js'
import StoryCropModal from './StoryCropModal.jsx'
import './GuestMatchingResults.css'

function GuestMatchingResults({
  qrToken = '',
  eventInfo,
  matchData,
  loading = false,
  error = '',
  onRetakeSelfie,
  onRefreshPreviews,
  onSessionExpired,
}) {
  const [selectedPhoto, setSelectedPhoto] = useState(null)
  const [storyCropPhoto, setStoryCropPhoto] = useState(null)
  const [favoritedIds, setFavoritedIds] = useState(() => new Set())
  const [filterMode, setFilterMode] = useState('all') // 'all' | 'favorites'
  const [downloadingPhotoIds, setDownloadingPhotoIds] = useState({})
  const [zipDownloading, setZipDownloading] = useState(false)
  const [downloadFeedback, setDownloadFeedback] = useState('')
  const [downloadError, setDownloadError] = useState('')

  const photos = matchData?.results || []
  const matchedCount = matchData?.matched_count ?? photos.length
  const displayedPhotos =
    filterMode === 'favorites'
      ? photos.filter((p) => favoritedIds.has(p.photo_id))
      : photos

  const currentIndex = selectedPhoto
    ? displayedPhotos.findIndex((p) => p.photo_id === selectedPhoto.photo_id)
    : -1

  const handlePrevPhoto = (e) => {
    if (e) e.stopPropagation()
    if (currentIndex > 0) {
      setSelectedPhoto(displayedPhotos[currentIndex - 1])
    }
  }

  const handleNextPhoto = (e) => {
    if (e) e.stopPropagation()
    if (currentIndex >= 0 && currentIndex < displayedPhotos.length - 1) {
      setSelectedPhoto(displayedPhotos[currentIndex + 1])
    }
  }

  const handleClosePreview = () => {
    if (window.history.state?.photoPreview) {
      window.history.back()
    } else {
      setSelectedPhoto(null)
    }
  }

  // Keyboard navigation for full-screen viewer
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setSelectedPhoto(null)
      } else if (e.key === 'ArrowLeft') {
        if (currentIndex > 0) {
          setSelectedPhoto(displayedPhotos[currentIndex - 1])
        }
      } else if (e.key === 'ArrowRight') {
        if (currentIndex >= 0 && currentIndex < displayedPhotos.length - 1) {
          setSelectedPhoto(displayedPhotos[currentIndex + 1])
        }
      }
    }
    if (selectedPhoto) {
      window.addEventListener('keydown', handleKeyDown)
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = ''
    }
  }, [selectedPhoto, currentIndex, displayedPhotos])

  // Native mobile back button support
  useEffect(() => {
    if (!selectedPhoto) return

    window.history.pushState({ photoPreview: true }, '')
    const handlePopState = () => {
      setSelectedPhoto(null)
    }
    window.addEventListener('popstate', handlePopState)
    return () => {
      window.removeEventListener('popstate', handlePopState)
    }
  }, [selectedPhoto ? selectedPhoto.photo_id : null])

  const handleSessionOrDownloadError = (err, defaultMessage) => {
    const code = err?.payload?.code || ''
    if (
      (code === 'session_expired' ||
        code === 'session_revoked' ||
        code === 'invalid_session' ||
        code === 'session_required') &&
      typeof onSessionExpired === 'function'
    ) {
      onSessionExpired(err.message)
      return
    }
    setDownloadError(err?.message || defaultMessage)
  }

  const handleToggleFavorite = async (photo, e) => {
    if (e) e.stopPropagation()
    if (!photo?.photo_id) return
    const pid = photo.photo_id
    const currentlyFav = favoritedIds.has(pid)

    setFavoritedIds((prev) => {
      const next = new Set(prev)
      if (currentlyFav) next.delete(pid)
      else next.add(pid)
      return next
    })

    try {
      const res = await togglePhotoFavorite(pid, {
        email: matchData?.guest_email,
        name: matchData?.guest_name,
        sessionId: qrToken,
        isAlbumSelection: true,
      })
      if (res.favorited) {
        setDownloadFeedback(
          `❤️ Added ${photo.display_label || 'Photo'} to your Album Selections!`
        )
      } else {
        setDownloadFeedback(
          `Removed ${photo.display_label || 'Photo'} from Album Selections.`
        )
      }
    } catch {
      setFavoritedIds((prev) => {
        const next = new Set(prev)
        if (currentlyFav) next.add(pid)
        else next.delete(pid)
        return next
      })
    }
  }

  const handleDownloadSinglePhoto = async (photo, e) => {
    if (e) {
      e.stopPropagation()
    }
    if (!qrToken || !photo?.photo_id) return
    const pid = photo.photo_id
    if (downloadingPhotoIds[pid]) return

    setDownloadingPhotoIds((prev) => ({ ...prev, [pid]: true }))
    setDownloadError('')
    setDownloadFeedback('')

    try {
      const fallbackName = `event-portrait-${photo.display_index || pid}.jpg`
      const result = await downloadGuestMatchedPhoto(qrToken, pid, fallbackName)
      setDownloadFeedback(
        `Downloaded original photograph (${result.filename || photo.display_label}).`
      )
    } catch (err) {
      handleSessionOrDownloadError(
        err,
        'Unable to download this photograph right now. Please try again.'
      )
    } finally {
      setDownloadingPhotoIds((prev) => {
        const next = { ...prev }
        delete next[pid]
        return next
      })
    }
  }

  const handleDownloadAllZip = async () => {
    if (!qrToken || zipDownloading || photos.length === 0) return

    setZipDownloading(true)
    setDownloadError('')
    setDownloadFeedback('')

    try {
      const slug =
        (eventInfo?.name || 'event')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '') || 'event'
      const result = await downloadAllGuestMatchedPhotosZip(qrToken, slug)
      const countText =
        result.includedCount > 0 ? result.includedCount : photos.length
      setDownloadFeedback(
        `Your ZIP archive (${result.filename}) with ${countText} original photograph${
          countText === 1 ? '' : 's'
        } has started downloading.`
      )
    } catch (err) {
      handleSessionOrDownloadError(
        err,
        'Unable to prepare the ZIP archive right now. You may still download photographs individually.'
      )
    } finally {
      setZipDownloading(false)
    }
  }

  if (loading) {
    return (
      <div className="guest-results fade-up" aria-busy="true">
        <div className="guest-results__header">
          <span className="section-eyebrow">Searching Private Event Archive</span>
          <h2 className="guest-results__title">Finding Your Photographs...</h2>
          <p className="guest-results__subtitle">
            Comparing your reference selfie against indexed portraits from{' '}
            <strong>{eventInfo?.name}</strong>.
          </p>
        </div>

        <div className="guest-results__grid">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="guest-results__skeleton-card">
              <div className="guest-results__skeleton-shimmer" />
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="guest-results guest-results--state fade-up" role="alert">
        <span className="section-eyebrow" style={{ color: '#b91c1c' }}>
          Matching Issue
        </span>
        <h2 className="guest-results__title">Unable to Complete Photo Search</h2>
        <p className="guest-results__subtitle">{error}</p>
        <div className="guest-results__actions">
          <button type="button" className="btn btn-primary" onClick={onRetakeSelfie}>
            Retake Selfie &amp; Try Again
          </button>
          {onRefreshPreviews && (
            <button type="button" className="btn btn-outline" onClick={onRefreshPreviews}>
              Retry
            </button>
          )}
        </div>
      </div>
    )
  }

  if (matchedCount === 0 || photos.length === 0) {
    return (
      <div className="guest-results guest-results--state fade-up">
        <span className="section-eyebrow">Step 3 of 3 &bull; Search Complete</span>
        <h2 className="guest-results__title">No Matching Photographs Found</h2>
        <p className="guest-results__subtitle">
          {matchData?.message ||
            "We couldn't find matching photographs. You can try another clear selfie with your face looking directly at the camera."}
        </p>

        <div className="guest-results__notice-box">
          <strong>Helpful Tips for Retaking Your Selfie:</strong>
          <ul>
            <li>Face a natural light source so your facial features are evenly lit.</li>
            <li>Look straight toward the camera lens without tilting your head sharply.</li>
            <li>Ensure only your face is visible in the frame.</li>
          </ul>
        </div>

        <div className="guest-results__actions">
          <button type="button" className="btn btn-primary" onClick={onRetakeSelfie}>
            Retake Selfie
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="guest-results fade-up">
      <div className="guest-results__header">
        <span className="section-eyebrow">
          {eventInfo?.name || 'Private Studio Collection'}
        </span>
        <h2 className="guest-results__title">
          {matchedCount} Matching Photograph{matchedCount === 1 ? '' : 's'} Found
        </h2>
        <p className="guest-results__subtitle">
          Select any portrait below to preview or download the full-resolution original. Your
          reference selfie and temporary biometric template have been discarded.
        </p>
      </div>

      {/* Download Progress / Feedback / Error Alerts */}
      {zipDownloading && (
        <div className="guest-results__download-banner guest-results__download-banner--progress" role="status">
          <span className="guest-results__spinner" aria-hidden="true" />
          <div>
            <strong>Preparing ZIP Archive ({photos.length} Photographs)...</strong>
            <p>
              Packaging your full-resolution original event photographs. Your download will start
              automatically in a moment.
            </p>
          </div>
        </div>
      )}

      {downloadFeedback && !zipDownloading && (
        <div className="guest-results__download-banner guest-results__download-banner--success" role="status">
          <span>{downloadFeedback}</span>
          <button
            type="button"
            className="guest-results__banner-dismiss"
            onClick={() => setDownloadFeedback('')}
            aria-label="Dismiss notification"
          >
            &times;
          </button>
        </div>
      )}

      {downloadError && (
        <div className="guest-results__download-banner guest-results__download-banner--error" role="alert">
          <span>{downloadError}</span>
          <button
            type="button"
            className="guest-results__banner-dismiss"
            onClick={() => setDownloadError('')}
            aria-label="Dismiss error"
          >
            &times;
          </button>
        </div>
      )}

      <div className="guest-results__toolbar">
        <div className="guest-results__filter-pills">
          <button
            type="button"
            className={`guest-filter-pill ${filterMode === 'all' ? 'is-active' : ''}`}
            onClick={() => setFilterMode('all')}
          >
            All Portraits ({photos.length})
          </button>
          <button
            type="button"
            className={`guest-filter-pill guest-filter-pill--fav ${
              filterMode === 'favorites' ? 'is-active' : ''
            }`}
            onClick={() => setFilterMode('favorites')}
            title="View photos selected for your wedding album"
          >
            ❤️ Album Selections ({favoritedIds.size})
          </button>
        </div>

        <div className="guest-results__toolbar-actions">
          {qrToken && (
            <button
              type="button"
              className="btn btn-primary guest-results__small-btn guest-results__zip-btn"
              onClick={handleDownloadAllZip}
              disabled={zipDownloading || photos.length === 0}
            >
              {zipDownloading
                ? 'Preparing ZIP...'
                : `Download All Photos (${photos.length})`}
            </button>
          )}
          {onRefreshPreviews && (
            <button
              type="button"
              className="btn btn-outline guest-results__small-btn"
              onClick={onRefreshPreviews}
              disabled={zipDownloading}
            >
              Refresh Previews
            </button>
          )}
          <button
            type="button"
            className="btn btn-outline guest-results__small-btn"
            onClick={onRetakeSelfie}
            disabled={zipDownloading}
          >
            Retake Selfie
          </button>
        </div>
      </div>

      {displayedPhotos.length === 0 && filterMode === 'favorites' && (
        <div className="guest-results__empty-favs">
          <span className="guest-results__empty-heart">🤍</span>
          <h4>No Album Selections Yet</h4>
          <p>Tap the heart icon on any photograph to select it for your wedding album print collection.</p>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setFilterMode('all')}
          >
            View All Photographs
          </button>
        </div>
      )}

      <div className="guest-results__grid">
        {displayedPhotos.map((photo) => {
          const isPhotoDownloading = Boolean(downloadingPhotoIds[photo.photo_id])
          const isFavorited = favoritedIds.has(photo.photo_id)
          return (
            <article
              key={photo.photo_id}
              className="guest-results__card"
              onClick={() => setSelectedPhoto(photo)}
            >
              <div className="guest-results__thumb-wrap">
                <img
                  src={photo.preview_url}
                  alt={photo.display_label || 'Matched event photograph'}
                  loading="lazy"
                  className="guest-results__thumb"
                />
                <button
                  type="button"
                  className={`guest-card__heart-btn ${isFavorited ? 'is-fav' : ''}`}
                  onClick={(e) => handleToggleFavorite(photo, e)}
                  title={
                    isFavorited
                      ? 'Selected for album (Click to remove)'
                      : 'Select for wedding album'
                  }
                  aria-label="Select for wedding album"
                >
                  {isFavorited ? '❤️' : '🤍'}
                </button>
              </div>
              <div className="guest-results__card-meta">
                <div className="guest-results__card-info">
                  <strong>{photo.display_label}</strong>
                  <span>Tap to Preview</span>
                </div>
                {qrToken && (
                  <button
                    type="button"
                    className="guest-results__card-download-btn"
                    onClick={(e) => handleDownloadSinglePhoto(photo, e)}
                    disabled={isPhotoDownloading}
                    aria-label={`Download ${photo.display_label}`}
                  >
                    {isPhotoDownloading ? 'Downloading...' : 'Download'}
                  </button>
                )}
              </div>
            </article>
          )
        })}
      </div>

      {matchData?.accuracy_notice && (
        <p className="guest-results__accuracy-disclaimer">{matchData.accuracy_notice}</p>
      )}

      {/* Dedicated Full-Screen Photo Viewer Page */}
      {selectedPhoto && (
        <section
          className="guest-photo-viewer-page"
          aria-label={selectedPhoto.display_label}
        >
          {/* Top Sticky Header */}
          <header className="guest-photo-viewer__header">
            <button
              type="button"
              className="guest-photo-viewer__back-btn"
              onClick={handleClosePreview}
              aria-label="Back to gallery"
            >
              <span className="guest-photo-viewer__back-arrow">&larr;</span>
              <span className="guest-photo-viewer__back-text">Back to Gallery</span>
            </button>

            <div className="guest-photo-viewer__header-title">
              <span className="guest-photo-viewer__counter">
                {currentIndex >= 0
                  ? `Photo ${currentIndex + 1} of ${displayedPhotos.length}`
                  : selectedPhoto.display_label}
              </span>
              <span className="guest-photo-viewer__event-name">{eventInfo?.name}</span>
            </div>

            <div className="guest-photo-viewer__header-actions">
              <button
                type="button"
                className={`guest-photo-viewer__fav-btn ${
                  favoritedIds.has(selectedPhoto.photo_id) ? 'is-fav' : ''
                }`}
                onClick={(e) => handleToggleFavorite(selectedPhoto, e)}
                title="Toggle wedding album selection"
              >
                {favoritedIds.has(selectedPhoto.photo_id) ? '❤️ In Album' : '🤍 Select for Album'}
              </button>

              <button
                type="button"
                className="guest-photo-viewer__close-icon"
                onClick={handleClosePreview}
                aria-label="Close photo preview"
              >
                &times;
              </button>
            </div>
          </header>

          {/* Center Stage with Arrow Navigation */}
          <main className="guest-photo-viewer__stage">
            {currentIndex > 0 && (
              <button
                type="button"
                className="guest-photo-viewer__nav-arrow guest-photo-viewer__nav-arrow--prev"
                onClick={handlePrevPhoto}
                aria-label="Previous photograph"
              >
                &#8249;
              </button>
            )}

            <div className="guest-photo-viewer__img-wrapper">
              <img
                src={selectedPhoto.preview_url}
                alt={selectedPhoto.display_label}
                className="guest-photo-viewer__img"
              />
            </div>

            {currentIndex >= 0 && currentIndex < displayedPhotos.length - 1 && (
              <button
                type="button"
                className="guest-photo-viewer__nav-arrow guest-photo-viewer__nav-arrow--next"
                onClick={handleNextPhoto}
                aria-label="Next photograph"
              >
                &#8250;
              </button>
            )}
          </main>

          {/* Bottom Action Footer */}
          <footer className="guest-photo-viewer__footer">
            <div className="guest-photo-viewer__meta-info">
              <span>{selectedPhoto.display_label}</span>
              {selectedPhoto.image_width && selectedPhoto.image_height && (
                <span className="guest-photo-viewer__meta-dims">
                  {selectedPhoto.image_width} &times; {selectedPhoto.image_height} px
                </span>
              )}
            </div>

            <div className="guest-photo-viewer__footer-actions">
              <button
                type="button"
                className="btn btn-gold guest-photo-viewer__story-btn"
                onClick={() => setStoryCropPhoto(selectedPhoto)}
                title="Open interactive 9:16 Story Crop Studio with studio watermark"
              >
                📱 9:16 Story Studio
              </button>

              {qrToken && (
                <button
                  type="button"
                  className="btn btn-primary guest-photo-viewer__download-btn"
                  onClick={(e) => handleDownloadSinglePhoto(selectedPhoto, e)}
                  disabled={Boolean(downloadingPhotoIds[selectedPhoto.photo_id])}
                >
                  {downloadingPhotoIds[selectedPhoto.photo_id]
                    ? 'Downloading Original...'
                    : '📥 Download Full-Resolution'}
                </button>
              )}
            </div>
          </footer>
        </section>
      )}

      {/* 9:16 Interactive Drag & Zoom Story Studio Modal */}
      {storyCropPhoto && (
        <StoryCropModal
          photo={storyCropPhoto}
          studioName="Layam Wedding Cinemas"
          onClose={() => setStoryCropPhoto(null)}
        />
      )}
    </div>
  )
}

export default GuestMatchingResults
