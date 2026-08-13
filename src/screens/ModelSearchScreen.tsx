import React, {useState} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Badge, EmptyState} from '@/components/ui';
import {RegistrySearchResult} from '@/types';
import {useModelStore} from '@/store/modelStore';
import {createProvider} from '@/services/registry';
import {useTheme} from '@/theme';
import {formatCount} from '@/utils/format';
import {ScreenProps} from '@/navigation/types';

export function ModelSearchScreen({navigation}: ScreenProps<'ModelSearch'>) {
  const t = useTheme();
  const registries = useModelStore(s => s.registries);
  const enabled = registries.filter(r => r.enabled);

  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<RegistrySearchResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ggufOnly, setGgufOnly] = useState(true);
  const [page, setPage] = useState(1);
  const [lastQuery, setLastQuery] = useState('');

  /** Most GGUF repos advertise it in the repo name or tags. */
  const looksGguf = (r: RegistrySearchResult) =>
    /gguf/i.test(r.repoId) ||
    /gguf/i.test(r.name) ||
    (r.tags ?? []).some(tag => /gguf/i.test(tag));

  const runSearch = async (nextPage = 1) => {
    const q = query.trim();
    if (!q) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const failures: string[] = [];
      const all = await Promise.all(
        enabled.map(async r => {
          try {
            return await createProvider(r).search(q, nextPage);
          } catch (e) {
            failures.push(
              `${r.name}: ${e instanceof Error ? e.message : String(e)}`,
            );
            return [] as RegistrySearchResult[];
          }
        }),
      );
      const merged = all.flat();
      setPage(nextPage);
      setLastQuery(q);
      setResults(prev => (nextPage === 1 ? merged : [...prev, ...merged]));

      if (failures.length) {
        setError(`部分来源请求失败：\n${failures.join('\n')}`);
      } else if (merged.length === 0 && nextPage === 1) {
        setError('未找到结果，请换个关键词。');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  const visible = ggufOnly ? results.filter(looksGguf) : results;

  return (
    <SafeAreaView
      style={{flex: 1, backgroundColor: t.colors.background}}
      edges={['top']}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: t.spacing(3),
          paddingVertical: t.spacing(2),
          gap: t.spacing(2),
        }}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={{padding: 6}}>
          <Text style={{color: t.colors.text, fontSize: 22}}>{'‹'}</Text>
        </TouchableOpacity>
        <TextInput
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => void runSearch(1)}
          returnKeyType="search"
          autoFocus
          placeholder="搜索模型，如 hunyuan gguf"
          placeholderTextColor={t.colors.textMuted}
          style={{
            flex: 1,
            color: t.colors.text,
            backgroundColor: t.colors.surfaceAlt,
            borderRadius: t.radius.md,
            paddingHorizontal: t.spacing(3.5),
            paddingVertical: t.spacing(2.5),
            fontSize: 15,
          }}
        />
        <TouchableOpacity
          onPress={() => void runSearch(1)}
          style={{
            backgroundColor: t.colors.primary,
            borderRadius: t.radius.md,
            paddingHorizontal: t.spacing(3.5),
            paddingVertical: t.spacing(2.5),
          }}>
          <Text style={{color: '#fff', fontWeight: '600'}}>搜索</Text>
        </TouchableOpacity>
      </View>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: t.spacing(2),
          paddingHorizontal: t.spacing(4),
          paddingBottom: t.spacing(2),
        }}>
        <TouchableOpacity
          onPress={() => setGgufOnly(v => !v)}
          style={{
            borderWidth: 1,
            borderColor: ggufOnly ? t.colors.primary : t.colors.border,
            backgroundColor: ggufOnly ? t.colors.primary + '22' : 'transparent',
            borderRadius: t.radius.sm,
            paddingHorizontal: t.spacing(2.5),
            paddingVertical: t.spacing(1.5),
          }}>
          <Text
            style={{
              color: ggufOnly ? t.colors.primary : t.colors.textMuted,
              fontSize: 12,
            }}>
            {ggufOnly ? '✓ ' : ''}仅 GGUF 仓库
          </Text>
        </TouchableOpacity>
        <Text style={{color: t.colors.textMuted, fontSize: 12}}>
          {results.length > 0
            ? `显示 ${visible.length} / 共 ${results.length}`
            : ''}
        </Text>
      </View>

      {enabled.length === 0 ? (
        <EmptyState
          title="未启用任何模型社区"
          subtitle="请先在设置 → 模型社区中启用 ModelScope 等来源。"
        />
      ) : loading && results.length === 0 ? (
        <View style={{padding: t.spacing(10)}}>
          <ActivityIndicator color={t.colors.primary} />
        </View>
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(r, i) => `${r.registryId}:${r.repoId}:${i}`}
          contentContainerStyle={{padding: t.spacing(3)}}
          renderItem={({item}) => (
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() =>
                navigation.navigate('RegistryDetail', {
                  registryId: item.registryId,
                  repoId: item.repoId,
                })
              }
              style={{
                backgroundColor: t.colors.surface,
                borderRadius: t.radius.md,
                borderWidth: 1,
                borderColor: t.colors.border,
                padding: t.spacing(3.5),
                marginBottom: t.spacing(2),
              }}>
              <Text
                numberOfLines={1}
                style={{color: t.colors.text, fontSize: 15, fontWeight: '600'}}>
                {item.name}
              </Text>
              <Text
                numberOfLines={1}
                style={{color: t.colors.textMuted, fontSize: 12, marginTop: 2}}>
                {item.repoId}
              </Text>
              {item.description ? (
                <Text
                  numberOfLines={2}
                  style={{color: t.colors.textMuted, fontSize: 12, marginTop: 4}}>
                  {item.description}
                </Text>
              ) : null}
              <View style={{flexDirection: 'row', gap: 8, marginTop: 8}}>
                <Badge text={item.registryId} />
                <Badge text={`⬇ ${formatCount(item.downloads)}`} color={t.colors.textMuted} />
                <Badge text={`❤ ${formatCount(item.likes)}`} color={t.colors.danger} />
              </View>
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            error ? (
              <EmptyState title="没有结果" subtitle={error} />
            ) : results.length > 0 ? (
              <EmptyState
                title="没有 GGUF 仓库"
                subtitle="当前关键词的结果里没有 GGUF 仓库，可关闭上方的“仅 GGUF 仓库”查看全部。"
              />
            ) : (
              <EmptyState
                title="搜索模型"
                subtitle={`已启用来源：${enabled
                  .map(r => r.name)
                  .join('、')}`}
              />
            )
          }
          ListFooterComponent={
            results.length > 0 ? (
              <View style={{paddingVertical: t.spacing(4)}}>
                {error ? (
                  <Text
                    style={{
                      color: t.colors.danger,
                      fontSize: 12,
                      marginBottom: t.spacing(3),
                    }}>
                    {error}
                  </Text>
                ) : null}
                <TouchableOpacity
                  disabled={loading}
                  onPress={() => void runSearch(page + 1)}
                  style={{
                    alignItems: 'center',
                    paddingVertical: t.spacing(3),
                    borderRadius: t.radius.md,
                    borderWidth: 1,
                    borderColor: t.colors.border,
                  }}>
                  {loading ? (
                    <ActivityIndicator color={t.colors.primary} />
                  ) : (
                    <Text style={{color: t.colors.primary, fontSize: 14}}>
                      加载更多（第 {page + 1} 页 · {lastQuery}）
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            ) : null
          }
        />
      )}
    </SafeAreaView>
  );
}
