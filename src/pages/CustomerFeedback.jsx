import { useState, useEffect, useRef } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  submitCustomerFeedback,
  fetchPublicStudioProfile,
  verifyFeedbackToken,
} from '../services/api'
import './CustomerFeedback.css'

const DEFAULT_GOOGLE_REVIEW_URL = 'https://g.page/r/CekUC_7q10XaEBM/review'

const EMOJI_OPTIONS = [
  { key: 'very_bad', emoji: '😡', label: 'Very Bad' },
  { key: 'not_good', emoji: '😞', label: 'Not Good' },
  { key: 'average', emoji: '😐', label: 'Average' },
  { key: 'good', emoji: '😊', label: 'Good' },
  { key: 'excellent', emoji: '😍', label: 'Excellent' },
]

const RATING_DESCRIPTIONS = {
  1: '1 Star — Poor',
  2: '2 Stars — Fair',
  3: '3 Stars — Average',
  4: '4 Stars — Good',
  5: '5 Stars — Excellent',
}

function StarIcon({ filled = false, size = 32 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? '#c5a059' : 'none'}
      stroke={filled ? '#c5a059' : '#d5d0c7'}
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`star-svg ${filled ? 'is-filled' : 'is-empty'}`}
      aria-hidden="true"
    >
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  )
}

function GoogleIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="google-btn__icon">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
      />
    </svg>
  )
}

export default function CustomerFeedback() {
  const [searchParams] = useSearchParams()
  const invitationToken = searchParams.get('token') || ''

  const [selectedEmoji, setSelectedEmoji] = useState(null)
  const [rating, setRating] = useState(0)
  const [hoverRating, setHoverRating] = useState(0)
  const [message, setMessage] = useState('')
  const [validationError, setValidationError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [googleReviewUrl, setGoogleReviewUrl] = useState(
    import.meta.env.VITE_GOOGLE_REVIEW_URL || DEFAULT_GOOGLE_REVIEW_URL
  )
  const [submitError, setSubmitError] = useState('')
  const [copiedMessage, setCopiedMessage] = useState(false)
  const redirectTimerRef = useRef(null)

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current)
      }
    }
  }, [])

  // Invitation token verification state
  const [tokenCustomer, setTokenCustomer] = useState(null)
  const [tokenError, setTokenError] = useState('')
  const [isVerifyingToken, setIsVerifyingToken] = useState(Boolean(invitationToken))

  // Dynamically load configured Google Review URL from public studio profile
  useEffect(() => {
    let isMounted = true
    fetchPublicStudioProfile()
      .then((profile) => {
        if (isMounted && profile?.google_review_url) {
          setGoogleReviewUrl(profile.google_review_url.trim())
        }
      })
      .catch(() => {
        // Fall back gracefully to environment or hardcoded default
      })
    return () => {
      isMounted = false
    }
  }, [])

  // Verify invitation token if present
  useEffect(() => {
    if (!invitationToken) {
      setIsVerifyingToken(false)
      return
    }

    let isMounted = true
    verifyFeedbackToken(invitationToken)
      .then((data) => {
        if (isMounted) {
          setTokenCustomer(data)
          setIsVerifyingToken(false)
        }
      })
      .catch((err) => {
        if (isMounted) {
          setTokenError(err.message || 'This feedback invitation link is invalid or has expired.')
          setIsVerifyingToken(false)
        }
      })

    return () => {
      isMounted = false
    }
  }, [invitationToken])

  const handleEmojiSelect = (key) => {
    setSelectedEmoji(key)
    if (validationError) setValidationError('')
  }

  const handleStarClick = (val) => {
    setRating(val)
    if (validationError) setValidationError('')
  }

  const handleMessageChange = (e) => {
    const text = e.target.value
    if (text.length <= 1000) {
      setMessage(text)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (isSubmitting) return
    setValidationError('')
    setSubmitError('')

    // Validation: Require both emoji and star rating
    if (!selectedEmoji && !rating) {
      setValidationError('Please select an emoji and a star rating before submitting.')
      return
    }
    if (!selectedEmoji) {
      setValidationError('Please select an emoji that reflects your experience.')
      return
    }
    if (!rating) {
      setValidationError('Please select a star rating (1 to 5) before submitting.')
      return
    }

    setIsSubmitting(true)
    let redirectingToGoogle = false

    try {
      const res = await submitCustomerFeedback({
        emoji: selectedEmoji,
        rating,
        message: message.trim(),
        token: invitationToken,
      })

      const resolvedGoogleUrl = (res?.google_review_url || googleReviewUrl || '').trim()
      if (res?.google_review_url) {
        setGoogleReviewUrl(res.google_review_url)
      }

      if (resolvedGoogleUrl && /^https?:\/\//i.test(resolvedGoogleUrl)) {
        redirectingToGoogle = true
        window.location.assign(resolvedGoogleUrl)
        // Fallback: if browser blocks/cancels redirect or returns cleanly, show Thank You screen
        redirectTimerRef.current = setTimeout(() => {
          setIsSubmitted(true)
          setIsSubmitting(false)
        }, 1200)
        return
      }

      setIsSubmitted(true)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      console.error('Feedback submit error:', err)
      setSubmitError(
        err.message || 'Unable to submit feedback right now. Please try again.'
      )
    } finally {
      if (!redirectingToGoogle) {
        setIsSubmitting(false)
      }
    }
  }

  const handleCopyWrittenFeedback = async () => {
    const trimmed = message.trim()
    if (!trimmed) return
    try {
      await navigator.clipboard.writeText(trimmed)
      setCopiedMessage(true)
      setTimeout(() => setCopiedMessage(false), 2500)
    } catch {
      // Clipboard API unavailable in restricted contexts; ignore silently
    }
  }

  const handleResetForm = () => {
    setSelectedEmoji(null)
    setRating(0)
    setHoverRating(0)
    setMessage('')
    setValidationError('')
    setSubmitError('')
    setCopiedMessage(false)
    setIsSubmitted(false)
  }

  const activeRating = hoverRating || rating

  return (
    <div className="feedback-page">
      {/* Background ambient accents */}
      <div className="feedback-page__ambient-top" aria-hidden="true" />
      <div className="feedback-page__ambient-bottom" aria-hidden="true" />

      <div className="container feedback-page__container">
        <div className="feedback-card">
          {isVerifyingToken ? (
            <div className="feedback-loading-state">
              <span className="feedback-submit-btn__spinner" aria-hidden="true" />
              <p>Verifying your personal feedback invitation...</p>
            </div>
          ) : tokenError ? (
            <div className="feedback-token-error fade-up">
              <div className="feedback-alert feedback-alert--warning" role="alert">
                <span className="feedback-alert__icon">⚠️</span>
                <span>{tokenError}</span>
              </div>
              <p className="feedback-header__subtitle">
                If you have already submitted your feedback, we sincerely thank you for your time!
              </p>
              <div className="feedback-thankyou__nav" style={{ marginTop: '24px' }}>
                <Link to="/" className="feedback-secondary-link">
                  ← Return to Studio Homepage
                </Link>
              </div>
            </div>
          ) : !isSubmitted ? (
            /* ================= FORM VIEW ================= */
            <form onSubmit={handleSubmit} noValidate className="feedback-form">
              {/* Header Badge */}
              <div className="feedback-header">
                <span className="feedback-header__eyebrow">Layam Wedding Cinemas • Client Experience</span>
                {/* 2. Main Heading */}
                <h1 className="feedback-header__title">Customer Feedback ❤️</h1>
                <p className="feedback-header__subtitle">
                  How would you rate your overall experience with our service?
                </p>

                {/* Personalized Greeting for Registered Customer */}
                {tokenCustomer?.customer_name && (
                  <div className="feedback-customer-pill fade-in">
                    <span>
                      Welcome, <strong>{tokenCustomer.customer_name}</strong>! We appreciate your partnership with us.
                    </span>
                  </div>
                )}
              </div>

              {/* Validation Alert */}
              {validationError && (
                <div className="feedback-alert feedback-alert--warning" role="alert">
                  <span className="feedback-alert__icon">⚠️</span>
                  <span>{validationError}</span>
                </div>
              )}

              {/* 3. Interactive Emoji Feedback Section */}
              <section className="feedback-section" aria-labelledby="emoji-section-title">
                <h2 id="emoji-section-title" className="visually-hidden">
                  Overall Experience Emoji
                </h2>
                <div
                  className="feedback-emojis"
                  role="radiogroup"
                  aria-label="How would you rate your overall experience with our service?"
                >
                  {EMOJI_OPTIONS.map((item) => {
                    const isSelected = selectedEmoji === item.key
                    return (
                      <button
                        key={item.key}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        className={`feedback-emoji-btn ${isSelected ? 'is-selected' : ''}`}
                        onClick={() => handleEmojiSelect(item.key)}
                        title={item.label}
                      >
                        <span className="feedback-emoji-btn__char" aria-hidden="true">
                          {item.emoji}
                        </span>
                        <span className="feedback-emoji-btn__label">{item.label}</span>
                      </button>
                    )
                  })}
                </div>

                {/* Selected Emoji Indicator Banner */}
                {selectedEmoji && (
                  <div className="feedback-selected-banner-wrap fade-in">
                    <div className="feedback-selected-banner">
                      <span className="feedback-selected-banner__text">
                        Selected:{' '}
                        <strong>
                          {EMOJI_OPTIONS.find((e) => e.key === selectedEmoji)?.emoji}{' '}
                          {EMOJI_OPTIONS.find((e) => e.key === selectedEmoji)?.label}
                        </strong>
                      </span>
                    </div>
                  </div>
                )}
              </section>

              {/* 4. Star Rating Section */}
              <section className="feedback-section feedback-section--stars" aria-labelledby="stars-section-title">
                <h2 id="stars-section-title" className="feedback-section__heading">
                  Rate Us ⭐
                </h2>

                <div
                  className="feedback-stars"
                  role="radiogroup"
                  aria-label="Star rating out of 5"
                  onMouseLeave={() => setHoverRating(0)}
                >
                  {[1, 2, 3, 4, 5].map((val) => {
                    const isFilled = val <= activeRating
                    return (
                      <button
                        key={val}
                        type="button"
                        role="radio"
                        aria-checked={rating === val}
                        className={`feedback-star-btn ${isFilled ? 'is-active' : ''}`}
                        onClick={() => handleStarClick(val)}
                        onMouseEnter={() => setHoverRating(val)}
                        onFocus={() => setHoverRating(val)}
                        onBlur={() => setHoverRating(0)}
                        aria-label={`${val} star${val > 1 ? 's' : ''}`}
                      >
                        <StarIcon filled={isFilled} size={34} />
                      </button>
                    )
                  })}
                </div>

                {/* Rating Label / Description */}
                <div className="feedback-rating-label">
                  {rating > 0 ? (
                    <span className="feedback-rating-label__active">
                      {RATING_DESCRIPTIONS[rating]}
                    </span>
                  ) : (
                    <span className="feedback-rating-label__prompt">
                      Click a star to rate from 1 to 5
                    </span>
                  )}
                </div>
              </section>

              {/* 5. Optional Message Section */}
              <section className="feedback-section" aria-labelledby="message-section-title">
                <label id="message-section-title" htmlFor="feedback-message" className="feedback-section__heading">
                  Tell us about your experience <span className="feedback-section__optional">(optional)</span>
                </label>
                <div className="feedback-textarea-wrapper">
                  <textarea
                    id="feedback-message"
                    name="message"
                    value={message}
                    onChange={handleMessageChange}
                    placeholder="Tell us what you liked or how we can improve..."
                    rows={4}
                    maxLength={1000}
                    className="feedback-textarea"
                  />
                  <div className="feedback-textarea__counter">
                    {message.length} / 1000
                  </div>
                </div>
              </section>

              {/* 6. Submit Review Button */}
              <div className="feedback-actions">
                {submitError && (
                  <div className="feedback-alert feedback-alert--error" role="alert">
                    <span className="feedback-alert__icon">⚠️</span>
                    <span>{submitError}</span>
                  </div>
                )}
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className={`feedback-submit-btn ${isSubmitting ? 'is-loading' : ''}`}
                >
                  {isSubmitting ? (
                    <>
                      <span className="feedback-submit-btn__spinner" aria-hidden="true" />
                      <span>Submitting Feedback...</span>
                    </>
                  ) : (
                    <>
                      <span>Submit Feedback ❤️</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            /* ================= THANK YOU VIEW ================= */
            <div className="feedback-thankyou fade-up">
              {/* Animated Success Badge */}
              <div className="feedback-thankyou__badge" aria-hidden="true">
                <span className="feedback-thankyou__heart">❤️</span>
              </div>

              {/* Exact Thank You Copy per Specification */}
              <h2 className="feedback-thankyou__title">Thank You!</h2>
              <p className="feedback-thankyou__body">
                Thank you for taking the time to share your feedback!
              </p>
              <p className="feedback-thankyou__body">
                Your opinion means a lot to us. Your valuable suggestions help us improve our photography,
                website experience and customer service.
              </p>
              <p className="feedback-thankyou__closing">
                We look forward to serving you again! ❤️
              </p>

              {/* Submitted summary chip */}
              <div className="feedback-thankyou__summary">
                <span className="feedback-thankyou__chip">
                  Sentiment: {EMOJI_OPTIONS.find((e) => e.key === selectedEmoji)?.emoji}{' '}
                  {EMOJI_OPTIONS.find((e) => e.key === selectedEmoji)?.label}
                </span>
                <span className="feedback-thankyou__chip">
                  Rating: {'★'.repeat(rating || 5)} ({RATING_DESCRIPTIONS[rating || 5]})
                </span>
              </div>

              {/* Google Review Integration Section */}
              <div className="feedback-google-card">
                <div className="feedback-google-card__header">
                  <GoogleIcon size={24} />
                  <span className="feedback-google-card__heading">Help Others Discover Us</span>
                </div>
                <p className="feedback-google-card__text">
                  Your feedback is safely recorded with our studio. To publish a public review on Google,
                  please confirm and post it directly on Google using the button below.
                </p>

                <div className="feedback-google-card__actions">
                  {message.trim() && (
                    <button
                      type="button"
                      onClick={handleCopyWrittenFeedback}
                      className="feedback-copy-btn"
                    >
                      {copiedMessage ? '✓ Copied Feedback Text' : '📋 Copy Written Feedback'}
                    </button>
                  )}

                  {googleReviewUrl ? (
                    <a
                      href={googleReviewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="feedback-google-btn"
                    >
                      <GoogleIcon size={20} />
                      <span>Share Your Review on Google ⭐</span>
                    </a>
                  ) : (
                    <div className="feedback-alert feedback-alert--warning">
                      Google Review link is not configured yet. Please check back soon.
                    </div>
                  )}
                </div>

                <p className="feedback-google-card__note">
                  Google requires customers to submit reviews directly while signed into their Google account.
                </p>
              </div>

              {/* Secondary Navigation Actions */}
              <div className="feedback-thankyou__nav">
                {!invitationToken && (
                  <button
                    type="button"
                    onClick={handleResetForm}
                    className="feedback-secondary-btn"
                  >
                    Submit Another Response
                  </button>
                )}
                <Link to="/" className="feedback-secondary-link">
                  ← Back to Homepage
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
