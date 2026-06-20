import "dotenv/config";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from "@modelcontextprotocol/sdk/types.js";
import { getRecentEmails, getEmailContent, summarizeEmailInternally } from "./emailClient.js";

// Initialize the MCP server
const server = new Server(
  {
    name: "email-mcp-server",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// Register the list tools handler
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "list_recent_emails",
        description: "List the most recent emails in the inbox (without bodies).",
        inputSchema: {
          type: "object",
          properties: {
            limit: {
              type: "number",
              description: "Maximum number of emails to return (default 5)",
            },
          },
        },
      },
      {
        name: "read_email",
        description: "Read the full body content of a specific email by ID.",
        inputSchema: {
          type: "object",
          properties: {
            id: {
              type: "string",
              description: "The ID of the email to read",
            },
          },
          required: ["id"],
        },
      },
      {
        name: "summarize_email",
        description: "Get an AI summary of a specific email by ID (Internal Server-Side Summarization Demo).",
        inputSchema: {
          type: "object",
          properties: {
            id: {
              type: "string",
              description: "The ID of the email to summarize",
            },
          },
          required: ["id"],
        },
      }
    ],
  };
});

// Register the call tool handler
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  try {
    switch (request.params.name) {
      case "list_recent_emails": {
        const limit = typeof request.params.arguments?.limit === "number" 
            ? request.params.arguments.limit 
            : 5;
        const emails = await getRecentEmails(limit);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(emails, null, 2),
            },
          ],
        };
      }

      case "read_email": {
        const id = String(request.params.arguments?.id);
        if (!id || id === "undefined") {
          throw new McpError(ErrorCode.InvalidParams, "Email ID is required");
        }
        const content = await getEmailContent(id);
        return {
          content: [
            {
              type: "text",
              text: content,
            },
          ],
        };
      }

      case "summarize_email": {
         const id = String(request.params.arguments?.id);
         if (!id || id === "undefined") {
           throw new McpError(ErrorCode.InvalidParams, "Email ID is required");
         }
         const summary = await summarizeEmailInternally(id);
         return {
           content: [
             {
               type: "text",
               text: summary,
             },
           ],
         };
      }

      default:
        throw new McpError(
          ErrorCode.MethodNotFound,
          `Unknown tool: ${request.params.name}`
        );
    }
  } catch (error) {
    if (error instanceof McpError) throw error;
    
    return {
      content: [
        {
          type: "text",
          text: `Error processing request: ${error instanceof Error ? error.message : String(error)}`,
        },
      ],
      isError: true,
    };
  }
});

// Start the server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Email MCP Server running on stdio");
}

main().catch((error) => {
  console.error("Server error:", error);
  process.exit(1);
});
