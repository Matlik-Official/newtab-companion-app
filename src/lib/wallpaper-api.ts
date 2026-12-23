import axios from "axios";
import type { ImageTypes } from "../types/electron";

const BASE_URL = "https://api-wallpaper.matlikofficial.com/api";

/** A photo as returned by GET /v2/search. */
export interface SearchPhoto {
  id: number;
  uuid: string;
  title: string;
  description: string | null;
  base_color: string | null;
  tags: string | null;
  url: string;
  thumbnail_url: string;
  pixelated_url: string;
  author: string;
  author_profile: string | null;
}

export interface SearchResponse {
  photos: SearchPhoto[];
  total: number;
  page: number;
  per_page: number;
}

export async function getRandomImage(): Promise<ImageTypes> {
  const res = await axios.get<ImageTypes>(`${BASE_URL}/v1/random`);
  return res.data;
}

export async function searchImages(
  params: { query: string; page: number; perPage: number },
  signal?: AbortSignal
): Promise<SearchResponse> {
  const res = await axios.get<SearchResponse>(`${BASE_URL}/v2/search`, {
    params: {
      // Without a query the API returns every image, which we use for browsing.
      query: params.query || undefined,
      page: params.page,
      per_page: params.perPage,
    },
    signal,
  });
  return res.data;
}

/** Search results use different field names than /v1/random; normalise them. */
export function toImage(photo: SearchPhoto): ImageTypes {
  return {
    id: photo.id,
    title: photo.title,
    description: photo.description ?? "",
    tags: photo.tags ?? "",
    original_image: photo.url,
    thumbnail_image: photo.thumbnail_url,
    pixelated_image: photo.pixelated_url,
    author: photo.author,
    author_profile: photo.author_profile ?? "",
  };
}
