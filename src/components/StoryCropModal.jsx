import { useEffect, useRef, useState, useCallback } from 'react'
import './StoryCropModal.css'

function StoryCropModal({
  photo,
  studioName = 'Layam Wedding Cinemas',
  onClose,
}) {
  const canvasRef = useRef(null)
  const containerRef = useRef(null)

  const [imageLoaded, setImageLoaded] = useState(false)
  const [imgElement, setImgElement] = useState(null)

  // Transform states
  const [zoom, setZoom] = useState(1.15)
  const [pan, setPan] = useState({ x: 0, y: -0.1 }) // Default slightly shifted to capture upper third / face
  const [isDragging, setIsDragging] = useState(false)
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 })
  const [saving, setSaving] = useState(false)
  const [feedbackMsg, setFeedbackMsg] = useState('')

  // Load photo into Image element fast via authenticated blob
  useEffect(() => {
    let isCancelled = false
    let objectUrl = null

    const targetUrl = photo?.preview_url || photo?.image_url
    if (!targetUrl) return

    setImageLoaded(false)
    setFeedbackMsg('')

    async function loadFrame() {
      try {
        // Fast fetch with credentials so session cookie is sent to Django
        const res = await fetch(targetUrl, {
          credentials: 'include',
        })
        if (!res.ok) {
          throw new Error(`Server returned HTTP ${res.status}`)
        }
        const blob = await res.blob()
        if (isCancelled) return

        objectUrl = URL.createObjectURL(blob)
        const img = new Image()
        img.onload = () => {
          if (isCancelled) return
          setImgElement(img)
          setImageLoaded(true)
        }
        img.onerror = () => {
          if (isCancelled) return
          // Direct fallback
          const fallback = new Image()
          fallback.onload = () => {
            if (isCancelled) return
            setImgElement(fallback)
            setImageLoaded(true)
          }
          fallback.onerror = () => {
            if (isCancelled) return
            setFeedbackMsg('Unable to render image for story framing.')
          }
          fallback.src = targetUrl
        }
        img.src = objectUrl
      } catch (err) {
        console.warn('Authenticated fetch fallback to direct load:', err)
        if (isCancelled) return

        const fallback = new Image()
        fallback.onload = () => {
          if (isCancelled) return
          setImgElement(fallback)
          setImageLoaded(true)
        }
        fallback.onerror = () => {
          if (isCancelled) return
          setImageLoaded(false)
          setFeedbackMsg('Unable to load photo preview.')
        }
        fallback.src = targetUrl
      }
    }

    loadFrame()

    return () => {
      isCancelled = true
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl)
      }
    }
  }, [photo])

  // Renders the composition onto the 9:16 canvas
  const drawCanvas = useCallback(
    (exportMode = false) => {
      const canvas = canvasRef.current
      if (!canvas || !imgElement || !imageLoaded) return

      // Full export resolution: 1080x1920 (Standard HD Story). Preview resolution: 540x960 for high performance
      const targetWidth = exportMode ? 1080 : 540
      const targetHeight = exportMode ? 1920 : 960

      canvas.width = targetWidth
      canvas.height = targetHeight
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      // 1. Background fill (Deep luxury obsidian)
      ctx.fillStyle = '#080809'
      ctx.fillRect(0, 0, targetWidth, targetHeight)

      // 2. Calculate scaling to cover 9:16
      const imgWidth = imgElement.naturalWidth || imgElement.width
      const imgHeight = imgElement.naturalHeight || imgElement.height

      const scaleX = targetWidth / imgWidth
      const scaleY = targetHeight / imgHeight
      const baseScale = Math.max(scaleX, scaleY)
      const effectiveScale = baseScale * zoom

      const drawWidth = imgWidth * effectiveScale
      const drawHeight = imgHeight * effectiveScale

      // Centered position + user pan offsets
      const centerX = (targetWidth - drawWidth) / 2 + pan.x * targetWidth
      const centerY = (targetHeight - drawHeight) / 2 + pan.y * targetHeight

      ctx.save()
      ctx.drawImage(imgElement, centerX, centerY, drawWidth, drawHeight)
      ctx.restore()

      // 3. Subtle bottom vignette gradient for watermark legibility
      const gradHeight = targetHeight * 0.22
      const grad = ctx.createLinearGradient(0, targetHeight - gradHeight, 0, targetHeight)
      grad.addColorStop(0, 'rgba(0,0,0,0)')
      grad.addColorStop(0.6, 'rgba(8,8,9,0.55)')
      grad.addColorStop(1, 'rgba(8,8,9,0.88)')
      ctx.fillStyle = grad
      ctx.fillRect(0, targetHeight - gradHeight, targetWidth, gradHeight)

      // 4. Subtle Studio Branding Watermark
      ctx.save()
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'

      const fontSize = exportMode ? 28 : 14
      ctx.font = `italic 500 ${fontSize}px "Playfair Display", "Georgia", serif`
      ctx.fillStyle = '#C5A880' // Champagne Gold
      ctx.shadowColor = 'rgba(0, 0, 0, 0.7)'
      ctx.shadowBlur = exportMode ? 8 : 4
      ctx.shadowOffsetY = exportMode ? 2 : 1

      const brandY = targetHeight - (exportMode ? 60 : 30)
      ctx.fillText(studioName, targetWidth / 2, brandY)

      const subFontSize = exportMode ? 14 : 8
      ctx.font = `600 ${subFontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)'
      ctx.letterSpacing = '0.22em'
      ctx.fillText('STORY ARCHIVE', targetWidth / 2, brandY + (exportMode ? 28 : 14))

      ctx.restore()
    },
    [imgElement, imageLoaded, zoom, pan, studioName]
  )

  useEffect(() => {
    drawCanvas(false)
  }, [drawCanvas])

  // Mouse & Touch Pan Drag Handlers
  const handlePointerDown = (e) => {
    setIsDragging(true)
    const clientX = e.clientX ?? e.touches?.[0]?.clientX ?? 0
    const clientY = e.clientY ?? e.touches?.[0]?.clientY ?? 0
    setDragStart({ x: clientX, y: clientY })
  }

  const handlePointerMove = (e) => {
    if (!isDragging) return
    const clientX = e.clientX ?? e.touches?.[0]?.clientX ?? 0
    const clientY = e.clientY ?? e.touches?.[0]?.clientY ?? 0

    const dx = (clientX - dragStart.x) / (containerRef.current?.clientWidth || 300)
    const dy = (clientY - dragStart.y) / (containerRef.current?.clientHeight || 533)

    setPan((prev) => ({
      x: prev.x + dx,
      y: prev.y + dy,
    }))
    setDragStart({ x: clientX, y: clientY })
  }

  const handlePointerUp = () => {
    setIsDragging(false)
  }

  const handleReset = () => {
    setZoom(1.15)
    setPan({ x: 0, y: -0.1 })
  }

  // Generate high-resolution blob for sharing/download
  const exportBlob = () => {
    return new Promise((resolve) => {
      drawCanvas(true)
      const canvas = canvasRef.current
      if (!canvas) {
        resolve(null)
        return
      }
      canvas.toBlob(
        (blob) => {
          drawCanvas(false) // restore preview
          resolve(blob)
        },
        'image/jpeg',
        0.92
      )
    })
  }

  const handleSavePhoto = async () => {
    setSaving(true)
    setFeedbackMsg('')
    try {
      const blob = await exportBlob()
      if (!blob) throw new Error('Could not generate story image.')
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `story_9_16_${photo?.original_filename || 'layam_story'}.jpg`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
      setFeedbackMsg('💾 Story photo downloaded! Ready to post on Instagram & WhatsApp.')
    } catch (err) {
      setFeedbackMsg(err.message || 'Failed to save story photo.')
    } finally {
      setSaving(false)
    }
  }

  const handleNativeShare = async () => {
    setSaving(true)
    setFeedbackMsg('')
    try {
      const blob = await exportBlob()
      if (!blob) throw new Error('Could not generate story image.')
      const file = new File(
        [blob],
        `story_${photo?.original_filename || 'layam'}.jpg`,
        { type: 'image/jpeg' }
      )

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `${studioName} Story`,
          text: `Captured by ${studioName}`,
        })
        setFeedbackMsg('✨ Shared successfully!')
      } else {
        // Fallback to downloading
        await handleSavePhoto()
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        setFeedbackMsg(err.message || 'Share not supported. Downloaded photo instead.')
        await handleSavePhoto()
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="story-crop-modal" role="dialog" aria-modal="true">
      <div className="story-crop-modal__backdrop" onClick={onClose} />
      <div className="story-crop-modal__dialog">
        <header className="story-crop-modal__header">
          <div className="story-crop-modal__title-wrap">
            <span className="story-crop-modal__pill">9:16 Story Studio</span>
            <h3 className="story-crop-modal__title">Custom Story &amp; Status Framing</h3>
          </div>
          <button
            type="button"
            className="story-crop-modal__close-btn"
            onClick={onClose}
            aria-label="Close Story Studio"
          >
            &times;
          </button>
        </header>

        <p className="story-crop-modal__hint">
          👆 <strong>Drag to pan</strong> &amp; adjust composition. Use the zoom slider below to frame perfectly for Instagram Stories and WhatsApp Status.
        </p>

        {feedbackMsg && (
          <div className="story-crop-modal__feedback" role="status">
            {feedbackMsg}
          </div>
        )}

        {/* 9:16 Canvas Viewport */}
        <div
          ref={containerRef}
          className={`story-crop-viewport ${isDragging ? 'is-dragging' : ''}`}
          onMouseDown={handlePointerDown}
          onMouseMove={handlePointerMove}
          onMouseUp={handlePointerUp}
          onMouseLeave={handlePointerUp}
          onTouchStart={handlePointerDown}
          onTouchMove={handlePointerMove}
          onTouchEnd={handlePointerUp}
        >
          <canvas ref={canvasRef} className="story-crop-canvas" />

          {!imageLoaded && (
            <div className="story-crop-loading">
              <span className="story-crop-spinner" />
              <span>Loading high-res frame...</span>
            </div>
          )}

          <div className="story-crop-viewport__guides">
            <div className="story-crop-guide-h story-crop-guide-h--1" />
            <div className="story-crop-guide-h story-crop-guide-h--2" />
            <div className="story-crop-guide-v story-crop-guide-v--1" />
            <div className="story-crop-guide-v story-crop-guide-v--2" />
          </div>
        </div>

        {/* Adjustment Controls */}
        <div className="story-crop-controls">
          <div className="story-crop-zoom-row">
            <span className="story-crop-zoom-label">🔍 Zoom:</span>
            <input
              type="range"
              min="0.9"
              max="2.5"
              step="0.05"
              value={zoom}
              onChange={(e) => setZoom(parseFloat(e.target.value))}
              className="story-crop-slider"
            />
            <span className="story-crop-zoom-val">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              className="story-crop-reset-btn"
              onClick={handleReset}
              title="Reset to default framing"
            >
              ↺ Reset
            </button>
          </div>
        </div>

        {/* Modal Actions */}
        <footer className="story-crop-modal__actions">
          <button
            type="button"
            className="btn btn-primary story-crop-action-btn story-crop-action-btn--share"
            onClick={handleNativeShare}
            disabled={saving || !imageLoaded}
          >
            <span>📲 Share to Story</span>
          </button>
          <button
            type="button"
            className="btn btn-outline story-crop-action-btn"
            onClick={handleSavePhoto}
            disabled={saving || !imageLoaded}
          >
            <span>{saving ? 'Rendering...' : '💾 Save 9:16 Photo'}</span>
          </button>
        </footer>
      </div>
    </div>
  )
}

export default StoryCropModal

