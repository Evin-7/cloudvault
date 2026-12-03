import { describe, expect, it } from 'vitest'
import { api, formatBytes, initials } from './api'
import { normalizeApiError } from './lib/apiErrors'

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

describe('API error normalization', () => {
  it('caps API request duration so unavailable services do not leave the UI loading forever', () => {
    expect(api.defaults.timeout).toBe(30_000)
  })

  it.each([
    [400, 'That request could not be completed. Check the information and try again.'],
    [401, 'Your session expired. Sign in again to continue.'],
    [403, 'You do not have permission to do that.'],
    [409, 'That change conflicts with an existing item.'],
    [413, 'This file is too large to upload.'],
    [415, 'This file type is not supported.'],
    [429, 'Too many requests. Wait a moment and try again.'],
    [503, 'CloudVault is temporarily unavailable. Please try again shortly.'],
  ])('maps HTTP %s to a safe message', (status, expected) => {
    const error = { isAxiosError: true, response: { status: Number(status), data: { message: 'database password leaked' } } }
    expect(normalizeApiError(error)).toBe(expected)
    expect(normalizeApiError(error)).not.toContain('database password')
  })

  it('normalizes timeouts and network failures without exposing transport details', () => {
    expect(normalizeApiError({ isAxiosError: true, code: 'ECONNABORTED' })).toBe('The request timed out. Please try again.')
    expect(normalizeApiError({ isAxiosError: true, code: 'ERR_NETWORK' })).toBe('Unable to reach CloudVault. Check your connection and try again.')
  })

  it('does not display rejected response strings as user-facing messages', () => {
    expect(normalizeApiError('SQL connection details', 'Please try again')).toBe('Please try again')
  })
})
