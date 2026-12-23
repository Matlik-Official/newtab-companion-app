import { X } from "lucide-react";
import type { Settings } from "../types/electron";
import { useEscapeKey } from "../hooks/useEscapeKey";

type Props = {
    onClose: () => void;
    settings: Settings;
    appVersion: string | null;
    spotifyConnected: boolean;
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

function Row({ label, sub, children }: { label: string; sub?: string; children?: React.ReactNode }) {
    return (
        <div className="flex items-center justify-between gap-4 py-3">
            <div className="min-w-0">
                <p className="text-sm text-slate-200">{label}</p>
                {sub && <p className="text-xs text-slate-400 mt-0.5">{sub}</p>}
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
            className={`rounded-md border border-slate-700 bg-slate-800/60 px-2.5 py-1 text-xs text-slate-200 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:opacity-50 disabled:cursor-default ${danger ? "enabled:hover:border-rose-400/60 enabled:hover:text-rose-300" : "enabled:hover:bg-slate-700"}`}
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
            className={`relative block h-5 w-9 rounded-full transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${on ? "bg-sky-500" : "bg-slate-700"}`}
        >
            <span className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform duration-200 ${on ? "translate-x-4" : "translate-x-0"}`} />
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
        <div role="group" aria-label={label} className="flex rounded-md bg-slate-800 p-0.5">
            {options.map((option) => (
                <button
                    key={option.value}
                    onClick={() => onChange(option.value)}
                    aria-pressed={option.value === value}
                    className={`rounded px-2.5 py-1 text-xs transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${option.value === value ? "bg-sky-500 text-white" : "text-slate-400 hover:text-slate-200"}`}
                >
                    {option.label}
                </button>
            ))}
        </div>
    );
}

function Divider() {
    return <div className="h-px bg-slate-800/60" />;
}

export default function SettingsPanel({
    onClose, settings, appVersion, spotifyConnected,
    updatePhase, updateStatus,
    onToggleSetting, onUpdateSetting, onPreferredPlayerChange, onSpotifyConnect, onSpotifyDisconnect,
    onCheckForUpdates, onDownloadUpdate, onInstallUpdate,
}: Props) {
    useEscapeKey(onClose);

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm no-drag" onClick={onClose}>
            <div role="dialog" aria-label="Settings" className="w-full max-w-xl rounded-lg border border-slate-800/60 bg-slate-950 shadow-2xl" onClick={(e) => e.stopPropagation()}>

                {/* Header — matches App.tsx header style */}
                <div className="flex items-center justify-between px-4 py-3 select-none">
                    <span className="text-sm text-slate-200 font-medium">Settings</span>
                    <div className="flex items-center gap-3">
                        {appVersion && <span className="text-xs text-slate-400">v{appVersion}</span>}
                        <button onClick={onClose} aria-label="Close settings" className="text-slate-400 hover:text-slate-100 transition-colors">
                            <X className="h-3.5 w-3.5" />
                        </button>
                    </div>
                </div>

                <Divider />

                <div className="px-4 py-1">

                    {/* Music */}
                    <p className="text-[11px] uppercase tracking-widest text-slate-400 mt-3 mb-0.5">Music</p>
                    <Row label="Spotify" sub={spotifyConnected ? "Connected" : "Not connected"}>
                        <div className="flex gap-2">
                            {!spotifyConnected ? (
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
                            className="w-32 rounded bg-slate-800 border border-slate-700 px-2 py-0.5 text-xs text-slate-200 placeholder-slate-400 focus:outline-none focus:border-slate-500"
                        />
                    </Row>

                    <Divider />

                    {/* App */}
                    <p className="text-[11px] uppercase tracking-widest text-slate-400 mt-3 mb-0.5">App</p>
                    <Row label="Autostart">
                        <Toggle label="Autostart" on={settings.autostart} onToggle={() => onToggleSetting("autostart")} />
                    </Row>
                    <Row label="Lyrics">
                        <Toggle label="Lyrics" on={settings.showLyrics} onToggle={() => onToggleSetting("showLyrics")} />
                    </Row>

                    <Divider />

                    {/* Updates */}
                    <p className="text-[11px] uppercase tracking-widest text-slate-400 mt-3 mb-0.5">Updates</p>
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
