/**
 * AdSense integration with a consent gate.
 *
 * No ad request is made until the visitor explicitly accepts cookies. The
 * choice is persisted in localStorage and can be reset from the footer or the
 * privacy policy page. For EEA/UK/Swiss traffic, Google requires a certified
 * consent management platform for personalized ads — see README.md.
 */

const STORAGE_KEY = 'jsonfmt-ad-consent'
const PLACEHOLDER_CLIENT = 'ca-pub-XXXXXXXXXXXXXXXX'

declare global {
  interface Window {
    adsbygoogle?: unknown[]
  }
}

export function initAds(): void {
  const host = document.getElementById('ad-slot-host')
  if (!host) return

  const client = import.meta.env.VITE_ADSENSE_CLIENT || ''
  const slot = import.meta.env.VITE_ADSENSE_SLOT || ''
  const configured = client.length > 0 && client !== PLACEHOLDER_CLIENT

  if (!configured) {
    host.innerHTML =
      '<p class="ad-label">Advertisement</p>' +
      '<p class="ad-note">Ad slot ready — set <code>VITE_ADSENSE_CLIENT</code> in <code>.env</code> to serve ads here.</p>'
    return
  }

  const saved = localStorage.getItem(STORAGE_KEY)
  if (saved === 'granted') {
    loadAds(client, slot, host)
  } else if (saved === 'denied') {
    // The visitor declined; no ads and no banner.
  } else {
    showConsentBanner(client, slot, host)
  }
}

export function resetConsent(): void {
  localStorage.removeItem(STORAGE_KEY)
}

function loadAds(client: string, slot: string, host: HTMLElement): void {
  host.replaceChildren()
  const label = document.createElement('p')
  label.className = 'ad-label'
  label.textContent = 'Advertisement'
  const ins = document.createElement('ins')
  ins.className = 'adsbygoogle'
  ins.style.display = 'block'
  ins.setAttribute('data-ad-client', client)
  ins.setAttribute('data-ad-slot', slot)
  ins.setAttribute('data-ad-format', 'auto')
  ins.setAttribute('data-full-width-responsive', 'true')
  host.append(label, ins)

  const script = document.createElement('script')
  script.async = true
  script.crossOrigin = 'anonymous'
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}`
  script.addEventListener('error', () => {
    const note = document.createElement('p')
    note.className = 'ad-note'
    note.textContent = 'Advertisements are not available in this browser.'
    host.append(note)
  })
  document.head.append(script)

  try {
    window.adsbygoogle = window.adsbygoogle || []
    window.adsbygoogle.push({})
  } catch {
    // Ad library unavailable; the slot simply stays empty.
  }
}

function showConsentBanner(client: string, slot: string, host: HTMLElement): void {
  const banner = document.createElement('div')
  banner.className = 'consent-banner'
  banner.setAttribute('role', 'dialog')
  banner.setAttribute('aria-label', 'Cookie consent')

  const text = document.createElement('p')
  text.innerHTML =
    'We use cookies and similar technologies to serve personalized advertisements via ' +
    'Google AdSense and to remember your choices. You can accept or decline. See our ' +
    '<a href="./privacy.html">Privacy Policy</a> for details.'

  const actions = document.createElement('div')
  actions.className = 'consent-actions'
  const decline = document.createElement('button')
  decline.type = 'button'
  decline.className = 'btn btn-sm'
  decline.textContent = 'Decline'
  const accept = document.createElement('button')
  accept.type = 'button'
  accept.className = 'btn btn-primary btn-sm'
  accept.textContent = 'Accept'
  actions.append(decline, accept)
  banner.append(text, actions)
  document.body.append(banner)

  accept.addEventListener('click', () => {
    localStorage.setItem(STORAGE_KEY, 'granted')
    banner.remove()
    loadAds(client, slot, host)
  })
  decline.addEventListener('click', () => {
    localStorage.setItem(STORAGE_KEY, 'denied')
    banner.remove()
  })
}
