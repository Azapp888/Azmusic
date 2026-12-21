/**
 * 歌曲下载工具
 * - 桌面端/Web:直接触发浏览器下载(优先服务器流式 URL,支持 Range)
 * - Android/Capacitor:通过桥接的原生 DownloadManager 保存到系统下载目录
 * - 同时兼容本地 IndexedDB 已缓存文件(先取本地 Blob 再触发下载)
 */

import { getFile, getAudioServerUrl } from "./fileStorage";
import type { Track } from "@/types";

// 数据后端地址(与 albumStore 一致)
const DATA_API_BASE = import.meta.env.VITE_DATA_URL || "https://azmusicservice.azayu.top";

/** 判断是否运行在 Capacitor 原生容器(Android/iOS) */
function isNativeContainer(): boolean {
  try {
    return !!(window as any).Capacitor?.isNativePlatform?.();
  } catch {
    return false;
  }
}

/** 从 URL 推导安全的文件名(保留扩展名) */
function inferFileName(track: Track, url: string): string {
  const cleanName = (track.name || "audio").replace(/[\\/:*?"<>|\n\r]+/g, " ").trim();
  let ext = "";
  try {
    const path = url.split("?")[0];
    const m = /\.[a-zA-Z0-9]{2,4}$/.exec(path);
    if (m) ext = m[0].toLowerCase();
  } catch {
    /* ignore */
  }
  if (!ext || ext.length > 5) ext = ".mp3";
  return `${cleanName} - ${track.artist || "未知歌手"}${ext}`;
}

/** 触发浏览器下载(anchor 方式,支持 blob / 服务器 URL) */
function triggerBrowserDownload(url: string, filename: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  // 稍后移除,避免残留 DOM 节点
  setTimeout(() => {
    document.body.removeChild(a);
    // blob URL 用完后回收
    if (url.startsWith("blob:")) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        /* ignore */
      }
    }
  }, 1000);
}

export interface DownloadResult {
  ok: boolean;
  message: string;
  filename?: string;
}

/**
 * 下载单曲:
 * 1) 本地 IndexedDB 有缓存 -> 用本地 Blob 直接触发下载(秒下,不耗服务器流量)
 * 2) 否则 -> 服务器流式 URL(浏览器按需缓冲,只下载不播放)
 * 返回 { ok, message } 便于界面提示。
 */
export async function downloadTrack(track: Track): Promise<DownloadResult> {
  if (!track) return { ok: false, message: "歌曲信息缺失" };

  // 1) 本地 IndexedDB 缓存优先
  if (track.fileId) {
    try {
      const blob = await getFile(track.fileId);
      if (blob) {
        const url = URL.createObjectURL(blob);
        const filename = inferFileName(track, url);
        if (isNativeContainer()) {
          // Android 原生容器:借助桥接原生保存(避免 WebView 无法下载 blob)
          return await nativeDownloadBlob(blob, filename);
        }
        triggerBrowserDownload(url, filename);
        return { ok: true, message: "已开始下载(本地缓存)", filename };
      }
    } catch {
      // 回退到服务器 URL
    }
  }

  // 2) 服务器 URL(支持 Range 流式,只下载所需部分)
  const serverUrl = track.fileId
    ? getAudioServerUrl(track.fileId)
    : track.audioUrl
      ? /^https?:\/\//i.test(track.audioUrl)
        ? track.audioUrl
        : `${DATA_API_BASE}${track.audioUrl.startsWith("/") ? track.audioUrl : "/" + track.audioUrl}`
      : "";

  if (!serverUrl) return { ok: false, message: "该歌曲没有可用的音频源" };

  const filename = inferFileName(track, serverUrl);

  if (isNativeContainer()) {
    // Android 原生:交给 DownloadManager 下载到系统下载目录
    return await nativeDownloadUrl(serverUrl, filename);
  }

  triggerBrowserDownload(serverUrl, filename);
  return { ok: true, message: "已开始下载", filename };
}

/** 原生容器:通过 JS bridge 调用 DownloadManager 下载 URL */
function nativeDownloadUrl(url: string, filename: string): Promise<DownloadResult> {
  return new Promise((resolve) => {
    const bridge = (window as any).AzMusicDownload;
    if (bridge && typeof bridge.download === "function") {
      try {
        bridge.download(url, filename);
        resolve({ ok: true, message: "已开始下载,请查看系统通知", filename });
        return;
      } catch {
        /* fallthrough */
      }
    }
    // 无原生 bridge:回退浏览器下载(部分 WebView 支持)
    triggerBrowserDownload(url, filename);
    resolve({ ok: true, message: "已开始下载", filename });
  });
}

/** 原生容器:把本地 Blob 传给原生保存(通过 base64 桥接) */
function nativeDownloadBlob(blob: Blob, filename: string): Promise<DownloadResult> {
  return new Promise((resolve) => {
    const bridge = (window as any).AzMusicDownload;
    if (bridge && typeof bridge.downloadBlob === "function") {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const base64 = String(reader.result || "").split(",")[1] || "";
          bridge.downloadBlob(filename, base64, blob.type || "audio/mpeg");
          resolve({ ok: true, message: "已开始下载(本地缓存)", filename });
        } catch {
          resolve({ ok: false, message: "原生下载失败" });
        }
      };
      reader.onerror = () => resolve({ ok: false, message: "读取本地文件失败" });
      reader.readAsDataURL(blob);
      return;
    }
    const url = URL.createObjectURL(blob);
    triggerBrowserDownload(url, filename);
    resolve({ ok: true, message: "已开始下载(本地缓存)", filename });
  });
}
