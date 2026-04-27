/**
 * Shared tab utilities
 */

function isInternalUrl(url) {
  if (!url) return true
  return url.startsWith('about:') ||
    url.startsWith('moz-extension:') ||
    url.startsWith('chrome-extension:') ||
    url.startsWith('chrome:')
}

export { isInternalUrl }
