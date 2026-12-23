import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import GuestSelfieCapture from '../components/GuestSelfieCapture.jsx'
import GuestMatchingResults from '../components/GuestMatchingResults.jsx'
import {
  fetchGuestMatchedResults,
  restoreGuestSession,
  submitGuestConsent,
  submitGuestSelfieForMatching,
  verifyGuestQrToken,
} from '../services/api.js'
import './GuestEntry.css'

function formatEventDate(dateString) {
  if (!dateString) return ''
  const parsed = new Date(`${dateString}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return dateString
  return parsed.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

function GuestEntry() {
  const { token } = useParams()
  const [loading, setLoading] = useState(true)
  const [verification, setVerification] = useState(null)
  const [errorState, setErrorState] = useState(null)

  // Step state: 'consent' | 'declined' | 'capture' | 'results'
  const [step, setStep] = useState('consent')

  // Unchecked explicit consent controls (never preselected)
  // Pathway distinguishes 'adult_self' (18+ confirming own age) from 'guardian_minor'
  // (parent/legal guardian self-attestation for a minor; does not independently verify identity)
  const [consentChecked, setConsentChecked] = useState(false)
  const [consentPathway, setConsentPathway] = useState('')
  const [guardianChecked, setGuardianChecked] = useState(false)
  const [consentSubmitting, setConsentSubmitting] = useState(false)
  const [consentError, setConsentError] = useState('')
  const [formErrorField, setFormErrorField] = useState('')
  const [showPolicyDetails, setShowPolicyDetails] = useState(false)

  // Guest Registration details (Name, Email, optional Phone) for live photo alerts
  const [guestDetails, setGuestDetails] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = JSON.parse(
          window.localStorage.getItem('smart_studio_guest_profile') || '{}'
        )
        return {
          name: saved.name || '',
          email: saved.email || '',
          phone: saved.phone || '',
        }
      } catch {
        // fallback
      }
    }
    return { name: '', email: '', phone: '' }
  })

  // Selfie matching state (session authentication uses HttpOnly cookie only — no raw token in React state)
  const [matchLoading, setMatchLoading] = useState(false)
  const [matchError, setMatchError] = useState('')
  const [matchData, setMatchData] = useState(null)

  // Always scroll to top on mount and whenever step / loading state changes so mobile users never land at the bottom/footer
  useEffect(() => {
    if (typeof window !== 'undefined') {
      if ('scrollRestoration' in window.history) {
        window.history.scrollRestoration = 'manual'
      }
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
      document.documentElement.scrollTop = 0
      document.body.scrollTop = 0
    }
  }, [token, loading, step, errorState])

  useEffect(() => {
    let isMounted = true

    async function validateToken() {
      setLoading(true)
      setErrorState(null)
      setVerification(null)
      setConsentChecked(false)
      setConsentPathway('')
      setGuardianChecked(false)
      setMatchData(null)

      if (!token) {
        if (isMounted) {
          setErrorState({
            code: 'missing_token',
            title: 'Invalid QR Code',
            detail: 'No event access token was provided in this QR link.',
          })
          setLoading(false)
        }
        return
      }

      try {
        const data = await verifyGuestQrToken(token)
        if (!isMounted) return
        setVerification(data)

        // Check A: Does the guest already have an active gallery session on this device?
        try {
          const resultsData = await fetchGuestMatchedResults(token)
          if (isMounted && resultsData && Array.isArray(resultsData.results)) {
            setMatchData(resultsData)
            setStep('results')
            setLoading(false)
            return
          }
        } catch {
          // No active session cookie, proceed to registered profile check
        }

        // Check B: Did this guest previously register for this event? Auto-restore gallery
        const savedEmail = guestDetails.email
        if (savedEmail) {
          try {
            const restored = await restoreGuestSession(token, savedEmail)
            if (isMounted && restored && Array.isArray(restored.results)) {
              setMatchData(restored)
              setStep('results')
              setLoading(false)
              return
            }
          } catch {
            // Not yet registered for this specific event
          }
        }

        // Check C: New guest -> display consent and registration screen
        if (isMounted) {
          setStep('consent')
          setLoading(false)
        }
      } catch (err) {
        if (isMounted) {
          const code = err.payload?.code || 'invalid_token'
          let title = 'Invalid QR Code'
          if (code === 'guest_access_blocked' || code === 'qr_deactivated') {
            title = 'Guest Photo Access Concluded'
          } else if (code === 'guest_access_expired' || code === 'qr_expired') {
            title = 'Guest Viewing Window Has Concluded'
          } else if (code === 'qr_revoked') {
            title = 'QR Code Replaced by Organizer'
          } else if (code === 'event_unavailable') {
            title = 'This Event Is No Longer Available'
          }
          setErrorState({
            code,
            title,
            detail:
              err.message ||
              'This QR code is not valid or guest access has been concluded by the studio administrator.',
          })
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    validateToken()
    return () => {
      isMounted = false
    }
  }, [token])

  const eventInfo = verification?.event || null
  const recognitionInfo = verification?.recognition || null
  const isRecognitionAvailable = Boolean(recognitionInfo?.available)
  const sessionTtlMinutes = recognitionInfo?.session_ttl_minutes ?? 60

  const isRegistrationMandatory = Boolean(eventInfo?.guest_registration_mandatory)

  const handleAcceptConsent = async (e) => {
    e.preventDefault()
    if (consentSubmitting) return

    // 1. Consent Pathway Validation
    if (!consentPathway || (consentPathway !== 'adult_self' && consentPathway !== 'guardian_minor')) {
      setConsentError('Please select Step 1: whether you are an Adult Guest (18+) or a Parent/Guardian.')
      setFormErrorField('pathway')
      document.getElementById('consent-pathway-group')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }

    if (consentPathway === 'guardian_minor' && !guardianChecked) {
      setConsentError('Please confirm the parental/guardian biometric consent authorization box.')
      setFormErrorField('guardian')
      document.getElementById('guardian-consent-box')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }

    // 2. Explicit Biometric Consent Checkbox
    if (!consentChecked) {
      setConsentError('Please tick Step 2: explicit consent for AI biometric face matching to continue.')
      setFormErrorField('consent_box')
      document.getElementById('biometric-consent-row')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }

    // 3. Mandatory Registration Validation
    if (isRegistrationMandatory) {
      if (!guestDetails.name.trim()) {
        setConsentError('Guest registration is mandatory for this event. Please enter your Full Name.')
        setFormErrorField('name')
        const el = document.getElementById('guest-name-input')
        el?.focus()
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        return
      }
      if (!guestDetails.email.trim() || !guestDetails.email.includes('@')) {
        setConsentError('Guest registration is mandatory for this event. Please enter a valid Email Address.')
        setFormErrorField('email')
        const el = document.getElementById('guest-email-input')
        el?.focus()
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        return
      }
    }

    setFormErrorField('')
    setConsentSubmitting(true)
    setConsentError('')
    try {
      await submitGuestConsent(token, {
        consentAccepted: true,
        consentPathway,
        ageOrGuardianConfirmed: true,
        consentNoticeVersion: verification?.consent_notice_version || '2026.01-DPDP-v2',
      })

      // Check if this guest is already registered with face embeddings for this event
      if (guestDetails.email) {
        try {
          const restored = await restoreGuestSession(token, guestDetails.email)
          if (restored && Array.isArray(restored.results)) {
            setMatchData(restored)
            setStep('results')
            setConsentSubmitting(false)
            return
          }
        } catch {
          // New guest -> proceed to selfie capture
        }
      }

      setStep('capture')
    } catch (err) {
      setConsentError(
        err.message || 'Unable to record consent right now. Please try again.'
      )
    } finally {
      setConsentSubmitting(false)
    }
  }

  const handleDeclineConsent = async () => {
    setConsentSubmitting(true)
    setConsentError('')
    try {
      await submitGuestConsent(token, {
        consentAccepted: false,
        consentPathway: 'declined',
        ageOrGuardianConfirmed: false,
        consentNoticeVersion: verification?.consent_notice_version || '2026.01-DPDP-v2',
      })
    } catch {
      // Even if recording decline fails over network, respect guest's decline immediately
    } finally {
      setConsentChecked(false)
      setConsentPathway('')
      setGuardianChecked(false)
      setConsentSubmitting(false)
      setStep('declined')
    }
  }

  const handleSubmitSelfie = async (selfieFile) => {
    setMatchLoading(true)
    setMatchError('')
    try {
      const res = await submitGuestSelfieForMatching(token, selfieFile, guestDetails)
      if (typeof window !== 'undefined' && guestDetails.email) {
        try {
          window.localStorage.setItem(
            'smart_studio_guest_profile',
            JSON.stringify(guestDetails)
          )
        } catch {
          // ignore localStorage error
        }
      }
      setMatchData(res)
      setStep('results')
    } catch (err) {
      const code = err.payload?.code || ''
      if (
        code === 'session_expired' ||
        code === 'session_revoked' ||
        code === 'invalid_session' ||
        code === 'session_required'
      ) {
        setConsentChecked(false)
        setConsentPathway('')
        setGuardianChecked(false)
        setConsentError(
          err.message || 'Your guest session has expired. Please re-confirm consent to continue.'
        )
        setStep('consent')
      } else {
        setMatchError(
          err.message ||
            'Unable to analyze your selfie. Please try another clear selfie looking directly at the camera.'
        )
      }
    } finally {
      setMatchLoading(false)
    }
  }

  const handleRefreshPreviews = async () => {
    setMatchLoading(true)
    setMatchError('')
    try {
      const refreshed = await fetchGuestMatchedResults(token)
      setMatchData((prev) => ({
        ...(prev || {}),
        ...refreshed,
      }))
    } catch (err) {
      setMatchError(err.message || 'Unable to refresh photograph previews.')
    } finally {
      setMatchLoading(false)
    }
  }

  return (
    <div className="guest-entry-page">
      <div className="container guest-entry__container">
        <div className="guest-entry__brand-logo">
          <Link to="/">
            <img
              src="/layam-logo.png"
              alt="Layam Wedding Cinemas"
              className="guest-entry__logo-img"
            />
          </Link>
        </div>

        {loading ? (
          <div className="guest-entry-card guest-entry-card--loading fade-up">
            <span className="section-eyebrow">Layam Wedding Cinemas Guest Concierge</span>
            <h1 className="guest-entry__title">Verifying Event Access Pass...</h1>
            <p className="guest-entry__subtitle">
              Authenticating your cryptographic event QR token with the Layam Wedding Cinemas archive.
            </p>
          </div>
        ) : errorState ? (
          <div className="guest-entry-card guest-entry-card--error fade-up" role="alert">
            <span className="guest-entry__status-pill guest-entry__status-pill--error">
              Access Unavailable
            </span>
            <h1 className="guest-entry__title">{errorState.title}</h1>
            <p className="guest-entry__subtitle">{errorState.detail}</p>

            <div className="guest-entry__error-guidance">
              <p>
                If you scanned a table card at an event, please check with the event host or Layam
                Wedding Cinemas photography concierge for the latest active QR pass.
              </p>
            </div>

            <div className="guest-entry__actions">
              <Link to="/" className="btn btn-primary">
                Return to Layam Wedding Cinemas Home
              </Link>
              <Link to="/contact" className="btn btn-outline">
                Contact Studio Concierge
              </Link>
            </div>
          </div>
        ) : (
          <div className="guest-entry-card fade-up">
            {/* Event Header Banner */}
            <div
              className={`guest-entry__header ${
                step === 'capture' || step === 'results' ? 'guest-entry__header--compact' : ''
              }`}
            >
              <span className="guest-entry__status-pill guest-entry__status-pill--valid">
                Verified Event Guest Pass
              </span>
              <h1 className="guest-entry__title">{eventInfo?.name}</h1>
              <p className="guest-entry__meta">
                {formatEventDate(eventInfo?.event_date)}
                {eventInfo?.location ? ` • ${eventInfo.location}` : ''}
              </p>
            </div>

            <div className="gold-divider" />

            {/* Case A: Recognition Not Ready or Temporarily Disabled for this Event */}
            {!isRecognitionAvailable ? (
              <div className="guest-entry__unavailable-box" role="status">
                <span className="guest-entry__consent-eyebrow">
                  {recognitionInfo?.status_code === 'recognition_not_ready'
                    ? 'Photo Recognition Is Not Yet Ready'
                    : 'Recognition Temporarily Unavailable'}
                </span>
                <h2>
                  {recognitionInfo?.status_code === 'recognition_not_ready'
                    ? 'Event Photographs Are Still Being Prepared'
                    : 'Smart Photo Discovery Is Currently Paused'}
                </h2>
                <p>
                  {recognitionInfo?.status_message ||
                    'Photo recognition is not yet ready for this event. Please check back once the studio completes indexing.'}
                </p>
                <div className="guest-entry__footer-links" style={{ marginTop: '1.75rem' }}>
                  <Link to="/" className="btn btn-outline">
                    Explore Layam Wedding Cinemas
                  </Link>
                  <Link to="/contact" className="btn btn-outline">
                    Contact Studio Concierge
                  </Link>
                </div>
              </div>
            ) : step === 'declined' ? (
              /* Case B: Guest Explicitly Declined Consent */
              <div className="guest-entry__declined-box fade-up">
                <span className="guest-entry__consent-eyebrow">Consent Declined</span>
                <h2>You Have Declined Biometric Photo Matching</h2>
                <p>
                  We respect your privacy choice. Your camera was not activated, and no selfie or
                  biometric data was captured or processed.
                </p>
                <p>
                  If you would like assistance locating your event photographs without AI face
                  recognition, please reach out to our studio concierge team.
                </p>
                <div className="guest-entry__actions" style={{ marginTop: '1.75rem' }}>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => setStep('consent')}
                  >
                    Review Consent Notice Again
                  </button>
                  <Link to="/contact" className="btn btn-primary">
                    Contact Studio Concierge
                  </Link>
                </div>
              </div>
            ) : step === 'consent' ? (
              /* Case C: Step 1 — Dedicated Privacy & Biometric Consent Screen */
              <form onSubmit={handleAcceptConsent} className="guest-entry__consent-form">
                <div className="guest-entry__welcome">
                  <span className="section-eyebrow">Step 1 of 3 &bull; Privacy &amp; Consent</span>
                  <h2>Find Your Event Photographs Privately</h2>
                  <p>
                    {(
                      verification?.welcome_message ||
                      `Welcome to the official Layam Wedding Cinemas guest portal for ${eventInfo?.name}.`
                    ).replace(/Smart Studio/gi, 'Layam Wedding Cinemas')}
                  </p>
                </div>

                {consentError && (
                  <div className="guest-entry__inline-error" role="alert">
                    {consentError}
                  </div>
                )}

                <div className="guest-entry__consent-box">
                  <span className="guest-entry__consent-eyebrow">
                    Biometric Privacy &amp; Data Protection ({verification?.consent_notice_version || '2026.01-DPDP-v2'})
                  </span>
                  <h3>How Your Selfie Is Protected</h3>

                  {/* Condensed Luxury Highlights — Easy for guests to quickly scan */}
                  <div className="guest-entry__privacy-highlights">
                    <div className="guest-privacy-item">
                      <span className="guest-privacy-icon">🔒</span>
                      <div className="guest-privacy-text">
                        <strong>Private &amp; Confidential</strong>
                        <span>Only photographs containing your face will be shown to you.</span>
                      </div>
                    </div>
                    <div className="guest-privacy-item">
                      <span className="guest-privacy-icon">⚡</span>
                      <div className="guest-privacy-text">
                        <strong>Instant In-Memory Match</strong>
                        <span>Our AI analyzes facial features in real-time to find your event portraits.</span>
                      </div>
                    </div>
                    <div className="guest-privacy-item">
                      <span className="guest-privacy-icon">🛡️</span>
                      <div className="guest-privacy-text">
                        <strong>Zero Disk Storage</strong>
                        <span>Your reference selfie is never saved to disk and is immediately discarded.</span>
                      </div>
                    </div>
                  </div>

                  {/* Expandable Accordion for Complete DPDP Notice */}
                  <div className="guest-entry__policy-accordion">
                    <button
                      type="button"
                      className="guest-entry__policy-toggle-btn"
                      onClick={() => setShowPolicyDetails((prev) => !prev)}
                      aria-expanded={showPolicyDetails}
                    >
                      <span>
                        {showPolicyDetails
                          ? '▴ Hide Detailed Legal & Biometric Policy'
                          : '▾ Read Complete DPDP & Biometric Processing Notice'}
                      </span>
                    </button>

                    {showPolicyDetails && (
                      <div className="guest-entry__policy-full-content">
                        <ul className="guest-entry__privacy-list">
                          <li>
                            <strong>Why we ask for a selfie:</strong> Event photographs are kept private
                            so strangers cannot browse the full gallery. Your selfie is used solely to
                            locate photographs from <strong>{eventInfo?.name}</strong> in which you may
                            appear.
                          </li>
                          <li>
                            <strong>What biometric data is generated:</strong> Our AI engine detects your
                            face in memory and computes a temporary numerical facial feature vector (128-D
                            embedding) to compare strictly against indexed photographs from this event.
                          </li>
                          <li>
                            <strong>Your selfie &amp; embedding are never stored:</strong> Your uploaded
                            selfie and temporary guest face embedding are processed in memory only and
                            <strong> immediately discarded</strong> as soon as matching finishes. They are
                            never saved to disk or cloud storage.
                          </li>
                          <li>
                            <strong>Session &amp; audit retention:</strong> An encrypted session reference
                            and your consent record are retained for up to{' '}
                            <strong>{sessionTtlMinutes} minutes</strong> for your active preview session
                            (and minimal non-biometric audit logs are retained per studio policy).
                          </li>
                          <li>
                            <strong>Right to decline or request deletion:</strong> Participation is
                            completely voluntary. You may decline below at any time, or contact our
                            studio privacy desk via our <Link to="/contact">Contact Page</Link> regarding
                            privacy or deletion requests.
                          </li>
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Explicit Consent Pathway Selection & Unchecked Checkboxes */}
                  <div className="guest-entry__checkbox-stack">
                    <div
                      id="consent-pathway-group"
                      className={`guest-entry__pathway-group ${
                        formErrorField === 'pathway' ? 'guest-entry__pathway-group--error' : ''
                      }`}
                      role="radiogroup"
                      aria-label="Select Adult or Parent/Guardian Consent Pathway"
                    >
                      <span className="guest-entry__pathway-title">
                        1. Select Your Consent Pathway (Required):
                      </span>

                      <label className="guest-entry__checkbox-row">
                        <input
                          type="radio"
                          name="consent_pathway"
                          value="adult_self"
                          checked={consentPathway === 'adult_self'}
                          onChange={() => {
                            setConsentPathway('adult_self')
                            setGuardianChecked(true)
                            if (formErrorField === 'pathway') setFormErrorField('')
                          }}
                        />
                        <span>
                          <strong>Adult Guest (18+):</strong> I confirm that I am at least{' '}
                          <strong>18 years of age</strong> and I am consenting on my own behalf.
                        </span>
                      </label>

                      <label className="guest-entry__checkbox-row">
                        <input
                          type="radio"
                          name="consent_pathway"
                          value="guardian_minor"
                          checked={consentPathway === 'guardian_minor'}
                          onChange={() => {
                            setConsentPathway('guardian_minor')
                            setGuardianChecked(false)
                            if (formErrorField === 'pathway') setFormErrorField('')
                          }}
                        />
                        <span>
                          <strong>Parent or Legal Guardian for a Minor:</strong> I am the parent or
                          lawful guardian consenting on behalf of a minor guest (under 18).
                        </span>
                      </label>
                    </div>

                    {consentPathway === 'guardian_minor' && (
                      <div
                        id="guardian-consent-box"
                        className={`guest-entry__guardian-notice ${
                          formErrorField === 'guardian' ? 'guest-entry__guardian-notice--error' : ''
                        }`}
                      >
                        <strong>Important Notice on Guardian Consent:</strong> Selecting this option
                        records your self-attestation only; this form does not independently verify
                        legal guardian identity. Verifyable guardian consent procedures require legal
                        review before processing minors&apos; biometric data in production.
                        <label className="guest-entry__checkbox-row" style={{ marginTop: '0.75rem' }}>
                          <input
                            type="checkbox"
                            checked={guardianChecked}
                            onChange={(e) => {
                              setGuardianChecked(e.target.checked)
                              if (formErrorField === 'guardian') setFormErrorField('')
                            }}
                          />
                          <span>
                            I confirm that I am the lawful parent or legal guardian authorized to
                            grant biometric processing consent for this minor guest.
                          </span>
                        </label>
                      </div>
                    )}

                    <span className="guest-entry__pathway-title">
                      2. Explicit Biometric Processing Consent (Required):
                    </span>

                    <label
                      id="biometric-consent-row"
                      className={`guest-entry__checkbox-row ${
                        formErrorField === 'consent_box' ? 'guest-entry__checkbox-row--error' : ''
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={consentChecked}
                        onChange={(e) => {
                          setConsentChecked(e.target.checked)
                          if (formErrorField === 'consent_box') setFormErrorField('')
                        }}
                      />
                      <span>
                        I have read the Privacy Notice and <strong>explicitly consent</strong> to
                        Layam Wedding Cinemas processing my selfie using AI face recognition solely to find
                        my photographs from <strong>{eventInfo?.name}</strong>.
                      </span>
                    </label>

                    <span
                      className="guest-entry__pathway-title"
                      style={{ marginTop: '1.35rem' }}
                    >
                      {isRegistrationMandatory
                        ? '3. Guest Registration (Required by Event Host *):'
                        : '3. Register for Live Photo Updates (Optional):'}
                    </span>
                    <p className="guest-entry__reg-hint">
                      {isRegistrationMandatory
                        ? `The host of ${eventInfo?.name || 'this event'} requires guest registration to access the private gallery and send real-time portrait updates.`
                        : 'Register to receive an automated notification whenever new photographs of you are uploaded by our photography team.'}
                    </p>

                    <div className="guest-entry__reg-grid">
                      <div className="guest-entry__reg-field">
                        <label htmlFor="guest-name-input">
                          Your Full Name {isRegistrationMandatory ? '*' : ''}
                        </label>
                        <input
                          id="guest-name-input"
                          type="text"
                          required={isRegistrationMandatory}
                          placeholder="e.g. Priya Sharma"
                          value={guestDetails.name}
                          onChange={(e) => {
                            setGuestDetails((prev) => ({
                              ...prev,
                              name: e.target.value,
                            }))
                            if (formErrorField === 'name') setFormErrorField('')
                          }}
                          className={`guest-entry__reg-input ${
                            formErrorField === 'name' ? 'guest-entry__reg-input--error' : ''
                          }`}
                        />
                        {formErrorField === 'name' && (
                          <span className="guest-entry__field-error-text">
                            ⚠️ Please enter your Full Name to proceed.
                          </span>
                        )}
                      </div>
                      <div className="guest-entry__reg-field">
                        <label htmlFor="guest-email-input">
                          Email Address {isRegistrationMandatory ? '*' : ''}
                        </label>
                        <input
                          id="guest-email-input"
                          type="email"
                          required={isRegistrationMandatory}
                          placeholder="e.g. priya@gmail.com"
                          value={guestDetails.email}
                          onChange={(e) => {
                            setGuestDetails((prev) => ({
                              ...prev,
                              email: e.target.value,
                            }))
                            if (formErrorField === 'email') setFormErrorField('')
                          }}
                          className={`guest-entry__reg-input ${
                            formErrorField === 'email' ? 'guest-entry__reg-input--error' : ''
                          }`}
                        />
                        {formErrorField === 'email' && (
                          <span className="guest-entry__field-error-text">
                            ⚠️ Please enter a valid Email Address to proceed.
                          </span>
                        )}
                      </div>
                      <div className="guest-entry__reg-field">
                        <label htmlFor="guest-phone-input">WhatsApp / Mobile (Optional)</label>
                        <input
                          id="guest-phone-input"
                          type="tel"
                          placeholder="e.g. +91 98765 43210"
                          value={guestDetails.phone}
                          onChange={(e) =>
                            setGuestDetails((prev) => ({
                              ...prev,
                              phone: e.target.value,
                            }))
                          }
                          className="guest-entry__reg-input"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {consentError && (
                  <div className="guest-entry__inline-error guest-entry__inline-error--action" role="alert">
                    ⚠️ {consentError}
                  </div>
                )}

                <div className="guest-entry__actions">
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={handleDeclineConsent}
                    disabled={consentSubmitting}
                  >
                    Decline &amp; Exit
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={consentSubmitting}
                  >
                    {consentSubmitting
                      ? 'Recording Consent...'
                      : 'I Consent — Continue to Selfie Capture'}
                  </button>
                </div>
              </form>
            ) : step === 'capture' ? (
              /* Case D: Step 2 — Camera / File Selfie Capture (Only mounted after consent) */
              <GuestSelfieCapture
                eventName={eventInfo?.name}
                onSubmitSelfie={handleSubmitSelfie}
                onCancel={() => {
                  setMatchError('')
                  setStep('consent')
                }}
                isSubmitting={matchLoading}
                serverError={matchError}
              />
            ) : (
              /* Case E: Step 3 — Matched Event Photographs Preview & Secure Download Grid */
              <GuestMatchingResults
                qrToken={token}
                eventInfo={eventInfo}
                matchData={matchData}
                loading={matchLoading}
                error={matchError}
                onRetakeSelfie={() => {
                  setMatchError('')
                  setStep('capture')
                }}
                onRefreshPreviews={handleRefreshPreviews}
                onSessionExpired={(message) => {
                  setConsentChecked(false)
                  setConsentPathway('')
                  setGuardianChecked(false)
                  setConsentError(
                    message ||
                      'Your guest session has expired. Please re-confirm consent to continue downloading your photographs.'
                  )
                  setStep('consent')
                }}
              />
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default GuestEntry
