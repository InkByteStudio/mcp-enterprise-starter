import { z } from "zod";
import { getPool } from "../utils/db.js";
import { validateInput, isTableAllowed } from "../middleware/validation.js";
import { validationError, queryError } from "../utils/errors.js";

export const GetSchemaInputSchema = z.object({
  table_name: z.string().min(1).describe("Name of the table to inspect"),
});

export const getSchemaTool = {
  name: "get_schema",
  description:
    "Get the column schema for a specific database table, including column names, data types, nullability, and constraints.",
  inputSchema: {
    type: "object" as const,
    properties: {
      table_name: {
        type: "string",
        description: "Name of the table to inspect",
      },
    },
    required: ["table_name"],
  },
};

export async function handleGetSchema(args: unknown) {
  const input = validateInput(GetSchemaInputSchema, args);

  if (!isTableAllowed(input.table_name)) {
    throw validationError(
      `Table '${input.table_name}' is not in the allowed tables list. Use list_tables to see available tables.`,
    );
  }

  const pool = getPool();

  try {
    const columnsResult = await pool.query(
      `SELECT
        column_name,
        data_type,
        is_nullable,
        column_default,
        character_maximum_length
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = $1
      ORDER BY ordinal_position`,
      [input.table_name],
    );

    if (columnsResult.rows.length === 0) {
      throw validationError(
        `Table '${input.table_name}' not found in the database.`,
      );
    }

    const constraintsResult = await pool.query(
      `SELECT
        kcu.column_name,
        tc.constraint_type
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name = kcu.constraint_name
      WHERE tc.table_schema = 'public'
        AND tc.table_name = $1`,
      [input.table_name],
    );

    const constraintMap = new Map<string, string[]>();
    for (const row of constraintsResult.rows) {
      const col = row.column_name as string;
      const type = row.constraint_type as string;
      if (!constraintMap.has(col)) constraintMap.set(col, []);
      constraintMap.get(col)!.push(type);
    }

    const columns = columnsResult.rows.map((row) => ({
      name: row.column_name,
      type: row.data_type,
      nullable: row.is_nullable === "YES",
      default: row.column_default,
      maxLength: row.character_maximum_length,
      constraints: constraintMap.get(row.column_name as string) || [],
    }));

    return {
      content: [
        {
          type: "text" as const,
          text: JSON.stringify(
            {
              table: input.table_name,
              columns,
              columnCount: columns.length,
            },
            null,
            2,
          ),
        },
      ],
    };
  } catch (error) {
    if (error instanceof Error && error.name === "McpToolError") throw error;
    const message = error instanceof Error ? error.message : "Unknown error";
    throw queryError(`Failed to retrieve schema: ${message}`, true);
  }
}
