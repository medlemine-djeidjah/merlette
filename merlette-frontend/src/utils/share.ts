/** Copy a canonical public link, including on browsers without Clipboard API access. */
export async function copyShareLink(path: string): Promise<boolean> {
  const url = new URL(path, window.location.origin).href
  try {
    await navigator.clipboard.writeText(url)
    return true
  } catch {
    // HTTP and browser permissions can make the modern Clipboard API unavailable.
  }

  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  const input = document.createElement('textarea')
  input.value = url
  input.readOnly = true
  input.style.cssText = 'position:fixed;top:0;left:-9999px;font-size:16px;'
  const container = document.querySelector('dialog[open]') || document.body
  container.appendChild(input)
  try {
    input.focus()
    input.select()
    if (document.execCommand('copy')) return true
  } catch {
    // Offer a selectable link if the browser blocks both copy methods.
  } finally {
    input.remove()
    previousFocus?.focus({ preventScroll: true })
  }
  window.prompt('Copiez ce lien pour le partager :', url)
  return false
}
