import Tts from 'react-native-tts';
import {TtsConfig} from '@/types';

/**
 * Text-to-speech abstraction.
 *
 * - engine 'system' uses the OS TTS via react-native-tts (works today).
 * - engine 'kitten' is wired to a local Kitten TTS ONNX model. The ONNX
 *   inference + audio playback backend is provided by {@link KittenTtsBackend};
 *   until a native backend is bundled it transparently falls back to system TTS.
 */
export interface KittenTtsBackend {
  load(modelPath: string, voicesPath?: string): Promise<void>;
  synthesizeAndPlay(text: string, voice: string, speed: number): Promise<void>;
  stop(): Promise<void>;
  isAvailable(): boolean;
}

export interface TtsDiagnostics {
  ready: boolean;
  error: string | null;
  engines: string[];
  voices: string[];
}

/** Android speak() params: force the music stream at full volume. */
const ANDROID_SPEAK_OPTIONS = {
  androidParams: {
    KEY_PARAM_PAN: 0,
    KEY_PARAM_VOLUME: 1,
    KEY_PARAM_STREAM: 'STREAM_MUSIC',
  },
};

class TtsService {
  private config: TtsConfig | null = null;
  private speaking = false;
  private kitten: KittenTtsBackend | null = null;
  private systemReady = false;
  private initError: string | null = null;

  /** Optionally inject a Kitten ONNX backend (e.g. onnxruntime-react-native). */
  registerKittenBackend(backend: KittenTtsBackend): void {
    this.kitten = backend;
  }

  async configure(config: TtsConfig): Promise<void> {
    this.config = config;
    if (config.engine === 'system' || !this.kitten?.isAvailable()) {
      await this.initSystem(config);
    }
    if (
      config.engine === 'kitten' &&
      config.kittenModelPath &&
      this.kitten
    ) {
      try {
        await this.kitten.load(config.kittenModelPath, config.kittenVoicesPath);
      } catch {
        // fall back silently to system engine
      }
    }
  }

  private async initSystem(config: TtsConfig): Promise<void> {
    this.systemReady = false;
    try {
      await Tts.getInitStatus();
      this.initError = null;
    } catch (e: any) {
      const code = e?.code ?? '';
      this.initError =
        code === 'no_engine'
          ? '设备上没有可用的语音引擎，请在系统设置中安装或启用一个 TTS 引擎'
          : `语音引擎初始化失败${code ? ` (${code})` : ''}: ${
              e?.message ?? String(e)
            }`;
      if (code === 'no_engine') {
        try {
          await Tts.requestInstallEngine();
        } catch {
          // user declined or no store available
        }
      }
      return;
    }

    try {
      Tts.setDefaultRate(clamp(config.speed / 2, 0.1, 1.0));
      Tts.setDefaultPitch(clamp(config.pitch, 0.5, 2.0));
    } catch {
      // non fatal
    }
    if (config.voice) {
      try {
        await Tts.setDefaultVoice(config.voice);
      } catch {
        // voice not available
      }
    }
    this.systemReady = true;
  }

  get isSpeaking(): boolean {
    return this.speaking;
  }

  /** Last initialization error, if the system engine is unusable. */
  get lastError(): string | null {
    return this.initError;
  }

  /** Collects engine/voice info for the settings troubleshooting card. */
  async diagnose(): Promise<TtsDiagnostics> {
    if (this.config) {
      await this.initSystem(this.config);
    }
    let engines: string[] = [];
    let voices: string[] = [];
    try {
      const list: any[] = (await Tts.engines()) ?? [];
      engines = list.map(
        e => `${e.label ?? e.name}${e.default ? ' (默认)' : ''}`,
      );
    } catch {
      // engines() unsupported
    }
    try {
      const list: any[] = (await Tts.voices()) ?? [];
      voices = list
        .filter(v => !v.notInstalled && /^(zh|cmn)/i.test(v.language ?? ''))
        .map(v => `${v.name} · ${v.language}`);
    } catch {
      // voices() unsupported
    }
    return {ready: this.systemReady, error: this.initError, engines, voices};
  }

  /**
   * Speaks the text. Rejects with a human readable reason when the system
   * engine is unavailable, so callers can surface it instead of failing mute.
   */
  async speak(text: string): Promise<void> {
    const cfg = this.config;
    if (!cfg || !cfg.enabled || !text.trim()) {
      return;
    }
    await this.stop();
    this.speaking = true;

    if (cfg.engine === 'kitten' && this.kitten?.isAvailable()) {
      try {
        await this.kitten.synthesizeAndPlay(
          text,
          cfg.voice ?? 'default',
          cfg.speed,
        );
        this.speaking = false;
        return;
      } catch {
        // fall through to system engine
      }
    }

    if (!this.systemReady) {
      await this.initSystem(cfg);
    }
    if (!this.systemReady) {
      this.speaking = false;
      throw new Error(this.initError ?? '语音引擎不可用');
    }
    try {
      await Tts.speak(text, ANDROID_SPEAK_OPTIONS as any);
    } catch (e: any) {
      this.speaking = false;
      throw new Error(`朗读失败: ${e?.message ?? String(e)}`);
    }
  }

  async stop(): Promise<void> {
    this.speaking = false;
    try {
      await this.kitten?.stop();
    } catch {
      // ignore
    }
    try {
      await Tts.stop();
    } catch {
      // ignore
    }
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export const ttsService = new TtsService();
