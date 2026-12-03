import { describe, expect, it } from 'vitest'
import { formatBytes, initials } from './api'

describe('CloudVault display helpers', () => {
  it('formats storage sizes without inventing precision for bytes', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(1200)).toBe('1.2 KB')
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB')
  })
  it('creates readable initials for profile badges', () => {
    expect(initials('Evin Leyander')).toBe('EL')
    expect(initials('CloudVault')).toBe('C')
  })
})
