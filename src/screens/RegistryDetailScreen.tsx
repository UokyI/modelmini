import React, {useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Badge, Button, Card, SectionTitle} from '@/components/ui';
import {RegistryModelDetail} from '@/types';
import {useModelStore} from '@/store/modelStore';
import {createProvider} from '@/services/registry';
import {useTheme} from '@/theme';
import {formatBytes, formatCount} from '@/utils/format';
import {ScreenProps} from '@/navigation/types';

export function RegistryDetailScreen({
  route,
  navigation,
}: ScreenProps<'RegistryDetail'>) {
  const t = useTheme();
  const {registryId, repoId} = route.params;
  const registries = useModelStore(s => s.registries);
  const startDownload = useModelStore(s => s.startDownload);
  const cancelDownload = useModelStore(s => s.cancelDownload);
  const downloads = useModelStore(s => s.downloads);
  const models = useModelStore(s => s.models);

  const [detail, setDetail] = useState<RegistryModelDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const registry = registries.find(r => r.id === registryId);

  useEffect(() => {
    let mounted = true;
    (async () => {
      if (!registry) {
        setError('未找到对应的模型社区配置');
        setLoading(false);
        return;
      }
      try {
        const d = await createProvider(registry).getDetail(repoId);
        if (mounted) {
          setDetail(d);
        }
      } catch (e) {
        if (mounted) {
          setError(e instanceof Error ? e.message : String(e));
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, [registry, repoId]);

  const isDownloadingFile = (path: string) =>
    Object.values(downloads).some(
      d =>
        d.repoId === repoId &&
        d.file.path === path &&
        d.status === 'downloading',
    );

  /** Latest task for a file, whatever its state. */
  const taskFor = (path: string) =>
    Object.values(downloads)
      .filter(d => d.repoId === repoId && d.file.path === path)
      .pop();

  const isInstalled = (path: string) => {
    const fileName = path.split('/').pop();
    return models.some(m => m.filePath.endsWith(`__${fileName}`));
  };

  const onDownload = async (file: RegistryModelDetail['files'][number]) => {
    try {
      await startDownload(registryId, repoId, file);
    } catch (e: any) {
      Alert.alert('下载失败', String(e?.message ?? e));
    }
  };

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
        }}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={{padding: 6}}>
          <Text style={{color: t.colors.text, fontSize: 22}}>{'‹'}</Text>
        </TouchableOpacity>
        <Text
          numberOfLines={1}
          style={{
            flex: 1,
            color: t.colors.text,
            fontSize: 16,
            fontWeight: '600',
          }}>
          {repoId}
        </Text>
      </View>

      {loading ? (
        <View style={{padding: t.spacing(10)}}>
          <ActivityIndicator color={t.colors.primary} />
        </View>
      ) : error ? (
        <View style={{padding: t.spacing(6)}}>
          <Text style={{color: t.colors.danger}}>{error}</Text>
        </View>
      ) : detail ? (
        <ScrollView contentContainerStyle={{padding: t.spacing(4)}}>
          <Card>
            <Text style={{color: t.colors.text, fontSize: 18, fontWeight: '700'}}>
              {detail.name}
            </Text>
            <Text style={{color: t.colors.textMuted, fontSize: 12, marginTop: 2}}>
              {detail.author}
            </Text>
            <View style={{flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap'}}>
              <Badge text={`⬇ ${formatCount(detail.downloads)}`} />
              <Badge text={`❤ ${formatCount(detail.likes)}`} color={t.colors.danger} />
              {detail.license ? (
                <Badge text={detail.license} color={t.colors.warning} />
              ) : null}
            </View>
            {detail.description ? (
              <Text style={{color: t.colors.text, fontSize: 14, marginTop: 12, lineHeight: 20}}>
                {detail.description}
              </Text>
            ) : null}
            {detail.homepage ? (
              <Button
                title="在浏览器中打开"
                variant="ghost"
                onPress={() => Linking.openURL(detail.homepage!)}
                style={{marginTop: t.spacing(3)}}
              />
            ) : null}
          </Card>

          <SectionTitle>可下载文件 (GGUF)</SectionTitle>
          {detail.files.length === 0 ? (
            <Text style={{color: t.colors.textMuted, fontSize: 13}}>
              该仓库未发现 GGUF 文件。
            </Text>
          ) : (
            detail.files.map(f => {
              const downloading = isDownloadingFile(f.path);
              const task = taskFor(f.path);
              const installed = isInstalled(f.path);
              const pct =
                task && task.totalBytes > 0
                  ? Math.round((task.receivedBytes / task.totalBytes) * 100)
                  : 0;
              return (
                <View
                  key={f.path}
                  style={{
                    backgroundColor: t.colors.surface,
                    borderRadius: t.radius.md,
                    borderWidth: 1,
                    borderColor: t.colors.border,
                    padding: t.spacing(3.5),
                    marginBottom: t.spacing(2),
                  }}>
                  <Text numberOfLines={1} style={{color: t.colors.text, fontWeight: '600'}}>
                    {f.path.split('/').pop()}
                  </Text>
                  <View style={{flexDirection: 'row', gap: 8, marginTop: 6}}>
                    <Badge text={formatBytes(f.sizeBytes)} />
                    {f.quant ? <Badge text={f.quant} color={t.colors.warning} /> : null}
                    {installed ? (
                      <Badge text="已安装" color={t.colors.success} />
                    ) : null}
                  </View>

                  {downloading ? (
                    <View style={{marginTop: t.spacing(3)}}>
                      <View
                        style={{
                          height: 4,
                          borderRadius: 2,
                          backgroundColor: t.colors.surfaceAlt,
                          overflow: 'hidden',
                        }}>
                        <View
                          style={{
                            width: `${pct}%`,
                            height: '100%',
                            backgroundColor: t.colors.primary,
                          }}
                        />
                      </View>
                      <Text
                        style={{
                          color: t.colors.textMuted,
                          fontSize: 12,
                          marginTop: 4,
                        }}>
                        {formatBytes(task?.receivedBytes ?? 0)} /{' '}
                        {formatBytes(task?.totalBytes ?? f.sizeBytes)} ({pct}%)
                      </Text>
                    </View>
                  ) : task?.status === 'error' ? (
                    <Text
                      style={{
                        color: t.colors.danger,
                        fontSize: 12,
                        marginTop: t.spacing(2),
                      }}>
                      {task.error}
                    </Text>
                  ) : null}

                  {downloading ? (
                    <Button
                      title="取消下载"
                      variant="secondary"
                      onPress={() => cancelDownload(task!.id)}
                      style={{marginTop: t.spacing(3)}}
                    />
                  ) : (
                    <Button
                      title={installed ? '已安装' : task?.status === 'error' ? '重试下载' : '下载'}
                      onPress={() => void onDownload(f)}
                      disabled={installed}
                      style={{marginTop: t.spacing(3)}}
                    />
                  )}
                </View>
              );
            })
          )}

          {detail.readme ? (
            <>
              <SectionTitle>README</SectionTitle>
              <Card>
                <Text style={{color: t.colors.text, fontSize: 13, lineHeight: 19}}>
                  {detail.readme.slice(0, 4000)}
                </Text>
              </Card>
            </>
          ) : null}
          <View style={{height: t.spacing(10)}} />
        </ScrollView>
      ) : null}
    </SafeAreaView>
  );
}
