import { describe, it, expect, beforeEach } from "vitest";
import { authenticate } from "../src/middleware/auth.js";
import { McpToolError } from "../src/utils/errors.js";

describe("Authentication", () => {
  beforeEach(() => {
    process.env.API_KEYS = "test-key-1,test-key-2";
  });

  it("authenticates with a valid API key", () => {
    const ctx = authenticate("test-key-1");
    expect(ctx.apiKey).toBe("test-key-1");
    expect(ctx.permissions).toBe("read");
  });

  it("authenticates with a second valid API key", () => {
    const ctx = authenticate("test-key-2");
    expect(ctx.apiKey).toBe("test-key-2");
    expect(ctx.permissions).toBe("read");
  });

  it("rejects missing API key", () => {
    expect(() => authenticate(undefined)).toThrow(McpToolError);
    try {
      authenticate(undefined);
    } catch (e) {
      expect((e as McpToolError).category).toBe("auth_error");
    }
  });

  it("rejects invalid API key", () => {
    expect(() => authenticate("wrong-key")).toThrow(McpToolError);
    try {
      authenticate("wrong-key");
    } catch (e) {
      expect((e as McpToolError).category).toBe("auth_error");
    }
  });

  it("returns structured error response", () => {
    try {
      authenticate("wrong-key");
    } catch (e) {
      const response = (e as McpToolError).toResponse();
      expect(response.isError).toBe(true);
      expect(response.content).toHaveLength(1);
      const parsed = JSON.parse(response.content[0].text);
      expect(parsed.category).toBe("auth_error");
      expect(parsed.retryable).toBe(false);
    }
  });
});
