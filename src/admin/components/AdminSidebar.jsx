import { useEffect, useState } from 'react'
import { NavLink, Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth.jsx'
import {
  getActiveEnvironment,
  setActiveEnvironment,
  fetchPlatformStorage,
} from '../../services/api.js'
import './AdminSidebar.css'

const ALL_SIDEBAR_ITEMS = [
  { label: 'Overview', path: '/admin', exact: true, moduleKey: 'dashboard', code: '01' },
  { label: 'Events & Live Hub', path: '/admin/events', exact: false, moduleKey: 'events', code: '02' },
  { label: 'Photo Gallery', path: '/admin/gallery', exact: false, moduleKey: 'gallery', code: '03' },
  { label: 'AI Photo Sorter', path: '/admin/photo-sorter', exact: false, moduleKey: 'photo_sorter', code: '04' },
  { label: 'QR Passes', path: '/admin/qr-codes', exact: false, moduleKey: 'qr_codes', code: '05' },
  { label: 'AI Recognition', path: '/admin/recognition', exact: false, moduleKey: 'ai_recognition', code: '06' },
  { label: 'Guest Activity', path: '/admin/guest-activity', exact: false, moduleKey: 'guest_activity', code: '07' },
  {
    label: 'Camera & Mobile Ingest',
    path: '/admin/camera-ingest',
    exact: false,
    moduleKey: 'camera_ftp',
    code: '08',
  },
  {
    label: 'Customer Feedback',
    path: '/admin/customer-feedback',
    exact: false,
    moduleKey: 'customer_feedback',
    code: '09',
  },
  {
    label: 'Album Viewer',
    path: '/admin/album-viewer',
    exact: false,
    moduleKey: 'album_viewer',
    code: '10',
  },
  {
    label: 'Staff Admins',
    path: '/admin/administrators',
    exact: false,
    moduleKey: 'administrators',
    superAdminOnly: true,
    code: '11',
  },
  {
    label: 'Registered Users',
    path: '/admin/registered-users',
    exact: false,
    moduleKey: 'registered_users',
    superAdminOnly: true,
    code: '12',
  },
]

function AdminSidebar({ isOpen, onClose }) {
  const { isSuperAdmin, hasPermission, mustChangePassword, logout } = useAuth()
  const navigate = useNavigate()
  const activeEnv = getActiveEnvironment()
  const [storageQuick, setStorageQuick] = useState(null)

  useEffect(() => {
    if (!isSuperAdmin) return
    let isMounted = true
    fetchPlatformStorage()
      .then((data) => {
        if (isMounted) setStorageQuick(data)
      })
      .catch(() => {})
    return () => {
      isMounted = false
    }
  }, [isSuperAdmin])

  const handleLogout = async () => {
    await logout()
    if (onClose) onClose()
    navigate('/admin/login', { replace: true })
  }

  // Filter items according to permissions
  const visibleItems = ALL_SIDEBAR_ITEMS.filter((item) => {
    if (item.superAdminOnly) {
      return isSuperAdmin
    }
    return hasPermission(item.moduleKey)
  })

  return (
    <>
      {isOpen && <div className="admin-sidebar__backdrop" onClick={onClose} />}
      <aside className={`admin-sidebar ${isOpen ? 'is-open' : ''}`} aria-label="Admin Sidebar">
        <div className="admin-sidebar__brand">
          <Link to="/admin" className="admin-sidebar__logo" onClick={onClose}>
            <img
              src="/layam-logo.png"
              alt="Layam Wedding Cinemas"
              className="admin-sidebar__logo-img"
            />
          </Link>
        </div>

        {mustChangePassword && (
          <div className="admin-sidebar__warning-box">
            <NavLink
              to="/admin/change-password"
              className="admin-sidebar__warning-link"
              onClick={onClose}
            >
              <span className="admin-sidebar__warning-dot" />
              <span>Password Change Required</span>
            </NavLink>
          </div>
        )}

        <nav className="admin-sidebar__nav">
          <span className="admin-sidebar__section-label">Management Suite</span>
          <ul className="admin-sidebar__list">
            {visibleItems.map((item) => (
              <li key={item.path}>
                <NavLink
                  to={item.path}
                  end={item.exact}
                  className={({ isActive }) =>
                    `admin-sidebar__link ${isActive ? 'is-active' : ''}`
                  }
                  onClick={onClose}
                >
                  <span className="admin-sidebar__code">{item.code}</span>
                  <span>{item.label}</span>
                </NavLink>
              </li>
            ))}
          </ul>

          <div className="admin-sidebar__sec-divider" />
          <span className="admin-sidebar__section-label">Preferences</span>
          <ul className="admin-sidebar__list">
            {isSuperAdmin && (
              <li>
                <NavLink
                  to="/admin/settings"
                  className={({ isActive }) =>
                    `admin-sidebar__link ${isActive ? 'is-active' : ''}`
                  }
                  onClick={onClose}
                >
                  <span className="admin-sidebar__code">11</span>
                  <span>Studio Branding</span>
                </NavLink>
              </li>
            )}
            <li>
              <NavLink
                to="/admin/change-password"
                className={({ isActive }) =>
                  `admin-sidebar__link ${isActive ? 'is-active' : ''}`
                }
                onClick={onClose}
              >
                <span className="admin-sidebar__code">12</span>
                <span>Change Password</span>
              </NavLink>
            </li>
          </ul>
        </nav>

        <div className="admin-sidebar__footer">
          {isSuperAdmin && storageQuick && (
            <Link
              to="/admin"
              className={`admin-sidebar__storage-pill ${
                storageQuick.is_limit_over
                  ? 'storage-pill--danger'
                  : storageQuick.is_warning
                  ? 'storage-pill--warning'
                  : 'storage-pill--healthy'
              }`}
              onClick={onClose}
              title={`Server Disk: ${storageQuick.used_disk_gb} GB used of ${storageQuick.total_disk_gb} GB (${storageQuick.disk_used_percent}%). Free: ${storageQuick.free_disk_gb} GB.`}
            >
              <div className="admin-sidebar__storage-header">
                <span className="storage-pill__dot" />
                <span>
                  {storageQuick.is_limit_over ? 'Storage Full' : `Free: ${storageQuick.free_disk_gb} GB`}
                </span>
                <span className="storage-pill__pct">{storageQuick.disk_used_percent}%</span>
              </div>
              <div className="storage-pill__bar">
                <div
                  className="storage-pill__bar-fill"
                  style={{ width: `${Math.min(storageQuick.disk_used_percent, 100)}%` }}
                />
              </div>
            </Link>
          )}

          <div className="admin-sidebar__env-box">
            <div className="admin-sidebar__env-label">
              <span className="admin-sidebar__env-title">API Mode:</span>
              <span
                className={`admin-env-pill ${
                  activeEnv === 'local' ? 'admin-env-pill--local' : 'admin-env-pill--live'
                }`}
              >
                {activeEnv === 'local' ? '🟢 Local Test' : '🌐 Live Cloud'}
              </span>
            </div>
            <button
              type="button"
              className="admin-sidebar__env-toggle-btn"
              onClick={() => setActiveEnvironment(activeEnv === 'local' ? 'live' : 'local')}
              title={`Click to switch API to ${
                activeEnv === 'local'
                  ? 'Live Production (layamweddings.com)'
                  : 'Local Development (0.0.0.0:8000)'
              }`}
            >
              Switch to {activeEnv === 'local' ? 'Live Cloud' : 'Local Test'}
            </button>
          </div>

          <Link to="/" className="admin-sidebar__public-link">
            &larr; Public Studio Website
          </Link>
          <button
            type="button"
            className="admin-sidebar__logout-btn"
            onClick={handleLogout}
          >
            <span>&times;</span>
            <span>Logout</span>
          </button>
        </div>
      </aside>
    </>
  )
}

export default AdminSidebar

