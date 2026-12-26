import fs from "node:fs";
import http from "node:http";
import express from "express";
import { WebSocketServer } from "ws";
import { EVENTS } from "../state/events.js";

// Only reachable from this computer.
const HOST = "127.0.0.1";

// Other browsers, such as the preview from Settings, aren't streaming.
const STREAMING_APPS = /\bOBS\b|Streamlabs|XSplit/i;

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
  return !origin || isOwnPage(req) || ALLOWED_ORIGINS.has(origin);
}

/** The streamer overlay, which this server serves itself. */
function isOwnPage({ headers }) {
  return headers.origin === `http://${headers.host}`;
}

// Read up front, so a request never depends on where the packaged app keeps its files.
const overlayFile = (name) =>
  fs.readFileSync(new URL(`./overlay/${name}`, import.meta.url), "utf8");

const OVERLAY_FILES = {
  "/overlay": { type: "html", body: overlayFile("overlay.html") },
  "/overlay/overlay.css": { type: "css", body: overlayFile("overlay.css") },
  "/overlay/overlay.js": { type: "js", body: overlayFile("overlay.js") }
};

const OVERLAY_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src https: http: data:",
  "connect-src 'self' ws://127.0.0.1:* ws://localhost:*",
  "frame-ancestors 'none'"
].join("; ");

export function createApiServer({ eventBus, nowPlayingStore, historyStore }) {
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
  // STREAMER OVERLAY (browser source for OBS and similar)
  //
  for (const [path, { type, body }] of Object.entries(OVERLAY_FILES)) {
    app.get(path, (_req, res) => {
      res.setHeader("Content-Security-Policy", OVERLAY_CSP);
      // Otherwise OBS can keep showing the page from before an app update.
      res.setHeader("Cache-Control", "no-store");
      res.type(type).send(body);
    });
  }

  //
  // HTTP SERVER WRAPPER
  //
  const server = http.createServer(app);

  //
  // ALL WEBSOCKET ENDPOINT DEFINITIONS
  //
  const nowPlayingMessage = (payload) => ({ type: "now-playing", payload });
  let updatedAt = Date.now();
  // The song history goes to the overlay only, not to websites.
  const overlayMessage = (payload) => ({
    nowPlaying: { ...payload, ageMs: Date.now() - updatedAt },
    recent: historyStore.get()
  });

  const socketDefs = [
    { path: "/ws", message: nowPlayingMessage, server: new WebSocketServer({ noServer: true }) },
    { path: "/api/now-playing/ws", message: nowPlayingMessage, server: new WebSocketServer({ noServer: true }) },
    { path: "/overlay/ws", message: overlayMessage, ownPageOnly: true, server: new WebSocketServer({ noServer: true }) }
  ];

  //
  // ATTACH WS LOGIC (connection + initial send)
  //
  socketDefs.forEach(({ path: wsPath, message, server: wss }) => {
    wss.on("error", (err) => {
      console.warn(`[ws] server error on ${wsPath}`, err?.message || err);
    });

    wss.on("connection", (client, req) => {
      console.log(`[ws] client connected on ${wsPath}`);
      if (wsPath === "/overlay/ws" && STREAMING_APPS.test(req.headers["user-agent"] ?? "")) {
        eventBus.emit(EVENTS.OVERLAY_USED);
      }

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
        client.send(JSON.stringify(message(nowPlayingStore.get())));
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

    if (match.ownPageOnly && !isOwnPage(req)) {
      console.warn("[ws] rejected origin:", req.headers.origin);
      socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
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
    updatedAt = Date.now();

    socketDefs.forEach(({ message, server: wss }) => {
      if (wss.clients.size === 0) return;
      const data = JSON.stringify(message(payload));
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
