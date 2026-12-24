import { describe, expect, it } from 'vitest'
import data from '../data/brokers.json'

describe('brokers.json', () => {
  it('has 30 brokers matching count', () => {
    expect(data.brokers).toHaveLength(30)
    expect(data.count).toBe(30)
  })
  it('does not label positive fractional delivery charges as free', () => {
    for (const b of data.brokers) {
      const amount = /^(?:₹\s*|rs\.?\s*)?(\d+(?:\.\d+)?)(?=$|\s|%|[+,/])/i.exec(b.delivery_brokerage)
      if (amount && Number(amount[1]) > 0) expect(b.flags.zero_delivery, b.broker).toBe(false)
    }
  })
  it('every broker has a source_url and a verified flag', () => {
    for (const b of data.brokers) {
      expect(b.source_url).toMatch(/^https?:\/\//)
      expect(['official', 'unverified']).toContain(b.verified)
    }
  })
})
