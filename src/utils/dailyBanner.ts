import type { Album, Announcement } from "@/types";
import { generateAnnouncementTitles } from "./musicMetadata";

// 每日轮播的 localStorage 记录键:上次刷新的日期字符串(YYYY-MM-DD)
const LS_BANNER_DATE = "azmusic_banner_date";
// 每日轮播的 localStorage 记录键:当天已生成的轮播(避免刷新页面重复调用 AI)
const LS_BANNER_CACHE = "azmusic_banner_cache";

/** 每日轮播固定数量 */
export const DAILY_BANNER_COUNT = 5;

/** 判定专辑名是否为"未知/占位"专辑(这些专辑不上轮播) */
const UNKNOWN_ALBUM_RE =
  /未命名专辑|未知专辑|未知名专辑|未知来源|Unknown Album|Untitled|未命名|未知$/i;

function isUnknownAlbumName(name: string): boolean {
  return UNKNOWN_ALBUM_RE.test(name.trim());
}

/** 判定专辑是否可上轮播:已发布 + 有封面 + 专辑名非占位 */
function isBannerEligible(album: Album): boolean {
  return (
    album.isPublished !== false &&
    !!album.cover &&
    album.cover.trim() !== "" &&
    !isUnknownAlbumName(album.name)
  );
}

/** 以日期为种子的简单随机:同一天内选择稳定,跨天自动换一批 */
function seededRandom(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

/** 获取今天的日期字符串(本地时区) */
export function getTodayStr(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

/**
 * 从专辑列表里按"每日种子"随机选出 DAILY_BANNER_COUNT 张可上轮播的专辑。
 * 避开无封面专辑与"未命名/未知"专辑;候选不足时尽量多给,仍不足则回退到 mock 轮播。
 */
export function pickDailyAlbums(
  albums: Album[],
  dateStr: string = getTodayStr(),
): { albums: Album[]; fallback: boolean } {
  const eligible = albums.filter(isBannerEligible);
  if (eligible.length === 0) {
    // 无可上轮播的专辑:回退到 mock 轮播
    return { albums: [], fallback: true };
  }
  const rand = seededRandom(dateStr);
  // Fisher-Yates 洗牌(每日种子固定,同一天顺序稳定)
  const pool = [...eligible];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const picked = pool.slice(0, DAILY_BANNER_COUNT);
  return { albums: picked, fallback: picked.length < DAILY_BANNER_COUNT };
}

/** 读取当天缓存(存在且日期一致则复用,避免刷新页面重复调 AI) */
export function loadBannerCache(): { date: string; announcements: Announcement[] } | null {
  try {
    const date = localStorage.getItem(LS_BANNER_DATE);
    const raw = localStorage.getItem(LS_BANNER_CACHE);
    if (!date || !raw) return null;
    const announcements = JSON.parse(raw);
    return { date, announcements: Array.isArray(announcements) ? announcements : [] };
  } catch {
    return null;
  }
}

/** 保存当天轮播缓存 */
export function saveBannerCache(dateStr: string, announcements: Announcement[]) {
  try {
    localStorage.setItem(LS_BANNER_DATE, dateStr);
    localStorage.setItem(LS_BANNER_CACHE, JSON.stringify(announcements));
  } catch {
    // ignore
  }
}

/**
 * 为单张专辑生成 AI 标题;未配置 API Key / 调用失败时回退到专辑名。
 * 标题规则沿用后台轮播标题的文案风格,要求 4~8 字、氛围感。
 */
export async function generateBannerTitleForAlbum(
  album: Album,
  apiKey: string,
): Promise<string> {
  const fallback = album.name.trim() || album.artist.trim() || "每日推荐";
  if (!apiKey) return fallback;
  const trackNames = (album.tracks || []).slice(0, 8).map((t) => t.name).filter(Boolean).join("、");
  const context = [
    `专辑: ${album.name}`,
    `歌手: ${album.artist}`,
    `曲目: ${trackNames || "无"}`,
    `发行日期: ${album.releaseDate || "未知"}`,
  ].join("\n");
  try {
    const result = await generateAnnouncementTitles(context, apiKey);
    if (!result) return fallback;
    const titles = [
      ...(result.healing || []),
      ...(result.emo || []),
      ...(result.lazy || []),
      ...(result.passion || []),
    ].filter(Boolean);
    // 随机选一条(用专辑名做种子,同专辑当天标题稳定)
    if (titles.length === 0) return fallback;
    const idx = Math.abs(
      album.id.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % titles.length,
    );
    return titles[idx];
  } catch {
    return fallback;
  }
}

/** 把选中的专辑组装成 Announcement 列表(标题占位,由调用方填充) */
export function buildAnnouncementsFromAlbums(albums: Album[]): Announcement[] {
  return albums.map((album, i) => ({
    id: `banner-${getTodayStr()}-${i}`,
    albumId: album.id,
    albumName: album.name,
    artist: album.artist,
    cover: album.cover,
    releaseDate: album.releaseDate || "",
    title: "",
  }));
}

/**
 * 每日轮播主流程:
 * 1) 当天已生成过(缓存命中) -> 直接返回缓存的轮播
 * 2) 未生成 -> 随机选 5 张可上轮播专辑 -> 逐张 AI 起标题 -> 保存缓存
 * 返回 null 表示本轮无可上轮播专辑且无 mock 可用(调用方自行兜底)
 */
export async function ensureDailyBanner(
  albums: Album[],
  mockAnnouncements: Announcement[],
  apiKey: string,
): Promise<{ announcements: Announcement[]; fresh: boolean } | null> {
  const today = getTodayStr();
  const cached = loadBannerCache();
  if (cached && cached.date === today && cached.announcements.length > 0) {
    return { announcements: cached.announcements, fresh: false };
  }

  const { albums: picked, fallback } = pickDailyAlbums(albums, today);
  if (picked.length === 0) {
    if (fallback) {
      const result = { announcements: mockAnnouncements.slice(0, DAILY_BANNER_COUNT), fresh: true };
      saveBannerCache(today, result.announcements);
      return result;
    }
    return null;
  }

  const base = buildAnnouncementsFromAlbums(picked);
  // 逐张生成标题(并行,失败自动回退专辑名)
  const titled = await Promise.all(
    base.map(async (ann) => {
      const album = picked.find((a) => a.id === ann.albumId);
      const title = album ? await generateBannerTitleForAlbum(album, apiKey) : ann.albumName;
      return { ...ann, title };
    }),
  );
  saveBannerCache(today, titled);
  return { announcements: titled, fresh: true };
}
