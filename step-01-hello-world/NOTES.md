# Step 01 notes: Hello World: A Minimal Remote MCP Server on Cloudflare

Live server: https://learn-mcp-step-01.ar-mcp.workers.dev/mcp
Route: FDE Hackathon
Hours: in class 0 · at home 5 · total 5

## What I built and how to run it

A minimal remote MCP server on Cloudflare Workers, over Streamable HTTP at `/mcp`, with no auth yet. It has two read-only tools:

- `greet`: takes a required `name` and returns a greeting.
- `get_time`: takes an optional IANA `timezone` (UTC if left out) and returns the current time. An unknown timezone returns a clear error the model can retry from.

How it is built:

- `src/index.ts` creates the handler once with `createMcpHandler(createServer)` from `agents/mcp/server`. The handler holds no request data.
- `src/server.ts` is the factory. It builds a new `McpServer` (MCP SDK v2, `@modelcontextprotocol/server` 2.6.0) and registers the tools on every request.
- Each tool has a Zod 4 input and output schema and returns text plus structured content.

Commands, run inside `step-01-hello-world/` (Claude runs the `cf` ones, I approve them):

| Command | What it does |
| --- | --- |
| `npm install` | Installs the pinned dependencies |
| `npm run dev` | Runs the Worker locally at `http://localhost:8787/mcp` |
| `npm run typecheck` | Generates Worker types, then type-checks with TypeScript 7 |
| `npm test` | Runs the tests in the Workers runtime |
| `npm run deploy` | Deploys the Worker `learn-mcp-step-01` with `cf deploy` |

Testing locally with the MCP Inspector, while `npm run dev` is running:

```
npx @modelcontextprotocol/inspector@2.21.0 --web --transport http --server-url http://localhost:8787/mcp --protocol-era modern
```

Opening `/mcp` in a browser shows `Method not allowed.` (405). That is expected: a browser sends GET, and MCP clients send POST.

## My decisions

- Pinned `@modelcontextprotocol/server` to 2.6.0, the newest version inside the `^2.4.0` range that `agents` 0.38.1 asks for. Cloudflare's docs page still shows 2.3.1, which is outside that range.
- Kept the handler's default `legacy: "stateless"`, so older clients also work, with no session kept.
- Removed extras from the `cf init` template: vite-plus and oxlint (the step asks for plain `tsc`), the sample `WORLD` binding, and traces and Issues (they may cost money; traces come in step 17).
- Added a second test that checks `createServer()` returns a new server each time. The 20 concurrent `greet` calls still pass with one shared server, because `greet` stores nothing, so that test alone can't catch the mistake.

## Testing in Claude and ChatGPT

- Claude: added as a custom connector with no sign-in. `greet` and `get_time` both worked (`claude.png`).
- ChatGPT: added as a custom MCP server with no authentication. `greet` worked (`chatgpt.png`).

Problems I hit:

- `cf deploy` failed until I registered a workers.dev subdomain in the Cloudflare dashboard.
- After changing the subdomain, the URL timed out for a while, because DNS kept the old answer.
- My computer's DNS (Google, 8.8.8.8) gave Cloudflare addresses that my network can't reach, so the live URL timed out from my computer even though it worked. Switching Windows DNS to Cloudflare's 1.1.1.1 fixed it.

## Practice

Practice: 1 B, 2 D, 3 A, 4 C, 5 A, 6 C, 7 B, 8 B, 9 B, 10 C, 11 D, 12 C, 13 B, 14 B, 15 D

## Reflection

- What I learned: The handler is made once, but a fresh McpServer is built for every request, so one user's data can never leak to another, and a test can only prove something if it can actually fail.
- What was hard, and how I got past it: My live URL kept timing out from my computer even though the deploy worked, and I fixed it by finding that Google DNS gave me Cloudflare addresses that my network can't reach, so I switched to 1.1.1.1 and flushed the DNS cache.
- What I will learn next on my own: I will re-read lessons 12.2, 17.1 and F2 for the practice questions I missed, and learn how DNS works so I can debug problems like this faster.
