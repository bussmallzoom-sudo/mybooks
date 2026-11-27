// 墨韻直讀 — 原生系統 TTS 語音朗讀引擎（免外部 API、完全離線免費）

export interface VoiceOption {
  voiceURI: string;
  name: string;
  lang: string;
}

class TtsEngine {
  private isPlaying = false;
  private paragraphs: string[] = [];
  private currentIndex = 0;
  private rate = 1.0;
  private voiceURI = '';
  private onParagraphChange?: (index: number) => void;
  private onStateChange?: (playing: boolean) => void;

  /** 取得系統可用的中文優先語音清單 */
  getAvailableVoices(): VoiceOption[] {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return [];
    }
    const voices = window.speechSynthesis.getVoices();
    // 優先排序台灣繁體中文 -> 其他中文 -> 其他語言
    const sorted = [...voices].sort((a, b) => {
      const score = (lang: string) => {
        const l = lang.toLowerCase();
        if (l.includes('zh-tw') || l.includes('zh_tw')) return 0;
        if (l.includes('zh-hk') || l.includes('zh_hk')) return 1;
        if (l.includes('zh')) return 2;
        return 3;
      };
      return score(a.lang) - score(b.lang);
    });

    return sorted.map((v) => ({
      voiceURI: v.voiceURI,
      name: v.name,
      lang: v.lang,
    }));
  }

  /** 設定回呼事件 */
  setCallbacks(
    onParagraphChange: (index: number) => void,
    onStateChange: (playing: boolean) => void
  ) {
    this.onParagraphChange = onParagraphChange;
    this.onStateChange = onStateChange;
  }

  /** 更新朗讀語速與語音 */
  updateConfig(rate: number, voiceURI: string) {
    const changed = this.rate !== rate || this.voiceURI !== voiceURI;
    this.rate = rate;
    this.voiceURI = voiceURI;
    if (changed && this.isPlaying) {
      // 若正在朗讀，立即套用新語速從當前段落重新銜接
      this.speakCurrent();
    }
  }

  /** 從指定段落開始連續朗讀 */
  start(paragraphs: string[], startIndex: number) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    this.paragraphs = paragraphs;
    this.currentIndex = Math.max(0, Math.min(startIndex, paragraphs.length - 1));
    this.isPlaying = true;
    this.onStateChange?.(true);
    this.speakCurrent();
  }

  /** 停止朗讀 */
  stop() {
    this.isPlaying = false;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.onStateChange?.(false);
  }

  getPlaying(): boolean {
    return this.isPlaying;
  }

  private speakCurrent() {
    if (!this.isPlaying) return;
    if (this.currentIndex >= this.paragraphs.length) {
      this.stop();
      return;
    }

    const text = this.paragraphs[this.currentIndex]?.trim();
    if (!text) {
      this.currentIndex += 1;
      this.speakCurrent();
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = this.rate;
    utterance.lang = 'zh-TW';

    const voices = window.speechSynthesis.getVoices();
    if (this.voiceURI) {
      const selected = voices.find((v) => v.voiceURI === this.voiceURI);
      if (selected) utterance.voice = selected;
    } else {
      // 自動挑選第一個台灣中文或中文語音
      const preferred =
        voices.find((v) => v.lang.toLowerCase().includes('zh-tw')) ||
        voices.find((v) => v.lang.toLowerCase().includes('zh'));
      if (preferred) utterance.voice = preferred;
    }

    this.onParagraphChange?.(this.currentIndex);

    utterance.onend = () => {
      if (!this.isPlaying) return;
      this.currentIndex += 1;
      this.speakCurrent();
    };

    utterance.onerror = (e) => {
      // 若為手動 cancel 觸發的 interrupted 不視為異常
      if (e.error === 'interrupted' || e.error === 'canceled') return;
      this.stop();
    };

    window.speechSynthesis.speak(utterance);
  }
}

export const ttsEngine = new TtsEngine();
