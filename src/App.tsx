import { useCallback, useEffect, useState } from "react";
import { Mic, MicOff, Newspaper, Settings2, Trophy, Wallpaper } from "lucide-react";
import type { Achievements, AchievementsUpdate, Badge, BadgeGroup, NowPlaying, Settings, SpotifyStatus } from "./types/electron";
import { useOS } from "./hooks/useOS";
import ImmersiveScreenSaver from "./components/immersive-screen-saver";
import MusicScreen, { MusicBackdrop } from "./components/music-screen";
import TopBar, { TopBarButton } from "./components/top-bar";
import SettingsPanel from "./components/settings-panel";
import BadgesPanel from "./components/badges-panel";
import BadgeToast from "./components/badge-toast";
import NewsPanel from "./components/news-panel";
import NewYearCountdown from "./components/new-year-countdown";
import SeasonalEffects from "./components/seasonal-effects";
import { useNews } from "./hooks/useNews";
import { useSeen } from "./hooks/useSeen";
import { SETTING_TABS, type SettingName } from "./lib/settings-tabs";

export default function App() {
  const api = window.electronAPI;
  const [nowPlaying, setNowPlaying] = useState<NowPlaying | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [spotifyStatus, setSpotifyStatus] = useState<SpotifyStatus>({ connected: false, problem: null });
  const [showSettings, setShowSettings] = useState(false);
  const [achievements, setAchievements] = useState<Achievements | null>(null);
  const [showBadges, setShowBadges] = useState(false);
  const [badgesTab, setBadgesTab] = useState<BadgeGroup["id"]>("music");
  // Unlocked badges waiting to be announced, one at a time.
  const [newBadges, setNewBadges] = useState<Badge[]>([]);
  const news = useNews();
  const seenBadges = useSeen("badges-seen");
  const [showNews, setShowNews] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<string | null>(null);
  const [updatePhase, setUpdatePhase] = useState("idle");
  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [showNewTab, setShowNewTab] = useState<boolean>(true);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [trafficLightPosition, setTrafficLightPosition] = useState<{ x: number; y: number } | null>({ x: 28, y: 28 });
  const os = useOS();

  const showAchievements = useCallback(({ unlocked, ...data }: AchievementsUpdate) => {
    setAchievements(data);
    const badges = data.groups.flatMap((group) => group.badges);
    setNewBadges((prev) => [...prev, ...badges.filter((badge) => unlocked.includes(badge.id))]);
  }, []);

  useEffect(() => {
    if (!api) return;
    api.getSettings().then(setSettings);
    api.getNowPlaying().then(setNowPlaying);
    api.getAchievements().then(showAchievements);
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
    const offAchievements = api.onAchievements?.(showAchievements);
    return () => { offNowPlaying?.(); offSettings?.(); offUpdate?.(); offAchievements?.(); };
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

  const showNextBadge = useCallback(() => setNewBadges((prev) => prev.slice(1)), []);
  const openBadges = () => {
    setNewBadges([]);
    api?.reportActivity?.("badges-opened");
    // App progress changes without an update, so get the latest.
    api?.getAchievements?.().then(showAchievements);
    setShowSettings(false);
    setShowBadges(true);
  };

  /** Opens the tab with the badge that was just announced. */
  const openNewBadge = () => {
    const group = achievements?.groups.find(({ badges }) => badges.some(({ id }) => id === newBadges[0]?.id));
    if (group) setBadgesTab(group.id);
    openBadges();
  };

  const clearActivity = async () => {
    const cleared = await api?.clearActivity?.();
    if (cleared) setAchievements(cleared);
    setNewBadges([]);
    // So a badge that is earned again counts as new.
    seenBadges.forgetSeen();
  };

  const unseenBadges = (achievements?.groups ?? [])
    .flatMap((group) => group.badges)
    .filter((badge) => badge.unlockedAt && !seenBadges.seen.includes(badge.id))
    .map((badge) => badge.id);
  const unseenSettings = (Object.keys(SETTING_TABS) as SettingName[]).filter(
    (name) => SETTING_TABS[name] && settings?.unseenSettings.includes(name)
  );
  const markSettingsSeen = (names: SettingName[]) => {
    if (!names.some((name) => unseenSettings.includes(name))) return;
    updateSetting("unseenSettings", unseenSettings.filter((name) => !names.includes(name)));
  };
  const hasNewBadges = unseenBadges.length > 0;
  const hasNewSettings = unseenSettings.length > 0;

  /** Only the open tab has been looked at, so the other one stays marked. */
  const markBadgesTabSeen = () => {
    const open = achievements?.groups.find((group) => group.id === badgesTab);
    seenBadges.markSeen((open?.badges ?? []).filter((badge) => badge.unlockedAt).map((badge) => badge.id));
  };

  const badges = (
    <>
      <BadgeToast badge={newBadges[0] ?? null} sound={settings?.badgeSound ?? false} onDone={showNextBadge} onOpen={openNewBadge} />
      {showBadges && achievements && (
        <BadgesPanel
          achievements={achievements}
          isSaving={settings?.saveActivity ?? true}
          unseenIds={unseenBadges}
          tab={badgesTab}
          onTabChange={(next) => {
            if (next !== badgesTab) markBadgesTabSeen();
            setBadgesTab(next);
          }}
          onClose={() => {
            markBadgesTabSeen();
            setShowBadges(false);
          }}
        />
      )}
    </>
  );

  // Nothing until the settings are loaded, so a turned-off effect doesn't flash by.
  const seasonalEffect = settings?.seasonalEffect ?? "off";
  const hasUnreadNews = news.unreadIds.length > 0;

  const newsPanel = showNews && (
    <NewsPanel
      posts={news.posts}
      unreadIds={news.unreadIds}
      onClose={() => {
        setShowNews(false);
        news.markAllRead();
      }}
    />
  );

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
      unseen={unseenSettings}
      onSeen={markSettingsSeen}
      songCount={achievements?.songCount ?? 0}
      onVersionClick={() => api?.reportActivity?.("version-clicked")}
      onClearActivity={clearActivity}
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
        onOpenBadges={openBadges}
        seasonalEffect={seasonalEffect}
        hasUnreadNews={hasUnreadNews}
        hasNewBadges={hasNewBadges}
        hasNewSettings={hasNewSettings}
        onOpenNews={() => setShowNews(true)}
      />
      {seasonalEffect !== "off" && <NewYearCountdown sound={settings?.countdownSound ?? false} />}
      {settingsPanel}
      {badges}
      {newsPanel}
    </>
  ) : (
    <main className="relative h-screen overflow-hidden bg-slate-950 text-slate-50 flex flex-col">
      <MusicBackdrop artworkUrl={nowPlaying?.artworkUrl} />
      <SeasonalEffects setting={seasonalEffect} />
      {seasonalEffect !== "off" && <NewYearCountdown sound={settings?.countdownSound ?? false} />}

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
        <TopBarButton label={hasUnreadNews ? "What's new (unread)" : "What's new"} dot={hasUnreadNews} onClick={() => setShowNews(true)}>
          <Newspaper className="h-4 w-4" />
        </TopBarButton>
        <TopBarButton label={hasNewBadges ? "Badges (new)" : "Badges"} dot={hasNewBadges} onClick={openBadges}>
          <Trophy className="h-4 w-4" />
        </TopBarButton>
        <TopBarButton label={hasNewSettings ? "Settings (new)" : "Settings"} dot={hasNewSettings} onClick={() => setShowSettings(true)}>
          <Settings2 className="h-4 w-4" />
        </TopBarButton>
        <TopBarButton label="Open New Tab" onClick={() => setShowNewTab(true)}>
          <Wallpaper className="h-4 w-4" />
        </TopBarButton>
      </TopBar>

      <MusicScreen nowPlaying={nowPlaying} showLyrics={showLyrics} />

      {settingsPanel}
      {badges}
      {newsPanel}
    </main>
  );
}
