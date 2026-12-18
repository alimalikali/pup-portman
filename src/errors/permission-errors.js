import { PortmanError } from './base.js'
import { EXIT_CODES } from '../constants/exit-codes.js'

export class PermissionDeniedError extends PortmanError {
  /** @param {string} action @param {Record<string, unknown>} [details] */
  constructor(action, details = {}) {
    super(`Permission denied: ${action}`, {
      code: 'ERR_PERMISSION_DENIED',
      exitCode: EXIT_CODES.PERMISSION,
      userMessage: `Permission denied while attempting to ${action}. Try running with elevated privileges.`,
      details
    })
  }
}
