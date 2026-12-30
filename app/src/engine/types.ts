/** A recognized word, seconds from the start. `join`: no space before it. "\n" / "\n\n" words are paragraph breaks. */
export interface Word { text: string; start: number; end: number; join?: boolean; /** Which person said it (src/voices). */ who?: number }

export type LiveEvent =
  | { type: "commit"; words: Word[] }
  | { type: "replace"; words: Word[] }
  | { type: "partial"; open: Word[]; tail: Word[] }
  | { type: "eou"; at: number; p: number };

export interface RecognizeOptions {
  lang: string;
  /** Names and terms to listen for (the user's own words, form options...). */
  words?: string[];
  /** Spend less CPU while live: for older phones. */
  lowPower?: boolean;
  /** Files only: music. Every second is listened to, not just what sounds like plain speech. */
  song?: boolean;
}

/** What a backend can do. WebAssembly in a worker, or the native library inside the Android app. */
export interface Backend {
  readonly kind: "wasm" | "native";
  /** Load a language pack into memory (kept until another is loaded). */
  load(packId: string): Promise<{ threads: number }>;
  liveStart(o: RecognizeOptions): Promise<void>;
  livePush(pcm: Float32Array): Promise<LiveEvent[]>;
  liveStop(): Promise<LiveEvent[]>;
  fileStart(o: RecognizeOptions): Promise<void>;
  filePush(pcm: Float32Array): Promise<Word[]>;
  fileEnd(): Promise<Word[]>;
  fileCancel(): Promise<void>;
}
