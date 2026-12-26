import { useEffect, useState } from "react";
import { Mic, MicOff, Settings2, Wallpaper } from "lucide-react";
import type { NowPlaying, Settings, SpotifyStatus } from "./types/electron";
import { useOS } from "./hooks/useOS";
import ImmersiveScreenSaver from "./components/immersive-screen-saver";
import MusicScreen, { MusicBackdrop } from "./components/music-screen";
import TopBar, { TopBarButton } from "./components/top-bar";
import SettingsPanel from "./components/settings-panel";

export default function App() {
  const api = window.electronAPI;
  const [nowPlaying, setNowPlaying] = useState<NowPlaying | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [spotifyStatus, setSpotifyStatus] = useState<SpotifyStatus>({ connected: false, problem: null });
  const [showSettings, setShowSettings] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<string | null>(null);
  const [updatePhase, setUpdatePhase] = useState("idle");
  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [showNewTab, setShowNewTab] = useState<boolean>(true);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [trafficLightPosition, setTrafficLightPosition] = useState<{ x: number; y: number } | null>({ x: 28, y: 28 });
  const os = useOS();

  useEffect(() => {
    if (!api) return;
    api.getSettings().then(setSettings);
    api.getNowPlaying().then(setNowPlaying);
    api.appVersion?.().then((v) => setAppVersion(v || null));

    const offUpdate = api.onUpdateStatus?.((data: any) => {
      if (!data) return;
      const state = data.status;
      setUpdatePhase(state);
      if (state === "downloading" && data.progress?.percent != null) {
        setUpdateStatus(`Downloading… ${Math.round(data.progress.percent)}%`);
      } else if (state === "downloaded") {
        const v = data.info?.version;
        setUpdateStatus(v ? `v${v} ready` : "Ready to install");
      } else if (state === "available") {
        const v = data.info?.version;
        setUpdateStatus(v ? `v${v} available` : "Update available");
      } else if (state === "checking") {
        setUpdateStatus(null);
      } else if (state === "none") {
        setUpdateStatus("Up to date");
      } else if (state === "error") {
        setUpdateStatus("Update failed");
      }
    });

    const offNowPlaying = api.onNowPlaying?.((data) => setNowPlaying(data));
    const offSettings = api.onSettingsUpdated?.((data) => setSettings(data));
    return () => { offNowPlaying?.(); offSettings?.(); offUpdate?.(); };
  }, [api]);

  // Check on start and again each time Settings opens, since access can change.
  useEffect(() => {
    if (!api) return;
    let current = true;
    api.spotifyStatus?.().then((s) => { if (current) setSpotifyStatus(s); });
    return () => { current = false; };
  }, [api, showSettings]);

  useEffect(() => {
    if (!api) return;
    const handleFullscreen = (state: any) => {
      const next = typeof state === "boolean" ? state : !!state?.fullscreen;
      setIsFullscreen(next);
    };
    api.windowIsFullscreen?.().then(handleFullscreen);
    const off = api.onWindowFullscreen?.((data) => handleFullscreen(data));
    return () => { off?.(); };
  }, [api, os]);

  useEffect(() => {
    if (os !== "macOS" || !api) return;
    api.windowTrafficLights?.().then((state) => {
      if (state?.position) setTrafficLightPosition(state.position);
    });
    const off = api.onWindowTrafficLights?.((state) => {
      if (state?.position) setTrafficLightPosition(state.position);
    });
    return () => { off?.(); };
  }, [api, os, isFullscreen]);

  useEffect(() => {
    if (os !== "macOS" || !api || isFullscreen) return;
    if (showNewTab) {
      api.windowSetTrafficLights?.({ visible: false });
    } else {
      const pos = trafficLightPosition || { x: 16, y: 20 };
      api.windowSetTrafficLights?.({ visible: true, position: pos });
    }
  }, [api, os, showNewTab, trafficLightPosition, isFullscreen]);

  const showLyrics = settings?.showLyrics ?? true;

  const toggleSetting = async (key: keyof Settings) => {
    if (!settings) return;
    const updated = await api?.updateSettings?.({ [key]: !settings[key] });
    if (updated) setSettings(updated);
  };

  const updateSetting = async <K extends keyof Settings>(key: K, value: Settings[K]) => {
    if (!settings) return;
    const updated = await api?.updateSettings?.({ [key]: value });
    if (updated) setSettings(updated);
  };

  const setPreferredPlayer = async (player: "spotify" | "cider") => {
    if (!settings) return;
    const updated = await api?.updateSettings?.({
      preferSpotify: player === "spotify",
      preferCider: player === "cider",
    });
    if (updated) setSettings(updated);
  };

  const handleSpotifyConnect = async () => {
    await api?.startSpotifyLogin?.();
    const np = await api?.getNowPlaying?.();
    if (np) setNowPlaying(np);
    const st = await api?.spotifyStatus?.();
    if (st) setSpotifyStatus(st);
  };

  const handleSpotifyDisconnect = async () => {
    await api?.spotifyLogout?.();
    setSpotifyStatus({ connected: false, problem: null });
    setNowPlaying((prev) => (prev?.source === "spotify" ? null : prev));
  };

  const settingsPanel = showSettings && settings && (
    <SettingsPanel
      onClose={() => setShowSettings(false)}
      settings={settings}
      appVersion={appVersion}
      spotifyStatus={spotifyStatus}
      updatePhase={updatePhase}
      updateStatus={updateStatus}
      onToggleSetting={toggleSetting}
      onUpdateSetting={updateSetting}
      onPreferredPlayerChange={setPreferredPlayer}
      onSpotifyConnect={handleSpotifyConnect}
      onSpotifyDisconnect={handleSpotifyDisconnect}
      onCheckForUpdates={() => {
        setUpdatePhase("checking");
        setUpdateStatus(null);
        api?.checkForUpdates?.().catch(() => {
          setUpdatePhase("error");
          setUpdateStatus("Check failed");
        });
      }}
      onDownloadUpdate={() => {
        setUpdatePhase("downloading");
        setUpdateStatus("Starting…");
        api?.downloadUpdate?.().catch(() => {
          setUpdatePhase("error");
          setUpdateStatus("Download failed");
        });
      }}
      onInstallUpdate={() => api?.installUpdate?.()}
    />
  );

  return showNewTab ? (
    <>
      <ImmersiveScreenSaver
        setShowNewTab={setShowNewTab}
        nowPlaying={nowPlaying}
        showLyrics={showLyrics}
        matchWallpaper={settings?.matchWallpaper ?? false}
        onToggleLyrics={() => toggleSetting("showLyrics")}
        pinnedImage={settings?.pinnedImage ?? null}
        onPinImage={(image) => updateSetting("pinnedImage", image)}
        onOpenSettings={() => setShowSettings(true)}
      />
      {settingsPanel}
    </>
  ) : (
    <main className="relative h-screen overflow-hidden bg-slate-950 text-slate-50 flex flex-col">
      <MusicBackdrop artworkUrl={nowPlaying?.artworkUrl} />

      <TopBar
        left={
          <span
            className="text-xs text-white/60 font-medium"
            style={{ marginLeft: os === "macOS" && !isFullscreen ? 80 : undefined }}
          >
            New Tab Companion
          </span>
        }
      >
        <TopBarButton label={showLyrics ? "Hide lyrics" : "Show lyrics"} onClick={() => toggleSetting("showLyrics")}>
          {showLyrics ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
        </TopBarButton>
        <TopBarButton label="Settings" onClick={() => setShowSettings(true)}>
          <Settings2 className="h-4 w-4" />
        </TopBarButton>
        <TopBarButton label="Open New Tab" onClick={() => setShowNewTab(true)}>
          <Wallpaper className="h-4 w-4" />
        </TopBarButton>
      </TopBar>

      <MusicScreen nowPlaying={nowPlaying} showLyrics={showLyrics} />

      {settingsPanel}
    </main>
  );
}
