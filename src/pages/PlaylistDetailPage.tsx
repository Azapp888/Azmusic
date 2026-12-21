import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Play,
  Pause,
  Heart,
  Globe,
  Lock,
  ListMusic,
  ArrowLeft,
  Plus,
  Trash2,
  X,
  Search,
} from "lucide-react";
import { usePlaylistStore, useAlbumStore, useUserStore, usePlayerStore } from "@/stores";
import { CoverArt } from "@/components/common/CoverArt";
import { DownloadButton } from "@/components/common/DownloadButton";
import { Modal } from "@/components/common/Modal";
import { formatTime } from "@/lib/utils";
import type { Track } from "@/types";

/**
 * 歌单详情页
 * - 展示歌单信息与歌曲列表,点击歌曲即可播放(播放量+1)
 * - 自己的歌单可添加本站歌曲、移除歌曲、编辑信息
 * - 公开歌单可被收藏
 */
export function PlaylistDetailPage() {
  const { id = "" } = useParams();
  const {
    currentPlaylist,
    loadPlaylistById,
    updatePlaylist,
    deletePlaylist,
    toggleFavorite,
    favoritePlaylistIds,
    incrementPlayCount,
  } = usePlaylistStore();
  const { getTrackById, tracks } = useAlbumStore();
  const { user, isLoggedIn } = useUserStore();
  const { play, currentTrack, isPlaying, togglePlay } = usePlayerStore();

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  // 添加歌曲弹窗
  const [addOpen, setAddOpen] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const pl = await loadPlaylistById(id);
      if (!cancelled) {
        if (!pl) setNotFound(true);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (loading) {
    return <div className="py-24 text-center text-surface-400">加载中...</div>;
  }

  if (notFound || !currentPlaylist) {
    return (
      <div className="max-w-md mx-auto py-24 text-center">
        <p className="text-5xl mb-4">🎵</p>
        <p className="text-sm text-surface-500 mb-6">歌单不存在或已被删除</p>
        <Link to="/playlists" className="btn-primary gap-2">
          <ArrowLeft className="w-4 h-4" /> 返回歌单广场
        </Link>
      </div>
    );
  }

  const pl = currentPlaylist;
  const plTracks = pl.trackIds
    .map((tid) => getTrackById(tid))
    .filter((t): t is NonNullable<typeof t> => !!t);
  const isMine = !!user && user.uid === pl.creatorId;
  const isFav = favoritePlaylistIds.includes(pl.id);
  const isCurrentInPl = currentTrack && plTracks.some((t) => t.id === currentTrack.id);

  const handlePlayTrack = (track: Track) => {
    if (isCurrentInPl && track.id === currentTrack?.id) {
      togglePlay();
      return;
    }
    incrementPlayCount(pl.id);
    play(track);
  };

  const handlePlayAll = () => {
    if (plTracks.length === 0) return;
    incrementPlayCount(pl.id);
    play(plTracks[0]);
  };

  const handleRemoveTrack = async (trackId: string) => {
    if (!isMine) return;
    if (!window.confirm("确定从歌单移除这首歌吗？")) return;
    await updatePlaylist(pl.id, { trackIds: pl.trackIds.filter((tid) => tid !== trackId) });
  };

  const handleDelete = async () => {
    if (!isMine) return;
    if (!window.confirm(`确定删除歌单「${pl.name}」吗？此操作不可恢复。`)) return;
    const ok = await deletePlaylist(pl.id);
    if (ok) window.location.href = "/user?tab=playlists";
  };

  // 添加歌曲:搜索过滤
  const filteredTracks = keyword.trim()
    ? tracks.filter(
        (t) =>
          !pl.trackIds.includes(t.id) &&
          (t.name.toLowerCase().includes(keyword.trim().toLowerCase()) ||
            t.artist.toLowerCase().includes(keyword.trim().toLowerCase())),
      )
    : tracks.filter((t) => !pl.trackIds.includes(t.id));

  const toggleSelect = (trackId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(trackId)) next.delete(trackId);
      else next.add(trackId);
      return next;
    });
  };

  const handleAddSelected = async () => {
    if (selectedIds.size === 0) return;
    const merged = [...new Set([...pl.trackIds, ...selectedIds])];
    const ok = await updatePlaylist(pl.id, { trackIds: merged });
    if (ok) {
      setAddOpen(false);
      setSelectedIds(new Set());
      setKeyword("");
    }
  };

  const handleFav = () => {
    if (!isLoggedIn || !user) return;
    toggleFavorite(pl.id, user.uid, !isFav);
  };

  return (
    <div className="space-y-6">
      {/* 返回 + 歌单头部 */}
      <div>
        <Link
          to="/playlists"
          className="inline-flex items-center gap-1 text-sm text-surface-400 hover:text-primary-600 transition-colors mb-4"
        >
          <ArrowLeft className="w-4 h-4" /> 歌单广场
        </Link>
        <div className="card p-6 flex flex-col sm:flex-row items-start sm:items-center gap-5">
          <div className="w-32 h-32 sm:w-40 sm:h-40 rounded-2xl overflow-hidden flex-shrink-0 shadow-lg">
            <CoverArt src={plTracks[0]?.cover || pl.cover} title={pl.name} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-2">
              {pl.isPublic ? (
                <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-600">
                  <Globe className="w-3 h-3" /> 公开
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-surface-100 text-surface-500">
                  <Lock className="w-3 h-3" /> 私密
                </span>
              )}
              <span className="text-[11px] text-surface-400">{pl.creatorName || "用户"}</span>
            </div>
            <h1 className="text-2xl font-bold text-surface-900 mb-2">{pl.name}</h1>
            {pl.description && <p className="text-sm text-surface-500 mb-3">{pl.description}</p>}
            <p className="text-xs text-surface-400 mb-4">
              {plTracks.length} 首歌曲 · 播放 {pl.playCount} · 收藏 {pl.favoriteCount || 0}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={handlePlayAll} disabled={plTracks.length === 0} className="btn-primary gap-2">
                <Play className="w-4 h-4" /> 播放全部
              </button>
              {isLoggedIn && (
                <button
                  onClick={handleFav}
                  disabled={isMine}
                  title={isMine ? "不能收藏自己的歌单" : isFav ? "取消收藏" : "收藏歌单"}
                  className={`gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors disabled:opacity-40 ${
                    isFav
                      ? "bg-rose-50 text-rose-500"
                      : "bg-surface-100 text-surface-600 hover:bg-rose-50 hover:text-rose-500"
                  }`}
                >
                  <Heart className={`w-4 h-4 ${isFav ? "fill-current" : ""}`} />
                  {isFav ? "已收藏" : "收藏"}
                </button>
              )}
              {isMine && (
                <button onClick={handleDelete} className="gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-red-50 text-red-500 hover:bg-red-100 transition-colors">
                  <Trash2 className="w-4 h-4" /> 删除歌单
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 歌曲列表 */}
      <div className="bg-white rounded-2xl shadow-card overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b border-surface-100">
          <span className="text-sm font-semibold text-surface-700">
            <ListMusic className="w-4 h-4 inline mr-1.5 text-primary-500" />
            歌曲列表 ({plTracks.length})
          </span>
          {isMine && (
            <button
              onClick={() => setAddOpen(true)}
              className="gap-1.5 px-3 py-1.5 rounded-lg bg-primary-50 text-primary-600 text-sm font-medium hover:bg-primary-100 transition-colors"
            >
              <Plus className="w-4 h-4" /> 添加歌曲
            </button>
          )}
        </div>
        {plTracks.length === 0 ? (
          <div className="py-16 text-center text-surface-400">
            <p className="text-4xl mb-3">🎧</p>
            <p className="text-sm">{isMine ? "歌单还是空的,点「添加歌曲」加入本站歌曲吧" : "这个歌单还没有歌曲"}</p>
          </div>
        ) : (
          plTracks.map((track, index) => {
            const isCurrent = track.id === currentTrack?.id;
            return (
              <div
                key={track.id}
                className={`group flex items-center gap-4 px-5 py-3 transition-colors cursor-pointer ${
                  isCurrent ? "bg-primary-50" : "hover:bg-surface-50"
                }`}
                onClick={() => handlePlayTrack(track)}
              >
                <span className={`w-6 text-center text-sm tabular-nums ${isCurrent ? "text-primary-600 font-bold" : "text-surface-400"}`}>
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
                  <CoverArt src={track.cover} title={track.name} textClassName="text-base" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className={`text-sm font-medium truncate ${isCurrent ? "text-primary-600" : "text-surface-900"}`}>
                    {track.name}
                  </p>
                  <p className="text-xs text-surface-400 truncate">
                    {track.artist} · {track.albumName}
                  </p>
                </div>
                <span className="text-xs text-surface-400 tabular-nums hidden sm:block">
                  {formatTime(track.duration)}
                </span>
                <DownloadButton track={track} />
                {isMine && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveTrack(track.id);
                    }}
                    title="从歌单移除"
                    className="p-1.5 rounded-lg text-surface-300 hover:text-red-500 hover:bg-red-50 transition-colors opacity-0 group-hover:opacity-100"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* 添加本站歌曲弹窗 */}
      <Modal
        isOpen={addOpen}
        onClose={() => {
          setAddOpen(false);
          setSelectedIds(new Set());
          setKeyword("");
        }}
        title="添加本站歌曲"
        maxWidth="max-w-2xl"
      >
        <div className="p-6 space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-surface-400" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜索歌曲名 / 歌手..."
              className="w-full pl-9 pr-4 py-2 rounded-full bg-surface-100 text-sm focus:bg-white focus:border-primary-300 focus:outline-none focus:ring-2 focus:ring-primary-100 transition-all border border-transparent"
            />
          </div>
          <div className="max-h-[40vh] overflow-y-auto -mx-2 px-2">
            {filteredTracks.length === 0 ? (
              <p className="py-10 text-center text-sm text-surface-400">
                {plTracks.length === tracks.length ? "本站歌曲都已加入歌单" : "没有匹配的歌曲"}
              </p>
            ) : (
              filteredTracks.map((track) => {
                const selected = selectedIds.has(track.id);
                return (
                  <label
                    key={track.id}
                    className={`flex items-center gap-3 px-3 py-2 rounded-xl cursor-pointer transition-colors ${
                      selected ? "bg-primary-50" : "hover:bg-surface-50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => toggleSelect(track.id)}
                      className="accent-primary-600 w-4 h-4"
                    />
                    <div className="w-9 h-9 rounded-lg overflow-hidden flex-shrink-0">
                      <CoverArt src={track.cover} title={track.name} textClassName="text-sm" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-surface-900 truncate">{track.name}</p>
                      <p className="text-xs text-surface-400 truncate">
                        {track.artist} · {track.albumName}
                      </p>
                    </div>
                    <span className="text-xs text-surface-400 tabular-nums">{formatTime(track.duration)}</span>
                  </label>
                );
              })
            )}
          </div>
          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-surface-400">已选 {selectedIds.size} 首</span>
            <div className="flex gap-2">
              <button onClick={() => setAddOpen(false)} className="btn-ghost">
                取消
              </button>
              <button onClick={handleAddSelected} disabled={selectedIds.size === 0} className="btn-primary">
                <Plus className="w-4 h-4" /> 加入歌单
              </button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
