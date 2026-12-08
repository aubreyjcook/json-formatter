/** Formatting (pretty-print / minify) and syntax highlighting for JSON output. */

export type IndentSize = '2' | '4' | 'tab'

export interface FormatOptions {
  indent: IndentSize
  sortKeys: boolean
}

function sortKeysReplacer(_key: string, value: unknown): unknown {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, unknown>
    const sorted: Record<string, unknown> = {}
    for (const key of Object.keys(record).sort()) {
      sorted[key] = record[key]
    }
    return sorted
  }
  return value
}

/** Serialize a parsed JSON value. Throws with a friendly message on failure. */
export function formatValue(value: unknown, options: FormatOptions, minified = false): string {
  const indent = minified
    ? undefined
    : options.indent === 'tab'
      ? '\t'
      : ' '.repeat(Number(options.indent))
  const replacer = options.sortKeys ? sortKeysReplacer : undefined
  try {
    return JSON.stringify(value, replacer, indent)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new Error(`Could not serialize JSON: ${message}`)
  }
}

const TOKEN_PATTERN =
  /"(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(?=\s*:)|"(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g

/** Skip highlighting for very large documents to keep the UI responsive. */
export const HIGHLIGHT_LIMIT = 2_000_000

function escapeHtml(source: string): string {
  return source.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/**
 * Highlight a JSON string produced by `formatValue` (known-valid, safe to
 * tokenize with a regular expression) into HTML spans.
 */
export function highlightJson(source: string): string {
  if (source.length > HIGHLIGHT_LIMIT) return escapeHtml(source)
  let out = ''
  let last = 0
  TOKEN_PATTERN.lastIndex = 0
  let match = TOKEN_PATTERN.exec(source)
  while (match !== null) {
    out += escapeHtml(source.slice(last, match.index))
    const token = match[0]
    let cssClass = 'tok-num'
    if (token.startsWith('"')) {
      const rest = source.slice(match.index + token.length)
      cssClass = /^\s*:/.test(rest) ? 'tok-key' : 'tok-str'
    } else if (token === 'true' || token === 'false' || token === 'null') {
      cssClass = 'tok-lit'
    }
    out += `<span class="${cssClass}">${escapeHtml(token)}</span>`
    last = match.index + token.length
    match = TOKEN_PATTERN.exec(source)
  }
  out += escapeHtml(source.slice(last))
  return out
}
