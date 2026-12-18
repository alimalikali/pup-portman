export interface ProcessInfo {
  /** Null when the OS reports a listener but hides its owner. */
  pid: number | null
  command: string
  port: number
  protocol: 'tcp' | 'udp'
  family: 'ipv4' | 'ipv6' | 'both'
  user?: string
  startedAt?: string
  /** Full command line, when the platform can read it. Display only. */
  cmdline?: string
  /** Socket inode (Linux), used to verify pid ownership against the kernel. */
  inode?: number | null
}

export interface ProjectEntry {
  port: number
  name: string
  savedAt: string
}

export interface PortStatus {
  port: number
  occupied: boolean
  processes: ProcessInfo[]
}

export interface ParsedArgs {
  verb: string
  positionals: string[]
  flags: Record<string, boolean | string>
  raw: string[]
}

export type PlatformTag = 'mac' | 'linux' | 'win'
