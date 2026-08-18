# Agent Note: Authenticated remote Host settings

Status: implemented

English | [中文](2026-08-18-authenticated-remote-settings.zh.md)

## Problem

The Web client selected Host-backed settings only from the browser page hostname. A password-authenticated reverse proxy could enforce access and terminate on the loopback WebServer, but the public page still classified itself as non-loopback: plugin configuration cards remained unavailable and Language returned to the browser-derived value after reload.

Equating an authenticated public page with loopback would also enable unrelated local-machine actions such as native path opening. Authentication for configuration and physical locality are separate facts.

## Decision

`ConnectionHandle` publishes both facts. `isLoopback` continues to describe page locality and governs local-machine actions. `settingsAccess` selects `host` or `memory` for settings-backed features: loopback pages use `host`; unmarked remote pages use `memory`; an authenticated intermediary can select `host` by embedding `<meta name="dsh-settings-access" content="host">` in the served index.

The meta marker is a client presentation hint, not authorization. The intermediary must authenticate the page, enforce every configuration request, and terminate accepted requests on a transport the Host already trusts. Spoofing the marker may reveal inert controls, but cannot make a denied request succeed. The Host `/api` trust checks remain unchanged.

The auth-tunnel integration owns one `allowRemoteSettings` switch, disabled by default. Its password gate rejects settings, credentials, and model-discovery configuration methods while disabled. When enabled, the authenticated public index carries the marker and those requests cross the same password gate. Native desktop operations still consult `isLoopback` and remain absent from the public UI.

Every settings-backed feature consumes `settingsAccess` through the existing namespace scope. Plugin configuration, Language, Appearance, and onboarding acknowledgement therefore use one Host document and the same revision, invalidation, and failure behavior as loopback instead of adding proxy-specific storage.

## Alternatives considered

**Treat `trustedHosts` as authentication.** That list prevents DNS rebinding but proves no user identity; the Host deliberately keeps configuration methods out of it.

**Set `isLoopback` for an authenticated page.** This would conflate configuration permission with physical locality and expose native Host actions to a remote browser.

**Add auth-tunnel-specific settings endpoints and browser storage.** Plugin cards and Language would acquire separate persistence and conflict rules, while every other settings-backed feature remained unavailable.

**Let the meta marker authorize requests.** A browser can modify its own DOM. Authorization remains in the password gate and Host checks; the marker only prevents the client from suppressing calls that the authenticated path accepts.

## Consequences

An operator can explicitly grant a password holder the complete Host settings experience without enabling it for ordinary remote deployments. The default remains process-local and fail-closed. Older clients ignore the marker, so the authenticated intermediary can still protect its request path but cannot light the remote settings UI until the client supports `settingsAccess`.

Connection tests pin loopback, unmarked remote, and authenticated remote classification. Settings-scope tests pin authenticated remote Host loading, and the auth-tunnel real-composition test pins default denial, live enablement, marker injection, and renewed denial.
