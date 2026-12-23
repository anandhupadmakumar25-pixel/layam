import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth.jsx'
import StatCard from '../components/StatCard.jsx'
import { formatBytes } from '../components/PhotoUploader.jsx'
import { fetchDashboardStats } from '../../services/api.js'
import './AdminOverview.css'

const SAMPLE_GUEST_ACTIVITY = [
  {
    id: 'ga-1',
    guest: 'VIP Guest #084 (Selfie Match)',
    event: 'The Laurent & Vance Lake Como Soirée',
    action: 'Matched 19 portraits & downloaded high-res ZIP',
    time: '12 mins ago',
  },
  {
    id: 'ga-2',
    guest: 'Press Desk — Vogue Italia',
    event: 'Maison Verlaine Resort Collection Presentation',
    action: 'Accessed curated press select deck (42 frames)',
    time: '1 hour ago',
  },
  {
    id: 'ga-3',
    guest: 'Patron Table 04 QR Scan',
    event: 'Autumn Patron Gala at The Glass Pavilion',
    action: 'Opened private mobile event gallery via table QR',
    time: '3 hours ago',
  },
]

function AdminOverview() {
  const { isSuperAdmin, hasPermission } = useAuth()
  const [stats, setStats] = useState({
    total_events: 0,
    total_photographs: 0,
    active_galleries: 0,
    recent_events: [],
    recent_photos: [],
    storage: null,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    fetchDashboardStats()
      .then((data) => {
        if (active) {
          setStats({
            total_events: data.total_events || 0,
            total_photographs: data.total_photographs || 0,
            active_galleries: data.active_galleries || 0,
            recent_events: data.recent_events || [],
            recent_photos: data.recent_photos || [],
            storage: data.storage || null,
          })
          setLoading(false)
        }
      })
      .catch((err) => {
        if (active) {
          setError(err.message || 'Unable to load live dashboard statistics.')
          setLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [])

  return (
    <div className="admin-overview">


      {error && <div className="admin-overview__error">{error}</div>}

      {/* Super Admin: Platform Storage, Free Space & Limit Tracker */}
      {isSuperAdmin && stats.storage && (
        <section
          className={`admin-storage-hub ${
            stats.storage.is_limit_over
              ? 'is-limit-over'
              : stats.storage.is_warning
              ? 'is-warning'
              : 'is-healthy'
          }`}
          aria-label="Platform Storage Capacity"
        >
          <div className="admin-storage-hub__header">
            <div className="admin-storage-hub__title-wrap">
              <span className="admin-storage-hub__eyebrow">Platform Infrastructure &bull; SuperAdmin</span>
              <h2>Platform Free Space &amp; Storage Health</h2>
            </div>
            <div className="admin-storage-hub__badge-wrap">
              {stats.storage.is_limit_over ? (
                <span className="storage-badge storage-badge--danger">
                  <span className="storage-badge__dot" /> 🚨 Limit Over / Full
                </span>
              ) : stats.storage.is_warning ? (
                <span className="storage-badge storage-badge--warning">
                  <span className="storage-badge__dot" /> ⚠️ High Storage Warning
                </span>
              ) : (
                <span className="storage-badge storage-badge--healthy">
                  <span className="storage-badge__dot" /> 🟢 Storage Healthy &amp; Optimal
                </span>
              )}
            </div>
          </div>

          {/* Storage Meter Bar */}
          <div className="admin-storage-meter">
            <div className="admin-storage-meter__track">
              <div
                className={`admin-storage-meter__fill ${
                  stats.storage.is_limit_over
                    ? 'fill--danger'
                    : stats.storage.is_warning
                    ? 'fill--warning'
                    : 'fill--healthy'
                }`}
                style={{ width: `${Math.min(stats.storage.disk_used_percent, 100)}%` }}
              />
            </div>
            <div className="admin-storage-meter__legend">
              <span>
                <strong>Used:</strong> {stats.storage.used_disk_gb} GB ({stats.storage.disk_used_percent}%)
              </span>
              <span className="admin-storage-meter__free">
                <strong>Available Free Space: {stats.storage.free_disk_gb} GB</strong>
              </span>
              <span>
                <strong>Total Capacity:</strong> {stats.storage.total_disk_gb} GB
              </span>
            </div>
          </div>

          {/* Metric Tiles */}
          <div className="admin-storage-tiles">
            <div className="admin-storage-tile">
              <span className="admin-storage-tile__label">Platform Free Space</span>
              <div className="admin-storage-tile__value text-success">
                {stats.storage.free_disk_gb} <span className="admin-storage-tile__unit">GB</span>
              </div>
              <span className="admin-storage-tile__hint">Available for new camera uploads</span>
            </div>

            <div className="admin-storage-tile">
              <span className="admin-storage-tile__label">Server Disk Used</span>
              <div className="admin-storage-tile__value">
                {stats.storage.used_disk_gb} <span className="admin-storage-tile__unit">/ {stats.storage.total_disk_gb} GB</span>
              </div>
              <span className="admin-storage-tile__hint">{stats.storage.disk_used_percent}% of NVMe capacity</span>
            </div>

            <div className="admin-storage-tile">
              <span className="admin-storage-tile__label">Photo Archives Media</span>
              <div className="admin-storage-tile__value text-gold">
                {stats.storage.media_gb} <span className="admin-storage-tile__unit">GB</span>
              </div>
              <span className="admin-storage-tile__hint">{stats.storage.photo_count} photographs cataloged</span>
            </div>

            <div className="admin-storage-tile">
              <span className="admin-storage-tile__label">Camera FTP Buffer</span>
              <div className="admin-storage-tile__value">
                {stats.storage.camera_inbox_mb} <span className="admin-storage-tile__unit">MB</span>
              </div>
              <span className="admin-storage-tile__hint">Active Wi-Fi ingest inbox</span>
            </div>
          </div>

          {/* Critical limit notice if over */}
          {stats.storage.is_limit_over && (
            <div className="admin-storage-alert alert--danger">
              <strong>⚠️ Storage Limit Exceeded:</strong> Platform storage has reached critical capacity ({stats.storage.disk_used_percent}% used, only {stats.storage.free_disk_gb} GB remaining). Inbound camera uploads may soon be paused. Please archive older events or expand disk storage.
            </div>
          )}
        </section>
      )}

      {/* 1. Statistic Cards */}
      <section className="admin-overview__stats-grid" aria-label="Studio Statistics">
        <StatCard
          label="Total Events"
          value={loading ? '...' : stats.total_events}
          source="live"
        />
        <StatCard
          label="Total Photographs"
          value={loading ? '...' : stats.total_photographs.toLocaleString()}
          source="live"
        />
        <StatCard
          label="Active Galleries"
          value={loading ? '...' : stats.active_galleries}
          source="live"
        />
        <StatCard
          label="Total Guest Accesses"
          value="3,480"
          source="sample"
        />
      </section>

      {/* 2. Quick Action Buttons */}
      <section className="admin-overview__quick-actions">
        <div className="admin-section-head">
          <h2>Quick Actions</h2>
          <span className="admin-badge admin-badge--live">Studio Shortcuts</span>
        </div>
        <div className="admin-overview__action-buttons">
          <Link to="/admin/events?action=new" className="btn btn-primary">
            + Create New Event
          </Link>
          <Link to="/admin/gallery" className="btn btn-gold">
            Upload Event Photographs
          </Link>
          <Link to="/admin/events" className="btn btn-outline">
            Manage Event Archives
          </Link>
          <Link to="/admin/qr-codes" className="btn btn-outline">
            Event QR Codes
          </Link>
          <Link to="/events" className="btn btn-outline">
            View Public Events Page
          </Link>
        </div>
      </section>

      {/* 3. Recent Events (Live Backend Data) */}
      <section className="admin-panel">
        <div className="admin-section-head">
          <div>
            <h2>Recent Events</h2>
          </div>
          <span className="admin-badge admin-badge--live">Live Backend Data</span>
        </div>

        {loading ? (
          <p className="admin-panel__empty">Loading recent events from database...</p>
        ) : stats.recent_events.length === 0 ? (
          <p className="admin-panel__empty">
            No events in database yet.{' '}
            <Link to="/admin/events">Create your first event &rarr;</Link>
          </p>
        ) : (
          <ul className="admin-recent-events">
            {stats.recent_events.map((ev) => (
              <li key={ev.id} className="admin-recent-events__item">
                <img
                  src={
                    ev.cover_image ||
                    'https://images.unsplash.com/photo-1519225421980-715cb0215aed?auto=format&fit=crop&w=400&q=80'
                  }
                  alt={ev.name}
                  className="admin-recent-events__thumb"
                  onError={(e) => {
                    e.currentTarget.onerror = null
                    e.currentTarget.src =
                      'https://images.unsplash.com/photo-1519225421980-715cb0215aed?auto=format&fit=crop&w=400&q=80'
                  }}
                />
                <div className="admin-recent-events__info">
                  <strong>{ev.name}</strong>
                  <span>
                    {ev.event_date} &bull; {ev.location} &bull; {ev.category}
                  </span>
                </div>
                <div className="admin-recent-events__meta">
                  <span
                    className={`admin-event-status status--${(
                      ev.status || 'upcoming'
                    ).toLowerCase()}`}
                  >
                    {ev.status}
                  </span>
                  <Link
                    to={`/admin/gallery?event=${ev.id}`}
                    style={{ fontSize: '0.72rem', color: 'var(--gold-dark)', fontWeight: 600 }}
                  >
                    {ev.photo_count} frames &rarr;
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="admin-panel__footer">
          {hasPermission('events') ? (
            <Link to="/admin/events" className="admin-panel__link">
              Open Full Event Manager &rarr;
            </Link>
          ) : (
            <span style={{ fontSize: '0.8rem', color: '#999999' }}>Event Manager (Restricted)</span>
          )}
        </div>
      </section>

      {/* Hidden: Recent Guest Activity (Can be re-enabled later if needed)
      <section className="admin-panel">
        <div className="admin-section-head">
          <div>
            <h2>Recent Guest Activity</h2>
            <p>Preview of guest QR scans and AI face-discovery sessions</p>
          </div>
          <span className="admin-badge">Sample Preview</span>
        </div>

        <ul className="admin-guest-activity">
          {SAMPLE_GUEST_ACTIVITY.map((act) => (
            <li key={act.id} className="admin-guest-activity__item">
              <span className="admin-guest-activity__dot" />
              <div className="admin-guest-activity__body">
                <strong>{act.guest}</strong>
                <p>{act.action}</p>
                <small>
                  {act.event} &bull; {act.time}
                </small>
              </div>
            </li>
          ))}
        </ul>

        <div className="admin-panel__footer">
          {hasPermission('events') ? (
            <Link to="/admin/guest-activity" className="admin-panel__link">
              View Guest Telemetry Module &rarr;
            </Link>
          ) : (
            <span style={{ fontSize: '0.8rem', color: '#999999' }}>Guest Telemetry (Restricted)</span>
          )}
        </div>
      </section>
      */}

      {/* 4. Recently Uploaded Photographs (Live Backend Data) */}
      <section className="admin-panel">
        <div className="admin-section-head">
          <div>
            <h2>Recently Uploaded Photographs</h2>
          </div>
          <span className="admin-badge admin-badge--live">Live Backend Data</span>
        </div>

        {loading ? (
          <p className="admin-panel__empty">Loading recent photographs...</p>
        ) : stats.recent_photos.length === 0 ? (
          <div className="admin-panel__empty">
            <p>
              No photographs uploaded yet.{' '}
              {hasPermission('gallery') && (
                <Link to="/admin/gallery" style={{ color: 'var(--gold-dark)', fontWeight: 600 }}>
                  Open the Photo Gallery Engine to upload your first batch &rarr;
                </Link>
              )}
            </p>
          </div>
        ) : (
          <div className="admin-photo-grid">
            {stats.recent_photos.map((photo) => (
              <figure key={photo.id} className="admin-photo-card">
                <div className="admin-photo-card__img-wrap">
                  <img
                    src={photo.thumbnail_url || photo.image_url}
                    alt={photo.original_filename}
                  />
                </div>
                <figcaption className="admin-photo-card__caption">
                  <strong>{photo.original_filename}</strong>
                  <span>{photo.event_name}</span>
                  <small>
                    {photo.image_width} &times; {photo.image_height} px &bull;{' '}
                    {formatBytes(photo.file_size)}
                  </small>
                </figcaption>
              </figure>
            ))}
          </div>
        )}

        <div className="admin-panel__footer">
          {hasPermission('gallery') ? (
            <Link to="/admin/gallery" className="admin-panel__link">
              Open Photo Gallery &amp; Batch Uploader &rarr;
            </Link>
          ) : (
            <span style={{ fontSize: '0.8rem', color: '#999999' }}>Photo Gallery (Restricted)</span>
          )}
        </div>
      </section>
    </div>
  )
}

export default AdminOverview
