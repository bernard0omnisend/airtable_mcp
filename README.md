# Airtable MCP Server

A Model Context Protocol (MCP) server for Airtable API integration, enabling Claude to interact with your Airtable bases.

## Features

### Schema Discovery
- **List Bases**: Discover all accessible bases with IDs and permission levels
- **List Tables**: Get all tables in a base with field schemas (multiple detail levels)
- **Describe Table**: Get detailed schema for a specific table

### Record Operations
- **List Records**: Retrieve records with filtering and view support
- **Get Record**: Fetch a specific record by ID
- **Create Record**: Add new records to tables
- **Update Record**: Modify existing records
- **Delete Record**: Remove records from tables
- **Search Records**: Search for records by field values

### Schema Management
- **Create Table**: Create new tables with field definitions
- **Update Table**: Modify table name or description
- **Create Field**: Add new fields to existing tables
- **Update Field**: Update field name or description

### Comments
- **List Comments**: Get comments on records (with pagination)
- **Create Comment**: Add comments with @mentions and threading support

## Prerequisites

- Node.js 18+ installed
- Airtable API key ([Get yours here](https://airtable.com/account))
- Airtable base ID(s) you want to interact with

## Local Development Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy the example environment file:

```bash
cp .env.example .env
```

Edit `.env` and add your Airtable API key:

```env
AIRTABLE_API_KEY=your_actual_api_key_here
PORT=3000
```

### 3. Run Development Server

```bash
# Watch mode (auto-reloads on changes)
npm run dev

# Or build and run production mode
npm run build
npm start
```

The server will start on `http://localhost:3000`

### 4. Test the Server

Health check:
```bash
curl http://localhost:3000/health
```

## Available Tools

### Schema Discovery

#### 1. `list_bases`
List all accessible Airtable bases.

**Parameters:** None

**Returns:** List of bases with IDs, names, and permission levels.

#### 2. `list_tables`
Get all tables in a base with their field schemas.

**Parameters:**
- `baseId` (string, required): Airtable base ID (e.g., `appXXXXXXXXXXXXXX`)
- `detailLevel` (string, optional): `minimal`, `standard`, or `full` (default: `standard`)

#### 3. `describe_table`
Get detailed schema for a specific table.

**Parameters:**
- `baseId` (string, required): Airtable base ID
- `tableIdOrName` (string, required): Table ID or name

### Record Operations

#### 4. `list_records`
List records from an Airtable table.

**Parameters:**
- `baseId` (string, required): Airtable base ID
- `tableName` (string, required): Table name
- `maxRecords` (number, optional): Max records to return (default: 100)
- `view` (string, optional): View name to use
- `filterByFormula` (string, optional): Airtable formula for filtering

#### 5. `get_record`
Get a specific record by ID.

**Parameters:**
- `baseId` (string, required): Airtable base ID
- `tableName` (string, required): Table name
- `recordId` (string, required): Record ID

#### 6. `create_record`
Create a new record.

**Parameters:**
- `baseId` (string, required): Airtable base ID
- `tableName` (string, required): Table name
- `fields` (object, required): Field names and values

#### 7. `update_record`
Update an existing record.

**Parameters:**
- `baseId` (string, required): Airtable base ID
- `tableName` (string, required): Table name
- `recordId` (string, required): Record ID to update
- `fields` (object, required): Field names and values to update

#### 8. `delete_record`
Delete a record.

**Parameters:**
- `baseId` (string, required): Airtable base ID
- `tableName` (string, required): Table name
- `recordId` (string, required): Record ID to delete

#### 9. `search_records`
Search for records by field value.

**Parameters:**
- `baseId` (string, required): Airtable base ID
- `tableName` (string, required): Table name
- `fieldName` (string, required): Field to search in
- `searchValue` (string, required): Value to search for
- `maxRecords` (number, optional): Max records to return (default: 100)

### Schema Management

#### 10. `create_table`
Create a new table in a base.

**Parameters:**
- `baseId` (string, required): Airtable base ID
- `name` (string, required): Table name
- `description` (string, optional): Table description
- `fields` (array, required): Array of field definitions with `name`, `type`, and optional `options`

#### 11. `update_table`
Update a table's name or description.

**Parameters:**
- `baseId` (string, required): Airtable base ID
- `tableId` (string, required): Table ID
- `name` (string, optional): New table name
- `description` (string, optional): New description

#### 12. `create_field`
Add a new field to an existing table.

**Parameters:**
- `baseId` (string, required): Airtable base ID
- `tableId` (string, required): Table ID
- `name` (string, required): Field name
- `type` (string, required): Field type (e.g., `singleLineText`, `number`, `singleSelect`)
- `description` (string, optional): Field description
- `options` (object, optional): Field-type-specific options

#### 13. `update_field`
Update a field's name or description.

**Parameters:**
- `baseId` (string, required): Airtable base ID
- `tableId` (string, required): Table ID
- `fieldId` (string, required): Field ID
- `name` (string, optional): New field name
- `description` (string, optional): New description

### Comments

#### 14. `list_comments`
List comments on a record.

**Parameters:**
- `baseId` (string, required): Airtable base ID
- `tableId` (string, required): Table ID
- `recordId` (string, required): Record ID
- `offset` (string, optional): Pagination offset

#### 15. `create_comment`
Add a comment to a record.

**Parameters:**
- `baseId` (string, required): Airtable base ID
- `tableId` (string, required): Table ID
- `recordId` (string, required): Record ID
- `text` (string, required): Comment text (use `@[usrXXX]` for mentions)
- `parentCommentId` (string, optional): Parent comment ID for threading

## Railway Deployment

### 1. Prerequisites

- [Railway account](https://railway.app/)
- [Railway CLI](https://docs.railway.app/develop/cli) (optional but recommended)

### 2. Deploy via Railway Dashboard

1. **Create a new project** on Railway
2. **Connect your repository** or use the Railway CLI to deploy from local
3. **Add environment variables** in the Railway dashboard:
   - `AIRTABLE_API_KEY`: Your Airtable API key
   - `PORT`: Will be automatically set by Railway
4. Railway will automatically detect the project and deploy

### 3. Deploy via Railway CLI

```bash
# Install Railway CLI
npm i -g @railway/cli

# Login to Railway
railway login

# Link to project (or create new)
railway link

# Add environment variables
railway variables set AIRTABLE_API_KEY=your_api_key_here

# Deploy
railway up
```

### 4. Get Your Deployment URL

After deployment, Railway will provide a public URL (e.g., `https://your-app.railway.app`).

You can find this in:
- Railway dashboard → Settings → Domains
- Or run: `railway domain`

## Using with Claude

### Configure Claude Desktop

Add the MCP server to your Claude desktop configuration:

**MacOS:** `~/Library/Application Support/Claude/claude_desktop_config.json`
**Windows:** `%APPDATA%/Claude/claude_desktop_config.json`

```json
{
  "mcpServers": {
    "airtable": {
      "url": "https://your-app.railway.app/mcp",
      "transport": "streamablehttp"
    }
  }
}
```

Replace `https://your-app.railway.app` with your Railway deployment URL.

### Configure Claude CLI

If using Claude Code CLI with MCP support:

```bash
# Add to your Claude Code configuration
claude config add-mcp airtable https://your-app.railway.app/mcp
```

## Example Usage with Claude

Once configured, you can ask Claude to interact with your Airtable:

### Discover your bases and schema
```
"Show me all my Airtable bases"

"What tables are in the Voice of Customer base?"

"Describe the schema of the 'Feature requests' table"
```

### Work with records
```
"List all records from the 'Tasks' table in base appXXXXXXXXXXXXXX"

"Create a new record in the 'Projects' table with name 'New Project' and status 'In Progress'"

"Search for records in the 'Contacts' table where the Name field contains 'John'"

"Update record recXXXXXXXXXXXXXX in the 'Tasks' table to mark status as 'Complete'"
```

### Manage schema
```
"Create a new table called 'Feedback' with fields: Title (text), Rating (number), and Status (single select)"

"Add a 'Due Date' field to the Tasks table"
```

### Comments
```
"Show me the comments on this record"

"Add a comment to record recXXX saying 'Ready for review'"
```

## Finding Your Airtable IDs

With the new `list_bases` and `list_tables` tools, you can discover IDs dynamically. But if you need to find them manually:

### Base ID
1. Use `list_bases` tool to see all your bases
2. Or open your base in Airtable → URL contains `appXXXXXXXXXXXXXX`

### Table ID/Name
1. Use `list_tables` tool to see all tables in a base
2. Or use the exact table name as shown in Airtable (case-sensitive)

### Record ID
- Visible in the Airtable URL when you open a record
- Starts with `rec`
- Returned when you list or create records

## Project Structure

```
airtable_mcp/
├── src/
│   └── index.ts          # Main MCP server implementation
├── dist/                 # Compiled TypeScript output
├── .env.example          # Environment variables template
├── .gitignore           # Git ignore rules
├── package.json         # Dependencies and scripts
├── tsconfig.json        # TypeScript configuration
├── railway.json         # Railway deployment config
├── Procfile            # Process file for deployment
└── README.md           # This file
```

## Development Scripts

```bash
npm run dev           # Development mode with auto-reload
npm run build         # Compile TypeScript to JavaScript
npm start             # Run production server
npm run dev:watch     # TypeScript watch mode
npm run lint          # Lint code
```

## Troubleshooting

### "AIRTABLE_API_KEY environment variable is required"
- Ensure `.env` file exists with your API key
- For Railway: Check environment variables in dashboard

### "Base not found" or "Table not found"
- Verify your base ID starts with `app`
- Check table name matches exactly (case-sensitive)
- Ensure API key has access to the base

### Port already in use
- Change `PORT` in `.env` to a different number
- Kill existing process: `lsof -ti:3000 | xargs kill`

### Railway deployment fails
- Check build logs in Railway dashboard
- Ensure all dependencies are in `package.json`
- Verify `railway.json` and `Procfile` are present

## API Rate Limits

Airtable has rate limits:
- 5 requests per second per base
- Consider implementing rate limiting for production use

## Security Notes

- Never commit `.env` files with real API keys
- Use Railway environment variables for production secrets
- Airtable API keys have full access to your bases - treat them like passwords
- Consider implementing authentication for production deployments

## License

MIT

## Support

For issues or questions:
- Airtable API documentation: https://airtable.com/developers/web/api/introduction
- MCP SDK documentation: https://github.com/anthropics/modelcontextprotocol
- Railway documentation: https://docs.railway.app
