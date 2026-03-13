import { getAllowedTables } from "../middleware/validation.js";

export const listTablesTool = {
  name: "list_tables",
  description:
    "List all database tables that are available for querying. Returns table names from the configured allowlist.",
  inputSchema: {
    type: "object" as const,
    properties: {},
    required: [] as string[],
  },
};

export async function handleListTables() {
  const tables = getAllowedTables();

  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(
          {
            tables,
            count: tables.length,
            note: "Use the get_schema tool to inspect column details for any table.",
          },
          null,
          2,
        ),
      },
    ],
  };
}
