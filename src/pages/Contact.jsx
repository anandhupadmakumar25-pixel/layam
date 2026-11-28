import { useState } from 'react'
import { submitContactEnquiry } from '../services/api.js'
import './Contact.css'

const INITIAL_FORM = {
  fullName: '',
  email: '',
  phone: '',
  serviceType: 'Wedding Shoots',
  eventDate: '',
  location: '',
  message: '',
}

function Contact() {
  const [formData, setFormData] = useState(INITIAL_FORM)
  const [submitted, setSubmitted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setErrorMsg('')

    try {
      await submitContactEnquiry({
        full_name: formData.fullName,
        email: formData.email,
        phone: formData.phone,
        service_type: formData.serviceType,
        event_date: formData.eventDate || undefined,
        location: formData.location,
        message: formData.message,
      })
      setSubmitted(true)
    } catch (err) {
      setErrorMsg(
        err?.message ||
          'Something went wrong. Please try again or contact us directly by phone.'
      )
    } finally {
      setLoading(false)
    }
  }

  const handleReset = () => {
    setFormData(INITIAL_FORM)
    setSubmitted(false)
    setErrorMsg('')
  }

  return (
    <div className="contact-page">
      {/* Hero */}
      <section className="contact-hero">
        <div className="container contact-hero__inner fade-up">
          <span className="contact-hero__eyebrow">Private Concierge</span>
          <h1 className="contact-hero__title">Enquire &amp; Reserve</h1>
          <p className="contact-hero__subtitle">
            Share the details of your upcoming celebration, portrait session, or brand commission.
            Our team responds to all enquiries within 24 hours.
          </p>
        </div>
      </section>

      {/* Main Content */}
      <section className="contact-section">
        <div className="container contact-section__grid">
          {/* Left Column: Atelier Details */}
          <aside className="contact-info">
            <div className="contact-info__card">
              <span className="contact-info__eyebrow">Studio &amp; Office</span>
              <h2>Layam Wedding Cinemas</h2>
              <p className="contact-info__lead">
                Private consultations and portrait sessions are hosted by appointment at our studio or on location.
              </p>

              <div className="contact-info__list">
                <div className="contact-info__item">
                  <span className="contact-info__label">Address</span>
                  <p>Layam Studio Kolenchery , Kochi , Kerala.</p>
                </div>

                <div className="contact-info__item">
                  <span className="contact-info__label">Email</span>
                  <p>
                    <a href="mailto:layamkolenchery@gmail.com">layamkolenchery@gmail.com</a>
                  </p>
                </div>

                <div className="contact-info__item">
                  <span className="contact-info__label">Telephone &amp; WhatsApp</span>
                  <p>
                    India: <a href="tel:+919744860510">+91 9744860510</a> &bull;{' '}
                    <a
                      href="https://wa.me/918589050510"
                      target="_blank"
                      rel="noreferrer"
                    >
                      +91 85890 50510
                    </a>
                  </p>
                  <p style={{ marginTop: '0.3rem' }}>
                    Dubai:{' '}
                    <a
                      href="https://wa.me/971529607091"
                      target="_blank"
                      rel="noreferrer"
                    >
                      +971 52 960 7091
                    </a>
                  </p>
                </div>
              </div>

              <div className="contact-info__image-wrap">
                <img
                  src="/layam-studio-office.jpg"
                  alt="Layam Wedding Cinemas Studio Kolenchery"
                  className="contact-info__img"
                />
              </div>
            </div>
          </aside>

          {/* Right Column: Bespoke Inquiry Form */}
          <div className="contact-form-wrap">
            {submitted ? (
              <div className="contact-confirmation">
                <span className="contact-confirmation__badge">Enquiry Received</span>
                <h2>Thank You, {formData.fullName}</h2>
                <p>
                  We have registered your enquiry for a <strong>{formData.serviceType}</strong>
                  {formData.location ? ` in ${formData.location}` : ''}. Our team will
                  contact you at <strong>{formData.email}</strong> within one business day with our
                  availability and bespoke details.
                </p>
                <button type="button" className="btn btn-outline" onClick={handleReset}>
                  Submit Another Enquiry
                </button>
              </div>
            ) : (
              <form className="contact-form" onSubmit={handleSubmit} noValidate>
                <h2 className="contact-form__title">Get In Touch</h2>
                <p className="contact-form__subtitle">
                  Please complete the fields below so we may connect with you.
                </p>

                <div className="contact-form__row">
                  <div className="contact-form__field">
                    <label htmlFor="fullName">Full Name *</label>
                    <input
                      id="fullName"
                      name="fullName"
                      type="text"
                      required
                      placeholder="e.g. Clara Laurent"
                      value={formData.fullName}
                      onChange={handleChange}
                      disabled={loading}
                    />
                  </div>

                  <div className="contact-form__field">
                    <label htmlFor="email">Email Address *</label>
                    <input
                      id="email"
                      name="email"
                      type="email"
                      required
                      placeholder="clara@domain.com"
                      value={formData.email}
                      onChange={handleChange}
                      disabled={loading}
                    />
                  </div>
                </div>

                <div className="contact-form__row">
                  <div className="contact-form__field">
                    <label htmlFor="phone">Phone Number</label>
                    <input
                      id="phone"
                      name="phone"
                      type="tel"
                      placeholder="+91 9744860510"
                      value={formData.phone}
                      onChange={handleChange}
                      disabled={loading}
                    />
                  </div>

                  <div className="contact-form__field">
                    <label htmlFor="serviceType">Commission Type *</label>
                    <select
                      id="serviceType"
                      name="serviceType"
                      value={formData.serviceType}
                      onChange={handleChange}
                      disabled={loading}
                    >
                      <option value="Wedding Shoots">Wedding Shoots</option>
                      <option value="Engagement Shoots">Engagement Shoots</option>
                      <option value="Brand Concept Shoots">Brand Concept Shoots</option>
                      <option value="Corporate Events">Corporate Events</option>
                      <option value="Moments & Celebrations">Moments &amp; Celebrations</option>
                    </select>
                  </div>
                </div>

                <div className="contact-form__row">
                  <div className="contact-form__field">
                    <label htmlFor="eventDate">Proposed Date(s)</label>
                    <input
                      id="eventDate"
                      name="eventDate"
                      type="date"
                      value={formData.eventDate}
                      onChange={handleChange}
                      disabled={loading}
                    />
                  </div>

                  <div className="contact-form__field">
                    <label htmlFor="location">Venue or City</label>
                    <input
                      id="location"
                      name="location"
                      type="text"
                      placeholder="e.g. Kochi, Kerala"
                      value={formData.location}
                      onChange={handleChange}
                      disabled={loading}
                    />
                  </div>
                </div>

                <div className="contact-form__field contact-form__field--message">
                  <label htmlFor="message">Tell Us About Your Vision *</label>
                  <textarea
                    id="message"
                    name="message"
                    rows="5"
                    required
                    placeholder="Share your aesthetic preferences, schedule, estimated guest count, or creative goals..."
                    value={formData.message}
                    onChange={handleChange}
                    disabled={loading}
                  />
                </div>

                {errorMsg && (
                  <div className="contact-form__error" role="alert">
                    <span>⚠ {errorMsg}</span>
                  </div>
                )}

                <button
                  type="submit"
                  className="btn btn-primary contact-form__submit"
                  disabled={loading}
                >
                  {loading ? (
                    <>
                      <span className="contact-form__spinner" />
                      Sending…
                    </>
                  ) : (
                    'Send Private Enquiry'
                  )}
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Location Map */}
        <div className="container">
          <div className="contact-map-simple">
            <iframe
              src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3929.409961340154!2d76.4730577!3d9.982954099999997!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3b07e0098d64511f%3A0xda45d7eafe0b14e9!2sLayam%20Wedding%20Cinemas!5e0!3m2!1sen!2sin!4v1795426705914!5m2!1sen!2sin"
              width="100%"
              height="260"
              style={{ border: 0 }}
              allowFullScreen
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
              title="Layam Wedding Cinemas Studio Location"
            />
          </div>
        </div>
      </section>
    </div>
  )
}

export default Contact
