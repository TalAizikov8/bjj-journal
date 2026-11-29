export class PermissionError extends Error {
  constructor(message = "You do not have permission to do that.") {
    super(message);
    this.name = "PermissionError";
  }
}

export class ValidationError extends Error {
  fieldErrors?: Record<string, string>;
  code?: string;
  constructor(message: string, fieldErrors?: Record<string, string>, code?: string) {
    super(message);
    this.name = "ValidationError";
    this.fieldErrors = fieldErrors;
    this.code = code;
  }
}

export class NotFoundError extends Error {
  constructor(message = "That record could not be found.") {
    super(message);
    this.name = "NotFoundError";
  }
}

export function isUniqueConstraint(error: unknown) {
  return error instanceof Error && error.message.includes("UNIQUE constraint failed");
}

export function isForeignKeyConstraint(error: unknown) {
  return error instanceof Error && error.message.includes("FOREIGN KEY constraint failed");
}
