/**
 * Thrown when an update is attempted with a stale `version`.
 * Screens catch this to show a "Changed on another screen — reload" toast.
 */
export class ConflictError extends Error {
  readonly entity: string
  readonly id: string
  readonly expectedVersion: number
  readonly actualVersion: number

  constructor(
    entity: string,
    id: string,
    expectedVersion: number,
    actualVersion: number,
  ) {
    super(
      `Conflict on ${entity} ${id}: expected version ${expectedVersion}, found ${actualVersion}. Changed on another screen — reload.`,
    )
    this.name = 'ConflictError'
    this.entity = entity
    this.id = id
    this.expectedVersion = expectedVersion
    this.actualVersion = actualVersion
  }
}

export function isConflictError(err: unknown): err is ConflictError {
  return err instanceof ConflictError
}

/** Thrown when an entity cannot be found for an operation. */
export class NotFoundError extends Error {
  constructor(entity: string, id: string) {
    super(`${entity} ${id} not found`)
    this.name = 'NotFoundError'
  }
}

/**
 * Thrown when input fails a business rule (e.g. a duplicate article number
 * within a tenant). Screens catch this and show the message inline.
 */
export class ValidationError extends Error {
  /** Optional field the error applies to, for inline form display. */
  readonly field?: string

  constructor(message: string, field?: string) {
    super(message)
    this.name = 'ValidationError'
    this.field = field
  }
}

export function isValidationError(err: unknown): err is ValidationError {
  return err instanceof ValidationError
}
