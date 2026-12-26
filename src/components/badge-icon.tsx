import {
    AlarmClock, AudioLines, Award, Bed, Bird, Cake, CalendarCheck, CalendarDays, Camera, Candy,
    Cat, Clock, Coffee, Compass, Copy, Crown, Disc3, DoorOpen, Eye, Flame, Ghost, Gift, Glasses,
    Globe, Headphones, Heart, HeartCrack, HeartHandshake, HeartPulse, History, Hourglass,
    Images, Infinity as InfinityIcon, Leaf, Lightbulb, Lock, Maximize, Megaphone, Mic, Moon,
    PaintRoller, PartyPopper, Pin, Play, Rabbit, Radio, Repeat, Rose, Sandwich, ScrollText,
    SearchX, ShoppingBag, Shuffle, Snowflake, Sofa, Sparkles, Sprout, Star, Sunrise, Swords,
    Telescope, Tent, Terminal, Ticket, Timer, TreePine, Type, VenetianMask, Video, Wind, Zap,
    type LucideIcon,
} from "lucide-react";

/** Badge ids come from state/achievements.js and state/appBadges.js. */
const ICONS: Record<string, LucideIcon> = {
    "first-song": Play,
    "songs-100": Headphones,
    "songs-1000": Heart,
    "songs-5000": AudioLines,
    "songs-10000": InfinityIcon,
    "streak-7": CalendarDays,
    "streak-30": CalendarCheck,
    "streak-100": Zap,
    "streak-365": Crown,
    "loyal": HeartHandshake,
    "night-owl": Moon,
    "early-bird": Sunrise,
    "lunch-break": Sandwich,
    "monday": Coffee,
    "weekend": Swords,
    "round-the-clock": Clock,
    "all-year": Leaf,
    "new-year": PartyPopper,
    "on-repeat": Repeat,
    "marathon": Flame,
    "explorer": Compass,
    "artists-100": Globe,
    "artists-500": Tent,
    "superfan": Star,
    "front-row": Ticket,
    "deep-dive": Disc3,
    "old-friend": History,
    "deja-vu": Copy,
    "long-song": Hourglass,
    "short-song": Timer,
    "long-title": ScrollText,
    "short-title": Type,
    "both-players": VenetianMask,
    "hidden": Lock,
    "are-you-okay": HeartPulse,
    "blink-twice": Eye,
    "go-to-bed": Bed,
    "commitment-issues": HeartCrack,
    "shouting": Megaphone,
    "not-found": SearchX,
    "leet": Terminal,
    "witching-hour": Ghost,
    "rickroll": Mic,
    "sandstorm": Wind,
    "september": Sparkles,
    "wake-me-up": AlarmClock,
    "too-early": TreePine,
    "its-time": Snowflake,
    "trick-or-treat": Candy,
    "bad-luck": Cat,
    "valentine": Rose,
    "leap-day": Rabbit,

    "wallpapers-100": ShoppingBag,
    "wallpapers-200": Images,
    "photographer": Camera,
    "pin-1": Pin,
    "pin-10": Sofa,
    "days-30": DoorOpen,
    "anniversary": Cake,
    "updated": PaintRoller,
    "fullscreen": Maximize,
    "overlay-1": Radio,
    "overlay-20": Video,
    "just-looking": Glasses,
    "indecisive": Shuffle,
    "lyrics-flicker": Lightbulb,
    "hello": Bird,
    "no-results": Telescope,
    "touch-grass": Sprout,
    "for-nothing": Gift,
};

export default function BadgeIcon({ id, unlocked, hidden = false }: { id: string; unlocked: boolean; hidden?: boolean }) {
    const Icon = ICONS[id] ?? Award;
    const color = !unlocked ? "bg-white/10 text-white/50"
        : hidden ? "bg-gradient-to-br from-fuchsia-300 to-violet-400 text-black shadow-[0_0_14px_rgb(192_132_252/0.6)]"
        : "bg-amber-300 text-black";
    return (
        <span
            aria-hidden="true"
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${color}`}
        >
            <Icon className="h-5 w-5" />
        </span>
    );
}
