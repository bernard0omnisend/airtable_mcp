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

// Helper for Airtable Metadata/Web API calls (not supported by SDK)
const airtableFetch = async (endpoint: string, options: RequestInit = {}) => {
  const response = await fetch(`https://api.airtable.com/v0${endpoint}`, {
    ...options,
    headers: {
      'Authorization': `Bearer ${airtableApiKey}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: response.statusText }));
    throw new Error(JSON.stringify(error));
  }
  return response.json();
};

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

// ============================================
// SCHEMA DISCOVERY TOOLS
// ============================================

// Register list_bases tool - List all accessible bases
server.registerTool(
  'list_bases',
  {
    description: 'List all Airtable bases accessible with the current API token. Returns base IDs, names, and permission levels.',
    inputSchema: z.object({}),
  },
  async () => {
    const data = await airtableFetch('/meta/bases');
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            count: data.bases?.length || 0,
            bases: data.bases?.map((base: any) => ({
              id: base.id,
              name: base.name,
              permissionLevel: base.permissionLevel,
            })),
          }, null, 2),
        },
      ],
    };
  }
);

// Register list_tables tool - Get all tables in a base with their schemas
server.registerTool(
  'list_tables',
  {
    description: 'Get all tables in an Airtable base with their field schemas. Use detail level to control response size.',
    inputSchema: z.object({
      baseId: z.string().describe('The Airtable base ID (e.g., appXXXXXXXXXXXXXX)'),
      detailLevel: z.enum(['minimal', 'standard', 'full']).optional().describe('Level of detail: minimal (names only), standard (names + types), full (complete field config). Default: standard'),
    }),
  },
  async ({ baseId, detailLevel = 'standard' }) => {
    const data = await airtableFetch(`/meta/bases/${baseId}/tables`);

    const tables = data.tables?.map((table: any) => {
      if (detailLevel === 'minimal') {
        return {
          id: table.id,
          name: table.name,
          fieldCount: table.fields?.length || 0,
        };
      }

      const fields = table.fields?.map((field: any) => {
        if (detailLevel === 'standard') {
          return {
            id: field.id,
            name: field.name,
            type: field.type,
            ...(field.options?.choices && { choices: field.options.choices.map((c: any) => c.name) }),
          };
        }
        // full detail
        return field;
      });

      return {
        id: table.id,
        name: table.name,
        description: table.description,
        primaryFieldId: table.primaryFieldId,
        fields,
        views: detailLevel === 'full' ? table.views : table.views?.map((v: any) => ({ id: v.id, name: v.name, type: v.type })),
      };
    });

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            baseId,
            tableCount: tables?.length || 0,
            tables,
          }, null, 2),
        },
      ],
    };
  }
);

// Register describe_table tool - Get detailed schema for a specific table
server.registerTool(
  'describe_table',
  {
    description: 'Get detailed schema information for a specific table including all fields, their types, options, and views.',
    inputSchema: z.object({
      baseId: z.string().describe('The Airtable base ID'),
      tableIdOrName: z.string().describe('The table ID or name'),
    }),
  },
  async ({ baseId, tableIdOrName }) => {
    const data = await airtableFetch(`/meta/bases/${baseId}/tables`);

    const table = data.tables?.find((t: any) =>
      t.id === tableIdOrName || t.name.toLowerCase() === tableIdOrName.toLowerCase()
    );

    if (!table) {
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ error: `Table "${tableIdOrName}" not found in base ${baseId}` }, null, 2),
          },
        ],
      };
    }

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            id: table.id,
            name: table.name,
            description: table.description,
            primaryFieldId: table.primaryFieldId,
            fields: table.fields,
            views: table.views,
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

// ============================================
// SCHEMA MANAGEMENT TOOLS
// ============================================

// Register create_table tool
server.registerTool(
  'create_table',
  {
    description: 'Create a new table in an Airtable base with specified fields',
    inputSchema: z.object({
      baseId: z.string().describe('The Airtable base ID'),
      name: z.string().describe('Name for the new table'),
      description: z.string().optional().describe('Description for the table'),
      fields: z.array(z.object({
        name: z.string().describe('Field name'),
        type: z.string().describe('Field type (e.g., singleLineText, number, singleSelect, multipleRecordLinks, etc.)'),
        description: z.string().optional().describe('Field description'),
        options: z.record(z.any()).optional().describe('Field-type-specific options (e.g., choices for select fields)'),
      })).describe('Array of field definitions. First field becomes the primary field.'),
    }),
  },
  async ({ baseId, name, description, fields }) => {
    const data = await airtableFetch(`/meta/bases/${baseId}/tables`, {
      method: 'POST',
      body: JSON.stringify({ name, description, fields }),
    });

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            success: true,
            table: {
              id: data.id,
              name: data.name,
              description: data.description,
              fields: data.fields,
            },
          }, null, 2),
        },
      ],
    };
  }
);

// Register update_table tool
server.registerTool(
  'update_table',
  {
    description: 'Update a table name or description',
    inputSchema: z.object({
      baseId: z.string().describe('The Airtable base ID'),
      tableId: z.string().describe('The table ID to update'),
      name: z.string().optional().describe('New name for the table'),
      description: z.string().optional().describe('New description for the table'),
    }),
  },
  async ({ baseId, tableId, name, description }) => {
    const updates: any = {};
    if (name) updates.name = name;
    if (description !== undefined) updates.description = description;

    const data = await airtableFetch(`/meta/bases/${baseId}/tables/${tableId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            success: true,
            table: {
              id: data.id,
              name: data.name,
              description: data.description,
            },
          }, null, 2),
        },
      ],
    };
  }
);

// Register create_field tool
server.registerTool(
  'create_field',
  {
    description: 'Add a new field to an existing table',
    inputSchema: z.object({
      baseId: z.string().describe('The Airtable base ID'),
      tableId: z.string().describe('The table ID'),
      name: z.string().describe('Field name'),
      type: z.string().describe('Field type (singleLineText, email, url, multilineText, number, percent, currency, singleSelect, multipleSelects, singleCollaborator, multipleCollaborators, multipleRecordLinks, date, dateTime, phoneNumber, multipleAttachments, checkbox, barcode, rating, richText, duration, lastModifiedTime, button, createdBy, createdTime, lastModifiedBy, autoNumber, externalSyncSource)'),
      description: z.string().optional().describe('Field description'),
      options: z.record(z.any()).optional().describe('Field-type-specific options'),
    }),
  },
  async ({ baseId, tableId, name, type, description, options }) => {
    const fieldDef: any = { name, type };
    if (description) fieldDef.description = description;
    if (options) fieldDef.options = options;

    const data = await airtableFetch(`/meta/bases/${baseId}/tables/${tableId}/fields`, {
      method: 'POST',
      body: JSON.stringify(fieldDef),
    });

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            success: true,
            field: data,
          }, null, 2),
        },
      ],
    };
  }
);

// Register update_field tool
server.registerTool(
  'update_field',
  {
    description: 'Update a field name or description (note: field type cannot be changed)',
    inputSchema: z.object({
      baseId: z.string().describe('The Airtable base ID'),
      tableId: z.string().describe('The table ID'),
      fieldId: z.string().describe('The field ID to update'),
      name: z.string().optional().describe('New name for the field'),
      description: z.string().optional().describe('New description for the field'),
    }),
  },
  async ({ baseId, tableId, fieldId, name, description }) => {
    const updates: any = {};
    if (name) updates.name = name;
    if (description !== undefined) updates.description = description;

    const data = await airtableFetch(`/meta/bases/${baseId}/tables/${tableId}/fields/${fieldId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            success: true,
            field: data,
          }, null, 2),
        },
      ],
    };
  }
);

// ============================================
// COMMENTS TOOLS
// ============================================

// Register list_comments tool
server.registerTool(
  'list_comments',
  {
    description: 'List comments on a specific record',
    inputSchema: z.object({
      baseId: z.string().describe('The Airtable base ID'),
      tableId: z.string().describe('The table ID'),
      recordId: z.string().describe('The record ID'),
      offset: z.string().optional().describe('Pagination offset for fetching more comments'),
    }),
  },
  async ({ baseId, tableId, recordId, offset }) => {
    let endpoint = `/${baseId}/${tableId}/${recordId}/comments`;
    if (offset) endpoint += `?offset=${offset}`;

    const data = await airtableFetch(endpoint);

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            comments: data.comments?.map((comment: any) => ({
              id: comment.id,
              author: comment.author,
              text: comment.text,
              createdTime: comment.createdTime,
              ...(comment.parentCommentId && { parentCommentId: comment.parentCommentId }),
            })),
            offset: data.offset,
          }, null, 2),
        },
      ],
    };
  }
);

// Register create_comment tool
server.registerTool(
  'create_comment',
  {
    description: 'Add a comment to a record. Supports @mentions using user IDs.',
    inputSchema: z.object({
      baseId: z.string().describe('The Airtable base ID'),
      tableId: z.string().describe('The table ID'),
      recordId: z.string().describe('The record ID'),
      text: z.string().describe('Comment text. Use @[usrXXX] for mentions.'),
      parentCommentId: z.string().optional().describe('ID of parent comment to reply to (for threaded comments)'),
    }),
  },
  async ({ baseId, tableId, recordId, text, parentCommentId }) => {
    const body: any = { text };
    if (parentCommentId) body.parentCommentId = parentCommentId;

    const data = await airtableFetch(`/${baseId}/${tableId}/${recordId}/comments`, {
      method: 'POST',
      body: JSON.stringify(body),
    });

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            success: true,
            comment: {
              id: data.id,
              author: data.author,
              text: data.text,
              createdTime: data.createdTime,
            },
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
