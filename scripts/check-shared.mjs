#!/usr/bin/env node
// Compares the files AC6502-EMULATOR and AC6502-KIMULATOR keep identical, as
// docs/CONTRIBUTING.md lists them under "Files kept identical in the two
// emulators". This script is one of them, so it is the same in both repositories.
//
// Run it from either repository, with the other checked out beside it:
//
//   node scripts/check-shared.mjs                  # the other is ../AC6502-…
//   node scripts/check-shared.mjs <path>           # the other is somewhere else
//
// Exits 1 and names every file that differs or is missing.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = resolve(fileURLToPath(new URL('..', import.meta.url)))
const isKim = JSON.parse(readFileSync(join(here, 'package.json'), 'utf8')).name === 'ac6502-kimulator'
const there = resolve(process.argv[2] ?? join(here, '..', isKim ? 'AC6502-EMULATOR' : 'AC6502-KIMULATOR'))

// Whole files and whole folders, byte for byte.
const SHARED = [
  'src/core/CPU.ts',
  'src/tests/W65C02S.test.ts',
  'src/tests/Interrupts.test.ts',
  'src/tests/conformance',
  'jest.conformance.cjs',
  'scripts/fetch-conformance-tests.mjs',
  'src/core/IO/ACIA.ts',
  'src/tests/IO/ACIA.test.ts',
  'src/core/IO/SerialCard.ts',
  'scripts/check-shared.mjs',
]

// Shared down to a marker line, which only the KIMULATOR's copy carries: above it
// is the part, below it each machine's own tests.
const SHARED_ABOVE = {
  'src/tests/IO/SerialCard.test.ts': '// Everything above is the chip and the card table',
}

if (!existsSync(join(there, 'package.json'))) {
  console.error(`check-shared: no repository at ${there}; give its path as the argument`)
  process.exit(2)
}

const files = (path) => {
  const full = join(here, path)
  if (!existsSync(full) || !statSync(full).isDirectory()) return [path]
  return readdirSync(full, { recursive: true })
    .map((name) => join(path, name))
    .filter((name) => statSync(join(here, name)).isFile())
}

const problems = []
const read = (root, path) => (existsSync(join(root, path)) ? readFileSync(join(root, path)) : null)

for (const path of SHARED.flatMap(files)) {
  const a = read(here, path)
  const b = read(there, path)
  if (!a || !b) problems.push(`${path}: missing in ${!a ? 'this repository' : relative(here, there)}`)
  else if (!a.equals(b)) problems.push(`${path}: differs`)
}

for (const [path, marker] of Object.entries(SHARED_ABOVE)) {
  const a = read(here, path)?.toString('utf8').split('\n')
  const b = read(there, path)?.toString('utf8').split('\n')
  if (!a || !b) {
    problems.push(`${path}: missing in ${!a ? 'this repository' : relative(here, there)}`)
    continue
  }
  const [kim, ace] = isKim ? [a, b] : [b, a]
  const end = kim.findIndex((line) => line.trim().startsWith(marker))
  if (end < 0) problems.push(`${path}: the KIMULATOR's copy has lost its marker line`)
  else if (kim.slice(0, end).join('\n') !== ace.slice(0, end).join('\n')) problems.push(`${path}: differs above the marker`)
}

if (problems.length) {
  console.error(`check-shared: against ${there}\n  ${problems.join('\n  ')}`)
  process.exit(1)
}
console.log(`check-shared: every shared file matches ${there}`)
