import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { Play, Pause, Zap, Moon, CloudRain, Radio, RefreshCw, Headphones } from "lucide-react";
import { useUserStore, usePlayerStore } from "@/stores";
import { CoverArt } from "@/components/common/CoverArt";
import { DownloadButton } from "@/components/common/DownloadButton";
import { formatTime } from "@/lib/utils";
import type { Track } from "@/types";

// 数据后端地址(与 albumStore 一致,指向 azmusicservice.azayu.top)
const DATA_API_BASE = import.meta.env.VITE_DATA_URL || "https://azmusicservice.azayu.top";

type SceneKey = "default" | "sport" | "sleep" | "rain";

interface RecTrack {
  id: string;
  name: string;
  artist: string;
  artistId: string;
  albumId: string;
  albumName: string;
  cover: string;
  duration: number;
  playCount: number;
  audioUrl: string;
  fileId: string;
  score: number;
}

const SCENES: Array<{ key: SceneKey; label: string; icon: React.ReactNode; desc: string }> = [
  { key: "default", label: "随心漫游", icon: <Radio className="w-4 h-4" />, desc: "综合你的口味,推荐大家都在听的好歌" },
  { key: "sport", label: "运动", icon: <Zap className="w-4 h-4" />, desc: "节奏强劲,电子/摇滚/嘻哈为主" },
  { key: "sleep", label: "助眠", icon: <Moon className="w-4 h-4" />, desc: "舒缓安静,纯音乐/古典/民谣为主" },
  { key: "rain", label: "雨天", icon: <CloudRain className="w-4 h-4" />, desc: "适合雨天的氛围,民谣/古风/纯音乐为主" },
];

/**
 * 私人漫游:智能推荐(召回+排序+场景过滤)
 * - 服务端基于用户收藏圈定候选 → 同专辑/同歌手/同分类扩展 → 新歌优先+播放量加权排序
 * - 支持场景切换: 随心/运动/助眠/雨天
 */
export function PrivateRadioPage() {
  const { user, isLoggedIn } = useUserStore();
  const { play, currentTrack, isPlaying, togglePlay } = usePlayerStore();

  const [scene, setScene] = useState<SceneKey>("default");
  const [tracks, setTracks] = useState<RecTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadRecommend = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${DATA_API_BASE}/api/azmusic/private-radio`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: isLoggedIn && user ? user.uid : "",
          scene,
          limit: 30,
        }),
      });
      if (!res.ok) {
        setError("推荐服务暂时不可用");
        setTracks([]);
        return;
      }
      const data = await res.json();
      if (data?.ok && Array.isArray(data.tracks)) {
        setTracks(data.tracks);
      } else {
        setTracks([]);
      }
    } catch {
      setError("网络异常,请稍后重试");
      setTracks([]);
    } finally {
      setLoading(false);
    }
  }, [scene, isLoggedIn, user?.uid]);

  useEffect(() => {
    loadRecommend();
  }, [loadRecommend]);

  const switchScene = (key: SceneKey) => {
    setScene(key);
  };

  const handlePlay = (rec: RecTrack) => {
    const track: Track = {
      id: rec.id,
      name: rec.name,
      artist: rec.artist,
      artistId: rec.artistId,
      albumId: rec.albumId,
      albumName: rec.albumName,
      duration: rec.duration,
      audioUrl: rec.audioUrl,
      fileId: rec.fileId || undefined,
      cover: rec.cover,
    };
    if (currentTrack?.id === rec.id) {
      togglePlay();
      return;
    }
    play(track);
  };

  return (
    <div className="space-y-6">
      {/* 头部 */}
      <div className="relative overflow-hidden rounded-3xl p-6 sm:p-8 text-white"
        style={{
          background: "linear-gradient(135deg, #7c3aed 0%, #db2777 55%, #f59e0b 120%)",
        }}
      >
        <div className="absolute -top-16 -right-16 w-64 h-64 rounded-full bg-white/10 blur-2xl" />
        <div className="relative z-10 flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center">
            <Radio className="w-8 h-8" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">私人漫游</h1>
            <p className="text-sm text-white/80 mt-1">
              {isLoggedIn ? `${user?.nickname} 专属 · 根据你的收藏智能推荐` : "未登录 · 按全站热度推荐,登录后更懂你"}
            </p>
          </div>
        </div>
      </div>

      {/* 场景选择 */}
      <div className="flex gap-2 overflow-x-auto scrollbar-hide">
        {SCENES.map((s) => (
          <button
            key={s.key}
            onClick={() => switchScene(s.key)}
            className={`flex-shrink-0 flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium transition-all duration-200 ${
              scene === s.key
                ? "bg-gradient-to-r from-primary-500 to-primary-600 text-white shadow-md"
                : "bg-white text-surface-600 hover:bg-surface-100 shadow-sm"
            }`}
          >
            {s.icon}
            {s.label}
          </button>
        ))}
      </div>
      <p className="text-xs text-surface-400 -mt-2">
        {SCENES.find((s) => s.key === scene)?.desc}
      </p>

      {/* 刷新按钮 */}
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-lg font-bold text-surface-900">
          <Headphones className="w-5 h-5 text-primary-500" />
          为你推荐
        </h2>
        <button
          onClick={loadRecommend}
          disabled={loading}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium bg-surface-100 text-surface-600 hover:bg-primary-50 hover:text-primary-600 transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          换一批
        </button>
      </div>

      {/* 推荐列表 */}
      {error ? (
        <div className="bg-white rounded-2xl shadow-card py-16 text-center text-surface-400">
          <p className="text-4xl mb-3">😵</p>
          <p className="text-sm">{error}</p>
        </div>
      ) : loading ? (
        <div className="bg-white rounded-2xl shadow-card py-16 text-center text-surface-400">
          <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-3 text-primary-500" />
          <p className="text-sm">正在为你挑选歌曲...</p>
        </div>
      ) : tracks.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-card py-16 text-center text-surface-400">
          <p className="text-4xl mb-3">🎵</p>
          <p className="text-sm">暂时没有可推荐的歌曲,换个场景试试</p>
          <Link to="/" className="text-sm text-primary-600 hover:underline mt-3 inline-block">
            去发现更多音乐 →
          </Link>
        </div>
      ) : (
        <div className="bg-white rounded-2xl shadow-card overflow-hidden">
          {tracks.map((rec, index) => {
            const isCurrent = rec.id === currentTrack?.id;
            return (
              <div
                key={rec.id}
                className={`group flex items-center gap-4 px-4 sm:px-5 py-3 transition-colors cursor-pointer ${
                  isCurrent ? "bg-primary-50" : "hover:bg-surface-50"
                }`}
                onClick={() => handlePlay(rec)}
              >
                <span className={`w-7 text-center text-sm font-bold tabular-nums ${isCurrent ? "text-primary-600" : "text-surface-300"}`}>
                  {isCurrent ? (
                    isPlaying ? (
                      <Pause className="w-4 h-4 inline text-primary-500" />
                    ) : (
                      <Play className="w-4 h-4 inline text-primary-500" />
                    )
                  ) : (
                    index + 1
                  )}
                </span>
                <div className="w-10 h-10 rounded-lg overflow-hidden flex-shrink-0">
                  <CoverArt src={rec.cover} title={rec.name} textClassName="text-base" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className={`text-sm font-medium truncate ${isCurrent ? "text-primary-600" : "text-surface-900"}`}>
                    {rec.name}
                  </p>
                  <p className="text-xs text-surface-400 truncate">
                    {rec.artist} · {rec.albumName}
                  </p>
                </div>
                <div className="flex items-center gap-3 flex-shrink-0">
                  <DownloadButton track={rec} />
                  <span className="hidden sm:inline text-xs text-surface-400 tabular-nums">
                    {rec.playCount || 0} 播放
                  </span>
                  <span className="text-xs text-surface-400 tabular-nums hidden md:block">
                    {formatTime(rec.duration)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
