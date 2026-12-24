import { afterEach, describe, expect, it } from 'vitest'
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { spawnSync } from 'node:child_process'

const roots: string[] = []
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }) })

function fixture(brokers: Record<string, unknown>[]) {
  const root = mkdtempSync(join(tmpdir(), 'broker-data-test-'))
  roots.push(root)
  mkdirSync(join(root, 'scripts'))
  mkdirSync(join(root, 'data'))
  copyFileSync(fileURLToPath(new URL('../scripts/build-data.mjs', import.meta.url)), join(root, 'scripts/build-data.mjs'))
  const source = join(root, 'source.json')
  writeFileSync(source, JSON.stringify({ brokers }))
  const target = join(root, 'data/brokers.json')
  writeFileSync(target, '{"generated":"previous","count":1,"brokers":[{"broker":"Existing"}]}\n')
  return { root, source, target }
}

function run(root: string, sources: string[], preload?: string) {
  return spawnSync(process.execPath, [...(preload ? ['--import', pathToFileURL(preload).href] : []), join(root, 'scripts/build-data.mjs')], {
    env: { ...process.env, BROKER_SOURCES: sources.join(delimiter) }, encoding: 'utf8', timeout: 5000,
  })
}

describe('broker data generation', () => {
  it('does not include positive fractional fees in zero-fee filters', () => {
    const f = fixture([
      { broker: 'Percentage', amc: '₹0.50 annually', delivery_brokerage: '0.20% or ₹20 per order, whichever is lower' },
      { broker: 'Free', amc: '₹0', delivery_brokerage: '0.00% brokerage' },
    ])
    expect(run(f.root, [f.source]).status).toBe(0)
    const output: unknown = JSON.parse(readFileSync(f.target, 'utf8'))
    expect(output).toMatchObject({ brokers: expect.arrayContaining([
      expect.objectContaining({ broker: 'Percentage', flags: expect.objectContaining({ zero_amc: false, zero_delivery: false }) }),
      expect.objectContaining({ broker: 'Free', flags: expect.objectContaining({ zero_amc: true, zero_delivery: true }) }),
    ]) })
  })

  it('keeps the previous complete data when a write fails midway', () => {
    const f = fixture([{ broker: 'Synthetic', amc: '₹0' }])
    const previous = readFileSync(f.target, 'utf8')
    const preload = join(f.root, 'fail-write.mjs')
    writeFileSync(preload, `import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module';
const original = fs.writeFileSync;
fs.writeFileSync = function(path, value, ...args) {
  if (String(path).includes('brokers.json')) { original.call(this, path, String(value).slice(0, 5), ...args); throw new Error('synthetic disk full'); }
  return original.call(this, path, value, ...args);
}; syncBuiltinESMExports();`)
    expect(run(f.root, [f.source], preload).status).not.toBe(0)
    expect(readFileSync(f.target, 'utf8')).toBe(previous)
  })

  it('does not replace complete data with a partial set of configured sources', () => {
    const f = fixture([{ broker: 'Synthetic' }])
    const previous = readFileSync(f.target, 'utf8')
    expect(run(f.root, [f.source, join(f.root, 'missing.json')]).status).not.toBe(0)
    expect(readFileSync(f.target, 'utf8')).toBe(previous)
  })

  it('retains committed data when no local sources are configured', () => {
    const f = fixture([])
    const previous = readFileSync(f.target, 'utf8')
    expect(run(f.root, []).status).toBe(0)
    expect(readFileSync(f.target, 'utf8')).toBe(previous)
  })
})
