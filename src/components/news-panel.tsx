import { X } from "lucide-react";
import { useEscapeKey } from "../hooks/useEscapeKey";
import { parseDate, type NewsPost } from "../lib/news";
import { TopBarButton } from "./top-bar";
import NewLabel from "./ui/new-label";

type Props = {
    posts: NewsPost[];
    unreadIds: string[];
    /** Also marks everything as read, so new posts stay marked until then. */
    onClose: () => void;
};

export default function NewsPanel({ posts, unreadIds, onClose }: Props) {
    useEscapeKey(onClose);

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 no-drag" onClick={onClose}>
            <div role="dialog" aria-label="What's new" className="flex max-h-[80vh] w-full max-w-xl flex-col overflow-hidden rounded-xl bg-black/70 text-white shadow-2xl backdrop-blur-xl" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between border-b border-white/10 py-2 pl-4 pr-2 select-none">
                    <span className="text-base font-bold">What's new</span>
                    <TopBarButton label="Close news" onClick={onClose}>
                        <X className="h-4 w-4" />
                    </TopBarButton>
                </div>

                <div className="min-h-0 divide-y divide-white/10 overflow-y-auto px-4 [scrollbar-color:rgb(255_255_255/0.3)_transparent]">
                    {posts.length === 0 && <p className="py-8 text-center text-sm text-white/70">No news yet</p>}
                    {posts.map((post) => (
                        <article key={post.id} className="py-4">
                            <div className="flex items-center gap-2 text-xs text-white/70">
                                <time dateTime={post.date}>
                                    {parseDate(post.date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}
                                </time>
                                {post.version && <span className="rounded bg-white/15 px-1.5 py-0.5">v{post.version}</span>}
                                {unreadIds.includes(post.id) && <NewLabel />}
                            </div>
                            <h2 className="mt-1.5 text-base font-semibold">{post.title}</h2>
                            <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-white/80">{post.body}</p>
                            {post.url && (
                                <button
                                    onClick={() => window.electronAPI?.openExternal(post.url!)}
                                    className="mt-3 rounded-md bg-white/15 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                                >
                                    Read more
                                </button>
                            )}
                        </article>
                    ))}
                </div>
            </div>
        </div>
    );
}
