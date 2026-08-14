/**
 * @deepseek-ai/dsh-host-web-access — request access seam between the generic
 * webserver guard seat, authentication providers, and Host/client consumers.
 * It classifies direct loopback requests, lets one provider authenticate or
 * answer every remote HTTP/upgrade request, records the non-forgeable result
 * on the IncomingMessage, and projects the granted level into index.html.
 * @module @deepseek-ai/dsh-host-web-access
 */

import { STATUS_CODES, type IncomingMessage, type ServerResponse } from 'node:http'
import type { Duplex } from 'node:stream'
import { Context, Service } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { isLoopbackHostname, type WebAccessLevel } from './types.ts'

export { isLoopbackHostname, type WebAccessLevel } from './types.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Request access classification and authenticator registry. */
    webAccess: WebAccess
  }
}

/** An authenticator's decision for one non-loopback request. */
export type WebAccessDecision =
  | { kind: 'grant' }
  | { kind: 'respond'; response: Response }

type RequestAuthorization =
  | { kind: 'grant'; level: WebAccessLevel }
  | { kind: 'respond'; response: Response }
  | { kind: 'error'; error: unknown }

/** Provider that authenticates or answers every non-loopback request. */
export interface WebAccessAuthenticator {
  /**
   * Authenticate or answer one HTTP/upgrade request. Upgrade requests have
   * no response object; a `respond` decision is serialized as an HTTP
   * rejection before the socket closes.
   * @param request - the original node:http request, including its public authority.
   * @returns an authenticated grant or a complete challenge/handshake response.
   */
  authorize(request: IncomingMessage): WebAccessDecision | Promise<WebAccessDecision>
}

/**
 * Inject the request access assignment before the browser shell runs.
 * @param html - rendered index document.
 * @param access - server-authored access level for this request.
 * @returns index document carrying the boot assignment.
 */
export function injectWebAccess(html: string, access: WebAccessLevel): string {
  const script = `<script>window.__DSH_WEB_ACCESS__ = ${JSON.stringify(access)}</script>`
  const head = html.indexOf('<head>')
  if (head !== -1) return `${html.slice(0, head + 6)}${script}${html.slice(head + 6)}`
  return `${script}${html}`
}

/** Whether a TCP peer address belongs to the local loopback interface. */
function isLoopbackPeer(address: string | undefined): boolean {
  if (address === undefined) return false
  if (address === '::1') return true
  const ipv4 = address.startsWith('::ffff:') ? address.slice(7) : address
  return isLoopbackHostname(ipv4)
}

/** Classify direct local access from both the requested authority and TCP peer. */
function baseAccess(request: IncomingMessage): WebAccessLevel {
  const host = request.headers.host
  if (host === undefined || !isLoopbackPeer(request.socket.remoteAddress)) return 'remote'
  try {
    return isLoopbackHostname(new URL(`http://${host}`).hostname) ? 'local' : 'remote'
  } catch {
    return 'remote'
  }
}

/** Preserve Error instances and normalize non-Error throws for logging. */
function asError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error))
}

/** Write a Fetch-shaped gate response through node:http. */
async function writeHttpResponse(request: IncomingMessage, response: Response, res: ServerResponse): Promise<void> {
  res.writeHead(response.status, Object.fromEntries(response.headers.entries()))
  if (request.method === 'HEAD' || response.body === null) {
    res.end()
    return
  }
  for await (const chunk of response.body) res.write(chunk)
  res.end()
}

/** Reject an upgrade with the status and headers chosen by the authenticator. */
function writeUpgradeResponse(response: Response, socket: Duplex): void {
  const statusText = response.statusText || STATUS_CODES[response.status] || 'Unknown'
  const headers = [...response.headers.entries()]
  if (!response.headers.has('content-length')) headers.push(['content-length', '0'])
  socket.end([
    `HTTP/1.1 ${String(response.status)} ${statusText}`,
    ...headers.map(([name, value]) => `${name}: ${value}`),
    '',
    '',
  ].join('\r\n'))
}

/**
 * Web request access service. The global guard is always installed; without
 * an authenticator it preserves the existing local/remote serving behavior.
 */
export class WebAccess extends Service {
  static inject = ['webServer']

  private authenticator: WebAccessAuthenticator | undefined
  private readonly grants = new WeakMap<IncomingMessage, WebAccessLevel>()

  /**
   * Install the service, global guard, and per-request index projection.
   * @param ctx - plugin context carrying the webserver.
   */
  constructor(ctx: Context) {
    super(ctx, 'webAccess')
    ctx.effect(() => ctx.webServer.registerGuard({
      http: (request, response) => this.authorizeHttp(request, response),
      upgrade: (request, socket) => this.authorizeUpgrade(request, socket),
    }), 'web-access: global request guard')
    ctx.effect(
      () => ctx.webServer.tapIndex((html, request) => injectWebAccess(html, this.level(request))),
      'web-access: index access projection',
    )
  }

  /**
   * Register the one remote-request authenticator. A second provider is a
   * composition error because two independent login sessions cannot decide
   * one request identity coherently.
   * @param authenticator - provider handling every non-loopback request.
   * @returns disposer removing the provider.
   */
  registerAuthenticator(authenticator: WebAccessAuthenticator): () => void {
    if (this.authenticator !== undefined) {
      throw new Error('web-access: authenticator already registered')
    }
    this.authenticator = authenticator
    return () => {
      if (this.authenticator === authenticator) this.authenticator = undefined
    }
  }

  /**
   * Access level granted to a request. Route consumers call this only after
   * the global guard; direct-handler tests fall back to base classification.
   * @param request - original node:http request.
   * @returns the server-authored access level.
   */
  level(request: IncomingMessage): WebAccessLevel {
    return this.grants.get(request) ?? baseAccess(request)
  }

  private async authorizeHttp(request: IncomingMessage, response: ServerResponse): Promise<boolean> {
    return this.authorize(
      request,
      () => { response.writeHead(500); response.end() },
      rejected => writeHttpResponse(request, rejected, response),
    )
  }

  private async authorizeUpgrade(request: IncomingMessage, socket: Duplex): Promise<boolean> {
    return this.authorize(
      request,
      () => { socket.destroy() },
      (rejected) => { writeUpgradeResponse(rejected, socket) },
    )
  }

  private async authorize(
    request: IncomingMessage,
    rejectError: () => void,
    rejectResponse: (response: Response) => void | Promise<void>,
  ): Promise<boolean> {
    const authorization = await this.resolveAuthorization(request)
    if (authorization.kind === 'grant') {
      this.grants.set(request, authorization.level)
      return true
    }
    if (authorization.kind === 'error') {
      this.ctx.logger.warn(asError(authorization.error))
      rejectError()
      return false
    }
    await rejectResponse(authorization.response)
    return false
  }

  private async resolveAuthorization(request: IncomingMessage): Promise<RequestAuthorization> {
    const local = baseAccess(request)
    if (local === 'local') {
      return { kind: 'grant', level: local }
    }
    const authenticator = this.authenticator
    if (authenticator === undefined) {
      return { kind: 'grant', level: 'remote' }
    }
    try {
      const decision = await authenticator.authorize(request)
      return decision.kind === 'grant'
        ? { kind: 'grant', level: 'authenticated' }
        : decision
    } catch (error) {
      return { kind: 'error', error }
    }
  }
}

export default WebAccess
