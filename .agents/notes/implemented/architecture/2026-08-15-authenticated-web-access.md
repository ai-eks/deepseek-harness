# Agent Note: Request-scoped authenticated Web access

Status: implemented

English | [中文](2026-08-15-authenticated-web-access.zh.md)

## Problem

A public-access plugin cannot secure a plugin-based Web application by proxying a hand-maintained route list. The WebServer accepts HTTP fallbacks, exact and prefix routes, and WebSocket upgrades from independently loaded plugins; later plugins can add more. A proxy that hooks only known `/api` calls misses other plugin routes, while a second password server must also duplicate streaming, upgrade, cancellation, Host, Origin, and teardown behavior. Rewriting a tunnel request to a loopback Host makes the browser appear local, so public and local pages receive different configuration authority and the public page may invoke desktop-only interactions. Treating a loopback tunnel peer as the user identity has the same defect.

The directory picker exposed the related presentation problem. One boot-time backend choice can serve either the local operator's OS chooser or a remote browser's in-app browser, but not both pages connected to the same process.

## Decision

`dsh-host-webserver` owns one generic `WebRequestGuard` seat before all HTTP route matching and all upgrade matching. The webserver knows only admission order and response/socket ownership. `dsh-host-web-access` claims that seat and provides `ctx.webAccess`: direct local access requires both a loopback requested Host and a loopback TCP peer; every other request is offered to one registered `WebAccessAuthenticator`. The provider returns either `grant` or a complete Fetch `Response`. A grant records `authenticated` in a `WeakMap` keyed by the exact `IncomingMessage`; with no provider, the request retains the existing serving behavior and is recorded as `remote`. HTTP and WebSocket consumers read the same request-scoped result.

The access service projects `local | authenticated | remote` into each rendered index response as `window.__DSH_WEB_ACCESS__`. The browser connection validates that required boot value and derives `canManageHost` (`local` or `authenticated`) and `isLoopback` (`local`). The `/api` authority check accepts an authenticated result only for that exact request, while Origin equality and explicit cross-site rejection remain mandatory. `trustedHosts` continues to admit configured unauthenticated authorities and remains a DNS-rebinding and deployment-authority check, not an authentication mechanism.

Host configuration, credentials, model discovery, and non-desktop preset management accept `local` or `authenticated` access. Native desktop operations — directory selection, path opening, settings-document opening, and preset-document opening — require `local`. The manifest link uses `crossorigin="use-credentials"`, so a cookie-authenticated deployment does not repeatedly receive 401 for `manifest.webmanifest`.

Directory picking has matching registries on both sides. `ctx.directoryPicker` holds stable Host capabilities by kind, so `browse` and `native` can coexist. `ctx.directoryFlows` holds the matching client renderers, while one adaptive package owns ui-workspace's two single slots and selects native only for `local`, falling back to browse; authenticated and other remote pages select browse. The automatic Host composition always mounts the browse provider pair and adds native when its boot-time display probe succeeds.

Authentication plugins implement only the authenticator and any public transport. A Cloudflare Tunnel points directly at the existing WebServer and preserves the public Host and Origin; the plugin does not proxy application traffic, enumerate routes, or replace directory-picker providers.

## Verification

Webserver tests prove that the guard runs before existing and later HTTP/upgrade routes and that its disposer owns the single seat. Web-access tests cover local classification, public-Host tunnel requests over a loopback peer, authentication grants and responses, exact-request identity, failure containment, and index projection. Connection tests cover authenticated Host access, unauthenticated refusal, cross-site rejection, and the local-only desktop set. Directory-picker service, Loader-composition, and client tests cover simultaneous providers and per-page selection. The assembled Web manifest test requires credentialed manifest loading. Authentication-provider repositories must additionally test their login, cookie, tunnel process, and direct-WebServer lifecycle.

## Alternatives considered

**Hook every `/api` method in the authentication plugin.** This cannot cover HTTP or upgrade routes contributed by other plugins, and every new route reopens the vulnerability. Admission belongs before route dispatch.

**Run a second reverse-proxy server in the authentication plugin.** This duplicates the generic server's HTTP, WebSocket, error, and teardown behavior and encourages Host/Origin rewriting. The public transport has no reason to terminate application routing twice.

**Authenticate only `/api`.** Static assets, plugin bundles, manifests, HMR streams, and future non-API routes would remain independently exposed. Authentication applies to the complete Web application.

**Treat a loopback TCP peer or rewritten loopback Host as local.** Cloudflare and other local tunnel agents connect from loopback on behalf of a remote browser. Local requires both the requested authority and peer to be loopback; a public Host goes through authentication.

**Choose one directory interaction at boot.** This makes either the local or public page wrong in a mixed-access process. Provider availability remains a boot fact, but interaction selection is a page-access fact.

**Let multiple authenticators register independently.** Two providers cannot coherently decide one request identity, challenge ordering, or logout semantics. One provider owns the combined policy and may federate internally.

## Consequences

Every current and future WebServer route is authenticated by construction when a provider is installed, including third-party plugin HTTP and WebSocket routes. Authentication plugins become smaller and stop depending on application route inventories. Local access remains password-free, while an authenticated public page sees and edits the same Host configuration as a local page without gaining desktop control.

The cost is a required Web access service in the Web bundle, one authenticator seat per server, a required access boot value for browser connections, and registry-based directory-picker composition. External authentication plugins depend on a Harness release carrying this service; older cores leave them pending instead of starting an incompletely protected tunnel.
