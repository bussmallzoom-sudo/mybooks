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

/** 將獨立的兩位數數字包成縱中橫 <span>（僅直式模式套用） */
function renderParagraphContent(
  text: string,
  tateChuYoko: boolean,
  isVertical: boolean
): React.ReactNode {
  if (!isVertical || !tateChuYoko) return text;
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

  const isVertical = settings.writingDirection !== 'horizontal';
  const chapter = chapters[currentChapterIndex] || chapters[0];

  // 僅取出目前章節的段落進行即時簡繁與標點處理（大檔零卡頓）
  const displayParagraphs = useMemo(() => {
    if (!chapter) return [];
    const list: { globalIndex: number; text: string; isHeading: boolean }[] = [];
    for (let i = chapter.startParagraphIndex; i < chapter.endParagraphIndex; i++) {
      const raw = rawParagraphs[i] ?? '';
      const converted = optimizeVerticalPunctuation(
        convertText(raw, settings.convertMode),
        isVertical && settings.verticalPunctuation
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
    isVertical,
    chapters.length,
  ]);

  // 計算翻頁步長（直式對齊直行寬度、橫式對齊橫行高度，避免切字）
  const getPageStep = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return 600;
    const lineSpan = settings.fontSize * settings.lineHeight;
    if (isVertical) {
      const usable = Math.max(lineSpan, el.clientWidth - settings.paddingX * 2);
      const colsPerPage = Math.max(1, Math.floor(usable / lineSpan));
      return colsPerPage * lineSpan;
    } else {
      const usable = Math.max(lineSpan, el.clientHeight - settings.paddingY * 2);
      const rowsPerPage = Math.max(1, Math.floor(usable / lineSpan));
      return rowsPerPage * lineSpan;
    }
  }, [
    isVertical,
    settings.fontSize,
    settings.lineHeight,
    settings.paddingX,
    settings.paddingY,
  ]);

  // 翻至下一頁（直式向左、橫式向下）
  const goNextPage = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;

    if (isVertical) {
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      const currentOffset = Math.min(maxScroll, Math.abs(el.scrollLeft));
      if (maxScroll <= 2 || currentOffset >= maxScroll - 6) {
        if (currentChapterIndex < chapters.length - 1) {
          onChapterChange(currentChapterIndex + 1, false);
        }
        return;
      }
      const nextOffset = Math.min(maxScroll, currentOffset + getPageStep());
      el.scrollTo({ left: -nextOffset, behavior: 'smooth' });
    } else {
      const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
      const currentOffset = Math.min(maxScroll, el.scrollTop);
      if (maxScroll <= 2 || currentOffset >= maxScroll - 6) {
        if (currentChapterIndex < chapters.length - 1) {
          onChapterChange(currentChapterIndex + 1, false);
        }
        return;
      }
      const nextOffset = Math.min(maxScroll, currentOffset + getPageStep());
      el.scrollTo({ top: nextOffset, behavior: 'smooth' });
    }
  }, [isVertical, currentChapterIndex, chapters.length, getPageStep, onChapterChange]);

  // 回到上一頁（直式向右、橫式向上）
  const goPrevPage = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;

    if (isVertical) {
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      const currentOffset = Math.min(maxScroll, Math.abs(el.scrollLeft));
      if (currentOffset <= 6) {
        if (currentChapterIndex > 0) {
          onChapterChange(currentChapterIndex - 1, true);
        }
        return;
      }
      const prevOffset = Math.max(0, currentOffset - getPageStep());
      el.scrollTo({ left: -prevOffset, behavior: 'smooth' });
    } else {
      const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
      const currentOffset = Math.min(maxScroll, el.scrollTop);
      if (currentOffset <= 6) {
        if (currentChapterIndex > 0) {
          onChapterChange(currentChapterIndex - 1, true);
        }
        return;
      }
      const prevOffset = Math.max(0, currentOffset - getPageStep());
      el.scrollTo({ top: prevOffset, behavior: 'smooth' });
    }
  }, [isVertical, currentChapterIndex, getPageStep, onChapterChange]);

  // 處理章節切換、指定段落跳轉或直／橫式切換後的定位
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const raf = requestAnimationFrame(() => {
      if (jumpTarget?.paragraphIndex !== undefined) {
        const targetEl = el.querySelector(
          `[data-pidx="${jumpTarget.paragraphIndex}"]`
        ) as HTMLElement | null;
        if (targetEl) {
          targetEl.scrollIntoView(
            isVertical
              ? { behavior: 'auto', inline: 'center' }
              : { behavior: 'auto', block: 'center' }
          );
          return;
        }
      }

      if (isVertical) {
        const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
        if (jumpTarget?.toEnd) {
          el.scrollTo({ left: -maxScroll, top: 0, behavior: 'auto' });
        } else if (jumpTarget?.scrollRatio && jumpTarget.scrollRatio > 0) {
          el.scrollTo({
            left: -Math.round(maxScroll * jumpTarget.scrollRatio),
            top: 0,
            behavior: 'auto',
          });
        } else {
          el.scrollTo({ left: 0, top: 0, behavior: 'auto' });
        }
      } else {
        const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
        if (jumpTarget?.toEnd) {
          el.scrollTo({ left: 0, top: maxScroll, behavior: 'auto' });
        } else if (jumpTarget?.scrollRatio && jumpTarget.scrollRatio > 0) {
          el.scrollTo({
            left: 0,
            top: Math.round(maxScroll * jumpTarget.scrollRatio),
            behavior: 'auto',
          });
        } else {
          el.scrollTo({ left: 0, top: 0, behavior: 'auto' });
        }
      }
    });

    return () => cancelAnimationFrame(raf);
  }, [currentChapterIndex, jumpTarget, isVertical]);

  // TTS 朗讀段落跟隨自動捲動
  useEffect(() => {
    if (ttsParagraphIndex === null) return;
    const el = scrollRef.current;
    if (!el) return;
    const targetEl = el.querySelector(
      `[data-pidx="${ttsParagraphIndex}"]`
    ) as HTMLElement | null;
    if (targetEl) {
      targetEl.scrollIntoView(
        isVertical
          ? { behavior: 'smooth', inline: 'center' }
          : { behavior: 'smooth', block: 'center' }
      );
    }
  }, [ttsParagraphIndex, isVertical]);

  // 監聽捲動並即時計算全書進度
  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el || !chapter || rawParagraphs.length === 0) return;

    const maxScroll = isVertical
      ? Math.max(0, el.scrollWidth - el.clientWidth)
      : Math.max(0, el.scrollHeight - el.clientHeight);
    const offset = isVertical
      ? Math.min(maxScroll, Math.abs(el.scrollLeft))
      : Math.min(maxScroll, el.scrollTop);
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
  }, [isVertical, chapter, rawParagraphs.length, onProgressUpdate]);

  // 監聽鍵盤翻頁（自動適配直式與橫式方向感）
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

      if (isVertical) {
        if (e.key === 'ArrowLeft' || e.key === 'PageDown' || e.key === ' ') {
          e.preventDefault();
          goNextPage();
        } else if (e.key === 'ArrowRight' || e.key === 'PageUp') {
          e.preventDefault();
          goPrevPage();
        }
      } else {
        if (
          e.key === 'ArrowRight' ||
          e.key === 'ArrowDown' ||
          e.key === 'PageDown' ||
          e.key === ' '
        ) {
          e.preventDefault();
          goNextPage();
        } else if (
          e.key === 'ArrowLeft' ||
          e.key === 'ArrowUp' ||
          e.key === 'PageUp'
        ) {
          e.preventDefault();
          goPrevPage();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isVertical, goNextPage, goPrevPage]);

  // 監聽滑鼠滾輪
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = scrollRef.current;
    if (!el) return;

    if (isVertical) {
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
        e.preventDefault();
        el.scrollLeft -= delta * 1.15;
      }
    } else {
      // 橫式模式：分頁模式下以滾輪翻整頁，連續捲動模式下使用原生流暢上下捲動
      if (settings.readingMode === 'paginated' && e.deltaY !== 0) {
        e.preventDefault();
        const now = Date.now();
        if (now - wheelLockRef.current < 210) return;
        wheelLockRef.current = now;
        if (e.deltaY > 0) goNextPage();
        else goPrevPage();
      }
    }
  };

  // 點擊畫面區域翻頁或呼出控制列
  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const selection = window.getSelection()?.toString();
    if (selection && selection.trim().length > 0) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;

    if (relX < 0.24) {
      if (isVertical) goNextPage();
      else goPrevPage();
    } else if (relX > 0.76) {
      if (isVertical) goPrevPage();
      else goNextPage();
    } else {
      onToggleControls();
    }
  };

  // 手機觸控滑動翻頁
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

    if (isVertical) {
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        if (dx > 0) goNextPage();
        else goPrevPage();
      }
    } else {
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        if (dx < 0) goNextPage();
        else goPrevPage();
      }
    }
  };

  return (
    <div
      className="relative w-full h-full overflow-hidden transition-colors duration-300"
      style={{ backgroundColor: theme.background, color: theme.text }}
    >
      {/* 左上角極簡進度標籤 */}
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

      {/* 核心直式／橫式閱讀捲動畫布 */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        onWheel={handleWheel}
        onClick={handleStageClick}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className={`${
          isVertical
            ? 'vertical-stage overflow-x-auto overflow-y-hidden'
            : 'horizontal-stage overflow-y-auto overflow-x-hidden'
        } hide-scrollbar w-full h-full cursor-default`}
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
        <div className={isVertical ? 'contents' : 'max-w-4xl mx-auto'}>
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
                  marginLeft: isVertical
                    ? p.isHeading
                      ? '1.6em'
                      : '0.45em'
                    : undefined,
                  marginBottom: !isVertical
                    ? p.isHeading
                      ? '1.4em'
                      : '0.75em'
                    : undefined,
                  color: p.isHeading ? theme.accent : theme.text,
                }}
              >
                {renderParagraphContent(p.text, settings.tateChuYoko, isVertical)}
              </p>
            );
          })}

          {/* 章節結尾優雅留白與下一章提示 */}
          <div
            className={`${
              isVertical ? 'h-full px-10' : 'w-full py-14'
            } flex items-center justify-center opacity-40 select-none text-sm tracking-[0.3em]`}
            style={{ color: theme.mutedText }}
          >
            {currentChapterIndex < chapters.length - 1
              ? isVertical
                ? '— 往左續讀下一章 —'
                : '— 往下續讀下一章 —'
              : '— 全書完 —'}
          </div>
        </div>
      </div>
    </div>
  );
};
