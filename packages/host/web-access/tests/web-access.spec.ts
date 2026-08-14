/** Global HTTP/upgrade admission and request-specific browser projection. */

import { once } from 'node:events'
import { request as httpRequest } from 'node:http'
import { connect } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import WebServer from '@deepseek-ai/dsh-host-webserver'
import WebAccess, { injectWebAccess, isLoopbackHostname } from '../src/index.ts'

let ctx: Context | undefined

afterEach(async () => {
  await ctx?.fiber.dispose()
  ctx = undefined
})

async function boot() {
  ctx = new Context()
  await ctx.plugin(WebServer, { host: '127.0.0.1', port: 0 }).await()
  await ctx.plugin(WebAccess).await()
  return ctx
}

interface HttpResult {
  status: number
  body: string
  location?: string
}

function request(
  port: number,
  path: string,
  headers: Record<string, string>,
  method = 'GET',
): Promise<HttpResult> {
  return new Promise((resolve, reject) => {
    const req = httpRequest({ host: '127.0.0.1', port, path, headers, method }, (response) => {
      const chunks: Buffer[] = []
      response.on('data', (chunk: Buffer) => { chunks.push(chunk) })
      response.on('end', () => {
        resolve({
          status: response.statusCode ?? 0,
          body: Buffer.concat(chunks).toString(),
          ...(response.headers.location === undefined ? {} : { location: response.headers.location }),
        })
      })
    })
    req.on('error', reject)
    req.end()
  })
}

async function upgrade(port: number, headers: string[]): Promise<string> {
  const socket = connect(port, '127.0.0.1')
  await once(socket, 'connect')
  const response = Promise.race([
    once(socket, 'data').then(data => String(data[0])),
    once(socket, 'close').then(() => ''),
  ])
  socket.write([
    'GET /events HTTP/1.1',
    ...headers,
    'Connection: Upgrade',
    'Upgrade: dsh-test',
    '',
    '',
  ].join('\r\n'))
  const data = await response
  socket.destroy()
  return data
}

function fakeRequest(host: string | undefined, remoteAddress: string | undefined) {
  return {
    headers: host === undefined ? {} : { host },
    socket: { remoteAddress },
  } as never
}

describe('WebAccess', () => {
  it('recognizes only normalized loopback hostname literals', () => {
    for (const hostname of ['localhost', '[::1]', '127.0.0.1', '127.8.9.10', '127.255.255.255']) {
      expect(isLoopbackHostname(hostname)).toBe(true)
    }
    for (const hostname of ['remote.localhost', '::1', '128.0.0.1', '127.0.0', '127.0.0.256', '127.0.0.-1']) {
      expect(isLoopbackHostname(hostname)).toBe(false)
    }
    expect(injectWebAccess('<body>shell</body>', 'remote'))
      .toMatch(/^<script>window\.__DSH_WEB_ACCESS__ = "remote"<\/script>/)
  })

  it('guards every current and future HTTP/upgrade route and records the grant', async () => {
    const loaded = await boot()
    const port = loaded.webServer.port
    loaded.effect(() => loaded.webAccess.registerAuthenticator({
      authorize: (request) => {
        if (request.headers.authorization === 'Bearer accepted') return { kind: 'grant' }
        if (request.headers.authorization === 'Bearer error') throw new Error('auth failed')
        if (request.headers.authorization === 'Bearer string-error') throw 'auth failed'
        if (request.headers.authorization === 'Bearer unavailable') {
          return { kind: 'respond', response: new Response(null, { status: 503 }) }
        }
        if (request.headers.authorization === 'Bearer custom') {
          return {
            kind: 'respond',
            response: new Response(null, {
              status: 418,
              statusText: 'Custom Challenge',
              headers: { 'content-length': '0' },
            }),
          }
        }
        if (request.headers.authorization === 'Bearer unknown') {
          return { kind: 'respond', response: new Response(null, { status: 599 }) }
        }
        return { kind: 'respond', response: new Response('login required', { status: 401 }) }
      },
    }), 'test authenticator')

    loaded.webServer.register({
      kind: 'exact',
      path: '/before',
      handler: (req, res) => {
        res.writeHead(200)
        res.end(loaded.webAccess.level(req))
      },
    })
    loaded.webServer.registerUpgrade({
      path: '/events',
      handler: (req, socket) => {
        socket.end(`HTTP/1.1 101 Switching Protocols\r\nX-Access: ${loaded.webAccess.level(req)}\r\n\r\n`)
      },
    })

    expect(await request(port, '/before', { host: 'public.example' }))
      .toMatchObject({ status: 401, body: 'login required' })
    expect(await request(port, '/before', {
      host: 'public.example', authorization: 'Bearer accepted', origin: 'https://public.example',
    })).toMatchObject({ status: 200, body: 'authenticated' })
    expect(await request(port, '/before', { host: `127.0.0.1:${String(port)}` }))
      .toMatchObject({ status: 200, body: 'local' })
    expect(await request(port, '/before', { host: 'public.example' }, 'HEAD'))
      .toMatchObject({ status: 401, body: '' })
    expect(await request(port, '/before', {
      host: 'public.example', authorization: 'Bearer unavailable',
    })).toMatchObject({ status: 503, body: '' })
    expect(await request(port, '/before', {
      host: 'public.example', authorization: 'Bearer error',
    })).toMatchObject({ status: 500, body: '' })

    // A plugin route arriving after the authenticator gets the same guard.
    loaded.webServer.register({
      kind: 'exact',
      path: '/after',
      handler: (_req, res) => { res.writeHead(200); res.end('late') },
    })
    expect((await request(port, '/after', { host: 'public.example' })).status).toBe(401)
    expect((await request(port, '/after', {
      host: 'public.example', authorization: 'Bearer accepted',
    })).body).toBe('late')

    expect(await upgrade(port, ['Host: public.example'])).toContain('401 Unauthorized')
    expect(await upgrade(port, ['Host: public.example', 'Authorization: Bearer unavailable']))
      .toContain('503 Service Unavailable')
    expect(await upgrade(port, ['Host: public.example', 'Authorization: Bearer custom']))
      .toContain('418 Custom Challenge')
    expect(await upgrade(port, ['Host: public.example', 'Authorization: Bearer unknown']))
      .toContain('599 Unknown')
    expect(await upgrade(port, ['Host: public.example', 'Authorization: Bearer string-error']))
      .toBe('')
    const accepted = await upgrade(port, ['Host: public.example', 'Authorization: Bearer accepted'])
    expect(accepted).toContain('101 Switching Protocols')
    expect(accepted).toContain('X-Access: authenticated')
  })

  it('preserves unauthenticated remote serving without a provider and injects each page level', async () => {
    const loaded = await boot()
    const port = loaded.webServer.port
    loaded.webServer.registerFallback((req, res) => {
      const body = loaded.webServer.applyIndexTaps('<head></head><body>shell</body>', req)
      res.writeHead(200, { 'content-type': 'text/html' })
      res.end(body)
    })

    const local = await request(port, '/', { host: `localhost:${String(port)}` })
    expect(local.body).toContain('window.__DSH_WEB_ACCESS__ = "local"')
    const remote = await request(port, '/', { host: 'lan.example' })
    expect(remote.body).toContain('window.__DSH_WEB_ACCESS__ = "remote"')

    expect(loaded.webAccess.level(fakeRequest('localhost', undefined))).toBe('remote')
    expect(loaded.webAccess.level(fakeRequest(undefined, '127.0.0.1'))).toBe('remote')
    expect(loaded.webAccess.level(fakeRequest('localhost', '::1'))).toBe('local')
    expect(loaded.webAccess.level(fakeRequest('localhost', '::ffff:127.0.0.2'))).toBe('local')
    expect(loaded.webAccess.level(fakeRequest('localhost', '192.0.2.1'))).toBe('remote')
    expect(loaded.webAccess.level(fakeRequest('[', '127.0.0.1'))).toBe('remote')
  })

  it('rejects a second authenticator and releases the seat symmetrically', async () => {
    const loaded = await boot()
    const dispose = loaded.webAccess.registerAuthenticator({ authorize: () => ({ kind: 'grant' }) })
    expect(() => loaded.webAccess.registerAuthenticator({ authorize: () => ({ kind: 'grant' }) }))
      .toThrow(/already registered/)
    dispose()
    loaded.webAccess.registerAuthenticator({ authorize: () => ({ kind: 'grant' }) })
    dispose()
    expect(() => loaded.webAccess.registerAuthenticator({ authorize: () => ({ kind: 'grant' }) }))
      .toThrow(/already registered/)
  })
})
