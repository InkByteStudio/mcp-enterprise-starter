const BLOCKED_KEYWORDS = [
  "DROP",
  "DELETE",
  "INSERT",
  "UPDATE",
  "ALTER",
  "CREATE",
  "TRUNCATE",
  "GRANT",
  "REVOKE",
  "EXEC",
  "EXECUTE",
  "CALL",
  "INTO",
  "SET",
  "MERGE",
  "REPLACE",
  "LOCK",
  "UNLOCK",
];

const BLOCKED_PATTERN = new RegExp(
  `\\b(${BLOCKED_KEYWORDS.join("|")})\\b`,
  "i",
);

export function containsBlockedKeywords(query: string): string | null {
  const match = query.match(BLOCKED_PATTERN);
  return match ? match[1].toUpperCase() : null;
}

export function isSelectOnly(query: string): boolean {
  const trimmed = query.trim().replace(/;+$/, "").trim();
  return /^SELECT\b/i.test(trimmed) && !containsBlockedKeywords(trimmed.replace(/^SELECT\b/i, ""));
}

export function enforceRowLimit(
  query: string,
  limit: number,
  maxLimit: number,
): string {
  const effectiveLimit = Math.min(limit, maxLimit);
  const trimmed = query.trim().replace(/;+$/, "");

  if (/\bLIMIT\s+\d+/i.test(trimmed)) {
    return trimmed.replace(
      /\bLIMIT\s+(\d+)/i,
      (_match, n) => `LIMIT ${Math.min(parseInt(n, 10), effectiveLimit)}`,
    );
  }

  return `${trimmed} LIMIT ${effectiveLimit}`;
}

const DEFAULT_SENSITIVE_COLUMNS = ["email", "ssn", "social_security"];

export function getSensitiveColumns(): string[] {
  const envCols = process.env.SENSITIVE_COLUMNS;
  if (envCols) {
    return envCols.split(",").map((c) => c.trim().toLowerCase());
  }
  return DEFAULT_SENSITIVE_COLUMNS;
}

export function maskSensitiveFields(
  rows: Record<string, unknown>[],
): Record<string, unknown>[] {
  const sensitive = getSensitiveColumns();

  return rows.map((row) => {
    const masked: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(row)) {
      if (sensitive.includes(key.toLowerCase()) && typeof value === "string") {
        masked[key] = maskValue(key.toLowerCase(), value);
      } else {
        masked[key] = value;
      }
    }
    return masked;
  });
}

function maskValue(columnName: string, value: string): string {
  if (columnName === "email") {
    const [local, domain] = value.split("@");
    if (local && domain) {
      return `${local[0]}${"*".repeat(Math.max(local.length - 1, 2))}@${domain}`;
    }
  }
  if (columnName === "ssn" || columnName === "social_security") {
    return `***-**-${value.slice(-4)}`;
  }
  return "***MASKED***";
}
