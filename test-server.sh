#!/bin/bash
# Simple script to test the MCP server

echo "Starting Airtable MCP Server..."
npm run dev &
SERVER_PID=$!

# Wait for server to start
sleep 5

# Test health endpoint
echo -e "\n\nTesting health endpoint..."
curl -s http://localhost:3000/health | jq '.' || echo "Health check failed"

# Keep server running
echo -e "\n\nServer is running on PID $SERVER_PID"
echo "Health check: http://localhost:3000/health"
echo "MCP endpoint: http://localhost:3000/mcp"
echo -e "\nPress Ctrl+C to stop the server"

# Wait for Ctrl+C
trap "kill $SERVER_PID 2>/dev/null" EXIT
wait $SERVER_PID
