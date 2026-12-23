/**
 * Extract a Google Drive file ID from common share/view/open/uc URLs.
 * Examples:
 * - https://drive.google.com/file/d/FILE_ID/view?usp=sharing
 * - https://drive.google.com/open?id=FILE_ID
 * - https://drive.google.com/uc?id=FILE_ID&export=view
 */
export function extractGoogleDriveFileId(url) {
  if (!url || typeof url !== 'string') return null
  const trimmed = url.trim()
  if (!trimmed.includes('drive.google.com')) return null

  const fileMatch = trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]+)/)
  if (fileMatch?.[1]) return fileMatch[1]

  try {
    const parsed = new URL(trimmed)
    const idParam = parsed.searchParams.get('id')
    if (idParam && /^[a-zA-Z0-9_-]+$/.test(idParam)) {
      return idParam
    }
  } catch {
    // Ignore malformed partial URLs while typing
  }

  return null
}

/**
 * Normalize image URLs for reliable <img> rendering.
 * Converts Google Drive viewer links into direct high-res image thumbnail URLs.
 */
export function normalizeImageUrl(url, width = 1600) {
  if (!url || typeof url !== 'string') return ''
  const trimmed = url.trim()
  if (!trimmed) return ''

  const driveId = extractGoogleDriveFileId(trimmed)
  if (driveId) {
    return `https://drive.google.com/thumbnail?id=${driveId}&sz=w${width}`
  }

  return trimmed
}
