import React from 'react';
import { Minus, Square, X, EyeOff, Maximize2 } from 'lucide-react';
import { ReaderTheme } from '../types/reader';

interface TitleBarProps {
  theme: ReaderTheme;
  title?: string;
  bossKey: string;
  /** 在沉浸閱讀模式下可透過透明度自動隱藏 */
  visible?: boolean;
  onToggleFullscreen: () => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  theme,
  title = '墨韻直讀',
  bossKey,
  visible = true,
  onToggleFullscreen,
}) => {
  const api = window.electronAPI;

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 h-9 flex items-center justify-between px-3 drag-region transition-all duration-300 ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-full pointer-events-none'
      }`}
      style={{
        backgroundColor: theme.panelBg,
        borderBottom: `1px solid ${theme.borderColor}`,
        backdropFilter: 'blur(12px)',
        color: theme.text,
      }}
    >
      {/* 左側品牌與文件標題 */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className="w-4 h-4 rounded flex items-center justify-center text-[10px] font-serif font-bold shrink-0"
          style={{
            backgroundColor: theme.accent,
            color: '#1C1917',
          }}
        >
          墨
        </div>
        <span className="text-xs tracking-wider font-medium truncate opacity-90">
          {title}
        </span>
      </div>

      {/* 右側視窗操作按鈕 */}
      <div className="flex items-center gap-1 no-drag">
        <button
          type="button"
          onClick={() => api?.windowHideToTray()}
          title={`老闆鍵快速隱藏 (${bossKey || '未設定'})`}
          className="h-7 px-2 rounded flex items-center gap-1 text-[11px] opacity-75 hover:opacity-100 transition-opacity"
          style={{ color: theme.text }}
        >
          <EyeOff className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{bossKey || '隱藏'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleFullscreen}
          title="全螢幕閱讀 (F11)"
          className="w-8 h-7 rounded flex items-center justify-center opacity-70 hover:opacity-100 hover:bg-white/10 transition-all"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => api?.windowMinimize()}
          title="最小化"
          className="w-8 h-7 rounded flex items-center justify-center opacity-70 hover:opacity-100 hover:bg-white/10 transition-all"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => api?.windowMaximize()}
          title="最大化 / 還原"
          className="w-8 h-7 rounded flex items-center justify-center opacity-70 hover:opacity-100 hover:bg-white/10 transition-all"
        >
          <Square className="w-3 h-3" />
        </button>

        <button
          type="button"
          onClick={() => api?.windowClose()}
          title="關閉軟體"
          className="w-8 h-7 rounded flex items-center justify-center opacity-70 hover:opacity-100 hover:bg-red-500/80 hover:text-white transition-all"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
};
