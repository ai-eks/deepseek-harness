/**
 * Boot-time native-provider viability for the adaptive directory-picker
 * composition: one pure decision from sampled host facts. The caller always
 * mounts browse and adds native only when this result is `native`.
 * @module @deepseek-ai/dsh-host-directory-picker-auto/resolve
 */

/** Provider set selected by the resolver: browse-only or browse plus native. */
export type DirectoryPickerBackendKind = 'native' | 'browse'

/** Environment keys the resolution reads (a `process.env` subset). */
export type DirectoryPickerEnv = Readonly<
  Partial<Record<'SSH_CONNECTION' | 'SSH_TTY' | 'DISPLAY' | 'WAYLAND_DISPLAY', string>>
>

/** Host facts the backend choice is a pure function of, sampled once at boot. */
export interface DirectoryPickerHostFacts {
  /** Host process platform. */
  platform: NodeJS.Platform
  /** Environment sample; SSH marks a remote operator, DISPLAY/WAYLAND_DISPLAY a Linux display. */
  env: DirectoryPickerEnv
  /** Whether a Linux chooser binary the native backend can drive (zenity/kdialog) is on PATH; consulted only when `platform` is linux. */
  linuxChooser: boolean
}

/** An env value counts only when set and non-blank (an empty export is "unset" by shell convention). */
const present = (value: string | undefined): boolean => value !== undefined && value !== ''

/**
 * Resolve whether native may accompany browse for this boot. `native` requires every signal that
 * the operator can see the host display and the native backend can serve it:
 * no SSH launch (under SSH port-forwarding the chooser would open on the
 * unattended server), and a servable display session — assumed on
 * darwin/win32, requiring `DISPLAY`/`WAYLAND_DISPLAY` plus a chooser binary
 * on linux, and never true elsewhere (the native backend drives exactly
 * darwin/win32/linux). Network binding does not participate because the
 * client owner selects native only for a direct-loopback page. Anything
 * ambiguous resolves to `browse`, which works everywhere.
 * @param facts - the sampled host facts.
 * @returns `native` to add native beside browse; otherwise `browse` only.
 */
export function resolveDirectoryPickerBackend(facts: DirectoryPickerHostFacts): DirectoryPickerBackendKind {
  if (present(facts.env.SSH_CONNECTION) || present(facts.env.SSH_TTY)) return 'browse'
  if (facts.platform === 'darwin' || facts.platform === 'win32') return 'native'
  if (facts.platform !== 'linux' || !facts.linuxChooser) return 'browse'
  return present(facts.env.DISPLAY) || present(facts.env.WAYLAND_DISPLAY) ? 'native' : 'browse'
}
