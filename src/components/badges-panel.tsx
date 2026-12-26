import { AppWindow, Music, X } from "lucide-react";
import type { Achievements, Badge, BadgeGroup } from "../types/electron";
import { useEscapeKey } from "../hooks/useEscapeKey";
import BadgeIcon from "./badge-icon";
import { TopBarButton } from "./top-bar";
import NewLabel from "./ui/new-label";
import Tabs from "./ui/tabs";

type Props = {
    achievements: Achievements;
    isSaving: boolean;
    /** Unlocked badges that the user hasn't looked at yet. */
    unseenIds: string[];
    tab: BadgeGroup["id"];
    onTabChange: (tab: BadgeGroup["id"]) => void;
    onClose: () => void;
};

function BadgeCard({ badge, isNew }: { badge: Badge; isNew: boolean }) {
    const { id, name, description, goal, progress, unlockedAt, hidden } = badge;
    const background = !unlockedAt ? "bg-white/5"
        : hidden ? "bg-gradient-to-br from-fuchsia-500/30 to-violet-500/30 ring-1 ring-inset ring-violet-300/40"
        : "bg-white/15";
    return (
        <li className={`flex items-center gap-3 rounded-lg p-3 ${background}`}>
            <BadgeIcon id={id} unlocked={!!unlockedAt} hidden={hidden} />
            <div className="min-w-0 flex-1">
                <p className={`flex items-center justify-between gap-2 text-sm font-semibold ${unlockedAt ? "text-white" : "text-white/80"}`}>
                    {name}
                    {isNew && <NewLabel />}
                </p>
                <p className="mt-0.5 text-xs text-white/70">{description}</p>
                {unlockedAt ? (
                    <p className={`mt-1.5 text-xs ${hidden ? "text-violet-200" : "text-amber-300"}`}>{hidden ? "Hidden badge, unlocked" : "Unlocked"} {new Date(unlockedAt).toLocaleDateString()}</p>
                ) : goal > 1 && (
                    <div className="mt-1.5 flex items-center gap-2">
                        <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/20">
                            <div className="h-full rounded-full bg-white" style={{ width: `${(progress / goal) * 100}%` }} />
                        </div>
                        <span className="text-xs tabular-nums text-white/70">{progress.toLocaleString()} / {goal.toLocaleString()}</span>
                    </div>
                )}
            </div>
        </li>
    );
}

const GROUPS = {
    music: { label: "Music", icon: <Music className="h-4 w-4" /> },
    app: { label: "App", icon: <AppWindow className="h-4 w-4" /> },
};

const countUnlocked = (group: BadgeGroup) => group.badges.filter((badge) => badge.unlockedAt).length;
const countAll = (group: BadgeGroup) => group.badges.length + group.hiddenCount;

function BadgeList({ group, unseenIds }: { group: BadgeGroup; unseenIds: string[] }) {
    const { badges, hiddenCount } = group;
    const unlocked = badges
        .filter((badge) => badge.unlockedAt)
        .sort((x, y) => y.unlockedAt! - x.unlockedAt!);
    const locked = badges.filter((badge) => !badge.unlockedAt);

    return (
        <ul className="grid grid-cols-2 gap-2">
            {[...unlocked, ...locked].map((badge) => <BadgeCard key={badge.id} badge={badge} isNew={unseenIds.includes(badge.id)} />)}
            {hiddenCount > 0 && (
                <li className="col-span-2 flex items-center gap-3 rounded-lg bg-white/5 p-3">
                    <BadgeIcon id="hidden" unlocked={false} />
                    <div>
                        <p className="text-sm font-semibold text-white/80">
                            {hiddenCount} hidden {hiddenCount === 1 ? "badge" : "badges"} left
                        </p>
                        <p className="mt-0.5 text-xs text-white/70">You'll find out what they are when you unlock them</p>
                    </div>
                </li>
            )}
        </ul>
    );
}

export default function BadgesPanel({ achievements, isSaving, unseenIds, tab, onTabChange, onClose }: Props) {
    useEscapeKey(onClose);

    const { groups, songCount } = achievements;
    const open = groups.find((group) => group.id === tab) ?? groups[0];
    const tabs = groups.map((group) => ({
        id: group.id,
        ...GROUPS[group.id],
        dot: group.badges.some((badge) => unseenIds.includes(badge.id)),
        detail: `${countUnlocked(group)} / ${countAll(group)}`,
    }));

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 no-drag" onClick={onClose}>
            <div role="dialog" aria-label="Badges" className="flex h-[680px] max-h-[95vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-black/70 text-white shadow-2xl backdrop-blur-xl" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between border-b border-white/10 py-2 pl-4 pr-2 select-none">
                    <span className="text-base font-bold">Badges</span>
                    <TopBarButton label="Close badges" onClick={onClose}>
                        <X className="h-4 w-4" />
                    </TopBarButton>
                </div>

                <Tabs label="Badge groups" tabs={tabs} value={open.id} onChange={onTabChange}>
                    <BadgeList group={open} unseenIds={unseenIds} />
                    <p className="mt-4 text-center text-xs text-white/70">
                        {isSaving
                            ? `${songCount.toLocaleString()} ${songCount === 1 ? "song" : "songs"} saved on this computer. A song counts after 30 seconds.`
                            : "Saving activity is off, so nothing counts towards badges. You can turn it on in Settings."}
                    </p>
                </Tabs>
            </div>
        </div>
    );
}
