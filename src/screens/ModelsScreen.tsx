import React, {useEffect} from 'react';
import {Alert, FlatList, Text, TouchableOpacity, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import DocumentPicker, {types} from 'react-native-document-picker';
import RNFS from 'react-native-fs';
import {Badge, Button, EmptyState, SectionTitle} from '@/components/ui';
import {LocalModel} from '@/types';
import {useModelStore} from '@/store/modelStore';
import {useTheme} from '@/theme';
import {formatBytes, isGguf} from '@/utils/format';
import {joinPath, MODELS_DIR, ensureDir} from '@/utils/paths';
import {TabScreenProps} from '@/navigation/types';

export function ModelsScreen({navigation}: TabScreenProps<'Models'>) {
  const t = useTheme();
  const models = useModelStore(s => s.models);
  const activeModelId = useModelStore(s => s.activeModelId);
  const setActiveModel = useModelStore(s => s.setActiveModel);
  const removeModel = useModelStore(s => s.removeModel);
  const importLocalFile = useModelStore(s => s.importLocalFile);
  const addModel = useModelStore(s => s.addModel);
  const refreshModelsFromDisk = useModelStore(s => s.refreshModelsFromDisk);
  const downloads = useModelStore(s => s.downloads);
  const cancelDownload = useModelStore(s => s.cancelDownload);
  const clearDownload = useModelStore(s => s.clearDownload);

  useEffect(() => {
    void refreshModelsFromDisk();
  }, [refreshModelsFromDisk]);

  const activeDownloads = Object.values(downloads).filter(
    d => d.status === 'downloading',
  );
  const failedDownloads = Object.values(downloads).filter(
    d => d.status === 'error' || d.status === 'paused',
  );

  const pickLocal = async () => {
    try {
      const res = await DocumentPicker.pickSingle({
        type: [types.allFiles],
        copyTo: 'documentDirectory',
      });
      const name = res.name ?? 'model.gguf';
      if (!isGguf(name)) {
        Alert.alert('不支持的文件', '请选择 .gguf 格式的模型文件。');
        return;
      }
      // Copy into app models dir for stable access.
      await ensureDir(MODELS_DIR);
      const dest = joinPath(MODELS_DIR, name);
      const srcPath = res.fileCopyUri ?? res.uri;
      if (srcPath && srcPath !== dest) {
        if (await RNFS.exists(dest)) {
          await RNFS.unlink(dest);
        }
        await RNFS.copyFile(srcPath.replace('file://', ''), dest);
      }
      const stat = await RNFS.stat(dest);
      addModel({
        id: `${Date.now()}`,
        name: name.replace(/\.gguf$/i, ''),
        filePath: dest,
        format: 'gguf',
        sizeBytes: Number(stat.size) || res.size || 0,
        source: 'local',
        addedAt: Date.now(),
      });
    } catch (e) {
      if (DocumentPicker.isCancel(e)) {
        return;
      }
      // Fallback: some devices don't allow copyTo; try importing by uri.
      try {
        const err = e as {uri?: string; name?: string};
        if (err.uri) {
          await importLocalFile(err.uri.replace('file://', ''), err.name);
          return;
        }
      } catch {
        // ignore
      }
      Alert.alert('导入失败', e instanceof Error ? e.message : String(e));
    }
  };

  const confirmRemove = (m: LocalModel) => {
    Alert.alert(
      '删除模型',
      `确定要删除 "${m.name}" 吗？${
        m.source === 'downloaded' ? '（将同时删除本地文件）' : ''
      }`,
      [
        {text: '取消', style: 'cancel'},
        {
          text: '删除',
          style: 'destructive',
          onPress: () => void removeModel(m.id),
        },
      ],
    );
  };

  return (
    <SafeAreaView
      style={{flex: 1, backgroundColor: t.colors.background}}
      edges={['top']}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: t.spacing(4),
          paddingVertical: t.spacing(3),
        }}>
        <Text
          style={{
            flex: 1,
            color: t.colors.text,
            fontSize: 22,
            fontWeight: '700',
          }}>
          模型
        </Text>
        <TouchableOpacity
          onPress={() => navigation.navigate('ModelSearch')}
          style={{
            backgroundColor: t.colors.primary,
            borderRadius: t.radius.md,
            paddingHorizontal: t.spacing(3.5),
            paddingVertical: t.spacing(2),
          }}>
          <Text style={{color: '#fff', fontWeight: '600'}}>搜索下载</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={models}
        keyExtractor={m => m.id}
        contentContainerStyle={{paddingBottom: t.spacing(10)}}
        ListHeaderComponent={
          <View style={{paddingHorizontal: t.spacing(4)}}>
            <Button title="从本地导入 GGUF 文件" onPress={pickLocal} variant="secondary" />
            {activeDownloads.length > 0 ? (
              <>
                <SectionTitle>下载中</SectionTitle>
                {activeDownloads.map(d => {
                  const pct =
                    d.totalBytes > 0
                      ? Math.round((d.receivedBytes / d.totalBytes) * 100)
                      : 0;
                  return (
                    <View
                      key={d.id}
                      style={{
                        backgroundColor: t.colors.surface,
                        borderRadius: t.radius.md,
                        padding: t.spacing(3),
                        marginBottom: t.spacing(2),
                      }}>
                      <Text numberOfLines={1} style={{color: t.colors.text}}>
                        {d.file.path.split('/').pop()}
                      </Text>
                      <Text style={{color: t.colors.textMuted, fontSize: 12}}>
                        {formatBytes(d.receivedBytes)} / {formatBytes(d.totalBytes)} ({pct}%)
                      </Text>
                      <TouchableOpacity
                        onPress={() => cancelDownload(d.id)}
                        style={{marginTop: t.spacing(2)}}>
                        <Text style={{color: t.colors.danger, fontSize: 13}}>
                          取消下载
                        </Text>
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </>
            ) : null}
            {failedDownloads.length > 0 ? (
              <>
                <SectionTitle>未完成</SectionTitle>
                {failedDownloads.map(d => (
                  <View
                    key={d.id}
                    style={{
                      backgroundColor: t.colors.surface,
                      borderRadius: t.radius.md,
                      padding: t.spacing(3),
                      marginBottom: t.spacing(2),
                    }}>
                    <Text numberOfLines={1} style={{color: t.colors.text}}>
                      {d.file.path.split('/').pop()}
                    </Text>
                    <Text
                      style={{
                        color: d.status === 'error' ? t.colors.danger : t.colors.textMuted,
                        fontSize: 12,
                        marginTop: 2,
                      }}>
                      {d.status === 'error' ? d.error ?? '下载失败' : '已取消'}
                    </Text>
                    <TouchableOpacity
                      onPress={() => clearDownload(d.id)}
                      style={{marginTop: t.spacing(2)}}>
                      <Text style={{color: t.colors.primary, fontSize: 13}}>
                        清除
                      </Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </>
            ) : null}
            <SectionTitle>已安装 ({models.length})</SectionTitle>
          </View>
        }
        renderItem={({item}) => {
          const active = item.id === activeModelId;
          return (
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() =>
                navigation.navigate('LocalModelDetail', {modelId: item.id})
              }
              style={{
                marginHorizontal: t.spacing(4),
                marginBottom: t.spacing(2),
                backgroundColor: t.colors.surface,
                borderRadius: t.radius.md,
                borderWidth: active ? 2 : 1,
                borderColor: active ? t.colors.primary : t.colors.border,
                padding: t.spacing(3.5),
              }}>
              <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
                <Text
                  numberOfLines={1}
                  style={{
                    flex: 1,
                    color: t.colors.text,
                    fontSize: 15,
                    fontWeight: '600',
                  }}>
                  {item.name}
                </Text>
                {active ? <Badge text="使用中" color={t.colors.success} /> : null}
              </View>
              <View
                style={{flexDirection: 'row', gap: 8, marginTop: 6, flexWrap: 'wrap'}}>
                <Badge text={formatBytes(item.sizeBytes)} />
                {item.meta?.quantization ? (
                  <Badge text={item.meta.quantization} color={t.colors.warning} />
                ) : null}
                <Badge
                  text={item.source === 'downloaded' ? '已下载' : '本地'}
                  color={t.colors.textMuted}
                />
              </View>
              <View style={{flexDirection: 'row', gap: 8, marginTop: t.spacing(3)}}>
                <Button
                  title={active ? '当前模型' : '设为当前'}
                  onPress={() => setActiveModel(item.id)}
                  variant={active ? 'ghost' : 'primary'}
                  disabled={active}
                  style={{flex: 1}}
                />
                <Button
                  title="删除"
                  onPress={() => confirmRemove(item)}
                  variant="ghost"
                />
              </View>
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          <EmptyState
            title="还没有模型"
            subtitle="从本地导入 GGUF 文件，或点击右上角搜索并下载。"
          />
        }
      />
    </SafeAreaView>
  );
}
