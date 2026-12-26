import axios from "axios";
import bundledNews from "../../news.json";

/** Read from the main branch, so a post needs a push but not a release. */
const NEWS_URL = "https://raw.githubusercontent.com/Matlik-Official/newtab-companion-app/main/news.json";

export interface NewsPost {
  id: string;
  /** YYYY-MM-DD. A post stays hidden until this day. */
  date: string;
  title: string;
  /** Plain text. */
  body: string;
  version?: string;
  url?: string;
}

const isText = (value: unknown): value is string => typeof value === "string" && value !== "";

/** Leaves out posts with mistakes, so one can't break the whole feed. */
function readPosts(data: unknown): NewsPost[] {
  if (!Array.isArray(data)) return [];
  return data
    .filter((post) => isText(post?.id) && isText(post.title) && isText(post.body) && /^\d{4}-\d{2}-\d{2}$/.test(post.date))
    .map(({ id, date, title, body, version, url }) => ({
      id, date, title, body,
      version: isText(version) ? version : undefined,
      url: isText(url) && url.startsWith("https://") ? url : undefined,
    }))
    .sort((x, y) => y.date.localeCompare(x.date));
}

export const parseDate = (date: string) => new Date(`${date}T00:00:00`);

/** The posts that are out by now, newest first. */
export const published = (posts: NewsPost[]) => posts.filter((post) => parseDate(post.date).getTime() <= Date.now());

/** The posts that came with this version, for when there is no connection. */
export const BUNDLED_NEWS = readPosts(bundledNews);

/** @returns null if the latest news couldn't be read */
export async function fetchNews(): Promise<NewsPost[] | null> {
  try {
    const posts = readPosts((await axios.get(NEWS_URL, { timeout: 10_000 })).data);
    return posts.length > 0 ? posts : null;
  } catch {
    return null;
  }
}
