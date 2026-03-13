export type ErrorCategory =
  | "validation_error"
  | "auth_error"
  | "query_error"
  | "rate_limit_error"
  | "timeout_error"
  | "internal_error";

export interface StructuredError {
  error: string;
  category: ErrorCategory;
  message: string;
  retryable: boolean;
}

export class McpToolError extends Error {
  constructor(
    public readonly category: ErrorCategory,
    message: string,
    public readonly retryable: boolean = false,
  ) {
    super(message);
    this.name = "McpToolError";
  }

  toResponse() {
    const structured: StructuredError = {
      error: this.category,
      category: this.category,
      message: this.message,
      retryable: this.retryable,
    };
    return {
      isError: true as const,
      content: [{ type: "text" as const, text: JSON.stringify(structured) }],
    };
  }
}

export function validationError(message: string) {
  return new McpToolError("validation_error", message, false);
}

export function authError(message: string) {
  return new McpToolError("auth_error", message, false);
}

export function queryError(message: string, retryable = false) {
  return new McpToolError("query_error", message, retryable);
}

export function rateLimitError(retryAfterSeconds: number) {
  return new McpToolError(
    "rate_limit_error",
    `Rate limit exceeded. Retry after ${retryAfterSeconds} seconds.`,
    true,
  );
}

export function timeoutError(message = "Request timed out") {
  return new McpToolError("timeout_error", message, true);
}
