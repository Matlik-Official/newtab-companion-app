import { useCallback, useEffect, useState } from "react";

function load(key: string): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}

/** Remembers which things the user has already looked at, also after a restart. */
export function useSeen(key: string) {
  const [seen, setSeen] = useState(() => load(key));

  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(seen));
  }, [key, seen]);

  const markSeen = useCallback((ids: string[]) => {
    setSeen((prev) => {
      const added = ids.filter((id) => !prev.includes(id));
      return added.length > 0 ? [...prev, ...added] : prev;
    });
  }, []);
  const forgetSeen = useCallback(() => setSeen([]), []);

  return { seen, markSeen, forgetSeen };
}
