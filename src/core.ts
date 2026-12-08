/**
 * A strict JSON validator that reports the exact line, column and character
 * offset of the first problem it finds, plus non-fatal warnings (duplicate
 * keys, numbers that lose precision in JavaScript).
 */

export interface JsonErrorInfo {
  message: string
  line: number
  column: number
  offset: number
}

export interface JsonWarningInfo {
  message: string
  line: number
  column: number
  offset: number
}

export interface ValidationResult {
  ok: boolean
  error: JsonErrorInfo | null
  warnings: JsonWarningInfo[]
}

const MAX_DEPTH = 1000

class ParseFailure extends Error {
  readonly info: JsonErrorInfo

  constructor(info: JsonErrorInfo) {
    super(info.message)
    this.name = 'ParseFailure'
    this.info = info
  }
}

const NUMBER_PATTERN = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y

export function validateJson(input: string): ValidationResult {
  const text = input
  let i = 0
  let line = 1
  let column = 1
  let depth = 0
  const warnings: JsonWarningInfo[] = []

  const fail = (message: string): never => {
    throw new ParseFailure({ message, line, column, offset: i })
  }

  const advance = (count: number): void => {
    for (let k = 0; k < count; k += 1) {
      if (text.charCodeAt(i) === 10) {
        line += 1
        column = 1
      } else {
        column += 1
      }
      i += 1
    }
  }

  const skipWhitespace = (): void => {
    while (i < text.length) {
      const code = text.charCodeAt(i)
      if (
        code === 0x20 ||
        code === 0x09 ||
        code === 0x0a ||
        code === 0x0d ||
        (code === 0xfeff && i === 0) // tolerate a leading byte-order mark
      ) {
        advance(1)
      } else {
        break
      }
    }
  }

  const peek = (): string => (i < text.length ? text.charAt(i) : '')

  const parseString = (): string => {
    advance(1) // opening quote
    let out = ''
    while (true) {
      if (i >= text.length) fail('Unterminated string')
      const c = text.charAt(i)
      const code = text.charCodeAt(i)
      if (c === '"') {
        advance(1)
        return out
      }
      if (code === 0x0a || code === 0x0d) {
        fail('Unterminated string: line breaks must be escaped as \\n')
      }
      if (code < 0x20) fail('Unescaped control character in string')
      if (c === '\\') {
        advance(1)
        if (i >= text.length) fail('Unterminated string: incomplete escape sequence')
        const escape = text.charAt(i)
        if (
          escape === '"' ||
          escape === '\\' ||
          escape === '/' ||
          escape === 'b' ||
          escape === 'f' ||
          escape === 'n' ||
          escape === 'r' ||
          escape === 't'
        ) {
          out += escape
          advance(1)
        } else if (escape === 'u') {
          advance(1)
          let hex = ''
          for (let k = 0; k < 4; k += 1) {
            if (i >= text.length || !/[0-9a-fA-F]/.test(text.charAt(i))) {
              fail('Invalid \\u escape: expected 4 hexadecimal digits')
            }
            hex += text.charAt(i)
            advance(1)
          }
          out += String.fromCharCode(parseInt(hex, 16))
        } else {
          fail(`Invalid escape sequence \\${escape}`)
        }
      } else {
        out += c
        advance(1)
      }
    }
  }

  const parseNumber = (): void => {
    NUMBER_PATTERN.lastIndex = i
    const match = NUMBER_PATTERN.exec(text) ?? fail('Invalid number')
    if (match[0].length === 0) fail('Invalid number')
    const raw = match[0]
    const after = i + raw.length < text.length ? text.charAt(i + raw.length) : ''
    if (/[0-9.e]/.test(after)) {
      fail(`Invalid number: unexpected character ${JSON.stringify(after)}`)
    }
    const numeric = Number(raw)
    if (!Number.isFinite(numeric)) {
      warnings.push({
        message: `Number ${raw} is outside the range JavaScript can represent`,
        line,
        column,
        offset: i,
      })
    } else if (!/[.eE]/.test(raw) && !Number.isSafeInteger(numeric)) {
      warnings.push({
        message: `Number ${raw} exceeds Number.MAX_SAFE_INTEGER and may lose precision`,
        line,
        column,
        offset: i,
      })
    }
    advance(raw.length)
  }

  const parseLiteral = (word: string): void => {
    if (!text.startsWith(word, i)) {
      fail(`Invalid token: expected ${JSON.stringify(word)}`)
    }
    advance(word.length)
  }

  const parseObject = (): void => {
    advance(1) // '{'
    const keys = new Set<string>()
    skipWhitespace()
    if (peek() === '}') {
      advance(1)
      return
    }
    while (true) {
      skipWhitespace()
      const c = peek()
      if (c === '') fail('Unexpected end of input: expected a string key or "}"')
      if (c !== '"') fail(`Expected a string key, got ${JSON.stringify(c)}`)
      const keyOffset = i
      const keyLine = line
      const keyColumn = column
      const key = parseString()
      if (keys.has(key)) {
        warnings.push({
          message: `Duplicate key ${JSON.stringify(key)}`,
          line: keyLine,
          column: keyColumn,
          offset: keyOffset,
        })
      } else {
        keys.add(key)
      }
      skipWhitespace()
      if (peek() !== ':') fail(`Expected ":" after object key ${JSON.stringify(key)}`)
      advance(1)
      skipWhitespace()
      parseValue()
      skipWhitespace()
      const d = peek()
      if (d === ',') {
        advance(1)
        skipWhitespace()
        const e = peek()
        if (e === '') fail('Unexpected end of input: expected a string key or "}"')
        if (e === '}') fail('Trailing commas are not allowed in JSON')
      } else if (d === '}') {
        advance(1)
        return
      } else {
        fail(`Expected "," or "}" in object, got ${JSON.stringify(d)}`)
      }
    }
  }

  const parseArray = (): void => {
    advance(1) // '['
    skipWhitespace()
    if (peek() === ']') {
      advance(1)
      return
    }
    while (true) {
      skipWhitespace()
      if (peek() === '') fail('Unexpected end of input: expected a value or "]"')
      parseValue()
      skipWhitespace()
      const d = peek()
      if (d === ',') {
        advance(1)
        skipWhitespace()
        const e = peek()
        if (e === '') fail('Unexpected end of input: expected a value or "]"')
        if (e === ']') fail('Trailing commas are not allowed in JSON')
      } else if (d === ']') {
        advance(1)
        return
      } else {
        fail(`Expected "," or "]" in array, got ${JSON.stringify(d)}`)
      }
    }
  }

  const parseValue = (): void => {
    depth += 1
    if (depth > MAX_DEPTH) {
      fail(`JSON is nested too deeply (limit: ${MAX_DEPTH} levels)`)
    }
    const c = peek()
    if (c === '') fail('Unexpected end of input: expected a JSON value')
    if (c === '{') parseObject()
    else if (c === '[') parseArray()
    else if (c === '"') parseString()
    else if (c === '-' || (c >= '0' && c <= '9')) parseNumber()
    else if (c === 't') parseLiteral('true')
    else if (c === 'f') parseLiteral('false')
    else if (c === 'n') parseLiteral('null')
    else fail(`Unexpected character ${JSON.stringify(c)}`)
    depth -= 1
  }

  try {
    skipWhitespace()
    if (i >= text.length) fail('Empty input: expected a JSON value')
    parseValue()
    skipWhitespace()
    if (i < text.length) {
      fail(`Unexpected content after the JSON value: ${JSON.stringify(text.charAt(i))}`)
    }
    return { ok: true, error: null, warnings }
  } catch (error) {
    if (error instanceof ParseFailure) {
      return { ok: false, error: error.info, warnings }
    }
    throw error
  }
}

/** Parse text that has already passed {@link validateJson}. */
export function parseJson(
  text: string,
): { ok: boolean; value: unknown; error: JsonErrorInfo | null } {
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  try {
    return { ok: true, value: JSON.parse(clean), error: null }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return {
      ok: false,
      value: undefined,
      error: { message: `Could not parse JSON: ${message}`, line: 1, column: 1, offset: 0 },
    }
  }
}
