/**
 * Core domain types for ModelMini.
 * Keep this file free of RN/native imports so it can be reused on any platform.
 */

// ---------------------------------------------------------------------------
// Models
// ---------------------------------------------------------------------------

export type ModelFormat = 'gguf';

export type ModelSource = 'local' | 'downloaded';

/** Rich metadata shown on the model detail screen. */
export interface ModelMeta {
  parameters?: string; // e.g. "0.5B"
  architecture?: string; // e.g. "hunyuan"
  quantization?: string; // e.g. "Q4_K_M"
  contextLength?: number; // model max context if known
  license?: string;
  description?: string;
  tags?: string[];
  registryId?: string; // which registry it came from
  repoId?: string; // e.g. "Tencent-Hunyuan/Hunyuan-0.5B-GGUF"
  homepage?: string;
}

/** A model file available on the device. */
export interface LocalModel {
  id: string;
  name: string;
  filePath: string;
  format: ModelFormat;
  sizeBytes: number;
  source: ModelSource;
  addedAt: number;
  meta?: ModelMeta;
  /**
   * Multimodal projector (mmproj) that gives this LLM vision/audio input.
   * Set it on the model detail screen after downloading the matching mmproj.
   */
  mmprojPath?: string;
}

// ---------------------------------------------------------------------------
// Modalities
// ---------------------------------------------------------------------------

/**
 * What a model / provider can consume or produce. Kept as an open enum so the
 * desktop builds (Windows / macOS) can light up extra modalities without
 * touching the UI layer.
 */
export type Modality =
  | 'text-in'
  | 'image-in'
  | 'audio-in'
  | 'text-out'
  | 'image-out'
  | 'video-out'
  | 'audio-out';

/** A file produced by (or fed into) a multimodal turn. */
export interface Attachment {
  id: string;
  type: 'image' | 'video' | 'audio';
  /** Local absolute path (always copied into the app sandbox first). */
  uri: string;
  mime?: string;
  /** Prompt that produced it, for generated media. */
  prompt?: string;
  sizeBytes?: number;
}

// ---------------------------------------------------------------------------
// Generation parameters (ollama Modelfile-like)
// ---------------------------------------------------------------------------

export interface GenerationParams {
  /** n_ctx – context window in tokens. 0 = unlimited (use the model's trained context). */
  contextLength: number;
  /** Sampling temperature. */
  temperature: number;
  topK: number;
  topP: number;
  minP: number;
  /** repeat_penalty. */
  repeatPenalty: number;
  /** repeat_last_n. */
  repeatLastN: number;
  /** -1 => random each run. */
  seed: number;
  /** n_predict – max tokens to generate (-1 = until stop/EOS). */
  maxTokens: number;
  /** Additional stop strings. */
  stop: string[];
  /** System prompt injected as the first message. */
  systemPrompt: string;
  /** CPU threads (0 = auto). */
  nThreads: number;
  /** GPU offload layers (0 = CPU only). */
  nGpuLayers: number;
  /** Reasoning / answer tag parsing for models that emit <think>…</think>. */
  reasoning: ReasoningConfig;
}

/**
 * Controls how the assistant output is split into a collapsible "thinking"
 * section and the final answer, based on user-configurable tags.
 */
export interface ReasoningConfig {
  /** Master switch. When off the raw text is shown as-is. */
  enabled: boolean;
  /** Opening tag of the thinking block, e.g. "<think>". */
  thinkStart: string;
  /** Closing tag of the thinking block, e.g. "</think>". */
  thinkEnd: string;
  /** Opening tag of the answer block, e.g. "<answer>". Empty = no answer tag. */
  answerStart: string;
  /** Closing tag of the answer block, e.g. "</answer>". */
  answerEnd: string;
  /** Whether the thinking block starts expanded. */
  defaultExpanded: boolean;
}

export const DEFAULT_REASONING: ReasoningConfig = {
  enabled: true,
  thinkStart: '<think>',
  thinkEnd: '</think>',
  answerStart: '<answer>',
  answerEnd: '</answer>',
  defaultExpanded: false,
};

export const DEFAULT_PARAMS: GenerationParams = {
  contextLength: 4096,
  temperature: 0.7,
  topK: 40,
  topP: 0.95,
  minP: 0.05,
  repeatPenalty: 1.1,
  repeatLastN: 64,
  seed: -1,
  maxTokens: 1024,
  stop: [],
  systemPrompt: 'You are a helpful assistant.',
  nThreads: 0,
  nGpuLayers: 0,
  reasoning: {...DEFAULT_REASONING},
};

// ---------------------------------------------------------------------------
// Chat
// ---------------------------------------------------------------------------

export type ChatRole = 'system' | 'user' | 'assistant';

/** Attached to a message that carries a command the model asked us to run. */
export interface ToolCallState {
  kind: 'shell' | 'termux' | 'image' | 'video';
  command: string;
  status: 'awaiting' | 'running' | 'done' | 'error' | 'rejected';
  exitCode?: number;
  /** Media provider id used for image/video generation. */
  providerId?: string;
}

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  createdAt: number;
  /** true while the assistant message is still streaming. */
  pending?: boolean;
  /** decode speed for the completed message. */
  tokensPerSecond?: number;
  tokenCount?: number;
  /** present when this message is a command execution turn. */
  tool?: ToolCallState;
  /** images/videos attached by the user or produced by a generator. */
  attachments?: Attachment[];
}

export interface ChatSession {
  id: string;
  title: string;
  modelId?: string;
  messages: ChatMessage[];
  params: GenerationParams;
  createdAt: number;
  updatedAt: number;
}

// ---------------------------------------------------------------------------
// Model registries (ModelScope / HuggingFace / custom)
// ---------------------------------------------------------------------------

export type RegistryKind = 'modelscope' | 'huggingface';

export interface RegistryConfig {
  id: string;
  kind: RegistryKind;
  name: string;
  /** Web base, used for "open in browser". */
  baseUrl: string;
  /** API base used for search/list/download. */
  apiBaseUrl: string;
  enabled: boolean;
  /** Optional access token for private/rate-limited access. */
  token?: string;
}

export interface RegistrySearchResult {
  registryId: string;
  repoId: string;
  name: string;
  author: string;
  downloads?: number;
  likes?: number;
  description?: string;
  tags?: string[];
  updatedAt?: string;
}

export interface RegistryModelFile {
  /** repo-relative path, e.g. "Hunyuan-0.5B-Q4_K_M.gguf". */
  path: string;
  sizeBytes: number;
  quant?: string;
  downloadUrl: string;
}

export interface RegistryModelDetail extends RegistrySearchResult {
  license?: string;
  readme?: string;
  files: RegistryModelFile[];
  homepage?: string;
}

// ---------------------------------------------------------------------------
// Skills
// ---------------------------------------------------------------------------

/**
 * A reusable instruction snippet imported from a local SKILL.md file.
 * `name` is the merge key: re-importing the same name overwrites the entry,
 * different names are merged into the set.
 */
export interface Skill {
  /** Unique merge key, also what the user types after "@". */
  name: string;
  /** One-line summary shown in the @ picker. */
  description: string;
  /** Full instruction body injected when the skill is invoked. */
  body: string;
  /** Where it was imported from (display only). */
  sourceName?: string;
  importedAt: number;
  /** True for skills shipped with the app. */
  builtin?: boolean;
  /** Local action executed instead of prompt injection. */
  action?: 'compress';
}

// ---------------------------------------------------------------------------
// MCP (remote servers only)
// ---------------------------------------------------------------------------

export interface McpTool {
  name: string;
  description?: string;
}

/**
 * A remote MCP server reachable over HTTP/SSE. Android cannot spawn stdio
 * subprocesses, so "command"-based entries in an mcp.json are ignored.
 */
export interface McpServer {
  /** Merge key: importing the same name overwrites the entry. */
  name: string;
  url: string;
  headers?: Record<string, string>;
  enabled: boolean;
  tools?: McpTool[];
  lastError?: string;
  lastCheckedAt?: number;
}

// ---------------------------------------------------------------------------
// Voice (TTS / STT)
// ---------------------------------------------------------------------------

export type TtsEngine = 'system' | 'kitten';

export interface TtsConfig {
  enabled: boolean;
  engine: TtsEngine;
  /** Path to a local Kitten TTS ONNX model (engine === 'kitten'). */
  kittenModelPath?: string;
  kittenVoicesPath?: string;
  voice?: string;
  /** 0.1 – 2.0 */
  speed: number;
  pitch: number;
  /** speak assistant replies automatically when they finish. */
  autoPlay: boolean;
}

export const DEFAULT_TTS: TtsConfig = {
  enabled: false,
  engine: 'system',
  speed: 1.0,
  pitch: 1.0,
  autoPlay: false,
};

export type SttEngine = 'whisper';

export interface SttConfig {
  enabled: boolean;
  engine: SttEngine;
  /** Path to a local whisper.cpp GGML/GGUF model. */
  modelPath?: string;
  /** BCP-47-ish language code, or 'auto'. */
  language: string;
  /** transcribe live while recording. */
  realtime: boolean;
}

export const DEFAULT_STT: SttConfig = {
  enabled: false,
  engine: 'whisper',
  language: 'zh',
  realtime: false,
};

// ---------------------------------------------------------------------------
// Command execution (app sandbox shell / Termux Linux environment)
// ---------------------------------------------------------------------------

export type ShellKind = 'shell' | 'termux';

export interface ShellConfig {
  /** Allow the model to run commands inside this app's own sandbox. */
  shellEnabled: boolean;
  /** Allow the model to drive the Termux Linux environment. */
  termuxEnabled: boolean;
  /** Run commands without asking the user first. Off by default on purpose. */
  autoRun: boolean;
  /** Working directory used for Termux commands. */
  workdir: string;
  /** Per-command timeout. Installing packages can be slow. */
  timeoutSec: number;
  /** Safety valve for the run -> observe -> run agent loop. */
  maxRounds: number;
}

export const DEFAULT_SHELL: ShellConfig = {
  shellEnabled: false,
  termuxEnabled: false,
  autoRun: false,
  workdir: '/data/data/com.termux/files/home',
  timeoutSec: 120,
  maxRounds: 6,
};

// ---------------------------------------------------------------------------
// Media generation (image / video) providers
// ---------------------------------------------------------------------------

export type MediaKind = 'image' | 'video';

/**
 * A generic HTTP media generator. Deliberately template-driven instead of
 * hard-coding vendors: the same shape covers OpenAI `/v1/images/generations`,
 * SD-WebUI `/sdapi/v1/txt2img`, ComfyUI, 通义万相, 即梦, and any local server a
 * Windows build might expose — only the JSON template changes.
 */
export interface MediaProviderConfig {
  id: string;
  name: string;
  kind: MediaKind;
  enabled: boolean;
  /** POST target that starts the generation. */
  endpoint: string;
  apiKey?: string;
  /** Extra headers, merged after Authorization. */
  headers?: Record<string, string>;
  /**
   * JSON body. Placeholders: {{prompt}} {{model}} {{width}} {{height}}
   * {{seconds}} {{n}} — all JSON-escaped on substitution.
   */
  bodyTemplate: string;
  model?: string;
  width: number;
  height: number;
  /** Video length in seconds; ignored for images. */
  seconds: number;
  /** Dotted path into the response holding the url or base64 payload. */
  resultPath: string;
  resultType: 'url' | 'base64';
  /** Set for async APIs: dotted path to the task id in the POST response. */
  taskIdPath?: string;
  /** Polled with GET; {{taskId}} is substituted. */
  pollEndpoint?: string;
  /** Dotted path to the status field, compared against pollDoneValue. */
  pollStatusPath?: string;
  pollDoneValue?: string;
  pollIntervalSec: number;
  timeoutSec: number;
}

export const DEFAULT_MEDIA_PROVIDER: Omit<MediaProviderConfig, 'id' | 'name'> = {
  kind: 'image',
  enabled: true,
  endpoint: '',
  bodyTemplate:
    '{"model":"{{model}}","prompt":"{{prompt}}","size":"{{width}}x{{height}}","n":1}',
  width: 1024,
  height: 1024,
  seconds: 5,
  resultPath: 'data.0.url',
  resultType: 'url',
  pollIntervalSec: 3,
  timeoutSec: 300,
};

/** Ready-made templates offered in the provider editor. */
export interface MediaPreset {
  label: string;
  hint: string;
  config: Omit<MediaProviderConfig, 'id' | 'name'>;
}

// ---------------------------------------------------------------------------
// Download tracking
// ---------------------------------------------------------------------------

export type DownloadStatus =
  | 'idle'
  | 'downloading'
  | 'paused'
  | 'completed'
  | 'error';

export interface DownloadTask {
  id: string;
  registryId: string;
  repoId: string;
  file: RegistryModelFile;
  destPath: string;
  status: DownloadStatus;
  receivedBytes: number;
  totalBytes: number;
  error?: string;
}
