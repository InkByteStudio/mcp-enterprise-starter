import { z } from "zod";
import { getPool } from "../utils/db.js";
import {
  isSelectOnly,
  enforceRowLimit,
  maskSensitiveFields,
  containsBlockedKeywords,
} from "../utils/sanitize.js";
import { validateInput, getAllowedTables } from "../middleware/validation.js";
import { queryError, validationError, timeoutError } from "../utils/errors.js";

export const QueryDatabaseInputSchema = z.object({
  query: z.string().min(1).describe("SQL SELECT query to execute"),
  params: z
    .array(z.unknown())
    .optional()
    .default([])
    .describe("Parameterized query values"),
});

export type QueryDatabaseInput = z.infer<typeof QueryDatabaseInputSchema>;

export const queryDatabaseTool = {
  name: "query_database",
  description:
    "Execute a read-only SQL query against the database. Only SELECT statements are allowed. Results from sensitive columns (email, SSN) are automatically masked. Queries are limited to a maximum number of rows.",
  inputSchema: {
    type: "object" as const,
    properties: {
      query: {
        type: "string",
        description: "SQL SELECT query to execute",
      },
      params: {
        type: "array",
        items: {},
        description: "Parameterized query values",
      },
    },
    required: ["query"],
  },
};

export async function handleQueryDatabase(args: unknown) {
  const input = validateInput(QueryDatabaseInputSchema, args);

  const blocked = containsBlockedKeywords(input.query);
  if (blocked) {
    throw validationError(
      `Query contains blocked keyword: ${blocked}. Only SELECT queries are allowed.`,
    );
  }

  if (!isSelectOnly(input.query)) {
    throw validationError(
      "Only SELECT queries are allowed. Write operations are not permitted.",
    );
  }

  // Validate referenced tables against allowlist
  const allowedTables = getAllowedTables();
  const tablePattern = /\bFROM\s+(\w+)|\bJOIN\s+(\w+)/gi;
  let tableMatch;
  while ((tableMatch = tablePattern.exec(input.query)) !== null) {
    const table = (tableMatch[1] || tableMatch[2]).toLowerCase();
    if (!allowedTables.includes(table)) {
      throw validationError(
        `Query references table '${table}' which is not in the allowed tables list. Allowed tables: ${allowedTables.join(", ")}.`,
      );
    }
  }

  const rowLimit = parseInt(process.env.ROW_LIMIT || "100", 10);
  const maxRowLimit = parseInt(process.env.MAX_ROW_LIMIT || "1000", 10);
  const limitedQuery = enforceRowLimit(input.query, rowLimit, maxRowLimit);

  const pool = getPool();

  try {
    const timeoutMs = 30000;
    const result = await Promise.race([
      pool.query(limitedQuery, input.params),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(timeoutError()), timeoutMs),
      ),
    ]);

    const maskedRows = maskSensitiveFields(
      result.rows as Record<string, unknown>[],
    );

    return {
      content: [
        {
          type: "text" as const,
          text: JSON.stringify(
            {
              rowCount: result.rowCount,
              rows: maskedRows,
              fields: result.fields.map((f) => ({
                name: f.name,
                dataType: f.dataTypeID,
              })),
            },
            null,
            2,
          ),
        },
      ],
    };
  } catch (error) {
    if (error instanceof Error && error.name === "McpToolError") throw error;
    const message = error instanceof Error ? error.message : "Unknown query error";
    throw queryError(`Query execution failed: ${message}`, true);
  }
}
