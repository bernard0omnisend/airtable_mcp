import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import Airtable from 'airtable';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';

// Load from .env.local for local development, .env for production
dotenv.config({ path: '.env.local' });
dotenv.config();

// Initialize Airtable
const airtableApiKey = process.env.AIRTABLE_API_KEY;
if (!airtableApiKey) {
  throw new Error('AIRTABLE_API_KEY environment variable is required');
}

Airtable.configure({
  apiKey: airtableApiKey,
});

// Create MCP server
const server = new McpServer(
  {
    name: 'airtable-mcp-server',
    version: '1.0.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// Register list_tables tool
server.registerTool(
  'list_tables',
  {
    description: 'Get metadata about tables in an Airtable base',
    inputSchema: z.object({
      baseId: z.string().describe('The Airtable base ID (e.g., appXXXXXXXXXXXXXX)'),
    }),
  },
  async ({ baseId }) => {
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            message: 'Listing tables requires base schema access. You can access tables directly by name.',
            baseId,
          }, null, 2),
        },
      ],
    };
  }
);

// Register list_records tool
server.registerTool(
  'list_records',
  {
    description: 'List records from an Airtable table with optional filtering',
    inputSchema: z.object({
      baseId: z.string().describe('The Airtable base ID'),
      tableName: z.string().describe('The name of the table'),
      maxRecords: z.number().optional().describe('Maximum number of records to return (default: 100)'),
      view: z.string().optional().describe('Name of the view to use'),
      filterByFormula: z.string().optional().describe('Airtable formula to filter records'),
    }),
  },
  async ({ baseId, tableName, maxRecords = 100, view, filterByFormula }) => {
    const base = Airtable.base(baseId);

    const records: any[] = [];
    const query: any = { maxRecords };

    if (view) query.view = view;
    if (filterByFormula) query.filterByFormula = filterByFormula;

    await base(tableName)
      .select(query)
      .eachPage((pageRecords, fetchNextPage) => {
        records.push(...pageRecords.map(record => ({
          id: record.id,
          fields: record.fields,
          createdTime: record._rawJson.createdTime,
        })));
        fetchNextPage();
      });

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            count: records.length,
            records,
          }, null, 2),
        },
      ],
    };
  }
);

// Register get_record tool
server.registerTool(
  'get_record',
  {
    description: 'Get a specific record by ID',
    inputSchema: z.object({
      baseId: z.string().describe('The Airtable base ID'),
      tableName: z.string().describe('The name of the table'),
      recordId: z.string().describe('The record ID'),
    }),
  },
  async ({ baseId, tableName, recordId }) => {
    const base = Airtable.base(baseId);
    const record = await base(tableName).find(recordId);

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            id: record.id,
            fields: record.fields,
            createdTime: record._rawJson.createdTime,
          }, null, 2),
        },
      ],
    };
  }
);

// Register create_record tool
server.registerTool(
  'create_record',
  {
    description: 'Create a new record in an Airtable table',
    inputSchema: z.object({
      baseId: z.string().describe('The Airtable base ID'),
      tableName: z.string().describe('The name of the table'),
      fields: z.record(z.any()).describe('Object containing field names and values'),
    }),
  },
  async ({ baseId, tableName, fields }) => {
    const base = Airtable.base(baseId);
    const record = await base(tableName).create(fields);

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            id: record.id,
            fields: record.fields,
            createdTime: record._rawJson.createdTime,
          }, null, 2),
        },
      ],
    };
  }
);

// Register update_record tool
server.registerTool(
  'update_record',
  {
    description: 'Update an existing record in an Airtable table',
    inputSchema: z.object({
      baseId: z.string().describe('The Airtable base ID'),
      tableName: z.string().describe('The name of the table'),
      recordId: z.string().describe('The record ID to update'),
      fields: z.record(z.any()).describe('Object containing field names and values to update'),
    }),
  },
  async ({ baseId, tableName, recordId, fields }) => {
    const base = Airtable.base(baseId);
    const record = await base(tableName).update(recordId, fields);

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            id: record.id,
            fields: record.fields,
            createdTime: record._rawJson.createdTime,
          }, null, 2),
        },
      ],
    };
  }
);

// Register delete_record tool
server.registerTool(
  'delete_record',
  {
    description: 'Delete a record from an Airtable table',
    inputSchema: z.object({
      baseId: z.string().describe('The Airtable base ID'),
      tableName: z.string().describe('The name of the table'),
      recordId: z.string().describe('The record ID to delete'),
    }),
  },
  async ({ baseId, tableName, recordId }) => {
    const base = Airtable.base(baseId);
    const record = await base(tableName).destroy(recordId);

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            id: record.id,
            deleted: true,
          }, null, 2),
        },
      ],
    };
  }
);

// Register search_records tool
server.registerTool(
  'search_records',
  {
    description: 'Search for records in a table by field value',
    inputSchema: z.object({
      baseId: z.string().describe('The Airtable base ID'),
      tableName: z.string().describe('The name of the table'),
      fieldName: z.string().describe('Field name to search in'),
      searchValue: z.string().describe('Value to search for'),
      maxRecords: z.number().optional().describe('Maximum number of records to return (default: 100)'),
    }),
  },
  async ({ baseId, tableName, fieldName, searchValue, maxRecords = 100 }) => {
    const base = Airtable.base(baseId);
    const records: any[] = [];
    const filterFormula = `SEARCH(LOWER("${searchValue}"), LOWER({${fieldName}}))`;

    await base(tableName)
      .select({
        maxRecords,
        filterByFormula: filterFormula,
      })
      .eachPage((pageRecords, fetchNextPage) => {
        records.push(...pageRecords.map(record => ({
          id: record.id,
          fields: record.fields,
          createdTime: record._rawJson.createdTime,
        })));
        fetchNextPage();
      });

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            count: records.length,
            searchCriteria: { fieldName, searchValue },
            records,
          }, null, 2),
        },
      ],
    };
  }
);

// Create Express app for StreamableHTTP transport
const app = express();
const port = process.env.PORT || 3000;

// Enable CORS for all origins (required for Dust.tt and other external services)
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: false
}));

app.use(express.json());

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'healthy', service: 'airtable-mcp-server' });
});

// MCP endpoint - supports both GET and POST for Streamable HTTP
const handleMcp = async (req: any, res: any) => {
  const transport = new StreamableHTTPServerTransport();
  await server.connect(transport);

  // Handle the request with Node.js req/res and pre-parsed body
  await transport.handleRequest(req, res, req.body);
};

app.get('/mcp', handleMcp);
app.post('/mcp', handleMcp);

// Start server
app.listen(port, () => {
  console.log(`Airtable MCP Server running on port ${port}`);
  console.log(`Health check: http://localhost:${port}/health`);
  console.log(`MCP endpoint: http://localhost:${port}/mcp`);
});
