import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
  ListResourceTemplatesRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

import { requireAuth } from "./middleware/auth.js";
import { checkRateLimit } from "./middleware/rate-limit.js";

import {
  queryDatabaseTool,
  handleQueryDatabase,
} from "./tools/query-database.js";
import { listTablesTool, handleListTables } from "./tools/list-tables.js";
import { getSchemaTool, handleGetSchema } from "./tools/get-schema.js";
import {
  getSchemaResources,
  getSchemaResourceTemplates,
  readSchemaResource,
} from "./resources/schema.js";

import { McpToolError } from "./utils/errors.js";
import { shutdown } from "./utils/db.js";

function log(level: string, message: string, data?: Record<string, unknown>) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...data,
  };
  process.stderr.write(JSON.stringify(entry) + "\n");
}

const server = new Server(
  {
    name: "mcp-enterprise-starter",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
      resources: {},
    },
  },
);

server.setRequestHandler(ListToolsRequestSchema, async () => {
  log("info", "Listing tools");
  return {
    tools: [queryDatabaseTool, listTablesTool, getSchemaTool],
  };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  const startTime = Date.now();

  log("info", "Tool call received", { tool: name, args });

  try {
    const apiKey = process.env.MCP_API_KEY || process.env.API_KEYS?.split(",")[0];
    const authCtx = requireAuth(apiKey);
    checkRateLimit(authCtx.apiKey);

    let result;
    switch (name) {
      case "query_database":
        result = await handleQueryDatabase(args);
        break;
      case "list_tables":
        result = await handleListTables();
        break;
      case "get_schema":
        result = await handleGetSchema(args);
        break;
      default:
        return {
          isError: true,
          content: [
            {
              type: "text" as const,
              text: JSON.stringify({
                error: "unknown_tool",
                category: "validation_error",
                message: `Unknown tool: ${name}`,
                retryable: false,
              }),
            },
          ],
        };
    }

    log("info", "Tool call completed", {
      tool: name,
      durationMs: Date.now() - startTime,
    });

    return result;
  } catch (error) {
    log("error", "Tool call failed", {
      tool: name,
      error: error instanceof Error ? error.message : String(error),
      durationMs: Date.now() - startTime,
    });

    if (error instanceof McpToolError) {
      return error.toResponse();
    }

    return {
      isError: true,
      content: [
        {
          type: "text" as const,
          text: JSON.stringify({
            error: "internal_error",
            category: "internal_error",
            message: "An unexpected error occurred",
            retryable: true,
          }),
        },
      ],
    };
  }
});

server.setRequestHandler(ListResourcesRequestSchema, async () => {
  log("info", "Listing resources");
  return { resources: getSchemaResources() };
});

server.setRequestHandler(ListResourceTemplatesRequestSchema, async () => {
  return { resourceTemplates: getSchemaResourceTemplates() };
});

server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  const { uri } = request.params;
  log("info", "Reading resource", { uri });
  return await readSchemaResource(uri);
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  log("info", "MCP Enterprise Starter server running on stdio");
}

process.on("SIGINT", async () => {
  log("info", "Shutting down");
  await shutdown();
  await server.close();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  log("info", "Shutting down");
  await shutdown();
  await server.close();
  process.exit(0);
});

main().catch((error) => {
  log("error", "Failed to start server", {
    error: error instanceof Error ? error.message : String(error),
  });
  process.exit(1);
});
