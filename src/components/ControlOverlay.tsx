import React from 'react';
import {
  ArrowLeft,
  Bookmark as BookmarkIcon,
  List,
  Search,
  Settings,
  Volume2,
  VolumeX,
  Languages,
  BookOpen,
  ScrollText,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { ConvertMode, ReaderSettings, ReaderTheme } from '../types/reader';

interface ControlOverlayProps {
  visible: boolean;
  bookTitle: string;
  chapterTitle: string;
  chapterIndex: number;
  totalChapters: number;
  progress: number;
  settings: ReaderSettings;
  theme: ReaderTheme;
  isTtsPlaying: boolean;
  isBookmarked: boolean;
  onBackToShelf: () => void;
  onToggleBookmark: () => void;
  onOpenDrawer: (tab: 'toc' | 'bookmarks' | 'search') => void;
  onOpenSettings: () => void;
  onCycleConvertMode: () => void;
  onToggleReadingMode: () => void;
  onToggleTts: () => void;
  onCycleTtsRate: () => void;
  onPrevChapter: () => void;
  onNextChapter: () => void;
}

const CONVERT_LABELS: Record<ConvertMode, string> = {
  original: '原文',
  s2tw: '轉繁體',
  tw2s: '轉簡體',
};

export const ControlOverlay: React.FC<ControlOverlayProps> = ({
  visible,
  bookTitle,
  chapterTitle,
  chapterIndex,
  totalChapters,
  progress,
  settings,
  theme,
  isTtsPlaying,
  isBookmarked,
  onBackToShelf,
  onToggleBookmark,
  onOpenDrawer,
  onOpenSettings,
  onCycleConvertMode,
  onToggleReadingMode,
  onToggleTts,
  onCycleTtsRate,
  onPrevChapter,
  onNextChapter,
}) => {
  const isDesktop = Boolean(window.electronAPI);

  return (
    <>
      {/* 頂部閱讀副工具列（電腦版位於 TitleBar 下方，手機 PWA 版貼齊頂部） */}
      <div
        className={`fixed ${
          isDesktop ? 'top-9' : 'top-0'
        } left-0 right-0 z-40 h-12 px-4 sm:px-5 flex items-center justify-between transition-all duration-300 ${
          visible
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 -translate-y-4 pointer-events-none'
        }`}
        style={{
          backgroundColor: theme.panelBg,
          borderBottom: `1px solid ${theme.borderColor}`,
          backdropFilter: 'blur(16px)',
          color: theme.text,
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToShelf}
            className="px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-1.5 opacity-80 hover:opacity-100 hover:bg-white/10 transition-all shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            返回書閣
          </button>
          <span className="opacity-25">|</span>
          <div className="min-w-0">
            <span className="text-xs font-medium truncate block">{bookTitle}</span>
            <span className="text-[11px] truncate block" style={{ color: theme.mutedText }}>
              {chapterTitle}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onOpenDrawer('search')}
            title="全文搜尋 (Ctrl+F)"
            className="p-2 rounded-lg opacity-80 hover:opacity-100 hover:bg-white/10 transition-all"
          >
            <Search className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleBookmark}
            title="加入書籤 (Ctrl+B)"
            className="p-2 rounded-lg opacity-80 hover:opacity-100 hover:bg-white/10 transition-all"
            style={{ color: isBookmarked ? theme.accent : theme.text }}
          >
            <BookmarkIcon
              className="w-4 h-4"
              fill={isBookmarked ? theme.accent : 'none'}
            />
          </button>
        </div>
      </div>

      {/* 底部毛玻璃懸浮控制膠囊 */}
      <div
        className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-40 transition-all duration-300 ${
          visible
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 translate-y-8 pointer-events-none'
        }`}
      >
        <div
          className="px-4 py-2.5 rounded-2xl shadow-2xl border flex items-center gap-1.5 sm:gap-2.5"
          style={{
            backgroundColor: theme.panelBg,
            borderColor: theme.borderColor,
            backdropFilter: 'blur(20px)',
            color: theme.text,
          }}
        >
          {/* 左側箭頭：直式為下一章，橫式為上一章 */}
          <button
            type="button"
            onClick={
              settings.writingDirection === 'horizontal'
                ? onPrevChapter
                : onNextChapter
            }
            disabled={
              settings.writingDirection === 'horizontal'
                ? chapterIndex <= 0
                : chapterIndex >= totalChapters - 1
            }
            title={settings.writingDirection === 'horizontal' ? '上一章' : '下一章'}
            className="p-2 rounded-xl opacity-80 hover:opacity-100 hover:bg-white/10 disabled:opacity-25 transition-all"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          {/* 目錄 */}
          <button
            type="button"
            onClick={() => onOpenDrawer('toc')}
            title="章節目錄"
            className="px-2.5 py-1.5 rounded-xl text-xs flex items-center gap-1.5 hover:bg-white/10 transition-all"
          >
            <List className="w-4 h-4" />
            <span className="hidden md:inline">目錄</span>
          </button>

          {/* 簡繁一鍵轉換 */}
          <button
            type="button"
            onClick={onCycleConvertMode}
            title="一鍵切換：原文 / 繁體(台灣) / 簡體"
            className="px-2.5 py-1.5 rounded-xl text-xs flex items-center gap-1.5 transition-all"
            style={{
              backgroundColor:
                settings.convertMode !== 'original'
                  ? `${theme.accent}24`
                  : 'transparent',
              color:
                settings.convertMode !== 'original' ? theme.accent : theme.text,
            }}
          >
            <Languages className="w-4 h-4" />
            <span>{CONVERT_LABELS[settings.convertMode]}</span>
          </button>

          {/* TTS 系統語音朗讀 */}
          <div className="flex items-center">
            <button
              type="button"
              onClick={onToggleTts}
              title={isTtsPlaying ? '停止語音朗讀' : '開始系統語音朗讀（免 API）'}
              className="px-2.5 py-1.5 rounded-xl text-xs flex items-center gap-1.5 transition-all"
              style={{
                backgroundColor: isTtsPlaying ? `${theme.accent}28` : 'transparent',
                color: isTtsPlaying ? theme.accent : theme.text,
              }}
            >
              {isTtsPlaying ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
              <span className="hidden sm:inline">
                {isTtsPlaying ? '停止朗讀' : '朗讀'}
              </span>
            </button>
            {isTtsPlaying && (
              <button
                type="button"
                onClick={onCycleTtsRate}
                title="切換朗讀語速"
                className="ml-0.5 px-1.5 py-1 rounded-lg text-[11px] font-mono hover:bg-white/10"
                style={{ color: theme.accent }}
              >
                {settings.ttsRate.toFixed(1)}x
              </button>
            )}
          </div>

          {/* 翻頁 / 連續捲動切換 */}
          <button
            type="button"
            onClick={onToggleReadingMode}
            title={
              settings.readingMode === 'paginated'
                ? '目前：分頁翻頁（點擊切換連續捲動）'
                : '目前：連續捲動（點擊切換分頁翻頁）'
            }
            className="px-2.5 py-1.5 rounded-xl text-xs flex items-center gap-1.5 hover:bg-white/10 transition-all"
          >
            {settings.readingMode === 'paginated' ? (
              <>
                <BookOpen className="w-4 h-4" />
                <span className="hidden md:inline">分頁</span>
              </>
            ) : (
              <>
                <ScrollText className="w-4 h-4" />
                <span className="hidden md:inline">捲動</span>
              </>
            )}
          </button>

          {/* 排版與外觀設定 */}
          <button
            type="button"
            onClick={onOpenSettings}
            title="字體、主題與老闆鍵設定 (Ctrl+,)"
            className="px-2.5 py-1.5 rounded-xl text-xs flex items-center gap-1.5 hover:bg-white/10 transition-all"
          >
            <Settings className="w-4 h-4" />
            <span className="hidden md:inline">設定</span>
          </button>

          {/* 進度顯示 */}
          <span
            className="text-[11px] font-mono px-2 opacity-75 border-l"
            style={{ borderColor: theme.borderColor }}
          >
            {Math.round(progress)}%
          </span>

          {/* 右側箭頭：直式為上一章，橫式為下一章 */}
          <button
            type="button"
            onClick={
              settings.writingDirection === 'horizontal'
                ? onNextChapter
                : onPrevChapter
            }
            disabled={
              settings.writingDirection === 'horizontal'
                ? chapterIndex >= totalChapters - 1
                : chapterIndex <= 0
            }
            title={settings.writingDirection === 'horizontal' ? '下一章' : '上一章'}
            className="p-2 rounded-xl opacity-80 hover:opacity-100 hover:bg-white/10 disabled:opacity-25 transition-all"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </>
  );
};
