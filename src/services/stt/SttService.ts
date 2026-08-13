import {initWhisper, WhisperContext} from 'whisper.rn';
import {SttConfig} from '@/types';

export interface RealtimeHandle {
  stop: () => Promise<void>;
}

/**
 * Speech-to-text via whisper.rn (whisper.cpp bindings).
 *
 * Two modes:
 *  - realtime: captures the mic and streams partial transcripts (used by the
 *    chat input mic button).
 *  - file: transcribe a pre-recorded wav.
 */
class SttService {
  private context: WhisperContext | null = null;
  private loadedModelPath: string | null = null;
  private config: SttConfig | null = null;

  configure(config: SttConfig): void {
    this.config = config;
  }

  get isConfigured(): boolean {
    return !!this.config?.enabled && !!this.config?.modelPath;
  }

  private async ensureLoaded(): Promise<WhisperContext> {
    const cfg = this.config;
    if (!cfg?.modelPath) {
      throw new Error('No STT model configured');
    }
    if (this.context && this.loadedModelPath === cfg.modelPath) {
      return this.context;
    }
    await this.release();
    this.context = await initWhisper({filePath: cfg.modelPath});
    this.loadedModelPath = cfg.modelPath;
    return this.context;
  }

  /**
   * Start realtime transcription. `onPartial` fires with the growing text,
   * `onFinal` fires once capturing stops.
   */
  async startRealtime(
    onPartial: (text: string) => void,
    onFinal: (text: string) => void,
    onError: (err: Error) => void,
  ): Promise<RealtimeHandle> {
    try {
      const ctx = await this.ensureLoaded();
      const lang = this.config?.language ?? 'auto';
      const {stop, subscribe} = await ctx.transcribeRealtime({
        language: lang === 'auto' ? undefined : lang,
        realtimeAudioSec: 60,
        realtimeAudioSliceSec: 25,
      });

      let lastText = '';
      subscribe(evt => {
        const text = evt?.data?.result ?? '';
        lastText = text;
        if (evt?.isCapturing) {
          onPartial(text);
        } else {
          onFinal(text);
        }
      });

      return {
        stop: async () => {
          await stop();
          onFinal(lastText);
        },
      };
    } catch (e) {
      const err = e instanceof Error ? e : new Error(String(e));
      onError(err);
      return {stop: async () => {}};
    }
  }

  /** Transcribe a recorded audio file to text. */
  async transcribeFile(audioPath: string): Promise<string> {
    const ctx = await this.ensureLoaded();
    const lang = this.config?.language ?? 'auto';
    const {promise} = ctx.transcribe(audioPath, {
      language: lang === 'auto' ? undefined : lang,
    });
    const {result} = await promise;
    return result;
  }

  async release(): Promise<void> {
    if (this.context) {
      try {
        await this.context.release();
      } catch {
        // ignore
      }
      this.context = null;
      this.loadedModelPath = null;
    }
  }
}

export const sttService = new SttService();
