import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Run after the registry build: astro build --base /money/broker-compare.
const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8')
const mount = '/money/broker-compare/'

describe('mounted broker comparison', () => {
  it('keeps assets, the brand home and section navigation inside its mount', () => {
    expect(html).toContain('rel="canonical" href="https://oriz.in/money/broker-compare/"')
    expect(html).toContain(`href="${mount}favicon.svg"`)
    expect(html).toContain(`href="${mount}"`)
    expect(html).toContain('href="#compare"')
    const assets = [...html.matchAll(/(?:src|href)="([^"]*\/_astro\/[^"?#]+)(?:[?#][^"]*)?"/g)]
    expect(assets.length).toBeGreaterThan(0)
    for (const [, url] of assets) expect(url.startsWith(`${mount}_astro/`), url).toBe(true)
    expect(html).not.toMatch(/href="\/#compare"|https:\/\/broker-compare\.oriz\.in/)
  })
})
