import {initLlama, LlamaContext} from 'llama.rn';
import {ChatMessage, GenerationParams, LocalModel} from '@/types';

export interface CompletionCallbacks {
  onToken: (token: string) => void;
  onDone: (result: {text: string; tokensPerSecond?: number; tokenCount?: number}) => void;
  onError: (err: Error) => void;
}

/**
 * Owns the single active llama.rn context. Loading a new model releases the
 * previous one to keep memory bounded on mobile.
 */
export class LlamaService {
  private context: LlamaContext | null = null;
  private loadedModelId: string | null = null;
  private loadedParamsKey = '';
  private generating = false;
  private multimodal = false;

  /** Why the projector failed to load, if it did. */
  mmprojError: string | null = null;

  get isLoaded(): boolean {
    return this.context != null;
  }

  get currentModelId(): string | null {
    return this.loadedModelId;
  }

  /** True when an mmproj projector is active, i.e. images can be sent in. */
  get supportsVision(): boolean {
    return this.multimodal;
  }

  private paramsKey(p: GenerationParams, model: LocalModel): string {
    return `${p.contextLength}|${p.nThreads}|${p.nGpuLayers}|${
      model.mmprojPath ?? ''
    }`;
  }

  /** Ensures the context matches the given model + load-time params. */
  async ensureLoaded(
    model: LocalModel,
    params: GenerationParams,
    onProgress?: (pct: number) => void,
  ): Promise<void> {
    const key = this.paramsKey(params, model);
    if (
      this.context &&
      this.loadedModelId === model.id &&
      this.loadedParamsKey === key
    ) {
      return;
    }

    await this.release();

    try {
      this.context = await initLlama(
        {
          model: model.filePath,
          n_ctx: params.contextLength,
          n_gpu_layers: params.nGpuLayers,
          n_threads: params.nThreads > 0 ? params.nThreads : undefined,
          use_mlock: false,
        },
        onProgress
          ? (progress: number) => onProgress(progress)
          : undefined,
      );
    } catch (e) {
      throw new Error(
        `[initLlama] ${e instanceof Error ? e.message : String(e)}`,
      );
    }
    this.loadedModelId = model.id;
    this.loadedParamsKey = key;

    // Vision / audio input needs a matching multimodal projector. A failure
    // here must not kill text chat, so it only downgrades the capability.
    this.multimodal = false;
    if (model.mmprojPath) {
      try {
        await this.context.initMultimodal({
          path: model.mmprojPath,
          use_gpu: params.nGpuLayers > 0,
        });
        this.multimodal = await this.context.isMultimodalEnabled();
        this.mmprojError = null;
      } catch (e) {
        this.multimodal = false;
        this.mmprojError =
          e instanceof Error ? e.message : String(e);
      }
    }
  }


  /** Streams a chat completion. Returns the aggregated text. */
  async complete(
    messages: ChatMessage[],
    params: GenerationParams,
    cb: CompletionCallbacks,
  ): Promise<void> {
    if (!this.context) {
      cb.onError(new Error('No model loaded'));
      return;
    }
    if (this.generating) {
      cb.onError(new Error('Another generation is in progress'));
      return;
    }

    this.generating = true;
    const chatMessages = messages.map(m => ({
      role: m.role,
      content: m.content,
    }));

    // Images/audio attached to the conversation are passed as file paths;
    // llama.rn splices them in at the media marker. Only possible with mmproj.
    const mediaPaths = this.multimodal
      ? messages
          .flatMap(m => m.attachments ?? [])
          .filter(a => a.type === 'image' || a.type === 'audio')
          .map(a => a.uri)
      : [];

    try {
      const result = await this.context.completion(
        {
          messages: chatMessages,
          ...(mediaPaths.length ? {media_paths: mediaPaths} : {}),
          n_predict: params.maxTokens,
          temperature: params.temperature,
          top_k: params.topK,
          top_p: params.topP,
          min_p: params.minP,
          penalty_repeat: params.repeatPenalty,
          penalty_last_n: params.repeatLastN,
          seed: params.seed,
          stop: params.stop,
        },
        data => {
          if (data?.token) {
            cb.onToken(data.token);
          }
        },
      );

      const tps = result?.timings?.predicted_per_second;
      cb.onDone({
        text: result?.text ?? '',
        tokensPerSecond: tps,
        tokenCount: result?.timings?.predicted_n,
      });
    } catch (e) {
      cb.onError(
        new Error(
          `[completion] ${e instanceof Error ? e.message : String(e)}`,
        ),
      );
    } finally {
      this.generating = false;
    }
  }

  async stop(): Promise<void> {
    if (this.context && this.generating) {
      try {
        await this.context.stopCompletion();
      } catch {
        // ignore
      }
    }
  }

  async release(): Promise<void> {
    if (this.context) {
      try {
        await this.context.release();
      } catch {
        // ignore
      }
      this.context = null;
      this.loadedModelId = null;
      this.loadedParamsKey = '';
      this.multimodal = false;
    }
  }
}

export const llamaService = new LlamaService();
