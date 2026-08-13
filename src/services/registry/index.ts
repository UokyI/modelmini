import {RegistryConfig} from '@/types';
import {HuggingFaceProvider} from './HuggingFaceProvider';
import {ModelScopeProvider} from './ModelScopeProvider';
import {ModelRegistryProvider} from './ModelRegistryProvider';

/** Built-in registry configurations shipped with the app. */
export const DEFAULT_REGISTRIES: RegistryConfig[] = [
  {
    id: 'modelscope',
    kind: 'modelscope',
    name: 'ModelScope (魔搭社区)',
    baseUrl: 'https://www.modelscope.cn',
    apiBaseUrl: 'https://www.modelscope.cn',
    enabled: true,
  },
  {
    id: 'huggingface',
    kind: 'huggingface',
    name: 'Hugging Face',
    baseUrl: 'https://huggingface.co',
    apiBaseUrl: 'https://huggingface.co',
    enabled: false,
  },
];

export function createProvider(
  config: RegistryConfig,
): ModelRegistryProvider {
  switch (config.kind) {
    case 'modelscope':
      return new ModelScopeProvider(config);
    case 'huggingface':
      return new HuggingFaceProvider(config);
    default:
      throw new Error(`Unsupported registry kind: ${config.kind}`);
  }
}

export * from './ModelRegistryProvider';
export {ModelScopeProvider} from './ModelScopeProvider';
export {HuggingFaceProvider} from './HuggingFaceProvider';
