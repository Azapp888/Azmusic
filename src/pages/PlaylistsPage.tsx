import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Heart, ListMusic, Globe } from "lucide-react";
import { usePlaylistStore, useAlbumStore, useUserStore } from "@/stores";
import { CoverArt } from "@/components/common/CoverArt";

/**
 * 歌单广场:浏览大家公开的歌单,可收藏、可播放。
 * 公开歌单按播放量倒序展示(播放量多的优先)。
 */
export function PlaylistsPage() {
  const { publicPlaylists, favoritePlaylistIds, loadPublicPlaylists, loadFavoritePlaylists, toggleFavorite } =
    usePlaylistStore();
  const { getTrackById } = useAlbumStore();
  const { user, isLoggedIn } = useUserStore();
  const navigate = useNavigate();

  useEffect(() => {
    loadPublicPlaylists();
    if (isLoggedIn && user) {
      loadFavoritePlaylists(user.uid);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn, user?.uid]);

  const handleFav = (playlistId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isLoggedIn || !user) return;
    const isFav = favoritePlaylistIds.includes(playlistId);
    toggleFavorite(playlistId, user.uid, !isFav);
  };

  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <ListMusic className="w-6 h-6 text-primary-500" />
        <h1 className="text-2xl font-bold text-surface-900">歌单广场</h1>
      </div>
      <p className="text-sm text-surface-500 mb-6">
        大家都在听 · 公开歌单按播放量排序,遇见喜欢的歌单可以收藏
        {!isLoggedIn && (
          <Link to="/login" className="text-primary-600 hover:underline ml-1">
            登录后收藏
          </Link>
        )}
      </p>

      {publicPlaylists.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-card py-20 text-center text-surface-400">
          <p className="text-5xl mb-4">🎶</p>
          <p className="text-sm">还没有公开歌单,快去「我的」创建并公开第一个歌单吧</p>
          <Link to="/user?tab=playlists" className="text-sm text-primary-600 hover:underline mt-3 inline-block">
            去创建歌单 →
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-[repeat(auto-fill,180px)] gap-2 sm:gap-4">
          {publicPlaylists.map((pl) => {
            const tracks = pl.trackIds
              .map((id) => getTrackById(id))
              .filter((t): t is NonNullable<typeof t> => !!t);
            const isFav = favoritePlaylistIds.includes(pl.id);
            return (
              <div key={pl.id} className="card-interactive group overflow-hidden">
                <div
                  className="relative aspect-square overflow-hidden cursor-pointer"
                  onClick={() => navigate(`/playlist/${pl.id}`)}
                  title="打开歌单"
                >
                  <CoverArt
                    src={tracks[0]?.cover || pl.cover}
                    title={pl.name}
                    className="group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors" />
                  <span className="absolute top-2 left-2 flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-black/40 backdrop-blur text-[10px] text-white">
                    <Globe className="w-2.5 h-2.5" /> {pl.playCount || 0}
                  </span>
                  <button
                    onClick={(e) => handleFav(pl.id, e)}
                    title={isFav ? "取消收藏" : "收藏歌单"}
                    className={`absolute bottom-2 right-2 p-1.5 rounded-full backdrop-blur transition-colors ${
                      isFav ? "text-rose-500 bg-white/80" : "text-white bg-black/30 hover:bg-black/50"
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isFav ? "fill-current" : ""}`} />
                  </button>
                </div>
                <div className="p-3">
                  <Link
                    to={`/playlist/${pl.id}`}
                    className="block text-sm font-semibold text-surface-900 truncate group-hover:text-primary-600 transition-colors"
                  >
                    {pl.name}
                  </Link>
                  <p className="text-xs text-surface-400 mt-0.5 truncate">
                    {pl.creatorName} · {tracks.length} 首
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 提示:点击封面或歌名打开歌单 */}
      <p className="text-xs text-surface-400 mt-6 text-center">点击歌单封面或名称即可打开歌单</p>
    </div>
  );
}
