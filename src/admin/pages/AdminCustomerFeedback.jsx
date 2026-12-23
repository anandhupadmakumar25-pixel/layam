import { useCallback, useEffect, useState } from 'react'
import {
  fetchAdminCustomerFeedbackDashboard,
  sendFeedbackInvitations,
  retryFeedbackInvitation,
  getCustomerFeedbackExportCsvUrl,
} from '../../services/api.js'
import StatCard from '../components/StatCard.jsx'
import './AdminCustomerFeedback.css'

const EMOJI_MAP = {
  very_bad: { char: '😡', label: 'Very Bad' },
  not_good: { char: '😞', label: 'Not Good' },
  average: { char: '😐', label: 'Average' },
  good: { char: '😊', label: 'Good' },
  excellent: { char: '😍', label: 'Excellent' },
}

export default function AdminCustomerFeedback() {
  const [data, setData] = useState({
    summary: {
      total_registered_customers: 0,
      total_eligible_customers: 0,
      invitations_sent: 0,
      feedback_received: 0,
      pending_feedback: 0,
      average_star_rating: 0.0,
      failed_invitation_emails: 0,
      failed_thank_you_emails: 0,
    },
    count: 0,
    page: 1,
    page_size: 20,
    total_pages: 1,
    results: [],
  })

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notification, setNotification] = useState('')

  // Filter state
  const [search, setSearch] = useState('')
  const [filterStar, setFilterStar] = useState('')
  const [filterEmoji, setFilterEmoji] = useState('')
  const [filterInvStatus, setFilterInvStatus] = useState('')
  const [filterFbStatus, setFilterFbStatus] = useState('')
  const [page, setPage] = useState(1)

  // Selection state
  const [selectedIds, setSelectedIds] = useState([])

  // Modals state
  const [showSendModal, setShowSendModal] = useState(false)
  const [sendMode, setSendMode] = useState('selected') // 'selected' | 'all' | 'failed'
  const [campaignName, setCampaignName] = useState('')
  const [allowResend, setAllowResend] = useState(true)
  const [isSending, setIsSending] = useState(false)
  const [sendError, setSendError] = useState('')

  const [inspectItem, setInspectItem] = useState(null)
  const [retryingId, setRetryingId] = useState(null)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetchAdminCustomerFeedbackDashboard({
        search: search.trim(),
        star_rating: filterStar,
        emoji: filterEmoji,
        invitation_status: filterInvStatus,
        feedback_status: filterFbStatus,
        page,
        page_size: 20,
      })
      setData(res)
    } catch (err) {
      console.error('Failed to load feedback dashboard:', err)
      setError(err.message || 'Failed to load customer feedback records.')
    } finally {
      setLoading(false)
    }
  }, [search, filterStar, filterEmoji, filterInvStatus, filterFbStatus, page])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  // Clear notification after 5s
  useEffect(() => {
    if (!notification) return
    const t = setTimeout(() => setNotification(''), 5000)
    return () => clearTimeout(t)
  }, [notification])

  const handleSelectAllOnPage = (e) => {
    if (e.target.checked) {
      const pageIds = data.results.map((r) => r.id)
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])))
    } else {
      const pageIds = new Set(data.results.map((r) => r.id))
      setSelectedIds((prev) => prev.filter((id) => !pageIds.has(id)))
    }
  }

  const handleToggleRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  const openSendModal = (mode = 'selected', preselectedId = null) => {
    if (preselectedId) {
      setSelectedIds([preselectedId])
    }
    setSendMode(mode)
    setAllowResend(mode === 'selected')
    setSendError('')
    const today = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    setCampaignName(
      mode === 'failed'
        ? `Retry Failed Invitations — ${today}`
        : `Feedback Campaign — ${today}`
    )
    setShowSendModal(true)
  }

  const handleConfirmSend = async () => {
    setIsSending(true)
    setSendError('')
    setError('')
    try {
      const payload = {
        mode: sendMode,
        customer_ids: sendMode === 'selected' ? selectedIds : [],
        campaign_name: campaignName.trim(),
        allow_resend: allowResend,
      }
      const res = await sendFeedbackInvitations(payload)
      setNotification(`✓ ${res.detail || 'Feedback invitations processed.'}`)
      setShowSendModal(false)
      setSelectedIds([])
      await loadDashboard()
      if (res.async_mode) {
        setTimeout(() => loadDashboard(), 4000)
      }
    } catch (err) {
      const msg = err.message || 'Failed to dispatch feedback invitations.'
      setSendError(msg)
      setError(msg)
      loadDashboard()
    } finally {
      setIsSending(false)
    }
  }

  const handleRetryInvitation = async (invitationId) => {
    if (!invitationId) return
    setRetryingId(invitationId)
    setError('')
    try {
      const res = await retryFeedbackInvitation(invitationId)
      setNotification(`✓ ${res.detail}`)
      await loadDashboard()
    } catch (err) {
      setError(err.message || 'Retry failed.')
      loadDashboard()
    } finally {
      setRetryingId(null)
    }
  }

  const handleExportCsv = () => {
    const url = getCustomerFeedbackExportCsvUrl()
    window.open(url, '_blank')
  }

  const allPageIdsSelected =
    data.results.length > 0 &&
    data.results.every((r) => selectedIds.includes(r.id))

  const countForSend =
    sendMode === 'all'
      ? data.summary.total_eligible_customers
      : sendMode === 'failed'
        ? data.summary.failed_invitation_emails
        : selectedIds.length

  return (
    <div className="admin-feedback-page">
      {/* Header */}
      <header className="admin-feedback-header">
        <div>
          <span className="admin-feedback-eyebrow">Client Experience Suite</span>
          <h1 className="admin-feedback-title">Customer Feedback &amp; Reviews</h1>
          <p className="admin-feedback-subtitle">
            Manage customer feedback sentiments, send email invitations to registered gallery customers, and track Google Reviews.
          </p>
        </div>
        <div className="admin-feedback-header__actions">
          <button
            type="button"
            className="btn btn-outline"
            onClick={handleExportCsv}
            title="Download feedback and invitation records as CSV"
          >
            📥 Export to CSV
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => openSendModal('all')}
          >
            ✉️ Send to All Eligible ({data.summary.total_eligible_customers})
          </button>
        </div>
      </header>

      {/* Notifications */}
      {notification && (
        <div className="admin-feedback-alert admin-feedback-alert--success">
          {notification}
        </div>
      )}
      {error && (
        <div className="admin-feedback-alert admin-feedback-alert--error">
          ⚠️ {error}
        </div>
      )}
      {data.summary.failed_invitation_emails > 0 && (
        <div
          className="admin-feedback-alert admin-feedback-alert--error"
          style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}
        >
          <div>
            <strong>
              ❌ {data.summary.failed_invitation_emails} customer invitation(s) failed to deliver
            </strong>
            {data.summary.latest_email_error && (
              <div style={{ marginTop: '4px', fontSize: '0.86rem' }}>
                {data.summary.latest_email_error}
              </div>
            )}
          </div>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => openSendModal('failed')}
          >
            🔄 Retry All Failed ({data.summary.failed_invitation_emails})
          </button>
        </div>
      )}

      {/* 8 KPI StatCards */}
      <section className="admin-feedback-stats-grid" aria-label="Customer Feedback Metrics">
        <StatCard
          label="Total Registered"
          value={data.summary.total_registered_customers}
          subtitle="Customers in gallery database"
          source="live"
        />
        <StatCard
          label="Eligible Customers"
          value={data.summary.total_eligible_customers}
          subtitle="Registered with valid email"
          source="live"
        />
        <StatCard
          label="Invitations Sent"
          value={data.summary.invitations_sent}
          subtitle="Personalized emails delivered"
          source="live"
        />
        <StatCard
          label="Feedback Received"
          value={data.summary.feedback_received}
          subtitle="Completed on-site submissions"
          source="live"
        />
        <StatCard
          label="Pending Feedback"
          value={data.summary.pending_feedback}
          subtitle="Awaiting customer response"
          source="live"
        />
        <StatCard
          label="Average Star Rating"
          value={data.summary.average_star_rating > 0 ? `⭐ ${data.summary.average_star_rating}` : '—'}
          subtitle="Overall satisfaction score"
          source="live"
        />
        <StatCard
          label="Failed Invitations"
          value={data.summary.failed_invitation_emails}
          subtitle="Email delivery bounces"
          source="live"
        />
        <StatCard
          label="Failed Thank-Yous"
          value={data.summary.failed_thank_you_emails}
          subtitle="Automated reply delivery errors"
          source="live"
        />
      </section>

      {/* Filter and Bulk Action Toolbar */}
      <div className="admin-feedback-toolbar">
        <div className="admin-feedback-toolbar__search">
          <input
            type="text"
            className="admin-feedback-input"
            placeholder="Search by customer name, email, or event..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
          />
        </div>

        <div className="admin-feedback-toolbar__filters">
          <select
            className="admin-feedback-select"
            value={filterStar}
            onChange={(e) => {
              setFilterStar(e.target.value)
              setPage(1)
            }}
          >
            <option value="">All Star Ratings</option>
            <option value="5">⭐⭐⭐⭐⭐ 5 Stars — Excellent</option>
            <option value="4">⭐⭐⭐⭐ 4 Stars — Good</option>
            <option value="3">⭐⭐⭐ 3 Stars — Average</option>
            <option value="2">⭐⭐ 2 Stars — Fair</option>
            <option value="1">⭐ 1 Star — Poor</option>
          </select>

          <select
            className="admin-feedback-select"
            value={filterEmoji}
            onChange={(e) => {
              setFilterEmoji(e.target.value)
              setPage(1)
            }}
          >
            <option value="">All Sentiments</option>
            <option value="excellent">😍 Excellent</option>
            <option value="good">😊 Good</option>
            <option value="average">😐 Average</option>
            <option value="not_good">😞 Not Good</option>
            <option value="very_bad">😡 Very Bad</option>
          </select>

          <select
            className="admin-feedback-select"
            value={filterInvStatus}
            onChange={(e) => {
              setFilterInvStatus(e.target.value)
              setPage(1)
            }}
          >
            <option value="">All Invitation States</option>
            <option value="sent">Sent</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
            <option value="not_sent">Not Sent</option>
          </select>

          <select
            className="admin-feedback-select"
            value={filterFbStatus}
            onChange={(e) => {
              setFilterFbStatus(e.target.value)
              setPage(1)
            }}
          >
            <option value="">All Feedback States</option>
            <option value="submitted">Submitted</option>
            <option value="pending">Pending</option>
          </select>

          {(search || filterStar || filterEmoji || filterInvStatus || filterFbStatus) && (
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => {
                setSearch('')
                setFilterStar('')
                setFilterEmoji('')
                setFilterInvStatus('')
                setFilterFbStatus('')
                setPage(1)
              }}
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* Floating Selection Banner */}
      {selectedIds.length > 0 && (
        <div className="admin-feedback-selection-bar fade-in">
          <span>
            Selected <strong>{selectedIds.length}</strong> customer{selectedIds.length > 1 ? 's' : ''}
          </span>
          <div className="admin-feedback-selection-bar__actions">
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => openSendModal('selected')}
            >
              ✉️ Send Invitations to Selected ({selectedIds.length})
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => setSelectedIds([])}
            >
              Clear Selection
            </button>
          </div>
        </div>
      )}

      {/* Mobile Select-All Bar (table header is hidden on narrow mobile screens) */}
      {data.results.length > 0 && (
        <div className="admin-feedback-mobile-select-all">
          <label className="admin-feedback-mobile-select-all__label">
            <input
              type="checkbox"
              checked={allPageIdsSelected}
              onChange={handleSelectAllOnPage}
              aria-label="Select all customers on page"
            />
            <span>Select all on this page ({data.results.length})</span>
          </label>
        </div>
      )}

      {/* Main Table */}
      <div className="admin-feedback-table-wrapper">
        <table className="admin-feedback-table">
          <thead>
            <tr>
              <th className="th-checkbox">
                <input
                  type="checkbox"
                  checked={allPageIdsSelected}
                  onChange={handleSelectAllOnPage}
                  aria-label="Select all customers on page"
                />
              </th>
              <th>Customer Name</th>
              <th>Email</th>
              <th>Event</th>
              <th>Registration Date</th>
              <th>Invitation Status</th>
              <th>Feedback Status</th>
              <th>Emoji</th>
              <th>Rating</th>
              <th>Message</th>
              <th>Submitted At</th>
              <th className="th-actions">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="12" className="td-empty">
                  <div className="admin-feedback-spinner" />
                  <p>Loading registered customers and feedback...</p>
                </td>
              </tr>
            ) : data.results.length === 0 ? (
              <tr>
                <td colSpan="12" className="td-empty">
                  No customers found matching your filters.
                </td>
              </tr>
            ) : (
              data.results.map((row) => {
                const isSelected = selectedIds.includes(row.id)
                const emojiMeta = row.emoji ? EMOJI_MAP[row.emoji] : null

                return (
                  <tr key={row.id} className={isSelected ? 'is-selected' : ''}>
                    <td className="td-checkbox" data-label="Select">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => handleToggleRow(row.id)}
                        aria-label={`Select ${row.customer_name}`}
                      />
                    </td>
                    <td className="td-name" data-label="Customer">
                      <strong>{row.customer_name}</strong>
                    </td>
                    <td className="td-email" data-label="Email">{row.email}</td>
                    <td className="td-event" data-label="Event">
                      <span className="td-event-badge">{row.event_name}</span>
                    </td>
                    <td className="td-date" data-label="Registered">{row.registration_date || '—'}</td>
                    <td data-label="Invitation">
                      <span
                        className={`status-badge status-badge--${row.invitation_status}`}
                        title={row.invitation_error || undefined}
                      >
                        {row.invitation_status === 'sent' && '✓ Sent'}
                        {row.invitation_status === 'pending' && '⏳ Pending'}
                        {row.invitation_status === 'failed' && '❌ Failed'}
                        {row.invitation_status === 'not_sent' && 'Not Sent'}
                        {row.invitation_status === 'submitted' && '✓ Completed'}
                      </span>
                    </td>
                    <td data-label="Feedback">
                      <span className={`status-badge status-badge--${row.feedback_status}`}>
                        {row.feedback_status === 'submitted' ? '★ Submitted' : 'Pending'}
                      </span>
                    </td>
                    <td className="td-emoji" data-label="Sentiment">
                      {emojiMeta ? (
                        <span title={emojiMeta.label} className="emoji-chip">
                          {emojiMeta.char} {emojiMeta.label}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="td-rating" data-label="Rating">
                      {row.star_rating ? (
                        <span className="star-rating-chip" title={`${row.star_rating}/5`}>
                          {'★'.repeat(row.star_rating)}
                          <span className="star-rating-num">({row.star_rating}/5)</span>
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="td-message" data-label="Message">
                      {row.message ? (
                        <span
                          className="message-preview"
                          onClick={() => setInspectItem(row)}
                          title="Click to view full message"
                        >
                          {row.message.length > 36 ? `${row.message.slice(0, 36)}…` : row.message}
                        </span>
                      ) : (
                        <span className="td-muted">—</span>
                      )}
                    </td>
                    <td className="td-date" data-label="Submitted At">{row.submitted_at || '—'}</td>
                    <td className="td-actions" data-label="Actions">
                      <div className="btn-group">
                        {row.invitation_status === 'failed' && row.invitation_id ? (
                          <button
                            type="button"
                            className="btn btn-xs btn-outline"
                            onClick={() => handleRetryInvitation(row.invitation_id)}
                            disabled={retryingId === row.invitation_id}
                            title="Retry failed email invitation"
                          >
                            {retryingId === row.invitation_id ? 'Retrying…' : '🔄 Retry'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-xs btn-outline"
                            onClick={() => openSendModal('selected', row.id)}
                            title="Send individual feedback invitation"
                          >
                            ✉️ {row.invitation_status === 'sent' ? 'Resend' : 'Invite'}
                          </button>
                        )}
                        {(row.feedback_status === 'submitted' || row.invitation_error || row.thank_you_error) && (
                          <button
                            type="button"
                            className="btn btn-xs btn-outline"
                            onClick={() => setInspectItem(row)}
                            title="View full feedback & delivery details"
                          >
                            👁️ View
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {data.total_pages > 1 && (
        <div className="admin-feedback-pagination">
          <span className="admin-feedback-pagination__info">
            Showing page {data.page} of {data.total_pages} ({data.count} total records)
          </span>
          <div className="btn-group">
            <button
              type="button"
              className="btn btn-sm btn-outline"
              disabled={data.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              disabled={data.page >= data.total_pages}
              onClick={() => setPage((p) => Math.min(data.total_pages, p + 1))}
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* ================= MODAL: CAMPAIGN / INVITATION CONFIRMATION ================= */}
      {showSendModal && (
        <div className="admin-modal-backdrop" onClick={() => !isSending && setShowSendModal(false)}>
          <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal__header">
              <h3>✉️ Dispatch Feedback Invitations</h3>
              <button
                type="button"
                className="admin-modal__close"
                onClick={() => !isSending && setShowSendModal(false)}
                disabled={isSending}
              >
                &times;
              </button>
            </div>
            <div className="admin-modal__body">
              {sendError && (
                <div className="admin-feedback-alert admin-feedback-alert--error" style={{ marginBottom: '14px' }}>
                  ⚠️ {sendError}
                </div>
              )}

              <div className="admin-modal-warning">
                <p>
                  You are about to dispatch feedback invitation emails to{' '}
                  <strong>{countForSend}</strong>{' '}
                  {sendMode === 'failed' ? 'failed ' : 'registered '}
                  customer{countForSend > 1 ? 's' : ''}.
                </p>
                <p style={{ marginTop: '8px', fontSize: '0.9rem', color: '#666' }}>
                  Each customer will receive a personalized, secure, single-use invitation link
                  opening the feedback page on this website. Bulk emails are sent individually without exposing other recipients.
                </p>
              </div>

              <div className="admin-modal-field">
                <label htmlFor="campaign-name-input">Campaign Name</label>
                <input
                  id="campaign-name-input"
                  type="text"
                  className="admin-feedback-input"
                  value={campaignName}
                  onChange={(e) => setCampaignName(e.target.value)}
                  placeholder="e.g. Wedding Experience Survey Nov 2026"
                  disabled={isSending}
                />
              </div>

              <div className="admin-modal-field">
                <label>Recipient Mode</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', marginTop: '6px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.92rem' }}>
                    <input
                      type="radio"
                      name="sendMode"
                      value="selected"
                      checked={sendMode === 'selected'}
                      onChange={() => {
                        setSendMode('selected')
                        setAllowResend(true)
                      }}
                      disabled={isSending || selectedIds.length === 0}
                    />
                    Selected Customers ({selectedIds.length})
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.92rem' }}>
                    <input
                      type="radio"
                      name="sendMode"
                      value="all"
                      checked={sendMode === 'all'}
                      onChange={() => {
                        setSendMode('all')
                        setAllowResend(false)
                      }}
                      disabled={isSending}
                    />
                    All Eligible ({data.summary.total_eligible_customers})
                  </label>
                  {data.summary.failed_invitation_emails > 0 && (
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.92rem' }}>
                      <input
                        type="radio"
                        name="sendMode"
                        value="failed"
                        checked={sendMode === 'failed'}
                        onChange={() => setSendMode('failed')}
                        disabled={isSending}
                      />
                      Failed Only ({data.summary.failed_invitation_emails})
                    </label>
                  )}
                </div>
              </div>

              {sendMode !== 'failed' && (
                <div className="admin-modal-field" style={{ marginTop: '12px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.9rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={allowResend}
                      onChange={(e) => setAllowResend(e.target.checked)}
                      disabled={isSending}
                    />
                    Include customers who already submitted feedback
                  </label>
                </div>
              )}
            </div>
            <div className="admin-modal__footer">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setShowSendModal(false)}
                disabled={isSending}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleConfirmSend}
                disabled={isSending || countForSend === 0}
              >
                {isSending ? 'Sending Invitations…' : `Confirm & Send to ${countForSend} Customer(s)`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: INSPECT FEEDBACK DETAILS ================= */}
      {inspectItem && (
        <div className="admin-modal-backdrop" onClick={() => setInspectItem(null)}>
          <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal__header">
              <h3>Client Feedback Details</h3>
              <button
                type="button"
                className="admin-modal__close"
                onClick={() => setInspectItem(null)}
              >
                &times;
              </button>
            </div>
            <div className="admin-modal__body">
              <div className="inspect-grid">
                <div>
                  <span className="inspect-label">Customer Name</span>
                  <div className="inspect-val">{inspectItem.customer_name}</div>
                </div>
                <div>
                  <span className="inspect-label">Email Address</span>
                  <div className="inspect-val">{inspectItem.email}</div>
                </div>
                <div>
                  <span className="inspect-label">Event</span>
                  <div className="inspect-val">{inspectItem.event_name}</div>
                </div>
                <div>
                  <span className="inspect-label">Registered Date</span>
                  <div className="inspect-val">{inspectItem.registration_date || '—'}</div>
                </div>
                <div>
                  <span className="inspect-label">Sentiment Emoji</span>
                  <div className="inspect-val">
                    {inspectItem.emoji ? (
                      <span className="emoji-chip">
                        {EMOJI_MAP[inspectItem.emoji]?.char} {EMOJI_MAP[inspectItem.emoji]?.label}
                      </span>
                    ) : (
                      '—'
                    )}
                  </div>
                </div>
                <div>
                  <span className="inspect-label">Star Rating</span>
                  <div className="inspect-val">
                    {inspectItem.star_rating ? (
                      <span className="star-rating-chip">
                        {'★'.repeat(inspectItem.star_rating)} ({inspectItem.star_rating}/5 — {inspectItem.star_label})
                      </span>
                    ) : (
                      '—'
                    )}
                  </div>
                </div>
                <div>
                  <span className="inspect-label">Submitted Timestamp</span>
                  <div className="inspect-val">{inspectItem.submitted_at || '—'}</div>
                </div>
                <div>
                  <span className="inspect-label">Thank-You Email Sent</span>
                  <div className="inspect-val">
                    {inspectItem.thank_you_sent ? '✓ Yes (Automated)' : 'No / Pending'}
                  </div>
                </div>
              </div>

              <div style={{ marginTop: '20px' }}>
                <span className="inspect-label">Feedback Message / Suggestions</span>
                <div className="inspect-message-box">
                  {inspectItem.message || <em>No text comments submitted.</em>}
                </div>
              </div>

              {(inspectItem.invitation_error || inspectItem.thank_you_error) && (
                <div style={{ marginTop: '18px' }}>
                  <span className="inspect-label" style={{ color: '#b91c1c' }}>Email Delivery Error Details</span>
                  <div
                    className="admin-feedback-alert admin-feedback-alert--error"
                    style={{ marginTop: '6px', marginBottom: 0, fontSize: '0.84rem', wordBreak: 'break-word' }}
                  >
                    {inspectItem.invitation_error && (
                      <div><strong>Invitation Error:</strong> {inspectItem.invitation_error}</div>
                    )}
                    {inspectItem.thank_you_error && (
                      <div style={{ marginTop: inspectItem.invitation_error ? '6px' : 0 }}>
                        <strong>Thank-You Email Error:</strong> {inspectItem.thank_you_error}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
            <div className="admin-modal__footer">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setInspectItem(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

