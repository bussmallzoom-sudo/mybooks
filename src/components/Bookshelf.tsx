import React from 'react';
import { BookOpen, FolderOpen, Trash2, Sparkles, Clock, Upload } from 'lucide-react';
import { BookRecord, ReaderTheme } from '../types/reader';

interface BookshelfProps {
  books: BookRecord[];
  theme: ReaderTheme;
  isDraggingFile: boolean;
  onImportFile: () => void;
  onOpenBook: (book: BookRecord) => void;
  onDeleteBook: (bookId: string) => void;
  onOpenSample: () => void;
}

function formatRelativeTime(timestamp: number): string {
  const diff = Date.now() - timestamp;
  const min = Math.floor(diff / 60000);
  if (min < 1) return '剛剛閱讀';
  if (min < 60) return `${min} 分鐘前`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} 小時前`;
  const day = Math.floor(hr / 24);
  if (day < 30) return `${day} 天前`;
  return new Date(timestamp).toLocaleDateString('zh-TW');
}

export const Bookshelf: React.FC<BookshelfProps> = ({
  books,
  theme,
  isDraggingFile,
  onImportFile,
  onOpenBook,
  onDeleteBook,
  onOpenSample,
}) => {
  const isDesktop = Boolean(window.electronAPI);
  const sortedBooks = [...books].sort((a, b) => b.lastReadAt - a.lastReadAt);

  return (
    <div
      className={`w-full h-full ${
        isDesktop ? 'pt-14' : 'pt-8'
      } pb-10 px-5 sm:px-8 md:px-14 overflow-y-auto thin-scrollbar relative transition-colors duration-300`}
      style={{ backgroundColor: theme.background, color: theme.text }}
    >
      {/* 拖曳檔案覆蓋提示 */}
      {isDraggingFile && (
        <div
          className="fixed inset-4 top-12 z-40 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-3 backdrop-blur-md transition-all"
          style={{
            borderColor: theme.accent,
            backgroundColor: theme.panelBg,
          }}
        >
          <Upload className="w-12 h-12 animate-bounce" style={{ color: theme.accent }} />
          <p className="text-lg font-medium tracking-wide">放開滑鼠即可匯入並直式閱讀</p>
          <p className="text-xs opacity-65">支援 .txt（自動防亂碼）、.epub、.md</p>
        </div>
      )}

      {/* 書櫃頂部標頭 */}
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b" style={{ borderColor: theme.borderColor }}>
          <div>
            <div className="flex items-center gap-2.5 mb-2">
              <span
                className="text-xs tracking-[0.25em] uppercase px-2.5 py-0.5 rounded-full font-medium"
                style={{
                  backgroundColor: `${theme.accent}22`,
                  color: theme.accent,
                }}
              >
                InkVertical Studio
              </span>
            </div>
            <h1 className="text-3xl font-serif font-semibold tracking-wider">
              墨韻書閣
            </h1>
            <p className="text-sm mt-1.5" style={{ color: theme.mutedText }}>
              將 TXT、EPUB 或 Markdown 檔案拖曳至此，享受純粹護眼的中文直排體驗
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onOpenSample}
              className="px-4 py-2.5 rounded-xl text-sm font-medium flex items-center gap-2 transition-all hover:scale-[1.02] active:scale-[0.98]"
              style={{
                backgroundColor: `${theme.accent}18`,
                color: theme.accent,
                border: `1px solid ${theme.accent}44`,
              }}
            >
              <Sparkles className="w-4 h-4" />
              體驗示範書
            </button>

            <button
              type="button"
              onClick={onImportFile}
              className="px-5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-2 shadow-lg transition-all hover:scale-[1.02] active:scale-[0.98]"
              style={{
                backgroundColor: theme.accent,
                color: '#1A1816',
              }}
            >
              <FolderOpen className="w-4 h-4" />
              開啟文字檔
            </button>
          </div>
        </div>

        {/* 書櫃空狀態 */}
        {sortedBooks.length === 0 ? (
          <div className="mt-20 flex flex-col items-center justify-center text-center max-w-md mx-auto">
            <div
              className="w-20 h-24 rounded-lg mb-6 flex items-center justify-center shadow-inner border"
              style={{
                backgroundColor: theme.isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)',
                borderColor: theme.borderColor,
              }}
            >
              <BookOpen className="w-8 h-8 opacity-50" style={{ color: theme.accent }} />
            </div>
            <h2 className="text-lg font-serif font-medium mb-2 tracking-wide">
              書架尚無典藏
            </h2>
            <p className="text-sm leading-relaxed mb-7" style={{ color: theme.mutedText }}>
              點擊上方「開啟文字檔」，或直接把電腦裡的 TXT／EPUB 小說拖進視窗。
              軟體會自動辨識 Big5／GBK／UTF-8 編碼，絕不亂碼。
            </p>
            <button
              type="button"
              onClick={onOpenSample}
              className="px-6 py-2.5 rounded-xl text-sm font-medium transition-all hover:opacity-90"
              style={{
                backgroundColor: theme.accent,
                color: '#1A1816',
              }}
            >
              立即試讀《蒼穹鏡影》直排示範
            </button>
          </div>
        ) : (
          /* 中式典雅書卡格線 */
          <div className="mt-9 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-6">
            {sortedBooks.map((book) => (
              <div
                key={book.id}
                onClick={() => onOpenBook(book)}
                className="group relative cursor-pointer rounded-xl p-4 flex flex-col justify-between transition-all duration-300 hover:-translate-y-1.5"
                style={{
                  backgroundColor: theme.isDark
                    ? 'rgba(255,255,255,0.04)'
                    : 'rgba(0,0,0,0.035)',
                  border: `1px solid ${theme.borderColor}`,
                  minHeight: '235px',
                }}
              >
                {/* 刪除按鈕 */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteBook(book.id);
                  }}
                  title="從書櫃移除"
                  className="absolute top-2.5 left-2.5 p-1.5 rounded-lg opacity-0 group-hover:opacity-75 hover:!opacity-100 hover:bg-red-500/20 hover:text-red-400 transition-all z-10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>

                {/* 格式標籤 */}
                <div className="flex justify-end">
                  <span
                    className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded font-mono"
                    style={{
                      backgroundColor: theme.isDark
                        ? 'rgba(255,255,255,0.08)'
                        : 'rgba(0,0,0,0.07)',
                      color: theme.mutedText,
                    }}
                  >
                    {book.format}
                  </span>
                </div>

                {/* 中央直排書名設計（仿傳統線裝書封） */}
                <div className="my-4 flex items-center justify-center h-32">
                  <div
                    className="h-full px-3 py-2 border-x flex items-center justify-center"
                    style={{ borderColor: `${theme.accent}40` }}
                  >
                    <h3
                      className="font-serif text-base font-medium tracking-[0.2em] max-h-28 overflow-hidden text-ellipsis"
                      style={{
                        writingMode: 'vertical-rl',
                        textOrientation: 'upright',
                      }}
                    >
                      {book.title}
                    </h3>
                  </div>
                </div>

                {/* 底部閱讀進度與時間 */}
                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1.5" style={{ color: theme.mutedText }}>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {formatRelativeTime(book.lastReadAt)}
                    </span>
                    <span className="font-mono font-medium" style={{ color: theme.accent }}>
                      {Math.round(book.progress)}%
                    </span>
                  </div>
                  <div
                    className="w-full h-1 rounded-full overflow-hidden"
                    style={{
                      backgroundColor: theme.isDark
                        ? 'rgba(255,255,255,0.08)'
                        : 'rgba(0,0,0,0.08)',
                    }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.min(100, Math.max(0, book.progress))}%`,
                        backgroundColor: theme.accent,
                      }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
