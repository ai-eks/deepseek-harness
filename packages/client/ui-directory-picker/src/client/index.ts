/**
 * Adaptive directory-picker surface: owns ui-workspace's two single flow
 * slots and selects a registered native renderer only for direct loopback
 * pages, otherwise the browse renderer. Provider packages contribute their
 * renderers through ctx.directoryFlows, so both may coexist without slot
 * collisions or cross-plugin value imports.
 */

import { createElement, useSyncExternalStore } from 'react'
import type { ReactElement } from 'react'
import { Service } from '@deepseek-ai/cordis'
import type { ClientContext } from '@deepseek-ai/dsh-client-runtime/client'
import type { ConnectionHandle } from '@deepseek-ai/dsh-api-remotes/client'
import type { DirectoryFlowOwnerProps } from '@deepseek-ai/dsh-client-ui-workspace/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'

/** Directory interaction renderer kind. */
export type DirectoryFlowKind = 'native' | 'browse'

/** Provider renderer with its own business dependencies already bound. */
export type DirectoryFlowRenderer = (props: DirectoryFlowOwnerProps) => ReactElement | null

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Client directory-flow provider registry. */
    directoryFlows: DirectoryFlowRegistry
  }
}

/** Client renderer registry, one provider per interaction kind. */
export class DirectoryFlowRegistry extends Service {
  private readonly renderers = new Map<DirectoryFlowKind, DirectoryFlowRenderer>()
  private readonly listeners = new Set<() => void>()
  private revision = 0

  /**
   * Provide the registry.
   * @param ctx - owning client context.
   */
  constructor(ctx: ClientContext) {
    super(ctx, 'directoryFlows')
  }

  /**
   * Register one provider renderer.
   * @param kind - interaction kind.
   * @param renderer - renderer with provider calls already bound.
   * @returns disposer removing the registration.
   */
  register(kind: DirectoryFlowKind, renderer: DirectoryFlowRenderer): () => void {
    if (this.renderers.has(kind)) {
      throw new Error(`directory-flows: renderer "${kind}" already registered`)
    }
    this.renderers.set(kind, renderer)
    this.publish()
    return () => {
      if (this.renderers.get(kind) !== renderer) return
      this.renderers.delete(kind)
      this.publish()
    }
  }

  /**
   * Resolve one renderer.
   * @param kind - interaction kind.
   * @returns registered renderer, or undefined.
   */
  renderer(kind: DirectoryFlowKind): DirectoryFlowRenderer | undefined {
    return this.renderers.get(kind)
  }

  /**
   * Read the registry revision for React external-store observation.
   * @returns current monotonic revision.
   */
  getSnapshot: () => number = () => this.revision

  /**
   * Observe provider changes.
   * @param listener - revision listener.
   * @returns unsubscriber.
   */
  subscribe: (listener: () => void) => () => void = (listener) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  private publish(): void {
    this.revision += 1
    for (const listener of [...this.listeners]) listener()
  }
}

interface AdaptiveDirectoryFlowInjected {
  /** Fixed request-level access of this page. */
  access: ConnectionHandle['access']
  /** Observable provider registry. */
  registry: DirectoryFlowRegistry
}

/** Select the interaction appropriate for this page without changing slot ownership. */
function AdaptiveDirectoryFlow(
  props: DirectoryFlowOwnerProps & AdaptiveDirectoryFlowInjected,
): ReactElement | null {
  useSyncExternalStore(props.registry.subscribe, props.registry.getSnapshot)
  const preferred = props.access === 'local' ? 'native' : 'browse'
  const renderer = props.registry.renderer(preferred)
    ?? (preferred === 'native' ? props.registry.renderer('browse') : undefined)
  return renderer === undefined ? null : createElement(renderer, props)
}

/** Required services: slot registry and request-specific connection access. */
export const inject = ['slots', 'connection']

/**
 * Provide the renderer registry and occupy both directory-flow slots once
 * their owners declare them.
 * @param ctx - client root context.
 */
export function apply(ctx: ClientContext): void {
  const registry = new DirectoryFlowRegistry(ctx)
  const connection = ctx.get('connection') as ConnectionHandle
  const injected = (): AdaptiveDirectoryFlowInjected => ({ access: connection.access, registry })
  ctx.slots.inject('conversation.hero.workspace.directoryFlow', () =>
    ctx.slots.inject('sidebar.workspaces.directoryFlow', function* () {
      yield ctx.slots.register({
        name: 'conversation.hero.workspace.directoryFlow', inject: injected,
      }, AdaptiveDirectoryFlow)
      yield ctx.slots.register({
        name: 'sidebar.workspaces.directoryFlow', inject: injected,
      }, AdaptiveDirectoryFlow)
    }))
}
