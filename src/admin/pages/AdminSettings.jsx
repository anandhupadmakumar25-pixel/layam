import { useEffect, useState } from 'react'
import { useAuth } from '../../hooks/useAuth.jsx'
import { fetchStudioProfile, updateStudioProfile } from '../../services/api.js'
import './AdminSettings.css'

function AdminSettings() {
  const { user } = useAuth()
  const isSuperAdmin = Boolean(user?.is_superuser)

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  const [formData, setFormData] = useState({
    studio_name: 'Layam Wedding Cinemas',
    tagline: 'Cinematic Wedding Stories & Timeless Moments',
    contact_email: 'concierge@layamweddings.com',
    contact_phone: '+91 98470 12345',
    website_url: 'https://layamweddings.com',
    instagram_handle: '@layamweddingcinemas',
  })
  const [currentLogoUrl, setCurrentLogoUrl] = useState('')
  const [logoFile, setLogoFile] = useState(null)
  const [logoPreview, setLogoPreview] = useState('')

  useEffect(() => {
    let isMounted = true
    async function loadProfile() {
      try {
        setLoading(true)
        setError('')
        const data = await fetchStudioProfile()
        if (isMounted) {
          setFormData({
            studio_name: data.studio_name || 'Layam Wedding Cinemas',
            tagline: data.tagline || '',
            contact_email: data.contact_email || '',
            contact_phone: data.contact_phone || '',
            website_url: data.website_url || 'https://layamweddings.com',
            instagram_handle: data.instagram_handle || '@layamweddingcinemas',
          })
          setCurrentLogoUrl(data.logo_url || '')
        }
      } catch (err) {
        if (isMounted) {
          setError(err.message || 'Could not load studio profile')
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }
    loadProfile()
    return () => {
      isMounted = false
    }
  }, [])

  const handleLogoChange = (e) => {
    const file = e.target.files?.[0]
    if (file) {
      setLogoFile(file)
      const preview = URL.createObjectURL(file)
      setLogoPreview(preview)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!isSuperAdmin) {
      setError('Only SuperAdmin administrators can update studio profile settings.')
      return
    }

    setSaving(true)
    setError('')
    setSuccessMsg('')

    try {
      const data = new FormData()
      data.append('studio_name', formData.studio_name)
      data.append('tagline', formData.tagline)
      data.append('contact_email', formData.contact_email)
      data.append('contact_phone', formData.contact_phone)
      data.append('website_url', formData.website_url)
      data.append('instagram_handle', formData.instagram_handle)

      if (logoFile) {
        data.append('logo', logoFile)
      }

      const res = await updateStudioProfile(data)
      setFormData({
        studio_name: res.studio_name || formData.studio_name,
        tagline: res.tagline || '',
        contact_email: res.contact_email || '',
        contact_phone: res.contact_phone || '',
        website_url: res.website_url || '',
        instagram_handle: res.instagram_handle || '',
      })
      if (res.logo_url) {
        setCurrentLogoUrl(res.logo_url)
        setLogoPreview('')
        setLogoFile(null)
      }
      setSuccessMsg('Studio branding and profile updated successfully! All automated emails and watermarks now reflect this dynamic branding.')
      setTimeout(() => setSuccessMsg(''), 6000)
    } catch (err) {
      setError(err.message || 'Failed to update studio profile.')
    } finally {
      setSaving(false)
    }
  }

  const activeLogo = logoPreview || currentLogoUrl

  return (
    <div className="admin-settings-page">
      <div className="admin-settings__header">
        <span className="section-eyebrow">Studio Profile &amp; Global Identity</span>
        <h1 className="admin-settings__title">Studio Branding &amp; Email Engine</h1>
        <p className="admin-settings__subtitle">
          Configure dynamic studio details, upload your high-resolution studio logo, and manage
          automated guest notification templates for Layam Wedding Cinemas.
        </p>
      </div>

      {error && <div className="admin-settings__banner admin-settings__banner--error">{error}</div>}
      {successMsg && <div className="admin-settings__banner admin-settings__banner--success">{successMsg}</div>}

      {loading ? (
        <div className="admin-settings__loading">Loading studio configuration...</div>
      ) : (
        <div className="admin-settings__grid">
          {/* Main Configuration Form */}
          <form onSubmit={handleSubmit} className="admin-settings__form-card">
            <h2 className="admin-settings__card-heading">Studio Identity &amp; Contact</h2>

            <div className="admin-settings__field">
              <label htmlFor="settings-studio-name">Studio Brand Name *</label>
              <input
                id="settings-studio-name"
                type="text"
                required
                value={formData.studio_name}
                onChange={(e) => setFormData({ ...formData, studio_name: e.target.value })}
                placeholder="e.g. Layam Wedding Cinemas"
                disabled={!isSuperAdmin || saving}
              />
            </div>

            <div className="admin-settings__field">
              <label htmlFor="settings-tagline">Studio Tagline / Slogan</label>
              <input
                id="settings-tagline"
                type="text"
                value={formData.tagline}
                onChange={(e) => setFormData({ ...formData, tagline: e.target.value })}
                placeholder="e.g. Cinematic Wedding Stories & Timeless Moments"
                disabled={!isSuperAdmin || saving}
              />
            </div>

            {/* Studio Logo Upload */}
            <div className="admin-settings__field">
              <label>Studio Brand Logo (Appears on Email Notifications &amp; Story Watermarks)</label>
              <div className="admin-settings__logo-uploader">
                <div className="admin-settings__logo-preview-box">
                  {activeLogo ? (
                    <img src={activeLogo} alt="Studio Brand Logo Preview" className="admin-settings__logo-preview-img" />
                  ) : (
                    <div className="admin-settings__logo-placeholder">
                      <span>No Logo Uploaded</span>
                      <small>Text fallback will be used</small>
                    </div>
                  )}
                </div>

                {isSuperAdmin && (
                  <div className="admin-settings__logo-file-picker">
                    <label className="btn btn-outline admin-settings__upload-btn">
                      <span>{activeLogo ? 'Change Studio Logo' : 'Upload Studio Logo'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/svg+xml,image/webp"
                        onChange={handleLogoChange}
                        disabled={saving}
                        style={{ display: 'none' }}
                      />
                    </label>
                    <small className="admin-settings__hint">
                      Recommended: High-resolution PNG or SVG with transparent background (min 400x120px).
                    </small>
                  </div>
                )}
              </div>
            </div>

            <div className="admin-settings__row">
              <div className="admin-settings__field">
                <label htmlFor="settings-contact-email">Concierge / Support Email *</label>
                <input
                  id="settings-contact-email"
                  type="email"
                  required
                  value={formData.contact_email}
                  onChange={(e) => setFormData({ ...formData, contact_email: e.target.value })}
                  placeholder="concierge@layamweddings.com"
                  disabled={!isSuperAdmin || saving}
                />
              </div>

              <div className="admin-settings__field">
                <label htmlFor="settings-contact-phone">Direct Phone / WhatsApp</label>
                <input
                  id="settings-contact-phone"
                  type="text"
                  value={formData.contact_phone}
                  onChange={(e) => setFormData({ ...formData, contact_phone: e.target.value })}
                  placeholder="+91 98470 12345"
                  disabled={!isSuperAdmin || saving}
                />
              </div>
            </div>

            <div className="admin-settings__row">
              <div className="admin-settings__field">
                <label htmlFor="settings-website-url">Public Website URL</label>
                <input
                  id="settings-website-url"
                  type="url"
                  value={formData.website_url}
                  onChange={(e) => setFormData({ ...formData, website_url: e.target.value })}
                  placeholder="https://layamweddings.com"
                  disabled={!isSuperAdmin || saving}
                />
              </div>

              <div className="admin-settings__field">
                <label htmlFor="settings-instagram">Instagram Handle</label>
                <input
                  id="settings-instagram"
                  type="text"
                  value={formData.instagram_handle}
                  onChange={(e) => setFormData({ ...formData, instagram_handle: e.target.value })}
                  placeholder="@layamweddingcinemas"
                  disabled={!isSuperAdmin || saving}
                />
              </div>
            </div>

            {isSuperAdmin ? (
              <button type="submit" className="btn btn-primary admin-settings__save-btn" disabled={saving}>
                {saving ? 'Saving Branding...' : '💾 Save Studio Branding'}
              </button>
            ) : (
              <p className="admin-settings__readonly-notice">
                ℹ️ You are signed in as a Regular Admin. Only the SuperAdmin can modify global studio identity.
              </p>
            )}
          </form>

          {/* Live Preview & Engine Controls Side Card */}
          <div className="admin-settings__preview-side">
            {/* Live Email Header Preview */}
            <div className="admin-settings__preview-card">
              <span className="admin-settings__preview-badge">Live Email &amp; Story Preview</span>
              <div className="admin-settings__email-mockup">
                <div className="admin-settings__mockup-header">
                  {activeLogo ? (
                    <img src={activeLogo} alt="Logo" className="admin-settings__mockup-logo" />
                  ) : (
                    <h3 className="admin-settings__mockup-title">{formData.studio_name}</h3>
                  )}
                  {formData.tagline && <p className="admin-settings__mockup-tagline">{formData.tagline}</p>}
                </div>
                <div className="admin-settings__mockup-body">
                  <span className="admin-settings__mockup-eyebrow">Event Gallery Update &bull; Wedding Reception</span>
                  <h4>New Portraits Found For You</h4>
                  <p>Our photography team has just processed new photographs featuring your presence.</p>
                  <div className="admin-settings__mockup-btn">View Your Private Gallery &rarr;</div>
                </div>
              </div>
            </div>

            {/* Notification Engine Status */}
            <div className="admin-settings__engine-card">
              <h3>⚡ Automated Notification Engine</h3>
              <ul className="admin-settings__engine-list">
                <li>
                  <strong>Dynamic Logo &amp; Identity:</strong> Automatically injected from the profile settings above into every guest email.
                </li>
                <li>
                  <strong>15-Minute Session Suppression:</strong> Guests currently browsing the live portal are not spammed with alert emails.
                </li>
                <li>
                  <strong>2-Hour Cooldown Guard:</strong> Ensures high-volume uploads are batched gracefully without overwhelming guest inboxes.
                </li>
                <li>
                  <strong>DPDP Privacy &amp; Cascade Wipe:</strong> Face vectors are stored strictly in memory during matching; when an event is deleted, all guest data cascades completely.
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default AdminSettings
