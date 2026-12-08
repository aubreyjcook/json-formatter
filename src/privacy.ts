/** Interactions for the privacy policy page. */
import { resetConsent } from './ads'

const button = document.getElementById('reset-consent')
const note = document.getElementById('reset-note')

if (button) {
  button.addEventListener('click', () => {
    resetConsent()
    if (note) {
      note.textContent =
        'Preference reset. You will be asked again the next time you visit the formatter.'
    }
  })
}
