import { z } from "zod";
import { validationError } from "../utils/errors.js";

export function validateInput<T>(schema: z.ZodSchema<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw validationError(`Invalid input: ${issues}`);
  }
  return result.data;
}

export function getAllowedTables(): string[] {
  const tables = process.env.ALLOWED_TABLES || "departments,users,projects";
  return tables.split(",").map((t) => t.trim().toLowerCase());
}

export function isTableAllowed(tableName: string): boolean {
  return getAllowedTables().includes(tableName.toLowerCase());
}
