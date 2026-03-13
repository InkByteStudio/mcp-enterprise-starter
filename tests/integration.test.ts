import { describe, it, expect, vi, beforeEach } from "vitest";
import { checkRateLimit, resetRateLimits } from "../src/middleware/rate-limit.js";
import { McpToolError } from "../src/utils/errors.js";
import { validateInput } from "../src/middleware/validation.js";
import { QueryDatabaseInputSchema } from "../src/tools/query-database.js";

describe("Rate Limiting", () => {
  beforeEach(() => {
    process.env.RATE_LIMIT_RPM = "5";
    resetRateLimits();
  });

  it("allows requests within rate limit", () => {
    expect(() => checkRateLimit("key-1")).not.toThrow();
    expect(() => checkRateLimit("key-1")).not.toThrow();
    expect(() => checkRateLimit("key-1")).not.toThrow();
  });

  it("rejects requests over rate limit", () => {
    for (let i = 0; i < 5; i++) {
      checkRateLimit("key-2");
    }
    expect(() => checkRateLimit("key-2")).toThrow(McpToolError);
    try {
      checkRateLimit("key-2");
    } catch (e) {
      expect((e as McpToolError).category).toBe("rate_limit_error");
      expect((e as McpToolError).retryable).toBe(true);
    }
  });

  it("tracks rate limits per key", () => {
    for (let i = 0; i < 5; i++) {
      checkRateLimit("key-3");
    }
    expect(() => checkRateLimit("key-4")).not.toThrow();
  });
});

describe("Input Validation", () => {
  it("validates correct query input", () => {
    const result = validateInput(QueryDatabaseInputSchema, {
      query: "SELECT * FROM users",
    });
    expect(result.query).toBe("SELECT * FROM users");
    expect(result.params).toEqual([]);
  });

  it("validates query with params", () => {
    const result = validateInput(QueryDatabaseInputSchema, {
      query: "SELECT * FROM users WHERE id = $1",
      params: [1],
    });
    expect(result.params).toEqual([1]);
  });

  it("rejects empty query", () => {
    expect(() =>
      validateInput(QueryDatabaseInputSchema, { query: "" }),
    ).toThrow(McpToolError);
  });

  it("rejects missing query", () => {
    expect(() => validateInput(QueryDatabaseInputSchema, {})).toThrow(
      McpToolError,
    );
  });
});

describe("Error Response Format", () => {
  it("produces well-structured error responses", () => {
    const error = new McpToolError("query_error", "Connection failed", true);
    const response = error.toResponse();

    expect(response.isError).toBe(true);
    expect(response.content).toHaveLength(1);
    expect(response.content[0].type).toBe("text");

    const parsed = JSON.parse(response.content[0].text);
    expect(parsed).toEqual({
      error: "query_error",
      category: "query_error",
      message: "Connection failed",
      retryable: true,
    });
  });

  it("marks auth errors as non-retryable", () => {
    const error = new McpToolError("auth_error", "Invalid key", false);
    const parsed = JSON.parse(error.toResponse().content[0].text);
    expect(parsed.retryable).toBe(false);
  });
});
