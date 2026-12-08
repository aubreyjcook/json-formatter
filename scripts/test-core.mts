/**
 * Sanity tests for the JSON validator (src/core.ts).
 * Run: node --experimental-strip-types scripts/test-core.mts
 */
import { strict as assert } from 'node:assert'
import { validateJson } from '../src/core.ts'

const ok = (text: string) => {
  const result = validateJson(text)
  assert.ok(result.ok, `expected valid: ${JSON.stringify(text)} -> ${result.error?.message}`)
  return result
}

const bad = (text: string, messagePart?: string) => {
  const result = validateJson(text)
  assert.ok(!result.ok, `expected invalid: ${JSON.stringify(text)}`)
  assert.ok(result.error, `expected an error for: ${JSON.stringify(text)}`)
  if (messagePart) {
    assert.ok(
      result.error!.message.includes(messagePart),
      `message "${result.error!.message}" should include "${messagePart}"`,
    )
  }
  return result
}

/* valid documents */
ok('null')
ok('true')
ok('false')
ok('0')
ok('-0')
ok('1.5e-3')
ok('"hi"')
ok('[]')
ok('{}')
ok('[1, "a", true, null, {"b": []}]')
ok('{ "a": 1 }')
ok(String.raw`"line1\nline2 \u00e9 \ud83d\ude00 \t \"quoted\""`)
ok(String.raw`{"emoji":"\ud83d\ude00","tab":"\t","slash":"\/"}`)
ok('\uFEFF{"a":1}') // leading BOM tolerated

/* invalid documents */
bad('')
bad('   ')
bad('{')
bad('{"a":1,}')
bad('{"a" 1}')
bad('[1,]')
bad('"unterminated')
bad('{"a":01}')
bad('nul')
bad('tru')
bad('{a:1}')
bad('{"a":1} extra')
bad('-')
bad('.5')
bad('01')
bad('1e')
bad('[1 2]')
bad(String.raw`"\x"`)
bad(String.raw`"\u12g4"`)
bad('null null')
bad(String.raw`"raw
newline"`)

/* expected messages */
bad('{a:1}', 'Expected a string key')
bad('{"a":1,}', 'Trailing commas')
bad('nul', 'expected "null"')
bad(String.raw`"\u12g4"`, 'hexadecimal')
bad('{"a":01}', 'Invalid number')
bad('{"a":1} extra', 'Unexpected content')

/* error location: line/column point at the offending token */
const located = bad('{\n  "a": tru\n}')
assert.equal(located.error!.line, 2)
assert.equal(located.error!.column, 8)
const located2 = bad('{\n  "a": 1,\n  "b": }\n}')
assert.equal(located2.error!.line, 3)
assert.equal(located2.error!.column, 8)

/* warnings: duplicate keys and unsafe integers */
const dup = ok('{"a": 1, "a": 2}')
assert.equal(dup.warnings.length, 1)
assert.ok(dup.warnings[0]!.message.includes('Duplicate key'))
assert.equal(dup.warnings[0]!.line, 1)

const big = ok('{"n": 9007199254740993}')
assert.equal(big.warnings.length, 1)
assert.ok(big.warnings[0]!.message.includes('MAX_SAFE_INTEGER'))

const finiteBig = ok('{"n": 1234567.89}')
assert.equal(finiteBig.warnings.length, 0)

/* nesting limit */
const deep = '['.repeat(1001) + ']'.repeat(1001)
const deepResult = validateJson(deep)
assert.ok(!deepResult.ok)
assert.ok(deepResult.error!.message.includes('deep'))

/* deep but legal input passes */
const legal = '['.repeat(500) + ']'.repeat(500)
assert.ok(validateJson(legal).ok)

console.log('All core tests passed')
