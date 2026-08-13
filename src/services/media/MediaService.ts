import RNFS from 'react-native-fs';
import {MediaKind, MediaPreset, MediaProviderConfig} from '@/types';
import {MEDIA_DIR, ensureDir, joinPath} from '@/utils/paths';
import {uid} from '@/utils/format';

export interface MediaResult {
  /** Absolute local path of the saved file. */
  path: string;
  mime: string;
  sizeBytes: number;
}

/** Reads `a.0.b` style paths out of an arbitrary JSON response. */
function pick(obj: unknown, path: string): unknown {
  return path
    .split('.')
    .filter(Boolean)
    .reduce<unknown>((acc, key) => {
      if (acc == null) {
        return undefined;
      }
      if (Array.isArray(acc)) {
        return acc[Number(key)];
      }
      if (typeof acc === 'object') {
        return (acc as Record<string, unknown>)[key];
      }
      return undefined;
    }, obj);
}

/** JSON-escapes a value before dropping it into the body template. */
function jsonEscape(v: string | number): string {
  const s = String(v);
  return JSON.stringify(s).slice(1, -1);
}

function fillTemplate(
  template: string,
  vars: Record<string, string | number>,
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_m, key: string) =>
    key in vars ? jsonEscape(vars[key]) : '',
  );
}

function extensionFor(kind: MediaKind, mime: string): string {
  if (mime.includes('png')) {
    return 'png';
  }
  if (mime.includes('jpeg') || mime.includes('jpg')) {
    return 'jpg';
  }
  if (mime.includes('webp')) {
    return 'webp';
  }
  if (mime.includes('gif')) {
    return 'gif';
  }
  if (mime.includes('webm')) {
    return 'webm';
  }
  if (mime.includes('mp4')) {
    return 'mp4';
  }
  return kind === 'video' ? 'mp4' : 'png';
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/**
 * Generic HTTP media generator. Everything vendor-specific lives in the
 * provider config, so a Windows build can point at a local ComfyUI/SD server
 * without any code change.
 */
class MediaService {
  private headersFor(cfg: MediaProviderConfig): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(cfg.headers ?? {}),
    };
    if (cfg.apiKey) {
      headers.Authorization = `Bearer ${cfg.apiKey}`;
    }
    return headers;
  }

  private async request(
    url: string,
    init: RequestInit,
    timeoutSec: number,
  ): Promise<any> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutSec * 1000);
    try {
      const res = await fetch(url, {...init, signal: controller.signal});
      const text = await res.text();
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}：${text.slice(0, 300)}`);
      }
      try {
        return JSON.parse(text);
      } catch {
        throw new Error(`响应不是 JSON：${text.slice(0, 200)}`);
      }
    } finally {
      clearTimeout(timer);
    }
  }

  /** Downloads a remote url or decodes base64 into MEDIA_DIR. */
  private async persist(
    payload: string,
    cfg: MediaProviderConfig,
  ): Promise<MediaResult> {
    await ensureDir(MEDIA_DIR);
    const isUrl = cfg.resultType === 'url' || /^https?:\/\//i.test(payload);
    const mime = cfg.kind === 'video' ? 'video/mp4' : 'image/png';
    const name = `${cfg.kind}_${Date.now()}_${uid().slice(0, 6)}.${extensionFor(
      cfg.kind,
      mime,
    )}`;
    const dest = joinPath(MEDIA_DIR, name);

    if (isUrl) {
      const {promise} = RNFS.downloadFile({
        fromUrl: payload,
        toFile: dest,
        headers: cfg.apiKey ? {Authorization: `Bearer ${cfg.apiKey}`} : {},
      });
      const res = await promise;
      if (res.statusCode && res.statusCode >= 400) {
        throw new Error(`下载生成结果失败：HTTP ${res.statusCode}`);
      }
    } else {
      const base64 = payload.replace(/^data:[^;]+;base64,/, '');
      await RNFS.writeFile(dest, base64, 'base64');
    }

    const stat = await RNFS.stat(dest);
    const size = Number(stat.size);
    if (!size) {
      await RNFS.unlink(dest).catch(() => {});
      throw new Error('生成结果为空文件');
    }
    return {path: dest, mime, sizeBytes: size};
  }

  /** Runs one generation end to end and returns the saved local file. */
  async generate(
    cfg: MediaProviderConfig,
    prompt: string,
    onStatus?: (msg: string) => void,
  ): Promise<MediaResult> {
    if (!/^https?:\/\//i.test(cfg.endpoint)) {
      throw new Error(`提供者「${cfg.name}」的接口地址无效`);
    }

    const body = fillTemplate(cfg.bodyTemplate, {
      prompt,
      model: cfg.model ?? '',
      width: cfg.width,
      height: cfg.height,
      seconds: cfg.seconds,
      n: 1,
    });
    // Fail fast on a broken template instead of sending garbage.
    try {
      JSON.parse(body);
    } catch {
      throw new Error('请求体模板不是合法 JSON，请检查提供者配置');
    }

    onStatus?.('提交任务…');
    let json = await this.request(
      cfg.endpoint,
      {method: 'POST', headers: this.headersFor(cfg), body},
      Math.min(cfg.timeoutSec, 120),
    );

    // Async APIs (most video generators) hand back a task id to poll.
    if (cfg.taskIdPath && cfg.pollEndpoint) {
      const taskId = pick(json, cfg.taskIdPath);
      if (taskId == null) {
        throw new Error(`响应中找不到任务 id（${cfg.taskIdPath}）`);
      }
      const pollUrl = cfg.pollEndpoint.replace(
        /\{\{taskId\}\}/g,
        encodeURIComponent(String(taskId)),
      );
      const deadline = Date.now() + cfg.timeoutSec * 1000;
      let done = false;
      while (Date.now() < deadline) {
        await sleep(Math.max(1, cfg.pollIntervalSec) * 1000);
        onStatus?.('生成中…');
        json = await this.request(
          pollUrl,
          {method: 'GET', headers: this.headersFor(cfg)},
          60,
        );
        if (!cfg.pollStatusPath) {
          done = pick(json, cfg.resultPath) != null;
        } else {
          const status = String(pick(json, cfg.pollStatusPath) ?? '');
          if (cfg.pollDoneValue && status === cfg.pollDoneValue) {
            done = true;
          } else if (/fail|error|cancel/i.test(status)) {
            throw new Error(`任务失败：${status}`);
          }
        }
        if (done) {
          break;
        }
      }
      if (!done) {
        throw new Error(`任务在 ${cfg.timeoutSec}s 内未完成`);
      }
    }

    const payload = pick(json, cfg.resultPath);
    if (typeof payload !== 'string' || !payload) {
      throw new Error(
        `响应中找不到结果（${cfg.resultPath}）：${JSON.stringify(json).slice(0, 200)}`,
      );
    }

    onStatus?.('保存文件…');
    return this.persist(payload, cfg);
  }
}

export const mediaService = new MediaService();

/** Templates shown in the provider editor. */
export const MEDIA_PRESETS: MediaPreset[] = [
  {
    label: 'OpenAI 兼容 · 图片',
    hint: '适用于 OpenAI / Azure / 各类 one-api 网关的 /v1/images/generations',
    config: {
      kind: 'image',
      enabled: true,
      endpoint: 'https://api.openai.com/v1/images/generations',
      model: 'gpt-image-1',
      bodyTemplate:
        '{"model":"{{model}}","prompt":"{{prompt}}","size":"{{width}}x{{height}}","n":1}',
      width: 1024,
      height: 1024,
      seconds: 5,
      resultPath: 'data.0.b64_json',
      resultType: 'base64',
      pollIntervalSec: 3,
      timeoutSec: 180,
    },
  },
  {
    label: 'Stable Diffusion WebUI',
    hint: '本机/局域网 A1111：POST /sdapi/v1/txt2img，返回 base64',
    config: {
      kind: 'image',
      enabled: true,
      endpoint: 'http://127.0.0.1:7860/sdapi/v1/txt2img',
      bodyTemplate:
        '{"prompt":"{{prompt}}","width":{{width}},"height":{{height}},"steps":25,"cfg_scale":7}',
      width: 768,
      height: 768,
      seconds: 5,
      resultPath: 'images.0',
      resultType: 'base64',
      pollIntervalSec: 3,
      timeoutSec: 300,
    },
  },
  {
    label: 'ComfyUI 兼容 · 异步',
    hint: '提交后返回任务 id，轮询到完成再取结果 url',
    config: {
      kind: 'image',
      enabled: true,
      endpoint: 'http://127.0.0.1:8188/prompt',
      bodyTemplate: '{"prompt":"{{prompt}}"}',
      width: 1024,
      height: 1024,
      seconds: 5,
      taskIdPath: 'prompt_id',
      pollEndpoint: 'http://127.0.0.1:8188/history/{{taskId}}',
      resultPath: 'outputs.0.url',
      resultType: 'url',
      pollIntervalSec: 3,
      timeoutSec: 600,
    },
  },
  {
    label: '通用视频 · 异步任务',
    hint: '提交 → 拿 task id → 轮询 status=SUCCEEDED → 取视频 url',
    config: {
      kind: 'video',
      enabled: true,
      endpoint: '',
      bodyTemplate:
        '{"model":"{{model}}","prompt":"{{prompt}}","duration":{{seconds}},"size":"{{width}}x{{height}}"}',
      width: 1280,
      height: 720,
      seconds: 5,
      taskIdPath: 'output.task_id',
      pollEndpoint: 'https://example.com/tasks/{{taskId}}',
      pollStatusPath: 'output.task_status',
      pollDoneValue: 'SUCCEEDED',
      resultPath: 'output.video_url',
      resultType: 'url',
      pollIntervalSec: 5,
      timeoutSec: 900,
    },
  },
];
