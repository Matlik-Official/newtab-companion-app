import { X } from "lucide-react";
import type { Settings, SpotifyStatus } from "../types/electron";
import { useEscapeKey } from "../hooks/useEscapeKey";
import { TopBarButton } from "./top-bar";

type Props = {
    onClose: () => void;
    settings: Settings;
    appVersion: string | null;
    spotifyStatus: SpotifyStatus;
    updatePhase: string;
    updateStatus: string | null;
    onToggleSetting: (key: keyof Settings) => void;
    onUpdateSetting: (key: keyof Settings, value: string) => void;
    onPreferredPlayerChange: (player: "spotify" | "cider") => void;
    onSpotifyConnect: () => void;
    onSpotifyDisconnect: () => void;
    onCheckForUpdates: () => void;
    onDownloadUpdate: () => void;
    onInstallUpdate: () => void;
};

function spotifyLabel({ connected, problem }: SpotifyStatus) {
    if (!connected) return "Not connected";
    if (problem === "owner-premium") return "Spotify is refusing access: this app's owner needs Premium";
    if (problem) return "Spotify is refusing access to this app";
    return "Connected";
}

function Row({ label, sub, children }: { label: string; sub?: string; children?: React.ReactNode }) {
    return (
        <div className="flex items-center justify-between gap-4 py-3">
            <div className="min-w-0">
                <p className="text-sm font-semibold text-white">{label}</p>
                {sub && <p className="text-xs text-white/70 mt-0.5">{sub}</p>}
            </div>
            {children && <div className="shrink-0">{children}</div>}
        </div>
    );
}

function ActionButton({ label, onClick, danger, disabled }: { label: string; onClick: () => void; danger?: boolean; disabled?: boolean }) {
    return (
        <button
            onClick={onClick}
            disabled={disabled}
            className={`rounded-md bg-white/15 px-2.5 py-1.5 text-xs font-medium text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:opacity-50 disabled:cursor-default ${danger ? "enabled:hover:bg-rose-500/80" : "enabled:hover:bg-white/25"}`}
        >
            {label}
        </button>
    );
}

function Toggle({ label, on, onToggle }: { label: string; on: boolean; onToggle: () => void }) {
    return (
        <button
            role="switch"
            aria-checked={on}
            aria-label={label}
            onClick={onToggle}
            className={`relative block h-5 w-9 rounded-full transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${on ? "bg-white" : "bg-white/25"}`}
        >
            <span className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full shadow transition duration-200 ${on ? "translate-x-4 bg-black" : "translate-x-0 bg-white"}`} />
        </button>
    );
}

function Choice<T extends string>({ label, value, options, onChange }: {
    label: string;
    value: T;
    options: { value: T; label: string }[];
    onChange: (value: T) => void;
}) {
    return (
        <div role="group" aria-label={label} className="flex rounded-md bg-white/15 p-0.5">
            {options.map((option) => (
                <button
                    key={option.value}
                    onClick={() => onChange(option.value)}
                    aria-pressed={option.value === value}
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${option.value === value ? "bg-white text-black" : "text-white/80 hover:text-white"}`}
                >
                    {option.label}
                </button>
            ))}
        </div>
    );
}

function Divider() {
    return <div className="h-px bg-white/10" />;
}

export default function SettingsPanel({
    onClose, settings, appVersion, spotifyStatus,
    updatePhase, updateStatus,
    onToggleSetting, onUpdateSetting, onPreferredPlayerChange, onSpotifyConnect, onSpotifyDisconnect,
    onCheckForUpdates, onDownloadUpdate, onInstallUpdate,
}: Props) {
    useEscapeKey(onClose);

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 no-drag" onClick={onClose}>
            <div role="dialog" aria-label="Settings" className="w-full max-w-xl rounded-xl bg-black/70 text-white shadow-2xl backdrop-blur-xl" onClick={(e) => e.stopPropagation()}>

                <div className="flex items-center justify-between py-2 pl-4 pr-2 select-none">
                    <span className="text-base font-bold">Settings</span>
                    <div className="flex items-center gap-3">
                        {appVersion && <span className="text-xs text-white/70">v{appVersion}</span>}
                        <TopBarButton label="Close settings" onClick={onClose}>
                            <X className="h-4 w-4" />
                        </TopBarButton>
                    </div>
                </div>

                <Divider />

                <div className="px-4 py-1">

                    {/* Music */}
                    <p className="text-[11px] font-semibold uppercase tracking-widest text-white/60 mt-3 mb-0.5">Music</p>
                    <Row label="Spotify" sub={spotifyLabel(spotifyStatus)}>
                        <div className="flex gap-2">
                            {!spotifyStatus.connected ? (
                                <ActionButton label="Connect" onClick={onSpotifyConnect} />
                            ) : (
                                <>
                                    <ActionButton label="Reconnect" onClick={onSpotifyConnect} />
                                    <ActionButton label="Disconnect" onClick={onSpotifyDisconnect} danger />
                                </>
                            )}
                        </div>
                    </Row>
                    <Row label="Preferred player" sub="The other is used when this one has no song">
                        <Choice
                            label="Preferred player"
                            value={settings.preferSpotify ? "spotify" : "cider"}
                            options={[
                                { value: "spotify", label: "Spotify" },
                                { value: "cider", label: "Cider" },
                            ]}
                            onChange={onPreferredPlayerChange}
                        />
                    </Row>
                    <Row label="Cider app token" sub="Required by Cider 2.x — find it in Cider → Settings → Extensions & APIs">
                        <input
                            type="password"
                            value={settings.ciderToken ?? ""}
                            onChange={(e) => onUpdateSetting("ciderToken", e.target.value)}
                            placeholder="paste token"
                            className="w-32 rounded-md bg-white/15 px-2.5 py-1.5 text-xs text-white placeholder-white/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                        />
                    </Row>

                    <Divider />

                    {/* App */}
                    <p className="text-[11px] font-semibold uppercase tracking-widest text-white/60 mt-3 mb-0.5">App</p>
                    <Row label="Autostart">
                        <Toggle label="Autostart" on={settings.autostart} onToggle={() => onToggleSetting("autostart")} />
                    </Row>
                    <Row label="Lyrics">
                        <Toggle label="Lyrics" on={settings.showLyrics} onToggle={() => onToggleSetting("showLyrics")} />
                    </Row>

                    <Divider />

                    {/* Updates */}
                    <p className="text-[11px] font-semibold uppercase tracking-widest text-white/60 mt-3 mb-0.5">Updates</p>
                    <Row label="Software update" sub={updateStatus ?? undefined}>
                        {updatePhase === "downloaded" ? (
                            <ActionButton label="Restart" onClick={onInstallUpdate} />
                        ) : updatePhase === "available" ? (
                            <ActionButton label="Download" onClick={onDownloadUpdate} />
                        ) : (
                            <ActionButton
                                label={updatePhase === "checking" ? "Checking…" : "Check"}
                                onClick={onCheckForUpdates}
                                disabled={updatePhase === "checking" || updatePhase === "downloading"}
                            />
                        )}
                    </Row>

                    <div className="pb-2" />
                </div>
            </div>
        </div>
    );
}
