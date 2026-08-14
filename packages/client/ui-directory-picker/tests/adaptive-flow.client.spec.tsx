// @vitest-environment jsdom

import { Context } from '@deepseek-ai/cordis'
import { cleanup, render, screen } from '@testing-library/react'
import type { FC } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { SlotRegistry } from '@deepseek-ai/dsh-client-runtime/client'
import type { DirectoryFlowOwnerProps } from '@deepseek-ai/dsh-client-ui-workspace/client'
import type { ConnectionHandle } from '@deepseek-ai/dsh-api-remotes/client'
import { apply as applyHost } from '../src/index.ts'
import { apply, DirectoryFlowRegistry, inject } from '../src/client/index.ts'

afterEach(cleanup)

const HOLES = ['conversation.hero.workspace.directoryFlow', 'sidebar.workspaces.directoryFlow'] as const

function owner(): DirectoryFlowOwnerProps {
  return {
    open: true,
    busy: false,
    onPicked: () => {},
    onCancel: () => {},
    onError: () => {},
  }
}

async function bench(access: ConnectionHandle['access'], declareFirst = true) {
  const ctx = new Context()
  await ctx.plugin(SlotRegistry).await()
  ctx.provide('connection', { access } as never)
  const declare = () => ctx.slots.register({
    name: 'root',
    children: Object.fromEntries(HOLES.map(name => [name, { kind: 'single', scope: 'root' }])),
  } as never, () => null)
  if (declareFirst) declare()
  const fiber = ctx.plugin({ inject: [...inject], apply })
  await fiber.await()
  return { ctx, declare, fiber }
}

function renderFlow(ctx: Context, hole = HOLES[0]): void {
  const entry = ctx.slots.entries(hole)[0]!
  const Flow = entry.component as FC<DirectoryFlowOwnerProps & {
    access: ConnectionHandle['access']
    registry: DirectoryFlowRegistry
  }>
  const injected = (entry.inject as () => {
    access: ConnectionHandle['access']
    registry: DirectoryFlowRegistry
  })()
  render(<Flow {...owner()} {...injected} />)
}

describe('adaptive directory flow', () => {
  it('keeps the node half inert', () => {
    expect(() => { applyHost() }).not.toThrow()
  })

  it('owns both single slots whether their declaration arrives before or after apply', async () => {
    const before = await bench('local')
    for (const hole of HOLES) expect(before.ctx.slots.entries(hole)).toHaveLength(1)
    await before.fiber.dispose()
    for (const hole of HOLES) expect(before.ctx.slots.entries(hole)).toHaveLength(0)

    const after = await bench('local', false)
    for (const hole of HOLES) expect(after.ctx.slots.entries(hole)).toHaveLength(0)
    after.declare()
    await Promise.resolve()
    for (const hole of HOLES) expect(after.ctx.slots.entries(hole)).toHaveLength(1)
  })

  it.each([
    ['authenticated', 'browse'],
    ['remote', 'browse'],
  ] as const)('selects the browse renderer for %s pages', async (access, expected) => {
    const { ctx } = await bench(access)
    ctx.directoryFlows.register('native', () => <span>native</span>)
    ctx.directoryFlows.register('browse', () => <span>{expected}</span>)
    renderFlow(ctx)
    expect(screen.getByText('browse')).toBeTruthy()
    expect(screen.queryByText('native')).toBeNull()
  })

  it('selects native for local pages and falls back to browse when native is absent', async () => {
    const native = await bench('local')
    native.ctx.directoryFlows.register('native', () => <span>native</span>)
    native.ctx.directoryFlows.register('browse', () => <span>browse</span>)
    renderFlow(native.ctx)
    expect(screen.getByText('native')).toBeTruthy()

    cleanup()
    const fallback = await bench('local')
    fallback.ctx.directoryFlows.register('browse', () => <span>browse fallback</span>)
    renderFlow(fallback.ctx)
    expect(screen.getByText('browse fallback')).toBeTruthy()
  })

  it('never exposes native as a remote fallback', async () => {
    const { ctx } = await bench('authenticated')
    ctx.directoryFlows.register('native', () => <span>native</span>)
    renderFlow(ctx)
    expect(document.body.textContent).not.toContain('native')
  })
})

describe('DirectoryFlowRegistry', () => {
  it('rejects duplicate ownership and stale disposers cannot remove a replacement', () => {
    const ctx = new Context()
    const registry = new DirectoryFlowRegistry(ctx)
    let revisions = 0
    const unsubscribe = registry.subscribe(() => { revisions += 1 })
    const first = () => null
    const removeFirst = registry.register('browse', first)
    expect(() => registry.register('browse', () => null)).toThrow(/already registered/)
    removeFirst()
    const second = () => null
    const removeSecond = registry.register('browse', second)
    removeFirst()
    expect(registry.renderer('browse')).toBe(second)
    expect(revisions).toBe(3)
    unsubscribe()
    removeSecond()
    expect(revisions).toBe(3)
  })
})
