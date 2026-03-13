import { authError } from "../utils/errors.js";

export interface AuthContext {
  apiKey: string;
  permissions: "read" | "read-write";
}

function getApiKeys(): Map<string, AuthContext> {
  const keys = new Map<string, AuthContext>();
  const envKeys = process.env.API_KEYS || "";

  for (const key of envKeys.split(",").map((k) => k.trim()).filter(Boolean)) {
    keys.set(key, {
      apiKey: key,
      permissions: "read",
    });
  }

  return keys;
}

export function authenticate(apiKey: string | undefined): AuthContext {
  if (!apiKey) {
    throw authError("Missing API key. Provide an API key via the x-api-key header or MCP_API_KEY environment variable.");
  }

  const validKeys = getApiKeys();
  const context = validKeys.get(apiKey);

  if (!context) {
    throw authError("Invalid API key. Check your API key and try again.");
  }

  return context;
}

export function requireAuth(apiKey: string | undefined): AuthContext {
  return authenticate(apiKey);
}
