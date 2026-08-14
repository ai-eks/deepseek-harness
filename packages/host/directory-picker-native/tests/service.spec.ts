/** Registration/capability behavior of the native backend (the seam's cordis half). */

import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { DirectoryPicker } from '@deepseek-ai/dsh-host-directory-picker'
import * as NativeDirectoryPicker from '../src/index.ts'

describe('NativeDirectoryPicker', () => {
  it('registers a stable native capability and removes it with its fiber', async () => {
    const ctx = new Context()
    await ctx.plugin(DirectoryPicker).await()
    const fiber = ctx.plugin(NativeDirectoryPicker)
    await fiber.await()
    const picker = ctx.get('directoryPicker')!
    const capability = picker.capability('native')!
    // Stability: consumers may capture the capability object across calls.
    expect(picker.capability('native')).toBe(capability)
    await fiber.dispose()
    expect(picker.capability('native')).toBeUndefined()
  })
})
