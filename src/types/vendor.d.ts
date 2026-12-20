declare module 'arabic-persian-reshaper' {
  const reshaper: {
    ArabicShaper: {
      convertArabic(text: string): string;
    };
    PersianShaper: {
      convertArabic(text: string): string;
    };
  };
  export default reshaper;
}

declare module 'bidi-js' {
  interface EmbeddingLevelsResult {
    levels: Uint8Array;
    paragraphs: Array<{ start: number; end: number; level: number }>;
  }
  interface BidiInstance {
    getEmbeddingLevels(text: string, baseDirection?: 'ltr' | 'rtl' | 'auto'): EmbeddingLevelsResult;
    getReorderedString(text: string, embedLevels: EmbeddingLevelsResult): string;
    getReorderedIndices(text: string, embedLevels: EmbeddingLevelsResult): number[];
  }
  export default function bidiFactory(): BidiInstance;
}
