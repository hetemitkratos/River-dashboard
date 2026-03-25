/**
 * WebSocket Broadcast Server
 * Pushes real-time readings and alerts to connected dashboard clients.
 */
const { WebSocketServer } = require("ws");

let wss = null;

/**
 * Initialize WebSocket server on existing HTTP server
 */
function initWebSocket(server) {
  wss = new WebSocketServer({ server, path: "/ws" });

  wss.on("connection", (ws, req) => {
    const ip = req.socket.remoteAddress;
    console.log(`[WS] Client connected from ${ip} (total: ${wss.clients.size})`);

    ws.isAlive = true;
    ws.on("pong", () => { ws.isAlive = true; });

    ws.on("close", () => {
      console.log(`[WS] Client disconnected (total: ${wss.clients.size})`);
    });

    ws.on("error", (err) => {
      console.error("[WS] Client error:", err.message);
    });
  });

  // Heartbeat ping every 30s
  const interval = setInterval(() => {
    wss.clients.forEach((ws) => {
      if (!ws.isAlive) return ws.terminate();
      ws.isAlive = false;
      ws.ping();
    });
  }, 30000);

  wss.on("close", () => clearInterval(interval));

  console.log("[WS] WebSocket server initialized on /ws");
}

/**
 * Broadcast a message to all connected clients
 * @param {string} event - Event type (e.g., "reading", "alert")
 * @param {object} data - Payload
 */
function broadcast(event, data) {
  if (!wss) return;
  const message = JSON.stringify({ event, data, timestamp: new Date().toISOString() });
  wss.clients.forEach((client) => {
    if (client.readyState === 1) { // OPEN
      client.send(message);
    }
  });
}

module.exports = { initWebSocket, broadcast };
