/** Contract behavior the seam itself owns: registration identity and typed failures. */

import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { DirectoryPicker, DirectoryPickerError } from '../src/index.ts'
import type { DirectoryPickerCapability } from '../src/index.ts'

describe('DirectoryPicker seam', () => {
  it('registers independent kinds, rejects duplicate ownership, and disposes symmetrically', async () => {
    const ctx = new Context()
    const fiber = ctx.plugin(DirectoryPicker)
    await fiber.await()
    const picker = ctx.get('directoryPicker')!
    const native: DirectoryPickerCapability = { kind: 'native', pick: async () => null }
    const browse: DirectoryPickerCapability = {
      kind: 'browse',
      list: async () => ({ path: '/', home: '/', crumbs: [], entries: [], truncated: false }),
      createDirectory: async () => '/created',
    }
    const removeNative = picker.register(native)
    const removeBrowse = picker.register(browse)
    expect(picker.capability('native')).toBe(native)
    expect(picker.capability('browse')).toBe(browse)
    expect(picker.kinds()).toEqual(['browse', 'native'])
    expect(() => picker.register(native)).toThrow(/already registered/)
    removeNative()
    expect(picker.capability('native')).toBeUndefined()
    const replacement: DirectoryPickerCapability = { kind: 'native', pick: async () => '/replacement' }
    const removeReplacement = picker.register(replacement)
    removeNative()
    expect(picker.capability('native')).toBe(replacement)
    removeReplacement()
    removeBrowse()
    expect(picker.kinds()).toEqual([])
    await fiber.dispose()
    expect(ctx.get('directoryPicker')).toBeUndefined()
  })

  it('carries the business code and subject path on DirectoryPickerError', () => {
    const failure = new DirectoryPickerError('directory-exists', '/home/u/x', '/home/u/x already exists')
    expect(failure.name).toBe('DirectoryPickerError')
    expect(failure.code).toBe('directory-exists')
    expect(failure.path).toBe('/home/u/x')
    expect(failure.message).toContain('already exists')
    expect(failure).toBeInstanceOf(Error)
  })
})
