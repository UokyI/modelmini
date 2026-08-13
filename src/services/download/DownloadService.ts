import RNFS from 'react-native-fs';
import {RegistryModelFile} from '@/types';
import {REGISTRY_USER_AGENT} from '@/services/registry/ModelRegistryProvider';
import {ensureDir, joinPath, MODELS_DIR} from '@/utils/paths';

export interface DownloadHandle {
  jobId: number;
  destPath: string;
  promise: Promise<RNFS.DownloadResult>;
}

export interface DownloadProgress {
  receivedBytes: number;
  totalBytes: number;
  ratio: number;
}

/**
 * Streams a model file to local storage with progress + cancel support.
 * Uses react-native-fs background-capable downloader.
 */
export class DownloadService {
  private jobs = new Map<string, number>();

  /** Build the on-device destination path for a repo file. */
  destFor(repoId: string, file: RegistryModelFile): string {
    const safeRepo = repoId.replace(/[^\w.-]+/g, '_');
    const fileName = file.path.split('/').pop() ?? 'model.gguf';
    return joinPath(MODELS_DIR, `${safeRepo}__${fileName}`);
  }

  async start(
    taskId: string,
    file: RegistryModelFile,
    destPath: string,
    onProgress: (p: DownloadProgress) => void,
    token?: string,
  ): Promise<RNFS.DownloadResult> {
    await ensureDir(MODELS_DIR);

    // Fail fast instead of filling the disk and dying mid-transfer.
    if (file.sizeBytes > 0) {
      try {
        const fs = await RNFS.getFSInfo();
        const free = Number(fs.freeSpace) || 0;
        if (free > 0 && free < file.sizeBytes * 1.05) {
          throw new Error(
            `存储空间不足：需要 ${mb(file.sizeBytes)}，可用 ${mb(free)}`,
          );
        }
      } catch (e: any) {
        if (String(e?.message ?? '').startsWith('存储空间不足')) {
          throw e;
        }
        // getFSInfo unsupported: continue without the precheck
      }
    }

    // ModelScope answers 403 to requests without a browser-like User-Agent.
    const headers: Record<string, string> = {
      'User-Agent': REGISTRY_USER_AGENT,
      Accept: '*/*',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const {jobId, promise} = RNFS.downloadFile({
      fromUrl: file.downloadUrl,
      toFile: destPath,
      headers,
      background: true,
      discretionary: true,
      cacheable: false,
      progressInterval: 400,
      progressDivider: 1,
      begin: res => {
        onProgress({
          receivedBytes: 0,
          totalBytes: res.contentLength || file.sizeBytes,
          ratio: 0,
        });
      },
      progress: res => {
        const total = res.contentLength || file.sizeBytes || 0;
        onProgress({
          receivedBytes: res.bytesWritten,
          totalBytes: total,
          ratio: total > 0 ? res.bytesWritten / total : 0,
        });
      },
    });

    this.jobs.set(taskId, jobId);
    try {
      const result = await promise;
      if (result.statusCode && result.statusCode >= 400) {
        await this.safeUnlink(destPath);
        throw new Error(`下载失败，HTTP ${result.statusCode}`);
      }
      // A truncated/aborted transfer leaves a partial file behind.
      const stat = await RNFS.stat(destPath).catch(() => null);
      const written = stat ? Number(stat.size) || 0 : 0;
      if (written === 0) {
        await this.safeUnlink(destPath);
        throw new Error('下载完成但文件为空，请重试');
      }
      if (file.sizeBytes > 0 && written < file.sizeBytes * 0.99) {
        await this.safeUnlink(destPath);
        throw new Error(
          `下载不完整：已写入 ${mb(written)} / 预期 ${mb(file.sizeBytes)}`,
        );
      }
      return result;
    } finally {
      this.jobs.delete(taskId);
    }
  }

  cancel(taskId: string): void {
    const jobId = this.jobs.get(taskId);
    if (jobId != null) {
      RNFS.stopDownload(jobId);
      this.jobs.delete(taskId);
    }
  }

  async remove(path: string): Promise<void> {
    await this.safeUnlink(path);
  }

  private async safeUnlink(path: string): Promise<void> {
    try {
      if (await RNFS.exists(path)) {
        await RNFS.unlink(path);
      }
    } catch {
      // ignore
    }
  }
}

export const downloadService = new DownloadService();

function mb(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(0)} MB`;
}
