import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Chapter, ReaderSettings, ReaderTheme } from '../types/reader';
import { convertText, optimizeVerticalPunctuation } from '../utils/textProcessor';

interface VerticalReaderProps {
  rawParagraphs: string[];
  chapters: Chapter[];
  currentChapterIndex: number;
  /** 若由上層指定跳轉至特定段落或章節末頁 */
  jumpTarget: {
    paragraphIndex?: number;
    toEnd?: boolean;
    scrollRatio?: number;
    nonce: number;
  } | null;
  settings: ReaderSettings;
  theme: ReaderTheme;
  progress: number;
  ttsParagraphIndex: number | null;
  onChapterChange: (nextIndex: number, toEnd?: boolean) => void;
  onProgressUpdate: (
    overallProgress: number,
    visibleParagraphIndex: number,
    chapterScrollRatio: number
  ) => void;
  onToggleControls: () => void;
  onDoubleClickParagraph: (paragraphIndex: number) => void;
}

/** 將獨立的兩位數數字包成縱中橫 <span> */
function renderParagraphContent(
  text: string,
  tateChuYoko: boolean
): React.ReactNode {
  if (!tateChuYoko) return text;
  const parts = text.split(/(?<![0-9])([0-9]{2})(?![0-9])/g);
  if (parts.length === 1) return text;
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <span key={idx} className="tcy">
        {part}
      </span>
    ) : (
      part
    )
  );
}

export const VerticalReader: React.FC<VerticalReaderProps> = ({
  rawParagraphs,
  chapters,
  currentChapterIndex,
  jumpTarget,
  settings,
  theme,
  progress,
  ttsParagraphIndex,
  onChapterChange,
  onProgressUpdate,
  onToggleControls,
  onDoubleClickParagraph,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const wheelLockRef = useRef<number>(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const chapter = chapters[currentChapterIndex] || chapters[0];

  // 僅取出目前章節的段落進行即時簡繁與標點處理（大檔零卡頓）
  const displayParagraphs = useMemo(() => {
    if (!chapter) return [];
    const list: { globalIndex: number; text: string; isHeading: boolean }[] = [];
    for (let i = chapter.startParagraphIndex; i < chapter.endParagraphIndex; i++) {
      const raw = rawParagraphs[i] ?? '';
      const converted = optimizeVerticalPunctuation(
        convertText(raw, settings.convertMode),
        settings.verticalPunctuation
      );
      list.push({
        globalIndex: i,
        text: converted,
        isHeading: i === chapter.startParagraphIndex && chapters.length > 1,
      });
    }
    return list;
  }, [
    chapter,
    rawParagraphs,
    settings.convertMode,
    settings.verticalPunctuation,
    chapters.length,
  ]);

  // 計算翻頁步長（精準對齊直排欄位寬度，避免切字）
  const getPageStep = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return 600;
    const colWidth = settings.fontSize * settings.lineHeight;
    const usable = Math.max(colWidth, el.clientWidth - settings.paddingX * 2);
    const colsPerPage = Math.max(1, Math.floor(usable / colWidth));
    return colsPerPage * colWidth;
  }, [settings.fontSize, settings.lineHeight, settings.paddingX]);

  // 向左翻下一頁
  const goNextPage = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const currentOffset = Math.min(maxScroll, Math.abs(el.scrollLeft));

    if (maxScroll <= 2 || currentOffset >= maxScroll - 6) {
      if (currentChapterIndex < chapters.length - 1) {
        onChapterChange(currentChapterIndex + 1, false);
      }
      return;
    }

    const step = getPageStep();
    const nextOffset = Math.min(maxScroll, currentOffset + step);
    el.scrollTo({ left: -nextOffset, behavior: 'smooth' });
  }, [currentChapterIndex, chapters.length, getPageStep, onChapterChange]);

  // 向右回上一頁
  const goPrevPage = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const currentOffset = Math.min(maxScroll, Math.abs(el.scrollLeft));

    if (currentOffset <= 6) {
      if (currentChapterIndex > 0) {
        onChapterChange(currentChapterIndex - 1, true);
      }
      return;
    }

    const step = getPageStep();
    const prevOffset = Math.max(0, currentOffset - step);
    el.scrollTo({ left: -prevOffset, behavior: 'smooth' });
  }, [currentChapterIndex, getPageStep, onChapterChange]);

  // 處理章節切換或指定段落／比例跳轉
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const raf = requestAnimationFrame(() => {
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      if (jumpTarget?.paragraphIndex !== undefined) {
        const targetEl = el.querySelector(
          `[data-pidx="${jumpTarget.paragraphIndex}"]`
        ) as HTMLElement | null;
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: 'auto', inline: 'center' });
          return;
        }
      }
      if (jumpTarget?.toEnd) {
        el.scrollTo({ left: -maxScroll, behavior: 'auto' });
      } else if (
        jumpTarget?.scrollRatio !== undefined &&
        jumpTarget.scrollRatio > 0
      ) {
        el.scrollTo({
          left: -Math.round(maxScroll * jumpTarget.scrollRatio),
          behavior: 'auto',
        });
      } else {
        el.scrollTo({ left: 0, behavior: 'auto' });
      }
    });

    return () => cancelAnimationFrame(raf);
  }, [currentChapterIndex, jumpTarget]);

  // TTS 朗讀段落跟隨自動捲動
  useEffect(() => {
    if (ttsParagraphIndex === null) return;
    const el = scrollRef.current;
    if (!el) return;
    const targetEl = el.querySelector(
      `[data-pidx="${ttsParagraphIndex}"]`
    ) as HTMLElement | null;
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', inline: 'center' });
    }
  }, [ttsParagraphIndex]);

  // 監聽捲動並即時計算全書進度
  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el || !chapter || rawParagraphs.length === 0) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const offset = Math.min(maxScroll, Math.abs(el.scrollLeft));
    const ratio = maxScroll > 0 ? offset / maxScroll : 0;

    const chapterLen = Math.max(
      1,
      chapter.endParagraphIndex - chapter.startParagraphIndex
    );
    const estimatedPIdx = Math.min(
      chapter.endParagraphIndex - 1,
      chapter.startParagraphIndex + Math.floor(ratio * chapterLen)
    );
    const overall =
      rawParagraphs.length <= 1
        ? 0
        : (estimatedPIdx / Math.max(1, rawParagraphs.length - 1)) * 100;

    onProgressUpdate(overall, estimatedPIdx, ratio);
  }, [chapter, rawParagraphs.length, onProgressUpdate]);

  // 監聽鍵盤翻頁（符合中文直排由右向左直覺）
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      if (e.key === 'ArrowLeft' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault();
        goNextPage();
      } else if (e.key === 'ArrowRight' || e.key === 'PageUp') {
        e.preventDefault();
        goPrevPage();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goNextPage, goPrevPage]);

  // 監聽滑鼠滾輪（分頁模式翻頁／連續捲動模式平滑向左推移）
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = scrollRef.current;
    if (!el) return;

    const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : -e.deltaX;
    if (delta === 0) return;

    if (settings.readingMode === 'paginated') {
      e.preventDefault();
      const now = Date.now();
      if (now - wheelLockRef.current < 210) return;
      wheelLockRef.current = now;
      if (delta > 0) goNextPage();
      else goPrevPage();
    } else {
      // 連續捲動模式：滾輪向下往左（scrollLeft 減少）
      e.preventDefault();
      el.scrollLeft -= delta * 1.15;
    }
  };

  // 點擊畫面左/中/右區域
  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    // 若使用者正在選取文字則不觸發翻頁或控制列切換
    const selection = window.getSelection()?.toString();
    if (selection && selection.trim().length > 0) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;

    if (relX < 0.24) {
      goNextPage();
    } else if (relX > 0.76) {
      goPrevPage();
    } else {
      onToggleControls();
    }
  };

  // 手機觸控左右滑動翻頁（分頁模式下：往右滑拉進下一頁，往左滑退回上一頁）
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (settings.readingMode !== 'paginated' || e.touches.length !== 1) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (
      settings.readingMode !== 'paginated' ||
      !touchStartRef.current ||
      e.changedTouches.length !== 1
    ) {
      return;
    }
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx > 0) goNextPage();
      else goPrevPage();
    }
  };

  return (
    <div
      className="relative w-full h-full overflow-hidden transition-colors duration-300"
      style={{ backgroundColor: theme.background, color: theme.text }}
    >
      {/* 還原手機截圖：左上角極簡進度標籤 */}
      {settings.showProgressBadge && (
        <div
          className="fixed top-2 left-2 z-30 px-2 py-0.5 text-xs font-mono font-medium rounded-sm shadow-sm pointer-events-none select-none transition-colors duration-300"
          style={{
            backgroundColor: theme.badgeBg,
            color: theme.badgeText,
          }}
        >
          {Math.round(progress)}%
        </div>
      )}

      {/* 核心中文直排捲動畫布 */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        onWheel={handleWheel}
        onClick={handleStageClick}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="vertical-stage hide-scrollbar w-full h-full overflow-x-auto overflow-y-hidden cursor-default"
        style={{
          fontFamily: settings.fontFamily,
          fontSize: `${settings.fontSize}px`,
          lineHeight: settings.lineHeight,
          letterSpacing: `${settings.letterSpacing}em`,
          paddingTop: `${settings.paddingY}px`,
          paddingBottom: `${settings.paddingY}px`,
          paddingLeft: `min(${settings.paddingX}px, 7vw)`,
          paddingRight: `min(${settings.paddingX}px, 7vw)`,
        }}
      >
        {displayParagraphs.map((p) => {
          const isTtsActive = ttsParagraphIndex === p.globalIndex;
          return (
            <p
              key={p.globalIndex}
              data-pidx={p.globalIndex}
              onDoubleClick={(e) => {
                e.stopPropagation();
                onDoubleClickParagraph(p.globalIndex);
              }}
              className={`m-0 ${
                p.isHeading ? 'font-semibold tracking-[0.2em]' : ''
              } ${isTtsActive ? 'tts-active-paragraph' : ''}`}
              style={{
                textIndent: p.isHeading ? '0em' : `${settings.textIndent}em`,
                marginLeft: p.isHeading ? '1.6em' : '0.45em',
                color: p.isHeading ? theme.accent : theme.text,
              }}
            >
              {renderParagraphContent(p.text, settings.tateChuYoko)}
            </p>
          );
        })}

        {/* 章節結尾優雅留白與下一章提示 */}
        <div
          className="h-full flex items-center justify-center px-10 opacity-40 select-none text-sm tracking-[0.3em]"
          style={{ color: theme.mutedText }}
        >
          {currentChapterIndex < chapters.length - 1
            ? '— 往左續讀下一章 —'
            : '— 全書完 —'}
        </div>
      </div>
    </div>
  );
};
