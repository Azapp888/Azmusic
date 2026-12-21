import { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { Play, ChevronRight, ChevronLeft, Heart, TrendingUp, Sparkles, Mic2, ListMusic, Globe, Radio } from "lucide-react";
import { useAlbumStore, usePlayerStore, useUserStore, usePlaylistStore } from "@/stores";
import { CoverArt } from "@/components/common/CoverArt";
import { DownloadButton } from "@/components/common/DownloadButton";
import { formatTime } from "@/lib/utils";
import type { Album } from "@/types";

/* ===== 封面主色提取 ===== */
/** 从图片 URL 提取主色调,返回 [r,g,b];失败返回 null */
function extractDominantColor(url: string): Promise<[number, number, number] | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const size = 24;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;
        let r = 0, g = 0, b = 0, count = 0;
        for (let i = 0; i < data.length; i += 4) {
          // 跳过接近透明/纯黑的像素
          if (data[i + 3] < 128) continue;
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
          count++;
        }
        if (count === 0) return resolve(null);
        resolve([Math.round(r / count), Math.round(g / count), Math.round(b / count)]);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/** 由主色生成左→右渐变(深→主色→亮) */
function buildGradient(c: [number, number, number]): string {
  const [r, g, b] = c;
  const dark = `rgb(${Math.max(0, r - 60)},${Math.max(0, g - 60)},${Math.max(0, b - 60)})`;
  const light = `rgb(${Math.min(255, r + 60)},${Math.min(255, g + 60)},${Math.min(255, b + 60)})`;
  const mid = `rgb(${r},${g},${b})`;
  return `linear-gradient(to right, ${dark}, ${mid} 55%, ${light})`;
}

/* ===== 轮播 Banner ===== */
function Banner() {
  const { announcements } = useAlbumStore();
  const [index, setIndex] = useState(0);
  // 每张封面的主色渐变(按 cover URL 缓存)
  const [gradients, setGradients] = useState<Record<string, string>>({});
  // 触摸滑动起点 X
  const touchStartX = useRef<number | null>(null);

  // 异步提取每张封面主色生成渐变
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const map: Record<string, string> = {};
      for (const ann of announcements) {
        if (!ann.cover) continue;
        const color = await extractDominantColor(ann.cover);
        if (color) map[ann.cover] = buildGradient(color);
      }
      if (!cancelled) setGradients(map);
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [announcements]);

  useEffect(() => {
    if (announcements.length <= 1) return;
    const timer = setInterval(() => {
      setIndex((i) => (i + 1) % announcements.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [announcements.length]);

  if (announcements.length === 0) return null;

  return (
    <div
      className="relative h-40 sm:h-60 rounded-2xl overflow-hidden shadow-card"
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current == null) return;
        const delta = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
        touchStartX.current = null;
        // 滑动超过 50px 才切换,避免误触
        if (Math.abs(delta) < 50) return;
        if (delta < 0) {
          setIndex((index + 1) % announcements.length);
        } else {
          setIndex((index - 1 + announcements.length) % announcements.length);
        }
      }}
    >
      {announcements.map((ann, i) => (
        <Link
          key={ann.id}
          to={`/album/${ann.albumId}`}
          className={`absolute inset-0 flex transition-opacity duration-700 ${
            i === index ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
        >
          {/* 左侧:封面主色渐变 + 文案(提取失败回退主题色) */}
          <div
            className="flex-1 relative"
            style={
              gradients[ann.cover]
                ? { background: gradients[ann.cover] }
                : undefined
            }
          >
            {!gradients[ann.cover] && (
              <div className="absolute inset-0 bg-gradient-to-r from-primary-700 via-primary-500 to-primary-400" />
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-white/10 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-6">
              <p className="text-xs text-white/70 mb-1">{ann.artist} · {ann.releaseDate}</p>
              <h2 className="text-xl sm:text-2xl font-bold text-white">{ann.title}</h2>
              <p className="text-sm text-white/80 mt-1">{ann.albumName} · 点击进入专辑</p>
            </div>
          </div>
          {/* 右侧:完整封面图 */}
          <div className="w-[45%] sm:w-[42%] flex-shrink-0">
            <CoverArt src={ann.cover} title={ann.albumName} />
          </div>
        </Link>
      ))}

      {/* 左右箭头(电脑端常显,手机端隐藏,手机端用手势滑动) */}
      {announcements.length > 1 && (
        <>
          <button
            onClick={() => setIndex((index - 1 + announcements.length) % announcements.length)}
            aria-label="上一张"
            className="hidden md:flex absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/30 hover:bg-black/50 text-white items-center justify-center backdrop-blur transition-colors z-10"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            onClick={() => setIndex((index + 1) % announcements.length)}
            aria-label="下一张"
            className="hidden md:flex absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/30 hover:bg-black/50 text-white items-center justify-center backdrop-blur transition-colors z-10"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </>
      )}

      {/* 指示点 */}
      {announcements.length > 1 && (
        <div className="absolute bottom-4 right-4 flex gap-1.5 z-10">
          {announcements.map((_, i) => (
            <button
              key={i}
              onClick={() => setIndex(i)}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                i === index ? "w-6 bg-white" : "w-1.5 bg-white/50"
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/* ===== 专辑卡片 ===== */
function AlbumCard({ album }: { album: any }) {
  return (
    <Link
      to={`/album/${album.id}`}
      className="card-interactive group w-[110px] sm:w-[180px] flex-shrink-0 overflow-hidden"
    >
      <div className="relative aspect-square overflow-hidden">
        <CoverArt src={album.cover} title={album.name} className="group-hover:scale-105 transition-transform duration-300" />
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors" />
        <div className="absolute bottom-2 right-2 w-9 h-9 rounded-full bg-primary-500 text-white flex items-center justify-center shadow-lg opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300">
          <Play className="w-4 h-4 ml-0.5" />
        </div>
      </div>
      <div className="p-3">
        <p className="text-sm font-semibold text-surface-900 truncate">{album.name}</p>
        <p className="text-xs text-surface-500 truncate mt-0.5">{album.artist}</p>
      </div>
    </Link>
  );
}

/* ===== 区块标题 ===== */
function SectionTitle({ icon, title, link }: { icon?: React.ReactNode; title: string; link?: string }) {
  return (
    <div className="flex items-center justify-between mb-4">
      <h2 className="flex items-center gap-2 text-lg font-bold text-surface-900">
        {icon}
        {title}
      </h2>
      {link && (
        <Link to={link} className="flex items-center gap-0.5 text-sm text-surface-400 hover:text-primary-600 transition-colors">
          更多 <ChevronRight className="w-4 h-4" />
        </Link>
      )}
    </div>
  );
}

/* ===== 热门歌曲行 ===== */
function TrackRow({ track, index }: { track: any; index: number }) {
  const { play } = usePlayerStore();
  const { user, isLoggedIn, addFavoriteTrack, removeFavoriteTrack } = useUserStore();
  const isFav = !!user?.favorites.tracks.includes(track.id);

  const handlePlay = (e: React.MouseEvent) => {
    e.preventDefault();
    play(track, { x: e.clientX, y: e.clientY });
  };

  const handleFav = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isLoggedIn) return;
    if (isFav) {
      removeFavoriteTrack(track.id);
    } else {
      addFavoriteTrack(track.id);
    }
  };

  return (
    <div
      className="group flex items-center gap-4 px-3 py-2.5 rounded-xl hover:bg-white cursor-pointer transition-colors"
      onClick={handlePlay}
    >
      <span className="w-6 text-center text-sm font-medium text-surface-400 tabular-nums">{index + 1}</span>
      <div className="w-10 h-10 rounded-lg overflow-hidden flex-shrink-0">
        <CoverArt src={track.cover} title={track.name} textClassName="text-base" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-surface-900 truncate group-hover:text-primary-600 transition-colors">
          {track.name}
        </p>
        <p className="text-xs text-surface-400 truncate">
          {track.artist} · {track.albumName}
        </p>
      </div>
      <span className="text-xs text-surface-400 tabular-nums hidden sm:block">
        {formatTime(track.duration)}
      </span>
      {/* 下载 */}
      <div className="opacity-0 group-hover:opacity-100 transition-opacity">
        <DownloadButton track={track} />
      </div>
      {/* 红心收藏(播放键左侧) */}
      <button
        onClick={handleFav}
        title={isFav ? "取消收藏" : "收藏"}
        className={`w-8 h-8 rounded-full flex items-center justify-center transition-all duration-200 ${
          isFav
            ? "text-rose-500"
            : "text-surface-300 opacity-0 group-hover:opacity-100 hover:text-rose-500"
        }`}
      >
        <Heart className={`w-4 h-4 ${isFav ? "fill-current" : ""}`} />
      </button>
      <div className="w-8 h-8 rounded-full bg-primary-500 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
        <Play className="w-3.5 h-3.5 ml-0.5" />
      </div>
    </div>
  );
}

export function HomePage() {
  const { getTopAlbums, getNewAlbums, getHotTracks, artists, getTrackById } = useAlbumStore();
  // 每次进入页面随机刷新热门专辑/新碟(只展示有封面的专辑)
  const [shuffled, setShuffled] = useState<{ top: Album[]; fresh: Album[] } | null>(null);
  const { publicPlaylists, loadPublicPlaylists } = usePlaylistStore();

  useEffect(() => {
    const withCover = (list: Album[]) => list.filter((a) => a.cover);
    const shuffle = (list: Album[]) => [...list].sort(() => Math.random() - 0.5);
    setShuffled({
      top: shuffle(withCover(getTopAlbums(100))).slice(0, 8),
      fresh: shuffle(withCover(getNewAlbums(100))).slice(0, 8),
    });
    // 加载公开歌单(服务器按播放量倒序)
    loadPublicPlaylists();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const topAlbums = shuffled?.top ?? [];
  const newAlbums = shuffled?.fresh ?? [];
  const hotTracks = getHotTracks(10);
  const featuredArtists = artists.slice(0, 6);
  // 首页歌单推荐:播放量优先(服务器已排序),最多展示 8 个
  const recommendPlaylists = publicPlaylists.slice(0, 8);

  return (
    <div className="pt-4 space-y-10">
      <Banner />

      {/* 私人漫游入口:智能推荐(召回+排序+场景) */}
      <section>
        <Link
          to="/radio"
          className="group relative block overflow-hidden rounded-3xl p-5 sm:p-6 text-white"
          style={{
            background: "linear-gradient(135deg, #7c3aed 0%, #db2777 55%, #f59e0b 120%)",
          }}
        >
          <div className="absolute -top-14 -right-14 w-48 h-48 rounded-full bg-white/10 blur-2xl group-hover:scale-125 transition-transform duration-500" />
          <div className="relative z-10 flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center flex-shrink-0">
              <Radio className="w-6 h-6" />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-lg font-bold">私人漫游</h2>
              <p className="text-xs text-white/80 mt-0.5 truncate">根据你的收藏智能推荐,运动/助眠/雨天随心切换</p>
            </div>
            <span className="flex items-center gap-1 text-sm font-medium flex-shrink-0 opacity-80 group-hover:opacity-100 transition-opacity">
              进入漫游 <ChevronRight className="w-4 h-4" />
            </span>
          </div>
        </Link>
      </section>

      {/* 歌单推荐:大家公开的歌单,播放量多的优先展示 */}
      {recommendPlaylists.length > 0 && (
        <section>
          <SectionTitle
            icon={<ListMusic className="w-5 h-5 text-primary-500" />}
            title="歌单推荐"
            link="/playlists"
          />
          <div className="flex gap-4 overflow-x-auto scrollbar-hide pb-2 -mx-1 px-1">
            {recommendPlaylists.map((pl) => {
              const coverTrack = pl.trackIds
                .map((id) => getTrackById(id))
                .find((t): t is NonNullable<typeof t> => !!t);
              return (
                <Link
                  key={pl.id}
                  to="/playlists"
                  className="w-36 sm:w-44 flex-shrink-0 card-interactive group overflow-hidden"
                >
                  <div className="relative aspect-square overflow-hidden">
                    <CoverArt
                      src={coverTrack?.cover || pl.cover}
                      title={pl.name}
                      className="group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
                    <span className="absolute top-2 left-2 flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-black/40 backdrop-blur text-[10px] text-white">
                      <Globe className="w-2.5 h-2.5" /> {pl.playCount || 0} 播放
                    </span>
                  </div>
                  <div className="p-2.5">
                    <p className="text-xs font-semibold text-surface-900 truncate group-hover:text-primary-600 transition-colors">
                      {pl.name}
                    </p>
                    <p className="text-[11px] text-surface-400 mt-0.5 truncate">
                      {pl.creatorName} · 收藏 {pl.favoriteCount || 0}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* 热门专辑 */}
      <section>
        <SectionTitle icon={<TrendingUp className="w-5 h-5 text-primary-500" />} title="热门专辑" link="/album" />
        <div className="flex gap-4 overflow-x-auto scrollbar-hide pb-2 -mx-1 px-1">
          {topAlbums.map((album) => (
            <AlbumCard key={album.id} album={album} />
          ))}
        </div>
      </section>

      {/* 新碟速递 */}
      <section>
        <SectionTitle icon={<Sparkles className="w-5 h-5 text-primary-500" />} title="新碟速递" link="/album" />
        <div className="flex gap-4 overflow-x-auto scrollbar-hide pb-2 -mx-1 px-1">
          {newAlbums.map((album) => (
            <AlbumCard key={album.id} album={album} />
          ))}
        </div>
      </section>

      {/* 热门歌曲 */}
      <section>
        <SectionTitle icon={<Play className="w-5 h-5 text-primary-500" />} title="热门歌曲" link="/ranking" />
        <div className="bg-surface-100/60 rounded-2xl p-3">
          {hotTracks.map((track, i) => (
            <TrackRow key={track.id} track={track} index={i} />
          ))}
        </div>
      </section>

      {/* 歌手专区 */}
      <section>
        <SectionTitle icon={<Mic2 className="w-5 h-5 text-primary-500" />} title="歌手专区" link="/artist" />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {featuredArtists.map((artist) => (
            <Link
              key={artist.id}
              to={`/artist/${artist.id}`}
              className="card-interactive group flex flex-col items-center p-4"
            >
              <div className="w-20 h-20 rounded-full overflow-hidden mb-3">
                <CoverArt src={artist.avatar} title={artist.name} textClassName="text-3xl" />
              </div>
              <p className="text-sm font-semibold text-surface-900 group-hover:text-primary-600 transition-colors">
                {artist.name}
              </p>
              <p className="text-xs text-surface-400 mt-1">
                {(artist.fans / 10000).toFixed(0)}万粉丝
              </p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
