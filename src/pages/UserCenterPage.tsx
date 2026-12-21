import { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { LogIn, Heart, Disc3, Mic2, Music, ListMusic, Plus, Trash2, Edit, Globe, Lock } from "lucide-react";
import { useUserStore, useAlbumStore, usePlayerStore, usePlaylistStore } from "@/stores";
import { CoverArt } from "@/components/common/CoverArt";
import { DownloadButton } from "@/components/common/DownloadButton";
import { Modal } from "@/components/common/Modal";
import { formatTime } from "@/lib/utils";
import type { Playlist } from "@/types";

type TabKey = "tracks" | "albums" | "artists" | "playlists";

export function UserCenterPage() {
  const { user, isLoggedIn } = useUserStore();
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState<TabKey>(searchParams.get("tab") === "favorites" ? "tracks" : "tracks");
  const { getTrackById, getAlbumById, getArtistById } = useAlbumStore();
  const { play, currentTrack, togglePlay } = usePlayerStore();
  const { myPlaylists, loadMyPlaylists, createPlaylist, updatePlaylist, deletePlaylist } = usePlaylistStore();

  // 我的歌单弹窗状态
  const [plModal, setPlModal] = useState(false);
  const [editingPl, setEditingPl] = useState<Playlist | null>(null);
  const [plName, setPlName] = useState("");
  const [plDesc, setPlDesc] = useState("");
  const [plPublic, setPlPublic] = useState(false);

  // 登录后加载我的歌单
  useEffect(() => {
    if (isLoggedIn && user) {
      loadMyPlaylists(user.uid);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn, user?.uid]);

  const openCreatePl = () => {
    setEditingPl(null);
    setPlName("");
    setPlDesc("");
    setPlPublic(false);
    setPlModal(true);
  };

  const openEditPl = (pl: Playlist) => {
    setEditingPl(pl);
    setPlName(pl.name);
    setPlDesc(pl.description);
    setPlPublic(pl.isPublic);
    setPlModal(true);
  };

  const handleSavePl = async () => {
    if (!user || !plName.trim()) return;
    if (editingPl) {
      await updatePlaylist(editingPl.id, {
        name: plName.trim(),
        description: plDesc.trim(),
        isPublic: plPublic,
      });
    } else {
      await createPlaylist({
        creatorId: user.uid,
        creatorName: user.nickname,
        name: plName.trim(),
        description: plDesc.trim(),
        isPublic: plPublic,
      });
    }
    setPlModal(false);
  };

  const handleDeletePl = async (pl: Playlist) => {
    if (!window.confirm(`确定删除歌单「${pl.name}」吗？此操作不可恢复。`)) return;
    await deletePlaylist(pl.id);
  };

  const handleTogglePublic = async (pl: Playlist) => {
    await updatePlaylist(pl.id, { isPublic: !pl.isPublic });
  };

  if (!isLoggedIn || !user) {
    return (
      <div className="max-w-md mx-auto py-24 text-center">
        <div className="w-24 h-24 mx-auto mb-6 rounded-full bg-primary-100 flex items-center justify-center">
          <Music className="w-10 h-10 text-primary-500" />
        </div>
        <h1 className="text-2xl font-bold text-surface-900">登录后查看个人中心</h1>
        <p className="text-sm text-surface-500 mt-2 mb-8">登录后可收藏歌曲、专辑和关注歌手</p>
        <Link to="/login" className="btn-primary gap-2">
          <LogIn className="w-4 h-4" />
          立即登录
        </Link>
      </div>
    );
  }

  const favTracks = user.favorites.tracks
    .map((id) => getTrackById(id))
    .filter((t): t is NonNullable<typeof t> => !!t);
  const favAlbums = user.favorites.albums
    .map((id) => getAlbumById(id))
    .filter((a): a is NonNullable<typeof a> => !!a);
  const favArtists = user.favorites.artists
    .map((id) => getArtistById(id))
    .filter((a): a is NonNullable<typeof a> => !!a);

  const TABS: Array<{ key: TabKey; label: string; icon: React.ReactNode; count: number }> = [
    { key: "tracks", label: "收藏歌曲", icon: <Music className="w-4 h-4" />, count: favTracks.length },
    { key: "albums", label: "收藏专辑", icon: <Disc3 className="w-4 h-4" />, count: favAlbums.length },
    { key: "artists", label: "关注歌手", icon: <Mic2 className="w-4 h-4" />, count: favArtists.length },
    { key: "playlists", label: "我的歌单", icon: <ListMusic className="w-4 h-4" />, count: myPlaylists.length },
  ];

  return (
    <div className="space-y-6">
      {/* 资料卡 */}
      <div className="card p-6 flex items-center gap-5">
        <img
          src={user.avatar || "/favicon.svg"}
          alt={user.nickname}
          onError={(e) => {
            (e.target as HTMLImageElement).src = "/favicon.svg";
          }}
          className="w-20 h-20 rounded-full object-cover border-4 border-primary-100 shadow-md"
        />
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-surface-900">{user.nickname}</h1>
          <p className="text-sm text-surface-500 mt-1">UID: {user.uid}</p>
          <div className="flex flex-wrap gap-1.5 mt-3">
            <span className="tag-primary">🎧 音乐爱好者</span>
            <span className="tag-secondary">普通会员</span>
          </div>
        </div>
      </div>

      {/* 收藏区 */}
      <div>
        <h2 className="flex items-center gap-2 text-lg font-bold text-surface-900 mb-3">
          <Heart className="w-5 h-5 text-red-500" />
          我的收藏
        </h2>
        <div className="flex gap-2 mb-4 overflow-x-auto scrollbar-hide">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium transition-colors flex-shrink-0 ${
                tab === t.key
                  ? "bg-gradient-to-r from-primary-500 to-primary-600 text-white shadow-md"
                  : "bg-white text-surface-600 hover:bg-surface-100 shadow-sm"
              }`}
            >
              {t.icon}
              {t.label} ({t.count})
            </button>
          ))}
        </div>

        {tab === "tracks" && (
          <div className="bg-white rounded-2xl shadow-card overflow-hidden">
            {favTracks.length === 0 ? (
              <EmptyFav type="歌曲" />
            ) : (
              favTracks.map((track) => {
                const isCurrent = track.id === currentTrack?.id;
                return (
                  <div
                    key={track.id}
                    className={`group flex items-center gap-4 px-5 py-3 transition-colors cursor-pointer ${
                      isCurrent ? "bg-primary-50" : "hover:bg-surface-50"
                    }`}
                    onClick={() => {
                      if (isCurrent) {
                        togglePlay();
                      } else {
                        play(track);
                      }
                    }}
                  >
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
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === "albums" && (
          <div className="grid grid-cols-3 sm:grid-cols-[repeat(auto-fill,180px)] gap-2 sm:gap-4">
            {favAlbums.length === 0 ? (
              <div className="col-span-full">
                <EmptyFav type="专辑" />
              </div>
            ) : (
              favAlbums.map((album) => (
                <Link key={album.id} to={`/album/${album.id}`} className="card-interactive group overflow-hidden">
                  <div className="relative aspect-square overflow-hidden">
                    <CoverArt
                      src={album.cover}
                      title={album.name}
                      className="group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <div className="p-3">
                    <p className="text-sm font-semibold text-surface-900 truncate group-hover:text-primary-600 transition-colors">
                      {album.name}
                    </p>
                    <p className="text-xs text-surface-400 mt-0.5">{album.artist}</p>
                  </div>
                </Link>
              ))
            )}
          </div>
        )}

        {tab === "artists" && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {favArtists.length === 0 ? (
              <div className="col-span-full">
                <EmptyFav type="歌手" />
              </div>
            ) : (
              favArtists.map((artist) => (
                <Link
                  key={artist.id}
                  to={`/artist/${artist.id}`}
                  className="card-interactive group flex flex-col items-center p-5"
                >
                  <div className="w-20 h-20 rounded-full overflow-hidden mb-3">
                    <CoverArt src={artist.avatar} title={artist.name} textClassName="text-3xl" />
                  </div>
                  <p className="text-sm font-semibold text-surface-900 group-hover:text-primary-600 transition-colors">
                    {artist.name}
                  </p>
                  <p className="text-xs text-surface-400 mt-1">{artist.albums.length} 张专辑</p>
                </Link>
              ))
            )}
          </div>
        )}

        {tab === "playlists" && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <p className="text-sm text-surface-500">创建自己的歌单,公开后可被大家发现和收藏</p>
              <button onClick={openCreatePl} className="btn-primary gap-1.5 text-sm">
                <Plus className="w-4 h-4" />
                新建歌单
              </button>
            </div>
            {myPlaylists.length === 0 ? (
              <div className="bg-white rounded-2xl shadow-card py-16 text-center text-surface-400">
                <p className="text-4xl mb-3">🎵</p>
                <p className="text-sm">还没有创建歌单,点右上角「新建歌单」开始吧</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {myPlaylists.map((pl) => {
                  const tracks = pl.trackIds
                    .map((id) => getTrackById(id))
                    .filter((t): t is NonNullable<typeof t> => !!t);
                  return (
                    <div key={pl.id} className="card p-4 flex items-center gap-4">
                      <Link
                        to={`/playlist/${pl.id}`}
                        className="w-14 h-14 rounded-xl overflow-hidden flex-shrink-0"
                        title={pl.name}
                      >
                        <CoverArt src={tracks[0]?.cover || pl.cover} title={pl.name} textClassName="text-2xl" />
                      </Link>
                      <div className="flex-1 min-w-0">
                        <Link to={`/playlist/${pl.id}`} className="block">
                          <p className="text-sm font-bold text-surface-900 truncate hover:text-primary-600 transition-colors">
                            {pl.name}
                          </p>
                        </Link>
                        <p className="text-xs text-surface-400 mt-0.5 truncate">
                          {pl.isPublic ? (
                            <span className="inline-flex items-center gap-1 text-emerald-600">
                              <Globe className="w-3 h-3" /> 公开
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-surface-400">
                              <Lock className="w-3 h-3" /> 私密
                            </span>
                          )}
                          <span className="ml-2">{tracks.length} 首 · 播放 {pl.playCount}</span>
                        </p>
                        <div className="flex items-center gap-1 mt-1.5">
                          <button
                            onClick={() => handleTogglePublic(pl)}
                            title={pl.isPublic ? "设为私密" : "设为公开"}
                            className="p-1.5 rounded-lg text-surface-400 hover:text-primary-600 hover:bg-primary-50 transition-colors"
                          >
                            {pl.isPublic ? <Lock className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            onClick={() => openEditPl(pl)}
                            title="编辑歌单"
                            className="p-1.5 rounded-lg text-surface-400 hover:text-primary-600 hover:bg-primary-50 transition-colors"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeletePl(pl)}
                            title="删除歌单"
                            className="p-1.5 rounded-lg text-surface-400 hover:text-red-500 hover:bg-red-50 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 创建/编辑歌单弹窗 */}
      <Modal isOpen={plModal} onClose={() => setPlModal(false)} title={editingPl ? "编辑歌单" : "新建歌单"} maxWidth="max-w-md">
        <div className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-semibold text-surface-800 mb-1.5">歌单名称</label>
            <input
              type="text"
              value={plName}
              onChange={(e) => setPlName(e.target.value)}
              placeholder="输入歌单名称"
              className="input"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-surface-800 mb-1.5">歌单描述</label>
            <textarea
              value={plDesc}
              onChange={(e) => setPlDesc(e.target.value)}
              placeholder="一句话介绍这个歌单(可选)"
              rows={3}
              className="input resize-none"
            />
          </div>
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={plPublic}
              onChange={(e) => setPlPublic(e.target.checked)}
              className="accent-primary-600 w-4 h-4"
            />
            <span className="text-sm text-surface-700">公开歌单(大家可发现并收藏)</span>
          </label>
          <div className="flex gap-2 pt-2">
            <button onClick={() => setPlModal(false)} className="btn-ghost flex-1">
              取消
            </button>
            <button onClick={handleSavePl} disabled={!plName.trim()} className="btn-primary flex-1">
              保存
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function EmptyFav({ type }: { type: string }) {
  return (
    <div className="py-16 text-center text-surface-400">
      <p className="text-4xl mb-3">💜</p>
      <p className="text-sm">还没有收藏{type},去逛逛吧</p>
      <Link to="/" className="text-sm text-primary-600 hover:underline mt-2 inline-block">
        去首页发现音乐 →
      </Link>
    </div>
  );
}
