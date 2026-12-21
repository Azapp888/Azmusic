import { useState } from "react";
import { Download, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { downloadTrack } from "@/utils/download";
import type { Track } from "@/types";

interface DownloadButtonProps {
  track: Track;
  className?: string;
  iconClassName?: string;
  /** 点击后展示"已开始下载"状态时长(ms),默认 2000 */
  feedbackMs?: number;
}

/**
 * 单曲下载按钮
 * - 点击后调用 downloadTrack(本地缓存优先,否则服务器 URL)
 * - 成功后短暂显示 ✓ 反馈,再恢复下载图标
 */
export function DownloadButton({ track, className, iconClassName, feedbackMs = 2000 }: DownloadButtonProps) {
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (busy || !track) return;
    setBusy(true);
    const result = await downloadTrack(track);
    setBusy(false);
    if (result.ok) {
      setDone(true);
      setTimeout(() => setDone(false), feedbackMs);
    } else {
      try {
        alert(result.message);
      } catch {
        /* ignore */
      }
    }
  };

  return (
    <button
      onClick={handleClick}
      title="下载歌曲"
      aria-label="下载歌曲"
      className={cn(
        "flex items-center justify-center rounded-full transition-all duration-200 active:scale-90",
        className || "w-8 h-8 text-surface-400 hover:text-primary-600 hover:bg-primary-50",
      )}
    >
      {done ? (
        <CheckCircle2 className={cn("w-4 h-4 text-emerald-500", iconClassName)} />
      ) : (
        <Download className={cn("w-4 h-4", iconClassName)} />
      )}
    </button>
  );
}
