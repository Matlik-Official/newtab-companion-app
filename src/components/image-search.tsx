import { useEffect, useState } from "react";
import { Check, Search, X } from "lucide-react";
import type { ImageTypes } from "../types/electron";
import { useEscapeKey } from "../hooks/useEscapeKey";
import { TopBarButton } from "./top-bar";
import { searchImages, toImage, type SearchPhoto } from "../lib/wallpaper-api";

const PER_PAGE = 24;
const DEBOUNCE_MS = 300;

type Props = {
    selectedId: number | null;
    onSelect: (image: ImageTypes) => void;
    onClose: () => void;
};

export default function ImageSearch({ selectedId, onSelect, onClose }: Props) {
    const [input, setInput] = useState("");
    // `attempt` lets "Try again" repeat an otherwise identical request.
    const [request, setRequest] = useState({ query: "", page: 1, attempt: 0 });
    const [photos, setPhotos] = useState<SearchPhoto[]>([]);
    const [total, setTotal] = useState(0);
    const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

    useEffect(() => {
        const query = input.trim();
        const t = setTimeout(() => {
            setRequest((prev) => (prev.query === query ? prev : { query, page: 1, attempt: 0 }));
        }, DEBOUNCE_MS);
        return () => clearTimeout(t);
    }, [input]);

    useEffect(() => {
        const controller = new AbortController();
        setStatus("loading");

        searchImages({ query: request.query, page: request.page, perPage: PER_PAGE }, controller.signal)
            .then((res) => {
                if (controller.signal.aborted) return;
                setTotal(res.total);
                setPhotos((prev) => {
                    if (request.page === 1) return res.photos;
                    // Uploads between requests can shift pages, so skip repeats.
                    const seen = new Set(prev.map((p) => p.id));
                    return [...prev, ...res.photos.filter((p) => !seen.has(p.id))];
                });
                setStatus("ready");
            })
            .catch(() => {
                if (controller.signal.aborted) return;
                if (request.page === 1) setPhotos([]);
                setStatus("error");
            });

        return () => controller.abort();
    }, [request]);

    const foundNothing = status === "ready" && photos.length === 0 && request.query !== "";
    useEffect(() => {
        if (foundNothing) window.electronAPI?.reportActivity?.("search-empty");
    }, [foundNothing]);

    useEscapeKey(onClose);

    const hasMore = request.page * PER_PAGE < total;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 no-drag" onClick={onClose}>
            <div
                role="dialog"
                aria-label="Search images"
                className="flex h-[80vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl bg-black/70 text-white shadow-2xl backdrop-blur-xl"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center gap-3 border-b border-white/10 py-2 pl-4 pr-2">
                    <Search className="h-4 w-4 shrink-0 text-white/70" />
                    <input
                        autoFocus
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder="Search images"
                        aria-label="Search images"
                        className="min-w-0 flex-1 bg-transparent text-sm font-medium text-white placeholder-white/60 focus:outline-none"
                    />
                    {status === "ready" && (
                        <span className="text-xs text-white/70">{total} {total === 1 ? "image" : "images"}</span>
                    )}
                    <TopBarButton label="Close search" onClick={onClose}>
                        <X className="h-4 w-4" />
                    </TopBarButton>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto p-4 [scrollbar-color:rgb(255_255_255/0.3)_transparent]">
                    <div className="grid grid-cols-5 gap-3">
                        {photos.map((photo) => {
                            const selected = photo.id === selectedId;
                            return (
                                <button
                                    key={photo.id}
                                    onClick={() => onSelect(toImage(photo))}
                                    aria-label={`Use ${photo.title} by ${photo.author}`}
                                    aria-pressed={selected}
                                    className={`group relative aspect-square overflow-hidden rounded-md bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${selected ? "ring-2 ring-white" : ""}`}
                                >
                                    <img
                                        src={photo.thumbnail_url}
                                        alt=""
                                        loading="lazy"
                                        className="h-full w-full object-cover"
                                    />
                                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-2 pb-1.5 pt-6 text-left opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                                        <p className="truncate text-xs text-white">{photo.title}</p>
                                        <p className="truncate text-[10px] text-white/70">{photo.author}</p>
                                    </div>
                                    {selected && (
                                        <span className="absolute right-1.5 top-1.5 rounded-full bg-white p-0.5 text-black">
                                            <Check className="h-3 w-3" />
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>

                    <div className="flex justify-center py-4 text-xs text-white/70" aria-live="polite">
                        {status === "loading" && "Loading…"}
                        {status === "error" && (
                            <span>
                                Couldn't load images.{" "}
                                <button
                                    onClick={() => setRequest((prev) => ({ ...prev, attempt: prev.attempt + 1 }))}
                                    className="ml-1 rounded-md bg-white/15 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/25 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                                >
                                    Try again
                                </button>
                            </span>
                        )}
                        {status === "ready" && photos.length === 0 && (
                            request.query ? `No images found for "${request.query}"` : "No images yet"
                        )}
                        {status === "ready" && hasMore && (
                            <button
                                onClick={() => setRequest((prev) => ({ ...prev, page: prev.page + 1, attempt: 0 }))}
                                className="rounded-md bg-white/15 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/25 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                            >
                                Load more
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
