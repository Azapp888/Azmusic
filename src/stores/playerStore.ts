import { create } from "zustand";
import type { Track } from "@/types";
import { getPlayableBlobUrl } from "@/utils/fileStorage";
import { useAlbumStore } from "@/stores/albumStore";

// AZMUSIC 数据后端地址(与 albumStore 一致,指向 azmusicservice.azayu.top)
const DATA_API_BASE = import.meta.env.VITE_DATA_URL || "https://azmusicservice.azayu.top";

// 播放量上报去重:同一首歌 60 秒内只报一次,避免暂停/恢复刷量
let lastReportedTrackId = "";
let lastReportedAt = 0;
async function reportPlayCount(trackId: string) {
  const now = Date.now();
  if (trackId === lastReportedTrackId && now - lastReportedAt < 60_000) return;
  lastReportedTrackId = trackId;
  lastReportedAt = now;
  try {
    await fetch(`${DATA_API_BASE}/api/azmusic/play-count`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trackId }),
    });
    // 乐观更新本地播放量,热门榜单即时刷新
    useAlbumStore.getState().incrementTrackPlayCount(trackId);
  } catch {
    /* ignore:上报失败不影响播放 */
  }
}

interface PlayerState {
  currentTrack: Track | null;
  playlist: Track[];
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  isShuffle: boolean;
  repeatMode: "off" | "all" | "one";
  showPlaylist: boolean;
  audioElement: HTMLAudioElement | null;
  isPlayerVisible: boolean;
  clickPosition: { x: number; y: number } | null;
  showFullPlayer: boolean;

  play: (track: Track, clickPosition?: { x: number; y: number }) => void;
  playAll: (tracks: Track[], clickPosition?: { x: number; y: number }) => void;
  pause: () => void;
  resume: () => void;
  togglePlay: () => void;
  next: () => void;
  prev: () => void;
  seek: (time: number) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  toggleRepeat: () => void;
  setCurrentTime: (time: number) => void;
  setDuration: (duration: number) => void;
  addToPlaylist: (track: Track) => void;
  removeFromPlaylist: (trackId: string) => void;
  clearPlaylist: () => void;
  toggleShowPlaylist: () => void;
  initializeAudio: () => void;
  cleanupAudio: () => void;
  showPlayer: () => void;
  hidePlayer: () => void;
  toggleFullPlayer: () => void;
  setFullPlayer: (show: boolean) => void;
}

/** 设置播放源:本地缓存优先,缺失则直接用服务器 URL 流式播放(不整首下载),否则用 audioUrl */
async function applySource(audio: HTMLAudioElement, track: Track) {
  if (track.fileId) {
    try {
      const src = await getPlayableBlobUrl(track.fileId);
      if (src) {
        audio.src = src;
        return;
      }
    } catch {
      // fallback 到 audioUrl
    }
  }
  audio.src = track.audioUrl;
}

/** Fisher-Yates 洗牌 */
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * 构建同类型播放列表:
 * 1) 专辑内歌曲优先(用户在专辑中播放时,先播专辑内歌曲)
 * 2) 补充同歌手、同分类的其他专辑歌曲
 * 3) 当前曲目置顶,专辑内其余歌曲紧随其后(随机),同类补充歌曲随机排列
 */
function buildSimilarPlaylist(track: Track): Track[] {
  const { albums } = useAlbumStore.getState();
  const currentAlbum = albums.find((a) => a.id === track.albumId);
  const category = currentAlbum?.category;

  // 专辑内歌曲(含当前曲目),去掉未发布专辑
  const albumTracks = (currentAlbum?.tracks || []).filter(
    (t) => t.id !== track.id && currentAlbum?.isPublished !== false,
  );

  // 同歌手(排除当前专辑)
  const sameArtist = albums
    .filter((a) => a.id !== track.albumId && a.isPublished !== false)
    .flatMap((a) => a.tracks)
    .filter((t) => t.id !== track.id && t.artistId && t.artistId === track.artistId);

  // 同分类(排除当前专辑)
  const sameCategory = category
    ? albums
        .filter((a) => a.id !== track.albumId && a.isPublished !== false && a.category === category)
        .flatMap((a) => a.tracks)
        .filter((t) => t.id !== track.id)
    : [];

  // 去重(按 id)
  const seen = new Set<string>([track.id]);
  const result: Track[] = [track];
  const pushUnique = (list: Track[]) => {
    for (const t of list) {
      if (!seen.has(t.id)) {
        seen.add(t.id);
        result.push(t);
      }
    }
  };

  // 专辑内歌曲随机顺序,紧跟当前曲目
  pushUnique(shuffle(albumTracks));
  // 同类补充: 同歌手优先,再同分类,整体随机
  pushUnique(shuffle(sameArtist));
  pushUnique(shuffle(sameCategory));

  return result;
}

export const usePlayerStore = create<PlayerState>((set, get) => ({
  currentTrack: null,
  playlist: [],
  isPlaying: false,
  currentTime: 0,
  duration: 0,
  volume: 0.8,
  isMuted: false,
  isShuffle: false,
  repeatMode: "off",
  showPlaylist: false,
  audioElement: null,
  isPlayerVisible: false,
  clickPosition: null,
  showFullPlayer: false,

  play: (track, clickPosition) => {
    const { audioElement } = get();
    if (!audioElement) return;
    // 单曲播放:自动生成同类型歌单(专辑内优先,同歌手/同分类随机补充)
    const nextPlaylist = buildSimilarPlaylist(track);
    set({
      currentTrack: track,
      playlist: nextPlaylist,
      isPlayerVisible: true,
      clickPosition: clickPosition || null,
    });
    applySource(audioElement, track).then(() => {
      audioElement.play().catch(() => {
        // 音频文件缺失时静默失败,界面仍可正常操作
      });
    });
  },

  playAll: (tracks, clickPosition) => {
    const { audioElement } = get();
    if (!audioElement || tracks.length === 0) return;
    set({
      playlist: tracks,
      currentTrack: tracks[0],
      isPlayerVisible: true,
      clickPosition: clickPosition || null,
    });
    applySource(audioElement, tracks[0]).then(() => {
      audioElement.play().catch(() => {});
    });
  },

  pause: () => {
    const { audioElement } = get();
    if (!audioElement) return;
    audioElement.pause();
    set({ isPlaying: false });
  },

  resume: () => {
    const { audioElement, currentTrack } = get();
    if (!audioElement || !currentTrack) return;
    audioElement.play().catch(() => {});
    set({ isPlaying: true });
  },

  togglePlay: () => {
    const { isPlaying } = get();
    if (isPlaying) {
      get().pause();
    } else {
      get().resume();
    }
  },

  next: () => {
    const { playlist, currentTrack, isShuffle, repeatMode, audioElement } = get();
    if (!playlist.length || !currentTrack || !audioElement) return;
    let nextTrack: Track | null = null;
    if (isShuffle) {
      const others = playlist.filter((t) => t.id !== currentTrack.id);
      if (others.length > 0) {
        nextTrack = others[Math.floor(Math.random() * others.length)];
      }
    } else {
      const idx = playlist.findIndex((t) => t.id === currentTrack.id);
      if (idx === -1) {
        nextTrack = playlist[0];
      } else if (idx < playlist.length - 1) {
        nextTrack = playlist[idx + 1];
      } else if (repeatMode === "all") {
        nextTrack = playlist[0];
      }
    }
    if (nextTrack) {
      set({ currentTrack: nextTrack });
      applySource(audioElement, nextTrack).then(() => {
        audioElement.play().catch(() => {});
      });
    } else {
      audioElement.pause();
      set({ isPlaying: false, currentTime: 0 });
    }
  },

  prev: () => {
    const { playlist, currentTrack, audioElement, currentTime } = get();
    if (!playlist.length || !currentTrack || !audioElement) return;
    // 播放超过 3 秒时回到开头
    if (currentTime > 3) {
      audioElement.currentTime = 0;
      set({ currentTime: 0 });
      return;
    }
    const idx = playlist.findIndex((t) => t.id === currentTrack.id);
    if (idx > 0) {
      const prevTrack = playlist[idx - 1];
      set({ currentTrack: prevTrack });
      applySource(audioElement, prevTrack).then(() => {
        audioElement.play().catch(() => {});
      });
    } else {
      audioElement.currentTime = 0;
      set({ currentTime: 0 });
    }
  },

  seek: (time) => {
    const { audioElement } = get();
    if (!audioElement) return;
    audioElement.currentTime = time;
    set({ currentTime: time });
  },

  setVolume: (volume) => {
    const { audioElement } = get();
    if (audioElement) {
      audioElement.volume = volume;
    }
    set({ volume, isMuted: volume === 0 });
  },

  toggleMute: () => {
    const { audioElement, isMuted, volume } = get();
    if (!audioElement) return;
    if (isMuted) {
      audioElement.volume = volume || 0.8;
      set({ isMuted: false });
    } else {
      audioElement.volume = 0;
      set({ isMuted: true });
    }
  },

  toggleShuffle: () => {
    set((state) => ({ isShuffle: !state.isShuffle }));
  },

  toggleRepeat: () => {
    set((state) => {
      const order: Array<"off" | "all" | "one"> = ["off", "all", "one"];
      const idx = order.indexOf(state.repeatMode);
      return { repeatMode: order[(idx + 1) % order.length] };
    });
  },

  setCurrentTime: (time) => set({ currentTime: time }),
  setDuration: (duration) => set({ duration }),

  addToPlaylist: (track) => {
    set((state) => {
      if (state.playlist.some((t) => t.id === track.id)) return state;
      return { playlist: [...state.playlist, track] };
    });
  },

  removeFromPlaylist: (trackId) => {
    set((state) => {
      const playlist = state.playlist.filter((t) => t.id !== trackId);
      // 若移除的是当前播放曲目,切到下一首
      if (state.currentTrack?.id === trackId) {
        const idx = state.playlist.findIndex((t) => t.id === trackId);
        const nextTrack = playlist[idx] || playlist[idx - 1] || null;
        if (nextTrack && state.audioElement) {
          const audio = state.audioElement;
          applySource(audio, nextTrack).then(() => {
            audio.play().catch(() => {});
          });
          return { playlist, currentTrack: nextTrack };
        }
        return { playlist, currentTrack: null, isPlaying: false };
      }
      return { playlist };
    });
  },

  clearPlaylist: () => {
    const { audioElement } = get();
    if (audioElement) {
      audioElement.pause();
    }
    set({ playlist: [], currentTrack: null, isPlaying: false, currentTime: 0 });
  },

  toggleShowPlaylist: () => {
    set((state) => ({ showPlaylist: !state.showPlaylist }));
  },

  initializeAudio: () => {
    if (get().audioElement) return;
    const audio = new Audio();
    audio.volume = get().volume;
    audio.preload = "metadata";

    audio.addEventListener("timeupdate", () => {
      set({ currentTime: audio.currentTime, duration: audio.duration || 0 });
    });
    audio.addEventListener("loadedmetadata", () => {
      const realDuration = audio.duration || 0;
      set({ duration: realDuration });
      // 导入时长为 0 的歌曲,播放拿到真实时长后写回并持久化
      const { currentTrack } = get();
      if (currentTrack && realDuration > 0 && (!currentTrack.duration || Math.abs(currentTrack.duration - realDuration) > 1)) {
        useAlbumStore.getState().updateTrackDuration(currentTrack.id, Math.round(realDuration));
      }
    });
    audio.addEventListener("play", () => {
      set({ isPlaying: true });
      // 播放量上报(含 play/playAll/next/prev/恢复播放,60 秒内同曲去重)
      const track = get().currentTrack;
      if (track) reportPlayCount(track.id);
    });
    audio.addEventListener("pause", () => set({ isPlaying: false }));
    audio.addEventListener("ended", () => {
      const { repeatMode, currentTrack, audioElement } = get();
      if (repeatMode === "one" && currentTrack && audioElement) {
        audioElement.currentTime = 0;
        audioElement.play().catch(() => {});
      } else {
        get().next();
      }
    });

    set({ audioElement: audio });
  },

  cleanupAudio: () => {
    const { audioElement } = get();
    if (audioElement) {
      audioElement.pause();
      audioElement.src = "";
      set({ audioElement: null, isPlaying: false });
    }
  },

  showPlayer: () => set({ isPlayerVisible: true }),
  hidePlayer: () => set({ isPlayerVisible: false }),
  toggleFullPlayer: () => set((state) => ({ showFullPlayer: !state.showFullPlayer })),
  setFullPlayer: (show) => set({ showFullPlayer: show }),
}));
