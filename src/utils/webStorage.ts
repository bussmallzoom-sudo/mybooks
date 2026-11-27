import { BookRecord, ReaderSettings } from '../types/reader';

/**
 * 輕量純瀏覽器原生 ZIP 讀取器（零外部套件依賴，使用原生 DecompressionStream 解壓 EPUB）
 */
async function readZipEntries(buffer: ArrayBuffer): Promise<Map<string, () => Promise<string>>> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const entries = new Map<string, () => Promise<string>>();

  // 從檔案尾端尋找 End of Central Directory (EOCD: 0x06054b50)
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) return entries;

  const cdCount = view.getUint16(eocdOffset + 10, true);
  let offset = view.getUint32(eocdOffset + 16, true);
  const nameDecoder = new TextDecoder('utf-8');

  for (let i = 0; i < cdCount; i++) {
    if (view.getUint32(offset, true) !== 0x02014b50) break;
    const compressionMethod = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const fileNameLen = view.getUint16(offset + 28, true);
    const extraLen = view.getUint16(offset + 30, true);
    const commentLen = view.getUint16(offset + 32, true);
    const localHeaderOffset = view.getUint32(offset + 42, true);

    const fileName = nameDecoder.decode(bytes.subarray(offset + 46, offset + 46 + fileNameLen));
    offset += 46 + fileNameLen + extraLen + commentLen;

    entries.set(fileName, async () => {
      const localNameLen = view.getUint16(localHeaderOffset + 26, true);
      const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
      const compressed = bytes.subarray(dataStart, dataStart + compressedSize);

      if (compressionMethod === 0) {
        return new TextDecoder('utf-8').decode(compressed);
      }
      if (compressionMethod === 8 && typeof DecompressionStream !== 'undefined') {
        const ds = new DecompressionStream('deflate-raw');
        const writer = ds.writable.getWriter();
        writer.write(compressed);
        writer.close();
        const raw = await new Response(ds.readable).arrayBuffer();
        return new TextDecoder('utf-8').decode(raw);
      }
      return '';
    });
  }

  return entries;
}

// 網頁／手機 PWA 模式專用的本機離線儲存層（IndexedDB 存書本全文 + localStorage 存書櫃與設定）
const DB_NAME = 'ink-vertical-books-db';
const DB_VERSION = 1;
const STORE_NAME = 'book_contents';
const META_KEY = 'ink-vertical-meta-v1';

export interface StoredBookPayload {
  id: string;
  title: string;
  content: string;
  encoding: string;
  format: 'txt' | 'md' | 'epub';
  chapters?: { title: string; content: string }[];
}

/** 開啟瀏覽器 IndexedDB */
function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** 儲存書籍全文內容至手機／瀏覽器 IndexedDB */
export async function saveWebBookContent(payload: StoredBookPayload): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(payload);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/** 從 IndexedDB 讀取書籍全文內容 */
export async function getWebBookContent(id: string): Promise<StoredBookPayload | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(id);
    req.onsuccess = () => resolve((req.result as StoredBookPayload) || null);
    req.onerror = () => reject(req.error);
  });
}

/** 從 IndexedDB 刪除書籍全文內容 */
export async function deleteWebBookContent(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/** 讀取瀏覽器端書櫃清單與設定 */
export function loadWebAppData(): {
  books: BookRecord[];
  settings: Partial<ReaderSettings>;
} {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return { books: [], settings: {} };
    const parsed = JSON.parse(raw);
    return {
      books: Array.isArray(parsed.books) ? parsed.books : [],
      settings: parsed.settings || {},
    };
  } catch {
    return { books: [], settings: {} };
  }
}

/** 儲存瀏覽器端書櫃清單與設定 */
export function saveWebAppData(data: {
  books: BookRecord[];
  settings: ReaderSettings;
}): void {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(data));
  } catch {
    // 忽略儲存空間配額例外
  }
}

/** 剝離 HTML 標籤並保留段落換行（供手機端 EPUB 解析） */
function stripHtmlToParagraphs(html: string): string {
  const withoutHead = html
    .replace(/<head[\s\S]*?<\/head>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '');

  const withBreaks = withoutHead
    .replace(/<\/(p|div|h1|h2|h3|h4|h5|h6|li|blockquote|tr)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '');

  return withBreaks
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)));
}

/** 瀏覽器端自動編碼偵測解碼（支援 UTF-8 / UTF-16 / Big5 / GB18030） */
function decodeTextBufferInBrowser(buffer: ArrayBuffer): {
  content: string;
  encoding: string;
} {
  const bytes = new Uint8Array(buffer);

  // 檢查 BOM
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { content: new TextDecoder('utf-16le').decode(bytes), encoding: 'UTF-16LE' };
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return { content: new TextDecoder('utf-16be').decode(bytes), encoding: 'UTF-16BE' };
  }
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { content: new TextDecoder('utf-8').decode(bytes), encoding: 'UTF-8' };
  }

  // 先嘗試嚴格 UTF-8
  try {
    const strictUtf8 = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { content: strictUtf8, encoding: 'UTF-8' };
  } catch {
    // 非合法 UTF-8，比較 Big5 與 GB18030 的亂碼比例
  }

  let big5Text = '';
  let gbText = '';
  try {
    big5Text = new TextDecoder('big5').decode(bytes);
  } catch {
    big5Text = '';
  }
  try {
    gbText = new TextDecoder('gb18030').decode(bytes);
  } catch {
    gbText = '';
  }

  if (big5Text && gbText) {
    const big5Bad = (big5Text.match(/\uFFFD/g) || []).length;
    const gbBad = (gbText.match(/\uFFFD/g) || []).length;
    if (big5Bad <= gbBad) {
      return { content: big5Text, encoding: 'BIG5' };
    }
    return { content: gbText, encoding: 'GB18030' };
  }
  if (gbText) return { content: gbText, encoding: 'GB18030' };
  if (big5Text) return { content: big5Text, encoding: 'BIG5' };

  return { content: new TextDecoder('utf-8').decode(bytes), encoding: 'UTF-8' };
}

/** 在瀏覽器／手機端解析使用者挑選的 File 物件（支援 .txt / .md / .epub） */
export async function parseBrowserFile(file: File): Promise<Omit<StoredBookPayload, 'id'>> {
  const lower = file.name.toLowerCase();
  const baseTitle = file.name.replace(/\.(txt|md|epub)$/i, '');
  const buffer = await file.arrayBuffer();

  if (lower.endsWith('.epub')) {
    const zipEntries = await readZipEntries(buffer);
    let opfPath = '';
    const containerReader = zipEntries.get('META-INF/container.xml');
    if (containerReader) {
      const containerXml = await containerReader();
      const match = containerXml.match(/full-path="([^"]+)"/i);
      if (match) opfPath = match[1];
    }
    if (!opfPath) {
      const fallback = Array.from(zipEntries.keys()).find((f) => f.endsWith('.opf'));
      if (fallback) opfPath = fallback;
    }

    let bookTitle = baseTitle;
    const chapters: { title: string; content: string }[] = [];

    const opfReader = opfPath ? zipEntries.get(opfPath) : undefined;
    if (opfPath && opfReader) {
      const opfXml = await opfReader();
      const lastSlash = opfPath.lastIndexOf('/');
      const opfDir = lastSlash >= 0 ? opfPath.slice(0, lastSlash) : '';

      const titleMatch = opfXml.match(/<dc:title[^>]*>([\s\S]*?)<\/dc:title>/i);
      if (titleMatch && titleMatch[1].trim()) {
        bookTitle = titleMatch[1].replace(/<[^>]+>/g, '').trim();
      }

      const manifestMap = new Map<string, string>();
      const itemRegex = /<item\s+([^>]+)\/?>/gi;
      let itemMatch: RegExpExecArray | null;
      while ((itemMatch = itemRegex.exec(opfXml)) !== null) {
        const attrs = itemMatch[1];
        const idM = attrs.match(/id="([^"]+)"/i);
        const hrefM = attrs.match(/href="([^"]+)"/i);
        if (idM && hrefM) {
          manifestMap.set(idM[1], decodeURIComponent(hrefM[1]));
        }
      }

      const spineRegex = /<itemref\s+[^>]*idref="([^"]+)"/gi;
      let spineMatch: RegExpExecArray | null;
      let chapterIdx = 1;
      while ((spineMatch = spineRegex.exec(opfXml)) !== null) {
        const href = manifestMap.get(spineMatch[1]);
        if (!href) continue;
        const fullEntryPath = opfDir ? `${opfDir}/${href}` : href;
        const entryReader = zipEntries.get(fullEntryPath) || zipEntries.get(href);
        if (!entryReader) continue;

        const html = await entryReader();
        const headingMatch = html.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i);
        const chTitle = headingMatch
          ? headingMatch[1].replace(/<[^>]+>/g, '').trim()
          : `第 ${chapterIdx} 章`;
        const plain = stripHtmlToParagraphs(html).trim();
        if (plain.length > 0) {
          chapters.push({ title: chTitle || `第 ${chapterIdx} 章`, content: plain });
          chapterIdx += 1;
        }
      }
    }

    const combined = chapters.map((c) => `${c.title}\n${c.content}`).join('\n\n');
    return {
      title: bookTitle,
      content: combined,
      encoding: 'UTF-8 (EPUB)',
      format: 'epub',
      chapters,
    };
  }

  const decoded = decodeTextBufferInBrowser(buffer);
  return {
    title: baseTitle,
    content: decoded.content,
    encoding: decoded.encoding,
    format: lower.endsWith('.md') ? 'md' : 'txt',
  };
}

/** 內建手機／網頁版示範書全文（離線亦保證可試讀） */
export const EMBEDDED_SAMPLE_BOOK = {
  title: '示範小說_蒼穹鏡影',
  encoding: 'UTF-8',
  format: 'txt' as const,
  content: `第一章 蒼穹鏡影

卡的一聲。

一道道裂縫出現。

將鏡子一腳踩碎後，他身體一晃，疾馳遠去。

地面上，破碎的鏡子雖瀰漫了裂縫，但還是折射出了蒼穹上，似遮蓋了世界，遮蓋了眾生，彷彿神靈殘面的半張浩瀚人臉。

殘面閉目冷漠，高高在上，唯有一縷縷枯敗的彎曲髮絲垂下。

那是這個世界與日月一樣的自然存在。

彷彿在祂之下，眾生皆為螻蟻，又如驚蟄，萬物生長的現象，被其影響，不得不改變。

而此刻，天色也在這神靈殘面下，漸漸失去了光明。

暮色如潮水般湧過荒原，遠處殘破的城牆輪廓在灰紫色的天幕裡愈發模糊。風捲起細碎的塵土，掠過地上的碎鏡，發出低沉而沙啞的嗚咽。

少年沒有回頭。他深知一旦停下腳步，那股自天際壓落而下的凝滯氣息，便會如同無形枷鎖般纏上四肢百骸。

第二章 墨夜行舟

夜幕完全垂落之時，荒原盡頭亮起了一盞孤燈。

燈火呈暗青色，懸在一艘半埋於沙礫之中的古舊木舟船首。船身斑駁，卻在微弱的燈光下透出幾分奇異的溫潤光澤，彷彿歷經千年風霜仍未腐朽。

「來得比預料中快了半刻。」

沙啞的嗓音從艙內傳出，伴隨著一陣輕微的木板吱呀聲。一名身披灰袍的老者提著茶壺緩緩步出，目光落在少年微喘的胸口，嘴角浮現一抹難以捉摸的笑意。

「鏡子碎了，祂的視線暫時偏了三分。」少年抹去額角的汗珠，聲音平靜得不像剛從絕境逃脫，「但撐不過三個時辰。」

老者點點頭，將滾燙的茶水注入粗陶碗中，白霧嫋嫋升起，在冷冽的夜風中迅速散開。

「三個時辰，足夠我們渡過忘川渡口了。上船吧，這世間的文字與記憶，總得有人帶著往前走。」

第三章 硯池微光

木舟離岸時並無波濤，只有細碎的星光在船舷兩側無聲流淌。

少年倚在船欄邊，取出懷中那卷邊角泛黃的手抄書冊。在直排工整的墨字之間，他看見了千百年前先人留下的註記——原來這片大地並非生來如此荒蕪，也曾有過萬家燈火、書聲琅琅的盛世。

「只要還有人願意靜下心來讀完一頁書，光就不會徹底熄滅。」老者在船尾輕輕搖櫓，聲音隨風飄來。

少年合上書冊，抬頭望向東方天際。在濃重如墨的雲層縫隙裡，一絲極淡的晨曦正悄然透出。`,
};
