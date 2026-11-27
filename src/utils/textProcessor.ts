import * as OpenCC from 'opencc-js';
import { Chapter, ConvertMode } from '../types/reader';

// 延遲初始化 OpenCC 轉換器（避免啟動瞬間阻塞）
let converterS2TW: ((text: string) => string) | null = null;
let converterTW2S: ((text: string) => string) | null = null;

function getConverter(mode: ConvertMode): (text: string) => string {
  if (mode === 'original') return (t) => t;
  if (mode === 's2tw') {
    if (!converterS2TW) {
      // 簡體轉台灣正體（包含台灣慣用詞彙與異體字）
      converterS2TW = OpenCC.Converter({ from: 'cn', to: 'twp' });
    }
    return converterS2TW;
  }
  if (!converterTW2S) {
    converterTW2S = OpenCC.Converter({ from: 'twp', to: 'cn' });
  }
  return converterTW2S;
}

/** 執行簡繁轉換 */
export function convertText(text: string, mode: ConvertMode): string {
  if (mode === 'original' || !text) return text;
  try {
    return getConverter(mode)(text);
  } catch {
    return text;
  }
}

/**
 * 將橫排直引號與部分標點最佳化為更符合繁體中文直排的樣式
 * 讓沒有完整 OpenType vert 表的字體（如部分 Windows 系統字體）也能正確顯示直排引號
 */
export function optimizeVerticalPunctuation(text: string, enabled: boolean): string {
  if (!enabled) return text;
  return text
    .replace(/“/g, '「')
    .replace(/”/g, '」')
    .replace(/‘/g, '『')
    .replace(/’/g, '』');
}

// 常見中文小說章節標題正則表達式
const CHAPTER_REGEX =
  /^(?:第[零一二三四五六七八九十百千萬兩0-9]+[章回節卷集部篇話幕]|(?:楔子|序幕|序章|前言|引子|尾聲|後記|番外|終章|大結局|Chapter\s+\d+|Prologue|Epilogue))[\s：:．.、—-]?.*$/i;

/**
 * 將純文字切割為乾淨段落並自動辨識章節目錄
 */
export function parsePlainTextToBook(rawContent: string): {
  paragraphs: string[];
  chapters: Chapter[];
} {
  // 統一換行符號並清除 BOM
  const normalized = rawContent.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');

  const paragraphs: string[] = [];
  const chapters: Chapter[] = [];

  for (const rawLine of lines) {
    // 清除首尾全形與半形空白（排版引擎會依設定統一加回首行縮排）
    const cleaned = rawLine.replace(/^[\s\u3000]+|[\s\u3000]+$/g, '');
    if (!cleaned) continue;

    // 判斷是否為章節標題（長度小於 42 字且符合正則）
    const isHeading =
      (cleaned.length <= 42 && CHAPTER_REGEX.test(cleaned)) ||
      /^#{1,3}\s+.+/.test(cleaned);

    if (isHeading) {
      const cleanTitle = cleaned.replace(/^#{1,3}\s+/, '').trim();
      if (chapters.length > 0) {
        chapters[chapters.length - 1].endParagraphIndex = paragraphs.length;
      }
      chapters.push({
        id: chapters.length,
        title: cleanTitle,
        startParagraphIndex: paragraphs.length,
        endParagraphIndex: paragraphs.length + 1,
      });
      paragraphs.push(cleanTitle);
    } else {
      paragraphs.push(cleaned);
    }
  }

  // 收尾最後一個章節的結束索引
  if (chapters.length > 0) {
    chapters[chapters.length - 1].endParagraphIndex = paragraphs.length;
    // 若第一章之前還有前言段落，自動補上「卷首」
    if (chapters[0].startParagraphIndex > 0) {
      chapters.unshift({
        id: -1,
        title: '卷首',
        startParagraphIndex: 0,
        endParagraphIndex: chapters[0].startParagraphIndex,
      });
      chapters.forEach((c, idx) => {
        c.id = idx;
      });
    }
  } else {
    // 找不到明確章節時，每隔 120 段自動切分便於快速跳轉
    const chunkSize = 120;
    if (paragraphs.length <= chunkSize) {
      chapters.push({
        id: 0,
        title: '全文',
        startParagraphIndex: 0,
        endParagraphIndex: paragraphs.length,
      });
    } else {
      for (let i = 0; i < paragraphs.length; i += chunkSize) {
        const idx = Math.floor(i / chunkSize);
        chapters.push({
          id: idx,
          title: `第 ${idx + 1} 節`,
          startParagraphIndex: i,
          endParagraphIndex: Math.min(i + chunkSize, paragraphs.length),
        });
      }
    }
  }

  return { paragraphs, chapters };
}

/**
 * 將預先分章的 EPUB 結構轉為統一的段落與章節陣列
 */
export function parseStructuredChaptersToBook(
  structuredChapters: { title: string; content: string }[]
): {
  paragraphs: string[];
  chapters: Chapter[];
} {
  const paragraphs: string[] = [];
  const chapters: Chapter[] = [];

  for (const ch of structuredChapters) {
    const startIdx = paragraphs.length;
    const lines = ch.content
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((l) => l.replace(/^[\s\u3000]+|[\s\u3000]+$/g, ''))
      .filter(Boolean);

    if (lines.length === 0) continue;

    // 若第一行與章節名不同，將章節名放進首段
    if (ch.title && lines[0] !== ch.title) {
      paragraphs.push(ch.title);
    }
    paragraphs.push(...lines);

    chapters.push({
      id: chapters.length,
      title: ch.title || `第 ${chapters.length + 1} 章`,
      startParagraphIndex: startIdx,
      endParagraphIndex: paragraphs.length,
    });
  }

  if (chapters.length === 0) {
    chapters.push({
      id: 0,
      title: '全文',
      startParagraphIndex: 0,
      endParagraphIndex: paragraphs.length,
    });
  }

  return { paragraphs, chapters };
}
