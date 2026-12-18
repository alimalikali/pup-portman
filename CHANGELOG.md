# Changelog

All notable changes to this project will be documented in this file. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.3.0] - 2026-12-19




### Security

- Linux: verify every PID reported by `ss` against the socket inode in `/proc/<pid>/fd` before it can be signalled; a crafted process name can no longer redirect a kill to another PID.
- Re-check a process's kernel start time before escalating SIGTERM to SIGKILL, so a recycled PID is never force-killed.
- Resolve helper binaries to absolute paths when running as root, so an attacker-controlled PATH cannot substitute `ss`/`lsof`/`taskkill`.
- Strip terminal control characters from process names, usernames and saved names before printing.

### Fixed

- `bin`: errors during context setup now go through the normal error handler (no raw stack trace); exit with the documented code.
- EPIPE (e.g. `list | head`) no longer crashes with an uncaught exception.
- `watch`: transition logic, `--json` final record, no bell byte in JSON mode, `--interval 0` clamps to 50ms, second Ctrl+C force-quits.
- `kill`/`inspect`: one failing process no longer aborts the rest; duplicate PIDs signalled once.
- `--json` now returns the same not-found exit code (3) as text output.
- Windows: a single `tasklist` call instead of one per PID.
- Store lock: an owner never deletes a lock it no longer holds.

### Added

- Multiple ports, lists and ranges: `3000`, `3000,5173`, `3000-3010`.
- `kill --pid <pids>`, `--dry-run` for `kill`/`inspect`.
- `inspect` shows the full command line and the saved project name.
- `list` sorted by port with a legend and truncated process names.

### Changed

- `engines` is now `>=22` (the test runner's glob support requires it).

## [0.2.0]


### Added

- Initial implementation of `pup-portman` CLI.
- Commands: `<port>` (inspect), `kill`, `list`, `watch`, `save`, `projects`, `forget`.
- Global flags: `--help`, `--version`, `--json`, `--no-color`, `--no-beep`, `--yes`, `--force`.
- Cross-platform support: macOS (lsof), Linux (ss + /proc), Windows (netstat + tasklist).
- Atomic, mode-0600 store at `~/.pup-portman/projects.json` (XDG-aware on Linux).
- Stable exit-code contract.
- Full `node --test` test suite (unit + integration + e2e).
- GitHub Actions CI matrix: macOS / Linux / Windows × Node 18 / 20 / 22.
- Provenance-signed npm releases via tag-triggered workflow.
