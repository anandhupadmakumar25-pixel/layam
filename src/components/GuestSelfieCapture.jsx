import { useCallback, useEffect, useRef, useState } from 'react'
import './GuestSelfieCapture.css'

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp'])
const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp']
const MAX_SELFIE_SIZE_BYTES = 10 * 1024 * 1024 // 10 MB

function validateSelfieFileClient(file) {
  if (!file) {
    return 'Please capture or choose a selfie photograph.'
  }
  const fileName = (file.name || '').toLowerCase()
  const mime = (file.type || '').toLowerCase()

  const validExt = ALLOWED_EXTENSIONS.some((ext) => fileName.endsWith(ext))
  const validMime = ALLOWED_MIME_TYPES.has(mime)

  if (!validExt && !validMime) {
    return 'Unsupported file format. Please select a JPEG, PNG, or WebP photograph.'
  }

  if (file.size <= 0) {
    return 'The selected image file is empty.'
  }

  if (file.size > MAX_SELFIE_SIZE_BYTES) {
    return 'The selected image exceeds the 10 MB size limit. Please choose a smaller photograph.'
  }

  return null
}

function GuestSelfieCapture({
  eventName,
  onSubmitSelfie,
  onCancel,
  isSubmitting = false,
  serverError = '',
}) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const fileInputRef = useRef(null)

  const [captureMode, setCaptureMode] = useState('camera') // 'camera' | 'upload'
  const [cameraReady, setCameraReady] = useState(false)
  const [cameraStarting, setCameraStarting] = useState(false)
  const [cameraError, setCameraError] = useState('')

  // Held strictly in React memory — never written to localStorage or sessionStorage
  const [capturedFile, setCapturedFile] = useState(null)
  const [previewObjectUrl, setPreviewObjectUrl] = useState('')
  const [validationError, setValidationError] = useState('')

  // Stop all active camera tracks safely
  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop()
        } catch {
          // Ignore track stop errors
        }
      })
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setCameraReady(false)
    setCameraStarting(false)
  }, [])

  // Clean up object URL when changing or unmounting
  const clearCapturedSelfie = useCallback(() => {
    setCapturedFile(null)
    setValidationError('')
    setPreviewObjectUrl((prevUrl) => {
      if (prevUrl) {
        window.URL.revokeObjectURL(prevUrl)
      }
      return ''
    })
  }, [])

  const startCameraStream = useCallback(async () => {
    setCameraError('')
    setValidationError('')

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setCameraError(
        'Your browser or device does not support direct camera access. Please use the photo upload option below.'
      )
      setCaptureMode('upload')
      return
    }

    stopCameraStream()
    setCameraStarting(true)

    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1080 },
          height: { ideal: 1080 },
        },
        audio: false,
      })

      streamRef.current = mediaStream
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream
        await videoRef.current.play().catch(() => {})
      }
      setCameraReady(true)
    } catch (err) {
      const errName = err?.name || ''
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setCameraError(
          'Camera permission was denied. You can allow camera access in your browser settings or upload a clear selfie from your device below.'
        )
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setCameraError(
          'No camera was found on this device. Please upload a clear selfie photograph below.'
        )
      } else {
        setCameraError(
          'Camera is currently unavailable or in use by another application. You can upload a selfie photograph below.'
        )
      }
      setCaptureMode('upload')
    } finally {
      setCameraStarting(false)
    }
  }, [stopCameraStream])

  // Start camera when in 'camera' mode without a captured selfie; always stop on unmount/page hide
  useEffect(() => {
    if (captureMode === 'camera' && !capturedFile) {
      startCameraStream()
    } else {
      stopCameraStream()
    }

    return () => {
      stopCameraStream()
    }
  }, [captureMode, capturedFile, startCameraStream, stopCameraStream])

  // Ensure camera tracks stop if the guest switches tabs or leaves the page
  useEffect(() => {
    const handlePageHide = () => {
      stopCameraStream()
    }
    window.addEventListener('pagehide', handlePageHide)
    return () => {
      window.removeEventListener('pagehide', handlePageHide)
    }
  }, [stopCameraStream])

  // Revoke blob preview URL on unmount
  useEffect(() => {
    return () => {
      if (previewObjectUrl) {
        window.URL.revokeObjectURL(previewObjectUrl)
      }
    }
  }, [previewObjectUrl])

  const handleCaptureFrame = () => {
    const videoEl = videoRef.current
    if (!videoEl || !cameraReady) return

    const vw = videoEl.videoWidth || 720
    const vh = videoEl.videoHeight || 720
    const canvas = document.createElement('canvas')
    canvas.width = vw
    canvas.height = vh

    const ctx = canvas.getContext('2d')
    if (!ctx) {
      setValidationError('Unable to capture frame from camera. Please use file upload.')
      return
    }

    ctx.drawImage(videoEl, 0, 0, vw, vh)

    // Immediately stop camera tracks after capturing the selfie
    stopCameraStream()

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setValidationError('Could not process captured selfie frame. Please try again.')
          return
        }
        const selfieFile = new File([blob], 'guest_selfie.jpg', {
          type: 'image/jpeg',
        })
        const checkErr = validateSelfieFileClient(selfieFile)
        if (checkErr) {
          setValidationError(checkErr)
          return
        }
        const objectUrl = window.URL.createObjectURL(selfieFile)
        setCapturedFile(selfieFile)
        setPreviewObjectUrl(objectUrl)
      },
      'image/jpeg',
      0.92
    )
  }

  const handleFileInputChange = (e) => {
    const file = e.target.files?.[0]
    if (!file) return

    const checkErr = validateSelfieFileClient(file)
    if (checkErr) {
      setValidationError(checkErr)
      e.target.value = ''
      return
    }

    stopCameraStream()
    if (previewObjectUrl) {
      window.URL.revokeObjectURL(previewObjectUrl)
    }

    const objectUrl = window.URL.createObjectURL(file)
    setValidationError('')
    setCapturedFile(file)
    setPreviewObjectUrl(objectUrl)
  }

  const handleRetake = () => {
    clearCapturedSelfie()
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!capturedFile || isSubmitting) return

    const checkErr = validateSelfieFileClient(capturedFile)
    if (checkErr) {
      setValidationError(checkErr)
      return
    }

    onSubmitSelfie(capturedFile)
  }

  return (
    <div className="guest-selfie-capture fade-up">
      <div className="guest-selfie-capture__header">
        <span className="section-eyebrow">Step 2 of 3 &bull; Reference Selfie</span>
        <h2 className="guest-selfie-capture__title">Capture Your Reference Selfie</h2>
        <p className="guest-selfie-capture__subtitle">
          Look directly at the camera in clear lighting with only your face in the frame. Your
          selfie is analyzed in memory for <strong>{eventName}</strong> and discarded immediately
          after matching.
        </p>
      </div>

      {/* Mode Switcher */}
      {!capturedFile && (
        <div className="guest-selfie-capture__mode-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={captureMode === 'camera'}
            className={`guest-selfie-capture__tab ${captureMode === 'camera' ? 'is-active' : ''}`}
            onClick={() => setCaptureMode('camera')}
            disabled={isSubmitting}
          >
            Use Device Camera
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={captureMode === 'upload'}
            className={`guest-selfie-capture__tab ${captureMode === 'upload' ? 'is-active' : ''}`}
            onClick={() => setCaptureMode('upload')}
            disabled={isSubmitting}
          >
            Upload Selfie Photo
          </button>
        </div>
      )}

      {(cameraError || validationError || serverError) && (
        <div className="guest-selfie-capture__alert" role="alert">
          {validationError || serverError || cameraError}
        </div>
      )}

      {/* 1. Captured Preview State */}
      {capturedFile && previewObjectUrl ? (
        <form onSubmit={handleSubmit} className="guest-selfie-capture__preview-panel">
          <div className="guest-selfie-capture__viewport">
            <img
              src={previewObjectUrl}
              alt="Captured guest selfie preview"
              className="guest-selfie-capture__preview-img"
            />
            <span className="guest-selfie-capture__badge">Ready to Match</span>
          </div>

          <p className="guest-selfie-capture__privacy-note">
            Nothing is uploaded until you click <strong>Find My Photographs</strong> below.
          </p>

          <div className="guest-selfie-capture__actions">
            <button
              type="button"
              className="btn btn-outline"
              onClick={handleRetake}
              disabled={isSubmitting}
            >
              Retake Selfie
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Finding Your Photographs...' : 'Find My Photographs'}
            </button>
          </div>
        </form>
      ) : captureMode === 'camera' ? (
        /* 2. Live Camera Preview State */
        <div className="guest-selfie-capture__camera-panel">
          <div className="guest-selfie-capture__viewport">
            <video
              ref={videoRef}
              playsInline
              muted
              className="guest-selfie-capture__video"
            />
            <div className="guest-selfie-capture__oval-guide" aria-hidden="true" />
            {cameraStarting && (
              <div className="guest-selfie-capture__overlay-msg">
                Initializing camera preview...
              </div>
            )}
          </div>

          <ul className="guest-selfie-capture__tips">
            <li>Center your face inside the oval guide</li>
            <li>Ensure only one person is visible in the frame</li>
            <li>Remove sunglasses or heavy face coverings</li>
          </ul>

          <div className="guest-selfie-capture__actions">
            {onCancel && (
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  stopCameraStream()
                  onCancel()
                }}
              >
                Back
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleCaptureFrame}
              disabled={!cameraReady || cameraStarting}
            >
              Capture Selfie
            </button>
          </div>
        </div>
      ) : (
        /* 3. Fallback File Upload State */
        <div className="guest-selfie-capture__upload-panel">
          <label htmlFor="guest-selfie-file-input" className="guest-selfie-capture__dropzone">
            <span className="guest-selfie-capture__dropzone-eyebrow">
              Device Photo Upload Fallback
            </span>
            <strong>Select a Clear Solo Portrait</strong>
            <span>Supports JPEG, PNG, or WebP up to 10 MB</span>
            <input
              ref={fileInputRef}
              id="guest-selfie-file-input"
              type="file"
              accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              onChange={handleFileInputChange}
              className="guest-selfie-capture__file-input"
            />
          </label>

          <div className="guest-selfie-capture__actions">
            {onCancel && (
              <button
                type="button"
                className="btn btn-outline"
                onClick={onCancel}
              >
                Back
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default GuestSelfieCapture

