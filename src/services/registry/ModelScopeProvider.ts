import {
  RegistryConfig,
  RegistryModelDetail,
  RegistryModelFile,
  RegistrySearchResult,
} from '@/types';
import {detectQuant, isGguf} from '@/utils/format';
import {
  httpJson,
  ModelRegistryProvider,
} from './ModelRegistryProvider';

/**
 * ModelScope (modelscope.cn) provider.
 *
 * Endpoints used (public, unauthenticated):
 *  - Search:  PUT  {api}/api/v1/dolphin/models   (POST returns 404)
 *  - Detail:  GET  {api}/api/v1/models/{repoId}
 *  - Files:   GET  {api}/api/v1/models/{repoId}/repo/files?Revision=master&Recursive=true
 *  - Download: {api}/api/v1/models/{repoId}/repo?Revision=master&FilePath={path}
 */
export class ModelScopeProvider implements ModelRegistryProvider {
  constructor(public readonly config: RegistryConfig) {}

  private headers(): Record<string, string> {
    const h: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    if (this.config.token) {
      h.Authorization = `Bearer ${this.config.token}`;
    }
    return h;
  }

  webUrl(repoId: string): string {
    return `${this.config.baseUrl.replace(/\/$/, '')}/models/${repoId}`;
  }

  downloadUrl(repoId: string, filePath: string): string {
    const api = this.config.apiBaseUrl.replace(/\/$/, '');
    return `${api}/api/v1/models/${repoId}/repo?Revision=master&FilePath=${encodeURIComponent(
      filePath,
    )}`;
  }

  async search(query: string, page = 1): Promise<RegistrySearchResult[]> {
    const api = this.config.apiBaseUrl.replace(/\/$/, '');
    const body = {
      PageSize: 20,
      PageNumber: page,
      SortBy: 'Default',
      Target: '',
      SingleCriterion: [],
      Name: query,
    };
    const data = await httpJson<ModelScopeSearchResponse>(
      `${api}/api/v1/dolphin/models`,
      {
        // The endpoint only answers to PUT; POST responds 404.
        method: 'PUT',
        headers: this.headers(),
        body: JSON.stringify(body),
      },
    );

    const models = data?.Data?.Model?.Models ?? [];
    return models.map(m => {
      const repoId = `${m.Path}/${m.Name}`;
      return {
        registryId: this.config.id,
        repoId,
        name: m.ChineseName || m.Name,
        author: m.Path,
        downloads: m.Downloads,
        likes: m.Stars,
        description: m.Description,
        tags: m.Tasks?.map(t => t.Name).filter(Boolean),
        updatedAt: m.LastUpdatedTime
          ? new Date(m.LastUpdatedTime * 1000).toISOString()
          : undefined,
      } satisfies RegistrySearchResult;
    });
  }

  async getDetail(repoId: string): Promise<RegistryModelDetail> {
    const api = this.config.apiBaseUrl.replace(/\/$/, '');
    const [detail, filesResp] = await Promise.all([
      httpJson<ModelScopeDetailResponse>(
        `${api}/api/v1/models/${repoId}`,
        {headers: this.headers()},
      ).catch(() => undefined),
      httpJson<ModelScopeFilesResponse>(
        `${api}/api/v1/models/${repoId}/repo/files?Revision=master&Recursive=true`,
        {headers: this.headers()},
      ),
    ]);

    const files: RegistryModelFile[] = (filesResp?.Data?.Files ?? [])
      .filter(f => f.Type === 'blob' && isGguf(f.Name))
      .map(f => ({
        path: f.Path,
        sizeBytes: f.Size ?? 0,
        quant: detectQuant(f.Name),
        downloadUrl: this.downloadUrl(repoId, f.Path),
      }));

    const d = detail?.Data;
    return {
      registryId: this.config.id,
      repoId,
      name: d?.ChineseName || d?.Name || repoId,
      author: repoId.split('/')[0] ?? '',
      description: d?.Description,
      license: d?.License,
      likes: d?.Stars,
      downloads: d?.Downloads,
      readme: d?.ReadMeContent,
      tags: d?.Tags,
      homepage: this.webUrl(repoId),
      files,
    };
  }
}

// --- Raw response shapes (partial) --------------------------------------

interface ModelScopeSearchResponse {
  Data?: {
    Model?: {
      Models?: Array<{
        Name: string;
        Path: string;
        ChineseName?: string;
        Description?: string;
        Downloads?: number;
        Stars?: number;
        LastUpdatedTime?: number;
        Tasks?: Array<{Name: string}>;
      }>;
    };
  };
}

interface ModelScopeDetailResponse {
  Data?: {
    Name?: string;
    ChineseName?: string;
    Description?: string;
    License?: string;
    Stars?: number;
    Downloads?: number;
    ReadMeContent?: string;
    Tags?: string[];
  };
}

interface ModelScopeFilesResponse {
  Data?: {
    Files?: Array<{
      Name: string;
      Path: string;
      Type: string; // 'blob' | 'tree'
      Size?: number;
    }>;
  };
}
