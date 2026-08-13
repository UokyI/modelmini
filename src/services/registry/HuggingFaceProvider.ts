import {
  RegistryConfig,
  RegistryModelDetail,
  RegistryModelFile,
  RegistrySearchResult,
} from '@/types';
import {detectQuant, isGguf} from '@/utils/format';
import {httpJson, ModelRegistryProvider} from './ModelRegistryProvider';

/**
 * HuggingFace (huggingface.co) provider.
 *
 *  - Search: GET {api}/api/models?search=..&filter=gguf&limit=20&full=true
 *  - Detail: GET {api}/api/models/{repoId}
 *  - Download: {api}/{repoId}/resolve/main/{path}
 */
export class HuggingFaceProvider implements ModelRegistryProvider {
  constructor(public readonly config: RegistryConfig) {}

  private headers(): Record<string, string> {
    const h: Record<string, string> = {Accept: 'application/json'};
    if (this.config.token) {
      h.Authorization = `Bearer ${this.config.token}`;
    }
    return h;
  }

  webUrl(repoId: string): string {
    return `${this.config.baseUrl.replace(/\/$/, '')}/${repoId}`;
  }

  downloadUrl(repoId: string, filePath: string): string {
    const api = this.config.apiBaseUrl.replace(/\/$/, '');
    return `${api}/${repoId}/resolve/main/${filePath}?download=true`;
  }

  async search(query: string, page = 1): Promise<RegistrySearchResult[]> {
    const api = this.config.apiBaseUrl.replace(/\/$/, '');
    const url =
      `${api}/api/models?search=${encodeURIComponent(query)}` +
      `&filter=gguf&limit=20&full=false&sort=downloads&direction=-1` +
      `&skip=${(page - 1) * 20}`;
    const data = await httpJson<HFModel[]>(url, {headers: this.headers()});
    return data.map(m => ({
      registryId: this.config.id,
      repoId: m.id,
      name: m.id.split('/').pop() ?? m.id,
      author: m.id.split('/')[0] ?? '',
      downloads: m.downloads,
      likes: m.likes,
      tags: m.tags,
      updatedAt: m.lastModified,
    }));
  }

  async getDetail(repoId: string): Promise<RegistryModelDetail> {
    const api = this.config.apiBaseUrl.replace(/\/$/, '');
    const m = await httpJson<HFModelDetail>(
      `${api}/api/models/${repoId}`,
      {headers: this.headers()},
    );

    const files: RegistryModelFile[] = (m.siblings ?? [])
      .filter(s => isGguf(s.rfilename))
      .map(s => ({
        path: s.rfilename,
        sizeBytes: s.size ?? 0,
        quant: detectQuant(s.rfilename),
        downloadUrl: this.downloadUrl(repoId, s.rfilename),
      }));

    return {
      registryId: this.config.id,
      repoId,
      name: repoId.split('/').pop() ?? repoId,
      author: repoId.split('/')[0] ?? '',
      description: m.cardData?.summary,
      license: m.cardData?.license,
      likes: m.likes,
      downloads: m.downloads,
      tags: m.tags,
      homepage: this.webUrl(repoId),
      files,
    };
  }
}

// --- Raw response shapes (partial) --------------------------------------

interface HFModel {
  id: string;
  downloads?: number;
  likes?: number;
  tags?: string[];
  lastModified?: string;
}

interface HFModelDetail extends HFModel {
  siblings?: Array<{rfilename: string; size?: number}>;
  cardData?: {license?: string; summary?: string};
}
