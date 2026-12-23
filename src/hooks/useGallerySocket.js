import { useEffect, useRef, useState } from 'react'
import { getActiveEnvironment } from '../services/api.js'

export function getWebSocketBaseUrl() {
  if (typeof window === 'undefined') return ''
  const env = getActiveEnvironment()
  if (env === 'local') {
    const host = window.location.hostname || '127.0.0.1'
    return `ws://${host}:8001/ws`
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  const host = window.location.host
  return `${protocol}//${host}/ws`
}

/**
 * Custom React hook for live WebSocket photo updates.
 *
 * @param {number|string|null} eventId - Optional event ID to subscribe to. If null/undefined, subscribes globally.
 * @param {object} callbacks - { onPhotoIngested, onPhotoDeleted, onCountUpdated }
 */
export function useGallerySocket(eventId, callbacks = {}) {
  const [isConnected, setIsConnected] = useState(false)
  const [lastMessage, setLastMessage] = useState(null)
  const socketRef = useRef(null)
  const reconnectTimeoutRef = useRef(null)
  const retryCountRef = useRef(0)
  const callbacksRef = useRef(callbacks)

  // Keep callbacks ref current to avoid unnecessary socket reconnects
  callbacksRef.current = callbacks

  useEffect(() => {
    let isCancelled = false

    function connect() {
      if (isCancelled) return

      const base = getWebSocketBaseUrl()
      if (!base) return

      const path = eventId ? `${base}/events/${eventId}/` : `${base}/gallery/`

      try {
        const ws = new WebSocket(path)
        socketRef.current = ws

        ws.onopen = () => {
          if (isCancelled) {
            ws.close()
            return
          }
          setIsConnected(true)
          retryCountRef.current = 0
          if (callbacksRef.current.onConnected) {
            callbacksRef.current.onConnected()
          }
        }

        ws.onmessage = (event) => {
          if (isCancelled) return
          try {
            const data = JSON.parse(event.data)
            setLastMessage(data)

            if (data.type === 'PHOTO_INGESTED' && callbacksRef.current.onPhotoIngested) {
              callbacksRef.current.onPhotoIngested(data.photo, data)
            } else if (data.type === 'PHOTO_DELETED' && callbacksRef.current.onPhotoDeleted) {
              callbacksRef.current.onPhotoDeleted(data.photo_id, data)
            } else if (data.type === 'COUNT_UPDATED' && callbacksRef.current.onCountUpdated) {
              callbacksRef.current.onCountUpdated(data.photo_count, data)
            }
          } catch {
            // Ignore non-json frames
          }
        }

        ws.onclose = () => {
          if (isCancelled) return
          setIsConnected(false)
          socketRef.current = null

          // Exponential backoff reconnect: 1s, 2s, 4s, capped at 10s
          const delay = Math.min(1000 * 2 ** retryCountRef.current, 10000)
          retryCountRef.current += 1
          reconnectTimeoutRef.current = setTimeout(connect, delay)
        }

        ws.onerror = () => {
          // Socket will trigger onclose automatically
        }
      } catch {
        const delay = Math.min(1000 * 2 ** retryCountRef.current, 10000)
        retryCountRef.current += 1
        reconnectTimeoutRef.current = setTimeout(connect, delay)
      }
    }

    connect()

    // Keepalive ping every 25 seconds
    const pingInterval = setInterval(() => {
      if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
        socketRef.current.send(JSON.stringify({ type: 'PING' }))
      }
    }, 25000)

    return () => {
      isCancelled = true
      clearInterval(pingInterval)
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current)
      }
      if (socketRef.current) {
        socketRef.current.close()
      }
    }
  }, [eventId])

  return { isConnected, lastMessage }
}

