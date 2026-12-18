export const WATCH_INTERVAL_MS = 500
export const WATCH_MIN_INTERVAL_MS = 50
/** Searched in order when running as root, so PATH cannot pick the binary. */
export const TRUSTED_TOOL_DIRS = ['/usr/sbin', '/sbin', '/usr/bin', '/bin', '/usr/local/bin']
export const PORT_MIN = 1
export const PORT_MAX = 65535
export const PRIVILEGED_PORT_MAX = 1023
export const STORE_FILENAME = 'projects.json'
export const STORE_DIRNAME = '.pup-portman'
export const KILL_GRACE_MS = 2000
export const PORT_RELEASE_TIMEOUT_MS = 1000
export const PORT_RELEASE_INTERVAL_MS = 50
export const STORE_LOCK_TIMEOUT_MS = 2000
export const STORE_LOCK_STALE_MS = 10_000
export const EXEC_DEFAULT_TIMEOUT_MS = 10_000
