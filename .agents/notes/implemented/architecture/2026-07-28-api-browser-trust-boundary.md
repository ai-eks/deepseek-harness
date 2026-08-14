# Agent Note: One carrier-level browser-trust boundary for all `/api` routes

Status: implemented

English | [中文](2026-07-28-api-browser-trust-boundary.zh.md)

## Problem

The web GUI host serves `/api` over plain HTTP (default `127.0.0.1:3080`; the WebServer supports all-interface composition while the stock CLI rejects it), and the surface includes remote-code-execution-grade methods — `session.prompt` drives an agent that runs bash. A browser turns the operator into a confused deputy against such a local API in two classic ways: a malicious page fires a "simple" cross-site POST (`text/plain` — sent without a CORS preflight) whose side effects execute even though the response stays unreadable, and a DNS-rebound origin talks to the socket as if same-origin, making CORS inapplicable entirely, with only the `Host` header betraying the attacker's domain. A method-by-method trust check cannot cover routes independently contributed by plugins.

## Decision

Enforce browser trust once, at the carrier, for the entire `/api` prefix — two halves:

- **Media-type fence (dsh-host-apiproxy)**: every `/api` POST must declare `application/json`, else 415 before parsing. Cross-site "simple" requests thereby stop existing: any cross-site attempt is forced into a CORS preflight this server never answers.
- **Authority fence (dsh-client-connection, `src/api-request-trust.ts`)**: an unauthenticated request must present a `Host` that is loopback or matches a `trustedHosts` entry (exact on `host:port`, any port on port-less entries, WHATWG-normalized; rebinding defense). A request-scoped `authenticated` grant from [`ctx.webAccess`](2026-08-15-authenticated-web-access.md) admits that exact public Host without adding a dynamic name to configuration. An attached `Origin` must equal the Host authority and `sec-fetch-site: cross-site` is refused outright in either case. A non-canonical `trustedHosts` entry fails plugin load.

Reachability remains the webserver binding's policy (`host: 127.0.0.1 | 0.0.0.0`). The fence remains a confused-deputy defense rather than authentication; the [global Web access seam](2026-08-15-authenticated-web-access.md) owns authentication and uses both requested Host and TCP peer only to classify direct local access.

## Alternatives considered

- **Per-RPC guards (status quo extended).** Rejected: the guard list trails the method list forever, the highest-value methods were already unguarded, and a loopback rule on browse RPCs would break the remote deployments they exist for.
- **CORS headers + credential omission.** Rejected: we never want cross-origin reads at all, so answering preflights only widens the surface; refusing them is strictly stronger and simpler.
- **Embed an auth scheme in the `/api` fence.** Rejected: password, cookie, token, and identity policy belongs to a provider covering the whole Web application, not to one carrier. The global access seam supplies that provider point.

## Consequences

- Any future `/api` method is covered by construction; there is no per-route trust decision left to forget.
- An unauthenticated non-loopback deployment must trust its serving authorities or requests are refused. An authenticated deployment may admit a public authority through the exact request grant while retaining Origin and cross-site checks. Non-browser automation without such a grant still passes only through loopback, a derived LAN IP, or a declared authority.
- Clients must label POST bodies `application/json` (ours always did; raw-fetch tests gained the header).
- The trusted-network assumption of an unauthenticated `0.0.0.0` deployment is now documented instead of implicit.
