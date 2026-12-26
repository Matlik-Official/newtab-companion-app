import { useEffect, useState } from "react";
import { BUNDLED_NEWS, fetchNews, published } from "../lib/news";
import { useSeen } from "./useSeen";

const REFRESH_MS = 60 * 60 * 1000;

export function useNews() {
  const [posts, setPosts] = useState(() => published(BUNDLED_NEWS));
  const { seen, markSeen } = useSeen("news-read");

  useEffect(() => {
    let current = true;
    let latest = BUNDLED_NEWS;
    const refresh = async () => {
      latest = (await fetchNews()) ?? latest;
      if (current) setPosts(published(latest));
    };
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, []);

  const unreadIds = posts.map((post) => post.id).filter((id) => !seen.includes(id));
  return { posts, unreadIds, markAllRead: () => markSeen(unreadIds) };
}
