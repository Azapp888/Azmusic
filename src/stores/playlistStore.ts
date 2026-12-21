import { create } from "zustand";
import type { Playlist } from "@/types";

// 数据后端地址(与 albumStore 一致,指向 azmusicservice.azayu.top)
const DATA_API_BASE = import.meta.env.VITE_DATA_URL || "https://azmusicservice.azayu.top";

interface PlaylistState {
  myPlaylists: Playlist[]; // 我的歌单
  publicPlaylists: Playlist[]; // 公开歌单(按播放量倒序)
  favoritePlaylistIds: string[]; // 我收藏的歌单 id
  currentPlaylist: Playlist | null; // 当前查看的歌单详情
  loaded: boolean;

  loadMyPlaylists: (creatorId: string) => Promise<void>;
  loadPublicPlaylists: () => Promise<void>;
  loadFavoritePlaylists: (userId: string) => Promise<void>;
  loadPlaylistById: (id: string) => Promise<Playlist | null>;
  createPlaylist: (data: {
    creatorId: string;
    creatorName: string;
    name: string;
    description?: string;
    isPublic?: boolean;
    trackIds?: string[];
  }) => Promise<Playlist | null>;
  updatePlaylist: (id: string, patch: Partial<Playlist>) => Promise<Playlist | null>;
  deletePlaylist: (id: string) => Promise<boolean>;
  toggleFavorite: (playlistId: string, userId: string, favorite: boolean) => Promise<boolean>;
  incrementPlayCount: (playlistId: string) => void;
  refreshAll: (creatorId: string, userId: string) => Promise<void>;
}

export const usePlaylistStore = create<PlaylistState>((set, get) => ({
  myPlaylists: [],
  publicPlaylists: [],
  favoritePlaylistIds: [],
  currentPlaylist: null,
  loaded: false,

  // 单个歌单详情
  loadPlaylistById: async (id) => {
    try {
      const res = await fetch(`${DATA_API_BASE}/api/azmusic/playlists/${encodeURIComponent(id)}`);
      if (!res.ok) return null;
      const data = await res.json();
      if (data?.ok && data.playlist) {
        set({ currentPlaylist: data.playlist });
        return data.playlist;
      }
      return null;
    } catch {
      return null;
    }
  },

  // 我的歌单
  loadMyPlaylists: async (creatorId) => {
    try {
      const res = await fetch(`${DATA_API_BASE}/api/azmusic/playlists?creatorId=${encodeURIComponent(creatorId)}`);
      if (!res.ok) return;
      const data = await res.json();
      if (data?.ok && Array.isArray(data.playlists)) {
        set({ myPlaylists: data.playlists });
      }
    } catch {
      /* ignore */
    }
  },

  // 公开歌单(服务器已按播放量倒序)
  loadPublicPlaylists: async () => {
    try {
      const res = await fetch(`${DATA_API_BASE}/api/azmusic/playlists?public=1`);
      if (!res.ok) return;
      const data = await res.json();
      if (data?.ok && Array.isArray(data.playlists)) {
        set({ publicPlaylists: data.playlists });
      }
    } catch {
      /* ignore */
    }
  },

  // 我收藏的歌单
  loadFavoritePlaylists: async (userId) => {
    try {
      const res = await fetch(
        `${DATA_API_BASE}/api/azmusic/playlists/favorites/${encodeURIComponent(userId)}`,
      );
      if (!res.ok) return;
      const data = await res.json();
      if (data?.ok && Array.isArray(data.playlists)) {
        set({ favoritePlaylistIds: data.playlists.map((p: Playlist) => p.id) });
      }
    } catch {
      /* ignore */
    }
  },

  // 创建歌单
  createPlaylist: async (data) => {
    try {
      const res = await fetch(`${DATA_API_BASE}/api/azmusic/playlists`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) return null;
      const json = await res.json();
      if (json?.ok && json.playlist) {
        set({ myPlaylists: [json.playlist, ...get().myPlaylists] });
        return json.playlist;
      }
      return null;
    } catch {
      return null;
    }
  },

  // 更新歌单
  updatePlaylist: async (id, patch) => {
    try {
      const res = await fetch(`${DATA_API_BASE}/api/azmusic/playlists/${encodeURIComponent(id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) return null;
      const json = await res.json();
      if (json?.ok && json.playlist) {
        const updated = json.playlist;
        set({
          myPlaylists: get().myPlaylists.map((p) => (p.id === id ? updated : p)),
          publicPlaylists: get().publicPlaylists.map((p) => (p.id === id ? updated : p)),
        });
        return updated;
      }
      return null;
    } catch {
      return null;
    }
  },

  // 删除歌单
  deletePlaylist: async (id) => {
    try {
      const res = await fetch(`${DATA_API_BASE}/api/azmusic/playlists/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) return false;
      const json = await res.json();
      if (json?.ok) {
        set({
          myPlaylists: get().myPlaylists.filter((p) => p.id !== id),
          publicPlaylists: get().publicPlaylists.filter((p) => p.id !== id),
          favoritePlaylistIds: get().favoritePlaylistIds.filter((pid) => pid !== id),
        });
        return true;
      }
      return false;
    } catch {
      return false;
    }
  },

  // 收藏/取消收藏
  toggleFavorite: async (playlistId, userId, favorite) => {
    try {
      const res = await fetch(
        `${DATA_API_BASE}/api/azmusic/playlists/${encodeURIComponent(playlistId)}/favorite`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId, favorite }),
        },
      );
      if (!res.ok) return false;
      const json = await res.json();
      if (json?.ok) {
        const ids = new Set(get().favoritePlaylistIds);
        if (favorite) ids.add(playlistId);
        else ids.delete(playlistId);
        set({ favoritePlaylistIds: [...ids] });
        // 同步公开歌单的收藏数
        set({
          publicPlaylists: get().publicPlaylists.map((p) =>
            p.id === playlistId ? { ...p, favoriteCount: json.favoriteCount ?? p.favoriteCount } : p,
          ),
        });
        return true;
      }
      return false;
    } catch {
      return false;
    }
  },

  // 播放量+1(乐观更新,失败静默)
  incrementPlayCount: (playlistId) => {
    fetch(`${DATA_API_BASE}/api/azmusic/playlists/${encodeURIComponent(playlistId)}/play`, {
      method: "POST",
    }).catch(() => {});
    set({
      publicPlaylists: get().publicPlaylists.map((p) =>
        p.id === playlistId ? { ...p, playCount: (p.playCount || 0) + 1 } : p,
      ),
      myPlaylists: get().myPlaylists.map((p) =>
        p.id === playlistId ? { ...p, playCount: (p.playCount || 0) + 1 } : p,
      ),
    });
  },

  // 登录后一次性加载全部歌单数据
  refreshAll: async (creatorId, userId) => {
    await Promise.all([
      get().loadMyPlaylists(creatorId),
      get().loadPublicPlaylists(),
      get().loadFavoritePlaylists(userId),
    ]);
    set({ loaded: true });
  },
}));
