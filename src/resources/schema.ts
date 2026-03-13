import { getPool } from "../utils/db.js";
import { getAllowedTables, isTableAllowed } from "../middleware/validation.js";
import { validationError } from "../utils/errors.js";

export function getSchemaResources() {
  const tables = getAllowedTables();
  return tables.map((table) => ({
    uri: `db://schema/${table}`,
    name: `${table} table schema`,
    description: `Column definitions and constraints for the ${table} table`,
    mimeType: "application/json",
  }));
}

export function getSchemaResourceTemplates() {
  return [
    {
      uriTemplate: "db://schema/{table_name}",
      name: "Table schema",
      description: "Column definitions and constraints for a database table",
      mimeType: "application/json",
    },
  ];
}

export async function readSchemaResource(uri: string) {
  const match = uri.match(/^db:\/\/schema\/(.+)$/);
  if (!match) {
    throw validationError(`Invalid resource URI: ${uri}`);
  }

  const tableName = match[1];
  if (!isTableAllowed(tableName)) {
    throw validationError(
      `Table '${tableName}' is not in the allowed tables list.`,
    );
  }

  const pool = getPool();

  const result = await pool.query(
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
    [tableName],
  );

  const schema = {
    table: tableName,
    columns: result.rows.map((row) => ({
      name: row.column_name,
      type: row.data_type,
      nullable: row.is_nullable === "YES",
      default: row.column_default,
      maxLength: row.character_maximum_length,
    })),
  };

  return {
    contents: [
      {
        uri,
        mimeType: "application/json",
        text: JSON.stringify(schema, null, 2),
      },
    ],
  };
}
