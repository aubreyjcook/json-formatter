import './style.css'
import { initAds, resetConsent } from './ads'
import { parseJson, validateJson } from './core'
import type { JsonErrorInfo, ValidationResult } from './core'
import { formatValue, highlightJson } from './format'
import type { FormatOptions, IndentSize } from './format'
import { buildTree, collapseAll, expandAll } from './tree'

const SAMPLE = String.raw`{
  "store": {
    "name": "ACME Widgets",
    "founded": 1997,
    "active": true,
    "rating": 4.8,
    "website": "https://example.com",
    "headquarters": { "city": "Springfield", "state": null, "zip": "12345" }
  },
  "departments": ["sales", "engineering", "support"],
  "employees": [
    {
      "id": 1,
      "name": "Jane Doe",
      "role": "engineer",
      "fullTime": true,
      "skills": ["TypeScript", "JSON", "Coffee"],
      "startDate": "2019-04-01"
    },
    {
      "id": 2,
      "name": "John Smith",
      "role": "designer",
      "fullTime": false,
      "skills": ["Figma", "CSS"],
      "startDate": "2021-09-15"
    }
  ],
  "notes": "It's \"great\" to validate\nescaped values like \u00e9 and emoji \ud83d\ude00",
  "metrics": { "revenue": 1234567.89, "growth": 0.125, "customers": 1234, "losses": 0 }
}`

type Tab = 'text' | 'tree'
type LastOp = 'none' | 'pretty' | 'minified' | 'tree'
type StatusKind = 'idle' | 'ok' | 'warn' | 'error'

interface AppState {
  activeTab: Tab
  hasOutput: boolean
  jumpTarget: JsonErrorInfo | null
  lastOp: LastOp
  lastResult: ValidationResult
  outputKind: 'pretty' | 'minified'
  outputText: string
  outputValue: unknown
}

const state: AppState = {
  activeTab: 'text',
  hasOutput: false,
  jumpTarget: null,
  lastOp: 'none',
  lastResult: { ok: true, error: null, warnings: [] },
  outputKind: 'pretty',
  outputText: '',
  outputValue: undefined,
}

const $ = <T extends HTMLElement>(id: string): T => {
  const element = document.getElementById(id)
  if (!element) throw new Error(`Missing element #${id}`)
  return element as T
}

const inputEl = $<HTMLTextAreaElement>('input')
const inputStatsEl = $<HTMLElement>('input-stats')
const outputStatsEl = $<HTMLElement>('output-stats')
const outputCodeEl = $<HTMLElement>('output-code')
const outputTextPane = $<HTMLElement>('output-text')
const outputTreePane = $<HTMLElement>('output-tree')
const treeActionsEl = $<HTMLElement>('tree-actions')
const statusEl = $<HTMLElement>('status')
const toastEl = $<HTMLElement>('toast')
const indentEl = $<HTMLSelectElement>('indent')
const sortKeysEl = $<HTMLInputElement>('sort-keys')
const formatBtn = $<HTMLButtonElement>('format-btn')
const minifyBtn = $<HTMLButtonElement>('minify-btn')
const validateBtn = $<HTMLButtonElement>('validate-btn')
const treeBtn = $<HTMLButtonElement>('tree-btn')
const sampleBtn = $<HTMLButtonElement>('sample-btn')
const clearBtn = $<HTMLButtonElement>('clear-btn')
const copyBtn = $<HTMLButtonElement>('copy-btn')
const downloadBtn = $<HTMLButtonElement>('download-btn')
const expandAllBtn = $<HTMLButtonElement>('expand-all')
const collapseAllBtn = $<HTMLButtonElement>('collapse-all')
const themeToggle = $<HTMLButtonElement>('theme-toggle')
const resetConsentLink = $<HTMLElement>('reset-consent')
const tabButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.tab[data-tab]'))

/* ---------- helpers ---------- */

const escapeHtml = (source: string): string =>
  source.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const lineCount = (text: string): number => (text.length === 0 ? 0 : text.split('\n').length)

const byteSize = (text: string): number => new Blob([text]).size

const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

const getOptions = (): FormatOptions => ({
  indent: indentEl.value as IndentSize,
  sortKeys: sortKeysEl.checked,
})

const updateInputStats = (): void => {
  const text = inputEl.value
  inputStatsEl.textContent =
    `${lineCount(text).toLocaleString()} lines · ` +
    `${text.length.toLocaleString()} chars · ${formatBytes(byteSize(text))}`
}

const setStatus = (
  kind: StatusKind,
  messageHtml: string,
  jumpTarget: JsonErrorInfo | null = null,
): void => {
  state.jumpTarget = jumpTarget
  statusEl.className = `status is-${kind}`
  statusEl.innerHTML = messageHtml
  statusEl.classList.toggle('is-clickable', jumpTarget !== null)
  statusEl.title = jumpTarget ? 'Click to jump to the error' : ''
}

const resultStatus = (result: ValidationResult): void => {
  if (!result.ok) {
    const err = result.error
    if (!err) return
    setStatus(
      'error',
      `✕ ${escapeHtml(err.message)} ` +
        `<span class="status-pos">line ${err.line}, column ${err.column}</span>`,
      err,
    )
    return
  }
  const text = inputEl.value
  const first = result.warnings[0]
  if (first) {
    setStatus(
      'warn',
      `⚠ Valid JSON with ${result.warnings.length} warning` +
        `${result.warnings.length === 1 ? '' : 's'} — ${escapeHtml(first.message)} ` +
        `<span class="status-pos">line ${first.line}, column ${first.column}</span>`,
      first,
    )
    return
  }
  setStatus(
    'ok',
    `✓ Valid JSON — ${lineCount(text).toLocaleString()} lines, ` +
      `${text.length.toLocaleString()} characters`,
  )
}

const switchTab = (tab: Tab): void => {
  state.activeTab = tab
  outputTextPane.hidden = tab !== 'text'
  outputTreePane.hidden = tab !== 'tree'
  treeActionsEl.hidden = tab !== 'tree'
  tabButtons.forEach((button) => {
    const active = button.dataset.tab === tab
    button.classList.toggle('is-active', active)
    button.setAttribute('aria-selected', String(active))
  })
}

const setOutputText = (text: string, kind: 'pretty' | 'minified'): void => {
  state.outputText = text
  state.outputKind = kind
  outputCodeEl.innerHTML = highlightJson(text)
  outputStatsEl.textContent =
    `${lineCount(text).toLocaleString()} lines · ${formatBytes(byteSize(text))}`
  switchTab('text')
}

const jumpToError = (target: JsonErrorInfo): void => {
  if (target.offset > inputEl.value.length) return
  inputEl.focus()
  inputEl.setSelectionRange(target.offset, Math.min(target.offset + 1, inputEl.value.length))
  const ratio = inputEl.value.length > 0 ? target.offset / inputEl.value.length : 0
  inputEl.scrollTop = Math.max(0, ratio * inputEl.scrollHeight - inputEl.clientHeight / 3)
}

/* ---------- operations ---------- */

const prepareInput = (): { ok: boolean; value?: unknown } => {
  const text = inputEl.value
  if (text.trim() === '') {
    setStatus('warn', '⚠ Input is empty — paste some JSON first.')
    return { ok: false }
  }
  const result = validateJson(text)
  state.lastResult = result
  if (!result.ok) {
    const err = result.error
    resultStatus(result)
    if (err) jumpToError(err)
    return { ok: false }
  }
  const parsed = parseJson(text)
  if (!parsed.ok) {
    const err = parsed.error
    setStatus('error', `✕ ${escapeHtml(err ? err.message : 'Could not parse JSON')}`, err)
    return { ok: false }
  }
  return { ok: true, value: parsed.value }
}

const runFormat = (minified: boolean): void => {
  const prepared = prepareInput()
  if (!prepared.ok) return
  try {
    const text = formatValue(prepared.value, getOptions(), minified)
    state.outputValue = prepared.value
    state.hasOutput = true
    state.lastOp = minified ? 'minified' : 'pretty'
    setOutputText(text, minified ? 'minified' : 'pretty')
    setStatus(
      'ok',
      `✓ ${minified ? 'Minified' : 'Formatted'} — ${lineCount(text).toLocaleString()} lines, ` +
        formatBytes(byteSize(text)),
    )
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    setStatus('error', `✕ ${escapeHtml(message)}`)
  }
}

const runValidate = (): void => {
  const text = inputEl.value
  if (text.trim() === '') {
    setStatus('warn', '⚠ Input is empty — paste some JSON first.')
    return
  }
  const result = validateJson(text)
  state.lastResult = result
  resultStatus(result)
  if (!result.ok && result.error) jumpToError(result.error)
}

const runTree = (): void => {
  const prepared = prepareInput()
  if (!prepared.ok) return
  const tree = buildTree(prepared.value)
  outputTreePane.replaceChildren(tree.element)
  state.outputValue = prepared.value
  state.hasOutput = true
  state.lastOp = 'tree'
  outputStatsEl.textContent = `${tree.nodeCount.toLocaleString()} nodes`
  switchTab('tree')
  if (tree.truncated) {
    setStatus(
      'warn',
      `⚠ Tree view truncated to the first 20,000 nodes (${tree.nodeCount.toLocaleString()} shown).`,
    )
  } else {
    setStatus('ok', `✓ Tree view built — ${tree.nodeCount.toLocaleString()} nodes`)
  }
}

const rerunLast = (): void => {
  if (state.lastOp === 'pretty') runFormat(false)
  else if (state.lastOp === 'minified') runFormat(true)
  else if (state.lastOp === 'tree') runTree()
}

const currentOutputText = (): string =>
  state.activeTab === 'tree'
    ? formatValue(state.outputValue, getOptions(), false)
    : state.outputText

/* ---------- live validation ---------- */

let liveTimer: number | undefined

const liveValidate = (): void => {
  if (inputEl.value.trim() === '') {
    state.lastResult = { ok: true, error: null, warnings: [] }
    setStatus(
      'idle',
      'Paste JSON above, then choose <strong>Format</strong>, <strong>Validate</strong>, ' +
        'or <strong>Tree view</strong>.',
    )
    return
  }
  const result = validateJson(inputEl.value)
  state.lastResult = result
  resultStatus(result)
}

inputEl.addEventListener('input', () => {
  updateInputStats()
  window.clearTimeout(liveTimer)
  liveTimer = window.setTimeout(liveValidate, 250)
})

/* ---------- clipboard & download ---------- */

const copyToClipboard = async (text: string): Promise<void> => {
  try {
    await navigator.clipboard.writeText(text)
    return
  } catch {
    // Fall back for older browsers and non-secure contexts.
  }
  const helper = document.createElement('textarea')
  helper.value = text
  helper.style.position = 'fixed'
  helper.style.opacity = '0'
  document.body.append(helper)
  helper.select()
  try {
    document.execCommand('copy')
  } catch {
    // Clipboard unavailable; ignore.
  }
  helper.remove()
}

copyBtn.addEventListener('click', () => {
  if (!state.hasOutput) {
    toast('Nothing to copy yet — format or validate first.')
    return
  }
  void copyToClipboard(currentOutputText()).then(() => toast('Copied to clipboard'))
})

downloadBtn.addEventListener('click', () => {
  if (!state.hasOutput) {
    toast('Nothing to download yet — format or validate first.')
    return
  }
  const isTree = state.activeTab === 'tree'
  const text = currentOutputText()
  const blob = new Blob([text], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download =
    state.outputKind === 'minified' && !isTree
      ? 'json-formatter.min.json'
      : 'json-formatter.json'
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
})

/* ---------- toast ---------- */

let toastTimer: number | undefined

const toast = (message: string): void => {
  toastEl.textContent = message
  toastEl.hidden = false
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    toastEl.hidden = true
  }, 2200)
}

/* ---------- buttons ---------- */

formatBtn.addEventListener('click', () => runFormat(false))
minifyBtn.addEventListener('click', () => runFormat(true))
validateBtn.addEventListener('click', runValidate)
treeBtn.addEventListener('click', runTree)
expandAllBtn.addEventListener('click', () => expandAll(outputTreePane))
collapseAllBtn.addEventListener('click', () => collapseAll(outputTreePane))
indentEl.addEventListener('change', rerunLast)
sortKeysEl.addEventListener('change', rerunLast)

sampleBtn.addEventListener('click', () => {
  inputEl.value = SAMPLE
  updateInputStats()
  runFormat(false)
})

clearBtn.addEventListener('click', () => {
  inputEl.value = ''
  updateInputStats()
  state.hasOutput = false
  state.jumpTarget = null
  state.lastOp = 'none'
  state.lastResult = { ok: true, error: null, warnings: [] }
  state.outputText = ''
  state.outputKind = 'pretty'
  state.outputValue = undefined
  outputCodeEl.innerHTML = '<span class="placeholder">Formatted output appears here</span>'
  outputTreePane.replaceChildren()
  outputStatsEl.textContent = ''
  switchTab('text')
  setStatus(
    'idle',
    'Paste JSON above, then choose <strong>Format</strong>, <strong>Validate</strong>, ' +
      'or <strong>Tree view</strong>.',
  )
})

tabButtons.forEach((button) => {
  button.addEventListener('click', () => {
    const tab: Tab = button.dataset.tab === 'tree' ? 'tree' : 'text'
    if (tab === 'tree' && !state.hasOutput) {
      setStatus('warn', '⚠ Nothing to show yet — run <strong>Tree view</strong> first.')
    }
    switchTab(tab)
  })
})

statusEl.addEventListener('click', () => {
  if (state.jumpTarget) jumpToError(state.jumpTarget)
})

document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault()
    runFormat(false)
  }
})

/* ---------- theme ---------- */

const applyTheme = (): void => {
  const dark = document.documentElement.dataset.theme !== 'light'
  themeToggle.textContent = dark ? '☾' : '☀'
  themeToggle.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme')
}

themeToggle.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'
  document.documentElement.dataset.theme = next
  localStorage.setItem('jsonfmt-theme', next)
  applyTheme()
})

resetConsentLink.addEventListener('click', (event) => {
  event.preventDefault()
  resetConsent()
  toast('Advertising preferences reset — reloading…')
  window.setTimeout(() => window.location.reload(), 600)
})

/* ---------- init ---------- */

const savedTheme = localStorage.getItem('jsonfmt-theme')
if (savedTheme === 'light' || savedTheme === 'dark') {
  document.documentElement.dataset.theme = savedTheme
}
applyTheme()
updateInputStats()
switchTab('text')
setStatus(
  'idle',
  'Paste JSON above, then choose <strong>Format</strong>, <strong>Validate</strong>, ' +
    'or <strong>Tree view</strong>.',
)
initAds()
