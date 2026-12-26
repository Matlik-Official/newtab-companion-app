import { ENV } from "../env.js";
import { app, BrowserWindow, ipcMain, Tray, Menu, shell, nativeImage } from "electron";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createApiServer } from "../../api/server.js";
import { createCiderService } from "../../services/cider.js";
import { createSpotifyService } from "../../services/spotify.js";
import { startSpotifyAuth } from "../../services/spotifyAuth.js";
import { clearTokens, hasTokens } from "../../services/spotifyTokens.js";
import { createActivityStore } from "../../state/activityStore.js";
import { createPlaybackEngine } from "../../state/engine.js";
import { eventBus, EVENTS } from "../../state/events.js";
import { createHistoryStore } from "../../state/historyStore.js";
import { createListeningStore } from "../../state/listeningStore.js";
import { createNowPlayingStore } from "../../state/nowPlayingStore.js";
import { createSettingsStore } from "../../state/settingsStore.js";
import updater from "electron-updater";
import AutoLaunch from "auto-launch";
import keytar from "keytar";

// ── REMOVED: credentials leak ──────────────────────────────────────────────
// console.log(await keytar.getPassword(...)) was printing raw Spotify tokens
// to stdout on every launch, including in production builds.
// Debug credential inspection should always be gated behind isDev:
//   if (isDev) console.log(await keytar.getPassword(...))

const { autoUpdater } = updater;

// Ensure process.env is populated for all downstream modules in production.
process.env.SPOTIFY_CLIENT_ID = ENV.SPOTIFY_CLIENT_ID;
process.env.SPOTIFY_REDIRECT_URL = ENV.SPOTIFY_REDIRECT_URL;
process.env.SPOTIFY_REDIRECT_PORT = String(ENV.SPOTIFY_REDIRECT_PORT);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isDev = !!process.env.VITE_DEV_SERVER_URL;
const isMac = process.platform === "darwin";

const CLIENT_ID = process.env.SPOTIFY_CLIENT_ID;
const REDIRECT_URL = process.env.SPOTIFY_REDIRECT_URL;
const REDIRECT_PORT = parseInt(process.env.SPOTIFY_REDIRECT_PORT, 10) || 4370;

let mainWindow;
let fullscreenState = false;
let trafficLightsState = {
  visible: true,
  position: { x: 22, y: 28 },
};
const nowPlayingStore = createNowPlayingStore(eventBus);
// Created before the API server, so the history is up to date when it broadcasts.
const historyStore = createHistoryStore(eventBus);
const spotify = createSpotifyService();
const cider = createCiderService({ getToken: async () => (await settingsStore?.get())?.ciderToken ?? "" });
const services = [spotify, cider];
let settingsStore;
let listeningStore;
let activityStore;
// Badges unlocked before the window could show them.
let waitingBadges = [];
let isWindowReady = false;
let apiServer;
let currentPort;
let tray = null;
let autoLauncher = null;
let updateInterval = null;

// ── Updater state ──────────────────────────────────────────────────────────
// Tracks whether a full download has completed and is ready to install.
// update:install checks this before calling quitAndInstall() so we never
// quit the app with nothing to actually install.
let updateReady = false;
let lastUpdateCheck = 0;

function getAutoLauncher() {
  if (autoLauncher) return autoLauncher;
  autoLauncher = new AutoLaunch({
    name: "Newtab Companion",
    path: process.execPath,
    isHidden: true
  });
  return autoLauncher;
}

async function syncAutoLaunch(enabled) {
  // Only apply in packaged app to avoid dev-path noise.
  if (!app.isPackaged) return;
  try {
    const launcher = getAutoLauncher();
    const isEnabled = await launcher.isEnabled();
    if (enabled && !isEnabled) {
      await launcher.enable();
      console.log("[auto-launch] enabled");
    } else if (!enabled && isEnabled) {
      await launcher.disable();
      console.log("[auto-launch] disabled");
    }
  } catch (err) {
    console.warn("[auto-launch] failed to sync", err);
  }
}

function broadcast(channel, payload) {
  BrowserWindow.getAllWindows().forEach((win) => {
    try {
      win.webContents.send(channel, payload);
    } catch (err) {
      console.warn(`[broadcast:${channel}] failed`, err);
    }
  });
}

function getActiveWindow() {
  return (
    BrowserWindow.getFocusedWindow() ||
    mainWindow ||
    BrowserWindow.getAllWindows()[0] ||
    null
  );
}

function readTrafficLightsState() {
  if (!isMac) return { visible: false, position: null };
  const win = getActiveWindow();
  const actual =
    win?.getWindowButtonPosition?.() || win?.getTrafficLightPosition?.();
  if (actual) {
    trafficLightsState.position = actual;
  }
  return {
    visible: trafficLightsState.visible,
    position: trafficLightsState.position,
  };
}

function emitTrafficLightsState() {
  broadcast("window-traffic-lights", readTrafficLightsState());
}

function applyTrafficLightsState(next = {}) {
  if (!isMac) {
    return { ok: false, message: "Traffic lights are only available on macOS." };
  }
  const win = getActiveWindow();
  if (!win) return { ok: false, message: "Window not ready." };

  if (typeof next.visible === "boolean") {
    trafficLightsState.visible = next.visible;
    if (typeof win.setWindowButtonVisibility === "function") {
      win.setWindowButtonVisibility(next.visible);
    }
  }
  if (next.position) {
    trafficLightsState.position = next.position;
    if (typeof win.setWindowButtonPosition === "function") {
      win.setWindowButtonPosition(next.position);
    } else if (typeof win.setTrafficLightPosition === "function") {
      win.setTrafficLightPosition(next.position);
    }
  }
  const actual =
    win.getWindowButtonPosition?.() || win.getTrafficLightPosition?.();
  if (actual) {
    trafficLightsState.position = actual;
  }
  emitTrafficLightsState();
  return { ok: true, ...readTrafficLightsState() };
}

function toggleTrafficLightsVisibility() {
  return applyTrafficLightsState({ visible: !trafficLightsState.visible });
}

function emitFullscreenState(win = getActiveWindow()) {
  const fullscreen = !!win?.isFullScreen?.();
  fullscreenState = fullscreen;
  broadcast("window-fullscreen", { fullscreen });
  return fullscreen;
}

function setupAutoUpdater() {
  if (!app.isPackaged) return;

  // ── CHANGED: autoDownload off ────────────────────────────────────────────
  // Previously true, which silently downloaded and installed updates on quit
  // with no user awareness. Now the renderer receives "available" status and
  // the user must explicitly trigger the download via the update:download IPC.
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on("checking-for-update", () => {
    broadcast("update-status", { status: "checking" });
  });

  autoUpdater.on("update-available", (info) => {
    broadcast("update-status", { status: "available", info });
  });

  autoUpdater.on("update-not-available", (info) => {
    broadcast("update-status", { status: "none", info });
  });

  autoUpdater.on("error", (err) => {
    console.warn("[auto-updater] error", err?.message);
    broadcast("update-status", { status: "error", message: err?.message });
  });

  autoUpdater.on("download-progress", (progressObj) => {
    broadcast("update-status", { status: "downloading", progress: progressObj });
  });

  // ── CHANGED: set updateReady flag ────────────────────────────────────────
  // Previously this just broadcast. Now we also flip updateReady so that
  // update:install can safely call quitAndInstall() knowing a build is ready.
  autoUpdater.on("update-downloaded", (info) => {
    updateReady = true;
    broadcast("update-status", { status: "downloaded", info });
    refreshTrayMenu();
  });

  // Kick off the initial check.
  lastUpdateCheck = Date.now();
  autoUpdater.checkForUpdatesAndNotify().catch((err) =>
    console.warn("[auto-updater] initial check failed", err)
  );

  // ── CHANGED: sleep-aware periodic check ─────────────────────────────────
  // Previously used a single 4-hour setInterval, which drifts badly when the
  // machine sleeps (the timer pauses but elapsed wall-clock time keeps going).
  // Now we poll every 15 minutes and check whether 4 real hours have passed
  // since the last successful check. This ensures the check fires promptly
  // after the machine wakes from a long sleep.
  const FOUR_HOURS = 4 * 60 * 60 * 1000;
  const POLL_INTERVAL = 15 * 60 * 1000;

  updateInterval = setInterval(() => {
    const now = Date.now();
    if (now - lastUpdateCheck < FOUR_HOURS) return;
    lastUpdateCheck = now;
    autoUpdater.checkForUpdates().catch((err) =>
      console.warn("[auto-updater] periodic check failed", err)
    );
  }, POLL_INTERVAL);
}

async function refreshTrayMenu() {
  if (!tray || !settingsStore) return;
  const settings = await settingsStore.get();
  const np = nowPlayingStore.get();
  const nowPlayingLabel = np?.title
    ? `${np.title} — ${np.artist || ""}`.trim()
    : "Nothing playing";
  // Like the playback engine, preferSpotify alone decides the preferred player.
  const playerStatus = (id, preferred) =>
    np?.source === id ? "Active" : preferred ? "Preferred" : "Fallback";
  const spotifyStatus = spotify.getProblem()
    ? "No access"
    : playerStatus("spotify", !!settings?.preferSpotify);
  const ciderStatus = playerStatus("cider", !settings?.preferSpotify);

  const contextMenu = Menu.buildFromTemplate([
    { label: `Now: ${nowPlayingLabel}`, enabled: false },
    { label: `Spotify: ${spotifyStatus}`, enabled: false },
    { label: `Cider: ${ciderStatus}`, enabled: false },
    { type: "separator" },
    {
      label: "Show",
      click: () => {
        if (mainWindow) {
          mainWindow.show();
        }
      },
    },
    {
      label: "Hide",
      click: () => {
        if (mainWindow) {
          mainWindow.hide();
        }
      },
    },
    { type: "separator" },
    // ── ADDED: update options in tray ──────────────────────────────────────
    // The app runs hidden in the tray most of the time. Without this, a user
    // who never opens the window has no way to trigger or apply an update.
    ...(updateReady
      ? [
          {
            label: "⬆︎ Restart to update",
            click: () => {
              autoUpdater.quitAndInstall();
            },
          },
        ]
      : [
          {
            label: "Check for updates",
            enabled: app.isPackaged,
            click: () => {
              lastUpdateCheck = 0; // force the next poll to fire immediately
              autoUpdater.checkForUpdates().catch((err) =>
                console.warn("[auto-updater] manual check failed", err)
              );
            },
          },
        ]),
    { type: "separator" },
    {
      label: "Quit",
      click: () => {
        app.isQuiting = true;
        app.quit();
      },
    },
  ]);
  tray.setToolTip(`Now Playing Companion — ${nowPlayingLabel}`);
  tray.setContextMenu(contextMenu);
}

async function refreshNowPlayingOnce() {
  try {
    const spotifyService = services.find((s) => s.id === "spotify");
    if (!spotifyService) return null;
    const np = await spotifyService.getNowPlaying();
    if (np) {
      nowPlayingStore.set({ ...np, source: spotifyService.id });
    }
    return np;
  } catch (err) {
    console.warn("[main] refresh now playing failed", err);
    return null;
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 1280,
    minHeight: 720,
    backgroundColor: "#0b1021",
    icon: path.join(__dirname, "..", "assets", "logo.png"),
    frame: false,
    titleBarStyle: "hidden",
    webPreferences: {
      preload: path.join(__dirname, "..", "preload", "index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      devTools: true,
    },
  });

  if (isMac) {
    const initialPosition =
      mainWindow.getWindowButtonPosition?.() || mainWindow.getTrafficLightPosition?.();
    if (initialPosition) {
      trafficLightsState.position = initialPosition;
    }
    applyTrafficLightsState(trafficLightsState);
  }
  emitTrafficLightsState();
  emitFullscreenState(mainWindow);

  mainWindow.on("minimize", (event) => {
    event.preventDefault();
    mainWindow.hide();
  });

  activityStore.windowOpened();
  mainWindow.on("show", () => activityStore.windowOpened());
  mainWindow.on("focus", () => activityStore.windowOpened());

  mainWindow.on("close", (event) => {
    if (!app.isQuiting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  if (isDev) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    const indexPath = path.join(__dirname, "..", "..", "renderer", "index.html");
    mainWindow.loadFile(indexPath);
  }

  mainWindow.on("enter-full-screen", () => {
    emitFullscreenState(mainWindow);
    activityStore.wentFullscreen();
  });
  mainWindow.on("leave-full-screen", () => emitFullscreenState(mainWindow));
}

/** Everything the badge screen shows, in the order of its sections. */
function getAchievements() {
  const { songCount, ...music } = listeningStore.get();
  return {
    songCount,
    groups: [
      { id: "music", ...music },
      { id: "app", ...activityStore.get() },
    ],
  };
}

async function bootstrap() {
  const storageDir = path.join(app.getPath("userData"), "settings");
  settingsStore = createSettingsStore({ storageDir, eventBus });
  await settingsStore.load();
  listeningStore = createListeningStore({
    storageDir,
    eventBus,
    getSettings: () => settingsStore.get(),
  });
  await listeningStore.load();
  activityStore = createActivityStore({
    storageDir,
    eventBus,
    getSettings: () => settingsStore.get(),
    appVersion: app.getVersion(),
    isWindowVisible: () => !!mainWindow?.isVisible(),
  });

  apiServer = createApiServer({ eventBus, nowPlayingStore, historyStore });

  const engine = createPlaybackEngine({
    services,
    nowPlayingStore,
    getSettings: () => settingsStore.get(),
  });
  engine.start();

  const startApi = async (port) => {
    if (currentPort === port) return;
    if (currentPort) {
      await apiServer.stop();
    }
    await apiServer.start(port);
    currentPort = port;
    console.log(`[api] listening on ${port}`);
  };

  const settings = await settingsStore.get();
  await syncAutoLaunch(settings.autostart);
  await startApi(settings.apiPort);

  const trayIcon = path.join(__dirname, "..", "assets", "logo.png");
  const newTrayIcon = nativeImage.createFromPath(trayIcon).resize({ width: 16, quality: "best" });
  tray = new Tray(newTrayIcon);
  await refreshTrayMenu();
  tray.on("click", () => {
    mainWindow.show();
  });

  setupAutoUpdater();

  eventBus.on(EVENTS.NOW_PLAYING, (payload) => {
    BrowserWindow.getAllWindows().forEach((win) =>
      win.webContents.send("now-playing", payload)
    );
    refreshTrayMenu();
  });

  eventBus.on(EVENTS.ACHIEVEMENTS, ({ unlocked }) => {
    if (!isWindowReady) {
      waitingBadges.push(...unlocked);
      return;
    }
    const payload = { ...getAchievements(), unlocked };
    BrowserWindow.getAllWindows().forEach((win) =>
      win.webContents.send("achievements", payload)
    );
  });
  // After the listener above, because an update can unlock a badge.
  await activityStore.load();

  eventBus.on(EVENTS.SETTINGS_UPDATED, async (next) => {
    BrowserWindow.getAllWindows().forEach((win) =>
      win.webContents.send("settings-updated", next)
    );
    if (next.apiPort && next.apiPort !== currentPort) {
      await startApi(next.apiPort);
    }
    await syncAutoLaunch(next.autostart);
    refreshTrayMenu();
  });

  ipcMain.handle("ping", () => "Pong from Electron main process.");
  ipcMain.handle("settings:get", () => settingsStore.get());
  ipcMain.handle("settings:update", (_evt, data) => settingsStore.update(data));
  ipcMain.handle("now-playing:get", () => nowPlayingStore.get());
  ipcMain.handle("achievements:get", () => {
    isWindowReady = true;
    return { ...getAchievements(), unlocked: waitingBadges.splice(0) };
  });
  ipcMain.handle("activity:clear", async () => {
    await listeningStore.clear();
    activityStore.clear();
    // Asked for from the open window, so today still counts.
    activityStore.windowOpened();
    return getAchievements();
  });
  ipcMain.on("activity:report", (_evt, type, data) => activityStore.report(type, data));
  ipcMain.handle("spotify:login", async () => {
    const tokens = await startSpotifyAuth();
    await refreshNowPlayingOnce();
    return tokens;
  });
  ipcMain.handle("spotify:status", async () => {
    const connected = await hasTokens();
    // Ask Spotify now: it isn't polled while Cider is playing.
    if (connected) await spotify.getNowPlaying();
    return { connected, problem: connected ? spotify.getProblem() : null };
  });
  ipcMain.handle("spotify:logout", async () => {
    await clearTokens();
    nowPlayingStore.reset();
    refreshTrayMenu();
    return { ok: true };
  });
  ipcMain.handle("app:version", () => app.getVersion());

  ipcMain.handle("update:check", async () => {
    if (!app.isPackaged) {
      return { ok: false, message: "Updates only run in packaged builds." };
    }
    try {
      lastUpdateCheck = Date.now();
      const res = await autoUpdater.checkForUpdates();
      return { ok: true, info: res?.updateInfo };
    } catch (err) {
      return { ok: false, message: err?.message || "Update check failed" };
    }
  });

  // ── ADDED: update:download ───────────────────────────────────────────────
  // Since autoDownload is now false, the renderer needs a way to explicitly
  // kick off the download after the user confirms they want to update.
  // The renderer should call this when the user clicks "Download update".
  ipcMain.handle("update:download", async () => {
    if (!app.isPackaged) {
      return { ok: false, message: "Updates only run in packaged builds." };
    }
    try {
      await autoUpdater.downloadUpdate();
      return { ok: true };
    } catch (err) {
      return { ok: false, message: err?.message || "Download failed" };
    }
  });

  // ── CHANGED: update:install now guards with updateReady ──────────────────
  // Previously called quitAndInstall() unconditionally. If the renderer called
  // this before a download completed (or with no update downloaded at all),
  // the app would quit without installing anything. Now we gate on updateReady,
  // which is only flipped true inside the "update-downloaded" event handler.
  ipcMain.handle("update:install", () => {
    if (!app.isPackaged) {
      return { ok: false, message: "Updates only run in packaged builds." };
    }
    if (!updateReady) {
      return { ok: false, message: "No update has been downloaded yet." };
    }
    try {
      autoUpdater.quitAndInstall();
      return { ok: true };
    } catch (err) {
      return { ok: false, message: err?.message || "Install failed" };
    }
  });

  ipcMain.handle("open:external", (_evt, url) => {
    if (!url || typeof url !== "string") {
      return { ok: false, message: "Invalid URL" };
    }
    shell.openExternal(url);
    return { ok: true };
  });
  ipcMain.handle("window:minimize", () => {
    const win = BrowserWindow.getFocusedWindow();
    if (win) win.minimize();
  });
  ipcMain.handle("window:maximize", () => {
    const win = BrowserWindow.getFocusedWindow();
    if (win) {
      if (win.isMaximized()) {
        win.unmaximize();
      } else {
        win.maximize();
      }
    }
  });
  ipcMain.handle("window:close", () => {
    const win = BrowserWindow.getFocusedWindow();
    if (win) win.close();
  });
  ipcMain.handle("window:traffic-lights", () => readTrafficLightsState());
  ipcMain.handle("window:set-traffic-lights", (_evt, payload) =>
    applyTrafficLightsState(payload || {})
  );
  ipcMain.handle("window:toggle-traffic-lights", () => toggleTrafficLightsVisibility());
  ipcMain.handle("window:fullscreen", () => ({
    fullscreen: emitFullscreenState(getActiveWindow()),
  }));
}

// ── Single-instance lock ───────────────────────────────────────────────────
// Prevents a second process from launching (and crashing on EADDRINUSE)
// when the user clicks the shortcut while the app is already running hidden.
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  // Another instance is already running — exit immediately.
  app.quit();
} else {
  // Fired when a second instance tries to launch (e.g. clicking the shortcut).
  // Instead of starting fresh, just restore and focus the existing window.
  app.on("second-instance", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    await bootstrap();
    createWindow();

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
      app.quit();
    }
  });

  app.on("before-quit", () => {
    if (updateInterval) {
      clearInterval(updateInterval);
      updateInterval = null;
    }
  });
}