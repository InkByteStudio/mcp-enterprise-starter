import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  containsBlockedKeywords,
  isSelectOnly,
  enforceRowLimit,
  maskSensitiveFields,
} from "../src/utils/sanitize.js";

describe("Query Sanitization", () => {
  describe("containsBlockedKeywords", () => {
    it("blocks DROP statements", () => {
      expect(containsBlockedKeywords("DROP TABLE users")).toBe("DROP");
    });

    it("blocks DELETE statements", () => {
      expect(containsBlockedKeywords("DELETE FROM users")).toBe("DELETE");
    });

    it("blocks INSERT statements", () => {
      expect(containsBlockedKeywords("INSERT INTO users VALUES (1)")).toBe("INSERT");
    });

    it("blocks UPDATE statements", () => {
      expect(containsBlockedKeywords("UPDATE users SET name = 'x'")).toBe("UPDATE");
    });

    it("blocks ALTER statements", () => {
      expect(containsBlockedKeywords("ALTER TABLE users ADD COLUMN x TEXT")).toBe("ALTER");
    });

    it("blocks TRUNCATE statements", () => {
      expect(containsBlockedKeywords("TRUNCATE users")).toBe("TRUNCATE");
    });

    it("allows SELECT statements", () => {
      expect(containsBlockedKeywords("SELECT * FROM users")).toBeNull();
    });

    it("is case insensitive", () => {
      expect(containsBlockedKeywords("drop table users")).toBe("DROP");
    });
  });

  describe("isSelectOnly", () => {
    it("allows simple SELECT", () => {
      expect(isSelectOnly("SELECT * FROM users")).toBe(true);
    });

    it("allows SELECT with WHERE", () => {
      expect(isSelectOnly("SELECT name FROM users WHERE id = 1")).toBe(true);
    });

    it("allows SELECT with JOIN", () => {
      expect(
        isSelectOnly(
          "SELECT u.name, d.name FROM users u JOIN departments d ON u.department_id = d.id",
        ),
      ).toBe(true);
    });

    it("rejects DROP", () => {
      expect(isSelectOnly("DROP TABLE users")).toBe(false);
    });

    it("rejects SELECT with subquery INSERT", () => {
      expect(
        isSelectOnly("SELECT * FROM users; INSERT INTO users VALUES (1)"),
      ).toBe(false);
    });

    it("handles trailing semicolons", () => {
      expect(isSelectOnly("SELECT * FROM users;")).toBe(true);
    });
  });

  describe("enforceRowLimit", () => {
    it("adds LIMIT when none present", () => {
      const result = enforceRowLimit("SELECT * FROM users", 100, 1000);
      expect(result).toBe("SELECT * FROM users LIMIT 100");
    });

    it("reduces LIMIT when over max", () => {
      const result = enforceRowLimit(
        "SELECT * FROM users LIMIT 5000",
        100,
        1000,
      );
      expect(result).toBe("SELECT * FROM users LIMIT 100");
    });

    it("keeps LIMIT when under max", () => {
      const result = enforceRowLimit(
        "SELECT * FROM users LIMIT 50",
        100,
        1000,
      );
      expect(result).toBe("SELECT * FROM users LIMIT 50");
    });

    it("strips trailing semicolons", () => {
      const result = enforceRowLimit("SELECT * FROM users;", 100, 1000);
      expect(result).toBe("SELECT * FROM users LIMIT 100");
    });
  });
});

describe("Sensitive Column Masking", () => {
  beforeEach(() => {
    process.env.SENSITIVE_COLUMNS = "email,ssn";
  });

  it("masks email columns", () => {
    const rows = [{ name: "Alice", email: "alice@example.com" }];
    const masked = maskSensitiveFields(rows);
    expect(masked[0].name).toBe("Alice");
    expect(masked[0].email).not.toBe("alice@example.com");
    expect(masked[0].email).toMatch(/^a\*+@example\.com$/);
  });

  it("masks SSN columns", () => {
    const rows = [{ name: "Alice", ssn: "123-45-6789" }];
    const masked = maskSensitiveFields(rows);
    expect(masked[0].ssn).toBe("***-**-6789");
  });

  it("does not mask non-sensitive columns", () => {
    const rows = [{ name: "Alice", role: "Engineer" }];
    const masked = maskSensitiveFields(rows);
    expect(masked[0].name).toBe("Alice");
    expect(masked[0].role).toBe("Engineer");
  });

  it("handles multiple rows", () => {
    const rows = [
      { name: "Alice", email: "alice@example.com" },
      { name: "Bob", email: "bob@example.com" },
    ];
    const masked = maskSensitiveFields(rows);
    expect(masked).toHaveLength(2);
    expect(masked[0].email).not.toBe("alice@example.com");
    expect(masked[1].email).not.toBe("bob@example.com");
  });
});
