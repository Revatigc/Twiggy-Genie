declare module "@modelcontextprotocol/sdk/server/mcp.js" {
  export class McpServer {
    constructor(info: { name: string; version: string }, options?: Record<string, unknown>);
    registerTool(name: string, options: { description?: string; inputSchema?: Record<string, unknown> }, handler: (input: any) => Promise<any>): unknown;
    connect(transport: unknown): Promise<void>;
  }
}

declare module "@modelcontextprotocol/sdk/server/streamableHttp.js" {
  import type { IncomingMessage, ServerResponse } from "node:http";
  export class StreamableHTTPServerTransport {
    constructor(options: { sessionIdGenerator?: (() => string) | undefined; onsessioninitialized?: (sessionId: string) => void | Promise<void>; onsessionclosed?: (sessionId: string) => void | Promise<void> });
    handleRequest(request: IncomingMessage, response: ServerResponse, parsedBody?: unknown): Promise<void>;
  }
}
