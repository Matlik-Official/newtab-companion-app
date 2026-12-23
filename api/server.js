import http from "node:http";
import express from "express";
import { WebSocketServer } from "ws";
import { EVENTS } from "../state/events.js";

// Only reachable from this computer.
const HOST = "127.0.0.1";

// Websites that may read what's playing.
const ALLOWED_ORIGINS = new Set([
  "https://newtab.matlikofficial.com",
  // The New Tab site in local development
  "http://localhost:3000",
  "http://127.0.0.1:3000"
]);

/**
 * Browsers always send Origin on cross-site requests and WebSockets, so an
 * unknown one is a website we don't trust. Checking Host stops a site from
 * pointing its own domain at 127.0.0.1 to look like the same origin.
 */
function isAllowed(req) {
  const { origin, host = "" } = req.headers;
  const hostname = host.replace(/:\d+$/, "");
  if (hostname !== "127.0.0.1" && hostname !== "localhost") return false;
  return !origin || ALLOWED_ORIGINS.has(origin);
}

export function createApiServer({ eventBus, nowPlayingStore }) {
  const app = express();

  //
  // ACCESS CHECK + CORS
  //
  app.use((req, res, next) => {
    res.setHeader("Vary", "Origin");
    if (!isAllowed(req)) return res.sendStatus(403);
    if (req.headers.origin) {
      res.setHeader("Access-Control-Allow-Origin", req.headers.origin);
      res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    }
    if (req.method === "OPTIONS") return res.sendStatus(204);
    next();
  });

  //
  // STANDARD HTTP API ROUTES
  // Settings are deliberately not exposed: they include the Cider token.
  //
  app.get("/api/now-playing", (_req, res) => {
    res.json(nowPlayingStore.get());
  });

  //
  // HTTP SERVER WRAPPER
  //
  const server = http.createServer(app);

  //
  // ALL WEBSOCKET ENDPOINT DEFINITIONS
  //
  const socketDefs = [
    { path: "/ws", server: new WebSocketServer({ noServer: true }) },
    { path: "/api/now-playing/ws", server: new WebSocketServer({ noServer: true }) }
  ];

  //
  // ATTACH WS LOGIC (connection + initial send)
  //
  socketDefs.forEach(({ path: wsPath, server: wss }) => {
    wss.on("error", (err) => {
      console.warn(`[ws] server error on ${wsPath}`, err?.message || err);
    });

    wss.on("connection", (client) => {
      console.log(`[ws] client connected on ${wsPath}`);

      //
      // HEARTBEAT: keep the socket alive
      //
      client.isAlive = true;

      client.on("pong", () => {
        client.isAlive = true;
      });

      client.on("error", (err) => {
        console.warn("[ws] client error", err?.message || err);
      });

      //
      // SEND INITIAL PAYLOAD IMMEDIATELY
      //
      try {
        const payload = nowPlayingStore.get();
        client.send(JSON.stringify({ type: "now-playing", payload }));
      } catch (err) {
        console.warn("[ws] initial send failed", err);
      }
    });
  });

  //
  // FIXED & ROBUST UPGRADE HANDLER
  //
  server.on("upgrade", (req, socket, head) => {
    if (!isAllowed(req)) {
      console.warn("[ws] rejected origin:", req.headers.origin);
      socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      return;
    }

    const { pathname } = new URL(req.url, "http://localhost");
    console.log("[ws] upgrade request:", pathname);

    const match = socketDefs.find(({ path }) => path === pathname);

    if (!match) {
      console.warn("[ws] no WS handler for path:", pathname);
      socket.destroy();
      return;
    }

    match.server.handleUpgrade(req, socket, head, (ws) => {
      match.server.emit("connection", ws, req);
    });
  });

  //
  // BROADCAST NOW-PLAYING UPDATES
  //
  function broadcast(payload) {
    const data = JSON.stringify({ type: "now-playing", payload });

    socketDefs.forEach(({ server: wss }) => {
      wss.clients.forEach((client) => {
        if (client.readyState === client.OPEN) {
          client.send(data);
        }
      });
    });
  }

  eventBus.on(EVENTS.NOW_PLAYING, broadcast);

  //
  // HEARTBEAT TIMER
  //
  setInterval(() => {
    socketDefs.forEach(({ server: wss }) => {
      wss.clients.forEach((client) => {
        if (!client.isAlive) {
          console.log("[ws] terminating dead client");
          return client.terminate();
        }
        client.isAlive = false;
        client.ping();
      });
    });
  }, 30000);

  //
  // EXPORTED SERVER CONTROL
  //
  return {
    async start(port) {
      await new Promise((resolve) => server.listen(port, HOST, resolve));
      console.log(`[api] server started on port ${port}`);
      return port;
    },

    async stop() {
      console.log("[api] shutting down…");

      for (const { server: wss } of socketDefs) {
        await new Promise((resolve) => wss.close(resolve));
      }

      await new Promise((resolve) => server.close(resolve));

      console.log("[api] server stopped");
    }
  };
}
