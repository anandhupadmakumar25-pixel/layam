import { useEffect, useState, useRef } from 'react'
import {
  fetchCameraIngestStatus,
  bindCameraIngestEvent,
  fetchEvents,
  uploadEventPhotos,
} from '../../services/api.js'
import { useGallerySocket } from '../../hooks/useGallerySocket.js'
import './AdminCameraIngest.css'

function AdminCameraIngest() {
  const [activeTab, setActiveTab] = useState('mobile') // 'mobile' | 'wifi_ftp'
  const [loading, setLoading] = useState(true)
  const [statusData, setStatusData] = useState(null)
  const [events, setEvents] = useState([])
  const [selectedEventId, setSelectedEventId] = useState('')
  const [bindingLoading, setBindingLoading] = useState(false)
  const [msg, setMsg] = useState({ text: '', type: '' })

  // Mobile cable upload state
  const [selectedFiles, setSelectedFiles] = useState([])
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [uploadResult, setUploadResult] = useState(null)
  const fileInputRef = useRef(null)

  useEffect(() => {
    let isMounted = true
    async function loadData() {
      try {
        setLoading(true)
        const [statusRes, eventsRes] = await Promise.all([
          fetchCameraIngestStatus(),
          fetchEvents({ forSelector: true }),
        ])
        if (isMounted) {
          setStatusData(statusRes)
          setEvents(eventsRes.results || eventsRes || [])
          setSelectedEventId(statusRes.bound_event_id ? String(statusRes.bound_event_id) : '')
        }
      } catch (err) {
        if (isMounted) {
          setMsg({ text: err.message || 'Could not load camera ingest status.', type: 'error' })
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }
    loadData()
    return () => {
      isMounted = false
    }
  }, [])

  // Auto-refresh camera connection signal every 3.5 seconds when in Wi-Fi FTP tab
  useEffect(() => {
    if (activeTab !== 'wifi_ftp') return
    const interval = setInterval(async () => {
      try {
        const res = await fetchCameraIngestStatus()
        setStatusData((prev) => ({
          ...prev,
          ...res,
        }))
      } catch {
        // quiet background poll
      }
    }, 3500)
    return () => clearInterval(interval)
  }, [activeTab])

  // Instant real-time socket refresh on photo ingest
  useGallerySocket(statusData?.bound_event_id, {
    onPhotoIngested: async () => {
      try {
        const res = await fetchCameraIngestStatus()
        setStatusData((prev) => ({ ...prev, ...res }))
      } catch {
        // quiet
      }
    },
  })

  const handleBindEvent = async (e) => {
    e.preventDefault()
    setBindingLoading(true)
    setMsg({ text: '', type: '' })
    try {
      const res = await bindCameraIngestEvent(selectedEventId ? Number(selectedEventId) : null)
      setStatusData((prev) => ({
        ...prev,
        bound_event_id: res.bound_event_id,
        bound_event_name: res.bound_event_name,
        is_active: Boolean(res.bound_event_id),
      }))
      setMsg({ text: res.detail, type: 'success' })
      setTimeout(() => setMsg({ text: '', type: '' }), 5000)
    } catch (err) {
      setMsg({ text: err.message || 'Failed to bind camera to event.', type: 'error' })
    } finally {
      setBindingLoading(false)
    }
  }

  const handleFileSelect = (e) => {
    const files = Array.from(e.target.files || [])
    if (files.length > 0) {
      setSelectedFiles(files)
      setUploadResult(null)
    }
  }

  const handleMobileUpload = async () => {
    if (!selectedEventId) {
      setMsg({ text: 'Please select an event before starting photo ingestion.', type: 'error' })
      return
    }
    if (selectedFiles.length === 0) {
      setMsg({ text: 'Please select one or more photos from the camera.', type: 'error' })
      return
    }

    setUploading(true)
    setUploadProgress(0)
    setMsg({ text: '', type: '' })

    try {
      const res = await uploadEventPhotos(
        Number(selectedEventId),
        selectedFiles,
        (percent) => setUploadProgress(percent)
      )
      setUploadResult(res)
      setSelectedFiles([])
      if (fileInputRef.current) fileInputRef.current.value = ''
      setMsg({
        text: `Successfully ingested ${res.uploaded_count} photos directly into ${res.event_name || 'event'}! AI indexing and guest email alerts started.`,
        type: 'success',
      })
    } catch (err) {
      setMsg({ text: err.message || 'Mobile photo upload failed.', type: 'error' })
    } finally {
      setUploading(false)
    }
  }

  const boundEventName =
    statusData?.bound_event_name ||
    events.find((ev) => String(ev.id) === String(selectedEventId))?.name ||
    'None'

  return (
    <div className="admin-camera-page">
      <div className="admin-camera__header">
        <span className="section-eyebrow">Real-Time Ingestion Engine</span>
        <h1 className="admin-camera__title">Camera &amp; Mobile Ingest Hub</h1>
        <p className="admin-camera__subtitle">
          Stream photographs live from professional cameras directly into your event galleries.
          Supports both <strong>cabled mobile phone tethering (USB-C)</strong> and{' '}
          <strong>wireless Wi-Fi FTP transfer (Sony, Canon, Nikon)</strong>.
        </p>
      </div>

      {msg.text && (
        <div
          className={`admin-camera__banner ${
            msg.type === 'error' ? 'admin-camera__banner--error' : 'admin-camera__banner--success'
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* Mode Switcher Tabs */}
      <div className="admin-camera__tabs">
        <button
          type="button"
          className={`admin-camera__tab-btn ${activeTab === 'mobile' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('mobile')}
        >
          <span>📱 Mobile Cable &amp; USB-C Ingest</span>
          <small>Field tethering via smartphone or tablet</small>
        </button>

        <button
          type="button"
          className={`admin-camera__tab-btn ${activeTab === 'wifi_ftp' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('wifi_ftp')}
        >
          <span>📡 Camera Wi-Fi FTP Sync</span>
          <small>Wireless real-time shot transmission</small>
        </button>
      </div>

      {loading ? (
        <div className="admin-camera__loading">Loading camera configuration...</div>
      ) : activeTab === 'mobile' ? (
        /* TAB 1: Mobile Cable & Field Tether Companion */
        <div className="admin-camera__mobile-container">
          <div className="admin-camera__card">
            <h2 className="admin-camera__card-title">📱 Quick Field Ingest (Cabled / Mobile)</h2>
            <p className="admin-camera__card-desc">
              Connect your camera to your phone/iPad via USB-C or insert your SD card. Select your
              target event and upload fresh captures immediately from the event venue.
            </p>

            <div className="admin-camera__field">
              <label htmlFor="mobile-event-select">Target Event *</label>
              <select
                id="mobile-event-select"
                value={selectedEventId}
                onChange={(e) => setSelectedEventId(e.target.value)}
                disabled={uploading}
                className="admin-camera__select"
              >
                <option value="">-- Choose Target Photography Event --</option>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.name} ({ev.photo_count || 0} photos)
                  </option>
                ))}
              </select>
            </div>

            {/* Big Touch File Picker */}
            <div
              className={`admin-camera__dropzone ${selectedFiles.length > 0 ? 'has-files' : ''}`}
              onClick={() => fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileSelect}
                disabled={uploading}
                style={{ display: 'none' }}
              />
              <span className="admin-camera__dropzone-icon">🔌</span>
              <h3>
                {selectedFiles.length > 0
                  ? `${selectedFiles.length} Photographs Selected`
                  : 'Tap to Select Camera Photographs'}
              </h3>
              <p>Supports direct camera DCIM folder selection, USB-C tether, and SD card imports.</p>
              <button
                type="button"
                className="btn btn-outline admin-camera__choose-btn"
                onClick={(e) => {
                  e.stopPropagation()
                  fileInputRef.current?.click()
                }}
              >
                {selectedFiles.length > 0 ? 'Change Selection' : 'Browse Files on Device'}
              </button>
            </div>

            {selectedFiles.length > 0 && (
              <div className="admin-camera__file-summary">
                <span>Selected: <strong>{selectedFiles.length} captures</strong></span>
                <span>
                  Total size:{' '}
                  <strong>
                    {(
                      selectedFiles.reduce((acc, f) => acc + f.size, 0) /
                      (1024 * 1024)
                    ).toFixed(1)}{' '}
                    MB
                  </strong>
                </span>
              </div>
            )}

            {uploading && (
              <div className="admin-camera__progress-container">
                <div className="admin-camera__progress-bar">
                  <div
                    className="admin-camera__progress-fill"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
                <div className="admin-camera__progress-text">
                  <span>Uploading &amp; compressing stream...</span>
                  <span>{uploadProgress}%</span>
                </div>
              </div>
            )}

            <button
              type="button"
              className="btn btn-primary admin-camera__action-btn"
              onClick={handleMobileUpload}
              disabled={uploading || selectedFiles.length === 0 || !selectedEventId}
            >
              {uploading
                ? `Ingesting ${selectedFiles.length} Photos...`
                : `🚀 Ingest ${selectedFiles.length > 0 ? selectedFiles.length : ''} Photos Now`}
            </button>
          </div>

          <div className="admin-camera__side-card">
            <h3>⚡ Instant Workflow Advantages</h3>
            <ul className="admin-camera__feature-list">
              <li>
                <strong>Client-Side Smart Compression:</strong> Automatically downsizes heavy files in memory before transmission, saving mobile data.
              </li>
              <li>
                <strong>Automatic Face Recognition:</strong> Faces are immediately indexed as photos arrive on the server.
              </li>
              <li>
                <strong>Automated Guest Notification:</strong> Registered guests receive luxury branded email notifications within seconds.
              </li>
              <li>
                <strong>Zero Laptop Required:</strong> Shoot on camera &rarr; plug USB-C to phone &rarr; gallery live for guests!
              </li>
            </ul>
          </div>
        </div>
      ) : (
        /* TAB 2: Camera Wi-Fi FTP Sync */
        <div className="admin-camera__wifi-container">
          <div className="admin-camera__card">
            <h2 className="admin-camera__card-title">📡 Camera Wi-Fi FTP Ingestion</h2>
            <p className="admin-camera__card-desc">
              Bind your camera&apos;s wireless FTP client to an active event. Incoming shots
              transmitted over Wi-Fi are automatically compressed, added to the gallery, and face-matched.
            </p>

            <form onSubmit={handleBindEvent} className="admin-camera__bind-form">
              <div className="admin-camera__field">
                <label htmlFor="wifi-event-select">Bind Wireless Camera To Event *</label>
                <div className="admin-camera__bind-row">
                  <select
                    id="wifi-event-select"
                    value={selectedEventId}
                    onChange={(e) => setSelectedEventId(e.target.value)}
                    disabled={bindingLoading}
                    className="admin-camera__select"
                  >
                    <option value="">-- No Active Event Bound (Paused) --</option>
                    {events.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.name} ({ev.photo_count || 0} photos)
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={bindingLoading}
                  >
                    {bindingLoading ? 'Saving...' : 'Bind Event'}
                  </button>
                </div>
              </div>
            </form>

            {/* Live Camera Connection Signal Monitor */}
            <div className="admin-camera__live-signal-card">
              <div className="admin-camera__signal-left">
                <div className="admin-camera__signal-badge-wrap">
                  <span
                    className={`admin-camera__signal-dot ${
                      statusData?.connection_signal?.is_connected ? 'is-live' : 'is-idle'
                    }`}
                  />
                  <strong className="admin-camera__signal-heading">
                    {statusData?.connection_signal?.is_connected
                      ? '🟢 CAMERA CONNECTED / LIVE STREAM ACTIVE'
                      : '🟡 READY & LISTENING ON PORT 21'}
                  </strong>
                </div>
                <p className="admin-camera__signal-subtext">
                  {statusData?.connection_signal?.is_connected
                    ? 'Your camera is linked and transmitting photos directly to this event.'
                    : 'FTP server is running. Power on your camera and take a test shot to establish stream.'}
                </p>
              </div>

              {statusData?.connection_signal?.last_activity ? (
                <div className="admin-camera__signal-activity-box">
                  <div className="admin-camera__activity-title">📸 Last Received Photograph</div>
                  <div className="admin-camera__activity-val">
                    <strong>{statusData.connection_signal.last_activity.filename}</strong>
                    <span className="admin-camera__activity-age">
                      {statusData.connection_signal.last_activity.seconds_ago !== null
                        ? `(${statusData.connection_signal.last_activity.seconds_ago}s ago)`
                        : 'just now'}
                    </span>
                  </div>
                  <div className="admin-camera__activity-event">
                    Target Event: <em>{statusData.connection_signal.last_activity.event_name}</em>
                  </div>
                </div>
              ) : (
                <div className="admin-camera__signal-activity-box is-empty">
                  <span>No shots received yet today. Shoot a photo on your Sony to test the link!</span>
                </div>
              )}
            </div>

            <div className="admin-camera__status-box">
              <div className="admin-camera__status-indicator">
                <span
                  className={`admin-camera__status-dot ${
                    statusData?.is_active ? 'is-active' : 'is-inactive'
                  }`}
                />
                <strong>
                  {statusData?.is_active
                    ? `Live Binding Active: ${boundEventName}`
                    : 'Watchdog Paused — Select and bind an event above'}
                </strong>
              </div>
            </div>

            {/* FTP Connection Credentials Box */}
            <h3 className="admin-camera__section-title">Camera FTP Server Settings</h3>
            <div className="admin-camera__creds-grid">
              <div className="admin-camera__cred-item">
                <span className="admin-camera__cred-label">FTP Host / Server IP</span>
                <code className="admin-camera__cred-val">{statusData?.ftp_host || '2.29.129.238'}</code>
              </div>
              <div className="admin-camera__cred-item">
                <span className="admin-camera__cred-label">Port</span>
                <code className="admin-camera__cred-val">{statusData?.ftp_port || 21}</code>
              </div>
              <div className="admin-camera__cred-item">
                <span className="admin-camera__cred-label">User Name</span>
                <code className="admin-camera__cred-val">{statusData?.ftp_user || 'camera_upload'}</code>
              </div>
              <div className="admin-camera__cred-item">
                <span className="admin-camera__cred-label">Password</span>
                <code className="admin-camera__cred-val">layam@2026</code>
              </div>
              <div className="admin-camera__cred-item">
                <span className="admin-camera__cred-label">Directory</span>
                <code className="admin-camera__cred-val">Root Directory (Leave Blank or /)</code>
              </div>
              <div className="admin-camera__cred-item">
                <span className="admin-camera__cred-label">PASV Mode (Passive)</span>
                <code className="admin-camera__cred-val">Built-in / Default on Sony</code>
              </div>
              <div className="admin-camera__cred-item">
                <span className="admin-camera__cred-label">Secure Protocol (FTPS/SSL)</span>
                <code className="admin-camera__cred-val">OFF (Plain FTP)</code>
              </div>
              <div className="admin-camera__cred-item">
                <span className="admin-camera__cred-label">Auto FTP Transfer</span>
                <code className="admin-camera__cred-val">ON (Instant upload on click)</code>
              </div>
            </div>

            {/* Quick Camera Setup Guides */}
            <div className="admin-camera__guides-header">
              <h3 className="admin-camera__section-title">
                Quick In-Camera Setup Guides &amp; Hardware Instructions
              </h3>
              <p className="admin-camera__guides-intro">
                Step-by-step instructions for Sony Alpha, Canon EOS, and Nikon Z cameras. Includes both wireless Wi-Fi FTP and cabled USB-C mobile tethering.
              </p>
            </div>

            {/* Permanent vs Recurring Setup Notice */}
            <div className="admin-camera__permanence-card">
              <div className="admin-camera__permanence-icon">🔒</div>
              <div className="admin-camera__permanence-content">
                <h4>Is this configuration permanent or needed every time?</h4>
                <div className="admin-camera__permanence-grid">
                  <div className="admin-camera__permanence-col">
                    <span className="admin-camera__perm-badge admin-camera__perm-badge--one-time">One-Time Only</span>
                    <strong>In-Camera Setup (100% Permanent)</strong>
                    <p>
                      Once you enter Server 1 credentials and connect your phone hotspot/Wi-Fi in your Sony camera, it is <strong>permanently saved in internal camera memory</strong>. It never resets when powering off or changing batteries. You do not need to re-enter host or credentials ever again!
                    </p>
                  </div>
                  <div className="admin-camera__permanence-col">
                    <span className="admin-camera__perm-badge admin-camera__perm-badge--event">Per-Event (5 Seconds)</span>
                    <strong>At Every New Wedding</strong>
                    <p>
                      At each wedding, you simply turn your phone hotspot <strong>ON</strong>, ensure <strong>FTP Function: ON</strong> in the camera, and on this web page select the <strong>Active Event</strong> from the dropdown so photos land in the correct couple&apos;s gallery.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="admin-camera__guides-stack">
              {/* Sony M4 & M5 (A7 IV, A7 V, A7R V) */}
              <div className="admin-camera__guide-box admin-camera__guide-box--highlight">
                <div className="admin-camera__guide-header">
                  <div className="admin-camera__guide-title-row">
                    <span className="admin-camera__brand-badge">SONY</span>
                    <h4>Sony α7 IV (ILCE-7M4) &amp; Sony α7 V / α7R V (ILCE-7M5)</h4>
                  </div>
                  <span className="admin-camera__camera-tag">Primary Wedding Workhorses</span>
                </div>

                <div className="admin-camera__guide-modes">
                  {/* Wi-Fi FTP */}
                  <div className="admin-camera__mode-box">
                    <div className="admin-camera__mode-title">
                      <span className="admin-camera__mode-icon">📶</span>
                      <strong>Method 1: Wireless Wi-Fi FTP (Auto-Upload as You Shoot)</strong>
                    </div>
                    <ol className="admin-camera__step-list">
                      <li>
                        <strong>Connect to Hotspot/Wi-Fi:</strong> Press <code>MENU</code> &rarr; 🌐 <strong>Network</strong> &rarr; <strong>Wi-Fi</strong> &rarr; <strong>[Access Point Set.]</strong> &rarr; Select your Phone Hotspot or Venue Wi-Fi &rarr; Enter password.
                      </li>
                      <li>
                        <strong>Open FTP Server 1 (One-Time Setup):</strong> <code>MENU</code> &rarr; 🌐 <strong>Network</strong> &rarr; <strong>[FTP Transfer]</strong> &rarr; <strong>[FTP Server Setting]</strong> &rarr; Select <strong>Server 1</strong>:
                        <ul className="admin-camera__sub-steps">
                          <li><strong>Display Name:</strong> <code>Layam Studio</code></li>
                          <li><strong>Destination Settings:</strong>
                            <ul style={{ marginTop: '0.25rem', paddingLeft: '1.25rem' }}>
                              <li><strong>Host Name:</strong> <code>2.29.129.238</code> (or <code>layamweddings.com</code>)</li>
                              <li><strong>Secure Protocol:</strong> <code>OFF</code> <em>(Important: Do not turn FTPS on)</em></li>
                              <li><strong>Port:</strong> <code>21</code></li>
                            </ul>
                          </li>
                          <li><strong>Directory Settings:</strong>
                            <ul style={{ marginTop: '0.25rem', paddingLeft: '1.25rem' }}>
                              <li><strong>Directory:</strong> Set to <code>Root Directory</code> (or leave blank / <code>/</code>)</li>
                              <li><strong>Directory Hierarchy:</strong> <code>Standard</code></li>
                            </ul>
                          </li>
                          <li><strong>User Info Settings:</strong>
                            <ul style={{ marginTop: '0.25rem', paddingLeft: '1.25rem' }}>
                              <li><strong>User:</strong> <code>camera_upload</code></li>
                              <li><strong>Password:</strong> <code>layam@2026</code></li>
                            </ul>
                          </li>
                          <li style={{ background: '#fef3c7', padding: '0.4rem 0.6rem', borderRadius: '4px', border: '1px solid #fde047', color: '#854d0e', marginTop: '0.35rem' }}>
                            ⚠️ <strong>Where is PASV Mode in Sony A7 IV?</strong> Sony cameras have Passive Mode (PASV) <strong>enabled by default in their firmware</strong>. There is no manual toggle for PASV in Sony menus because Sony always uses Passive Mode automatically!
                          </li>
                        </ul>
                      </li>
                      <li>
                        <strong>Turn ON Auto-Send:</strong> Go to <code>MENU</code> &rarr; 🌐 <strong>Network</strong> &rarr; <strong>[FTP Transfer]</strong> &rarr; <strong>[FTP Transfer Func.]</strong>:
                        <ul className="admin-camera__sub-steps">
                          <li><strong>[FTP Function]:</strong> <code>ON</code></li>
                          <li><strong>[Auto FTP Transfer]:</strong> <code>ON</code></li>
                          <li><strong>[Transfer Target]:</strong> Select <code>JPEG Only</code> <em>(Lightweight JPEGs transfer in ~1 second so guests see photos instantly, while RAW stays on your SD card)</em></li>
                        </ul>
                      </li>
                      <li>
                        <strong>Check On-Screen Screen Icons on Camera LCD:</strong>
                        <ul className="admin-camera__sub-steps">
                          <li>📷 <strong>White FTP icon:</strong> Camera is connected to server and ready.</li>
                          <li>📷 <strong>Blinking / Animated FTP icon:</strong> Photo is actively transmitting to the server.</li>
                          <li>📷 <strong>Orange / Red FTP icon:</strong> Hotspot disconnected or Wi-Fi password needed.</li>
                        </ul>
                      </li>
                    </ol>
                  </div>

                  {/* USB-C Mobile Cable */}
                  <div className="admin-camera__mode-box">
                    <div className="admin-camera__mode-title">
                      <span className="admin-camera__mode-icon">🔌</span>
                      <strong>Method 2: Mobile Cable / USB-C Tether (Zero Wi-Fi Needed)</strong>
                    </div>
                    <ol className="admin-camera__step-list">
                      <li>
                        <strong>Camera USB Setting (One-Time):</strong> Press <code>MENU</code> &rarr; 🧰 <strong>Setup</strong> &rarr; <strong>USB</strong> &rarr; set <strong>[USB Connection Mode]</strong> to <strong>Mass Storage</strong> (or MTP) and <strong>[USB Power Supply]</strong> to <strong>ON</strong>.
                      </li>
                      <li>
                        <strong>Connect to Phone:</strong> Plug a USB-C to USB-C cable between your Sony camera and your Android phone or iPhone 15/16.
                      </li>
                      <li>
                        <strong>Upload in Seconds:</strong> Switch to the <strong>Mobile Cable Companion</strong> tab above &rarr; select the active wedding event &rarr; tap <strong>&ldquo;Select Photos from Camera&rdquo;</strong> &rarr; navigate to <code>DCIM/100MSDCF</code> &rarr; tap Upload.
                      </li>
                    </ol>
                  </div>
                </div>
              </div>

              {/* Sony M7 / M3 Series (A7 III, A7R III, A7R IV) */}
              <div className="admin-camera__guide-box">
                <div className="admin-camera__guide-header">
                  <div className="admin-camera__guide-title-row">
                    <span className="admin-camera__brand-badge">SONY</span>
                    <h4>Sony α7 III, α7R IV, α7S III (ILCE-7M3 / M7 Series)</h4>
                  </div>
                  <span className="admin-camera__camera-tag">Classic Menu Cameras</span>
                </div>
                <div className="admin-camera__guide-modes">
                  <div className="admin-camera__mode-box">
                    <div className="admin-camera__mode-title">
                      <span className="admin-camera__mode-icon">📶</span>
                      <strong>Wi-Fi FTP Setup:</strong>
                    </div>
                    <p style={{ margin: '0.35rem 0' }}>
                      <code>MENU</code> &rarr; <strong>Network (Tab 3 or Globe)</strong> &rarr; <strong>[FTP Transfer Func.]</strong> &rarr; <strong>[Server Setting]</strong> &rarr; <strong>Server 1</strong> &rarr; Enter Host (<code>{statusData?.ftp_host || 'layamweddings.com'}</code>), Port (<code>21</code>), and Directory (<code>{statusData?.inbox_directory || '/var/www/layam-studio/camera_inbox/'}</code>). Set <strong>[FTP Function]</strong> &rarr; <strong>ON</strong> and <strong>[Auto FTP Transfer]</strong> &rarr; <strong>ON</strong>.
                    </p>
                  </div>
                  <div className="admin-camera__mode-box">
                    <div className="admin-camera__mode-title">
                      <span className="admin-camera__mode-icon">🔌</span>
                      <strong>USB-C Cable Setup:</strong>
                    </div>
                    <p style={{ margin: '0.35rem 0' }}>
                      <code>MENU</code> &rarr; <strong>Setup (Briefcase)</strong> &rarr; <strong>[USB Connection]</strong> &rarr; set to <strong>Mass Storage</strong>. Connect cable to smartphone and upload via Mobile Companion tab.
                    </p>
                  </div>
                </div>
              </div>

              {/* Canon EOS */}
              <div className="admin-camera__guide-box">
                <div className="admin-camera__guide-header">
                  <div className="admin-camera__guide-title-row">
                    <span className="admin-camera__brand-badge admin-camera__brand-badge--canon">CANON</span>
                    <h4>Canon EOS (R3, R5, R6 II, 1D X III)</h4>
                  </div>
                </div>
                <p>
                  <code>MENU</code> &rarr; <strong>[Communication settings]</strong> &rarr; <strong>[FTP transfer]</strong> &rarr; Add FTP server &rarr; Enter Host (<code>{statusData?.ftp_host || 'layamweddings.com'}</code>), Port (<code>21</code>), Directory &rarr; Enable <strong>Automatic transfer</strong>.
                </p>
              </div>

              {/* Nikon Z */}
              <div className="admin-camera__guide-box">
                <div className="admin-camera__guide-header">
                  <div className="admin-camera__guide-title-row">
                    <span className="admin-camera__brand-badge admin-camera__brand-badge--nikon">NIKON</span>
                    <h4>Nikon Z (Z8, Z9, Z6 III, Zf)</h4>
                  </div>
                </div>
                <p>
                  <strong>Network Menu</strong> &rarr; <strong>[Connect to FTP server]</strong> &rarr; Create profile &rarr; Enter Host (<code>{statusData?.ftp_host || 'layamweddings.com'}</code>), Port (<code>21</code>) &rarr; Enable <strong>Auto send</strong>.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default AdminCameraIngest

