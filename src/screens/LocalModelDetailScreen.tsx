import React from 'react';
import {Alert, Linking, ScrollView, Text, TouchableOpacity, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import DocumentPicker from 'react-native-document-picker';
import RNFS from 'react-native-fs';
import {Badge, Button, Card, Divider, Row, SectionTitle} from '@/components/ui';
import {useModelStore} from '@/store/modelStore';
import {useTheme} from '@/theme';
import {formatBytes} from '@/utils/format';
import {MODELS_DIR, ensureDir} from '@/utils/paths';
import {ScreenProps} from '@/navigation/types';

export function LocalModelDetailScreen({
  route,
  navigation,
}: ScreenProps<'LocalModelDetail'>) {
  const t = useTheme();
  const {modelId} = route.params;
  const model = useModelStore(s => s.models.find(m => m.id === modelId));
  const activeModelId = useModelStore(s => s.activeModelId);
  const setActiveModel = useModelStore(s => s.setActiveModel);
  const removeModel = useModelStore(s => s.removeModel);
  const updateModel = useModelStore(s => s.updateModel);

  if (!model) {
    return (
      <SafeAreaView style={{flex: 1, backgroundColor: t.colors.background}}>
        <Text style={{color: t.colors.text, padding: t.spacing(6)}}>
          模型不存在
        </Text>
      </SafeAreaView>
    );
  }

  const active = model.id === activeModelId;

  const infoRows: Array<[string, string | undefined]> = [
    ['名称', model.name],
    ['格式', model.format.toUpperCase()],
    ['大小', formatBytes(model.sizeBytes)],
    ['量化', model.meta?.quantization ?? '-'],
    ['来源', model.source === 'downloaded' ? '已下载' : '本地导入'],
    ['参数量', model.meta?.parameters ?? '-'],
    ['架构', model.meta?.architecture ?? '-'],
    ['仓库', model.meta?.repoId ?? '-'],
    ['许可证', model.meta?.license ?? '-'],
    ['路径', model.filePath],
  ];

  /**
   * Vision models need a separate mmproj-*.gguf projector alongside the main
   * weights; without it llama.cpp cannot encode images.
   */
  const pickMmproj = async () => {
    try {
      const [file] = await DocumentPicker.pick({
        type: [DocumentPicker.types.allFiles],
        copyTo: 'cachesDirectory',
      });
      const src = file.fileCopyUri ?? file.uri;
      const name = file.name ?? 'mmproj.gguf';
      if (!src) {
        return;
      }
      if (!name.toLowerCase().endsWith('.gguf')) {
        Alert.alert('文件不对', '投影器必须是 .gguf 文件（通常名为 mmproj-*.gguf）。');
        return;
      }
      await ensureDir(MODELS_DIR);
      const dest = `${MODELS_DIR}/${name}`;
      if (!(await RNFS.exists(dest))) {
        await RNFS.copyFile(decodeURI(src.replace('file://', '')), dest);
      }
      updateModel(model.id, {mmprojPath: dest});
      Alert.alert('已绑定', '重新发起对话即可发送图片给该模型。');
    } catch (e: any) {
      if (DocumentPicker.isCancel(e)) {
        return;
      }
      Alert.alert('绑定失败', e?.message ?? String(e));
    }
  };

  const confirmRemove = () =>
    Alert.alert('删除模型', `确定删除 "${model.name}" ？`, [
      {text: '取消', style: 'cancel'},
      {
        text: '删除',
        style: 'destructive',
        onPress: async () => {
          await removeModel(model.id);
          navigation.goBack();
        },
      },
    ]);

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
          style={{flex: 1, color: t.colors.text, fontSize: 16, fontWeight: '600'}}>
          模型详情
        </Text>
      </View>

      <ScrollView contentContainerStyle={{padding: t.spacing(4)}}>
        <Card>
          <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
            <Text
              style={{flex: 1, color: t.colors.text, fontSize: 18, fontWeight: '700'}}>
              {model.name}
            </Text>
            {active ? <Badge text="使用中" color={t.colors.success} /> : null}
          </View>
        </Card>

        <SectionTitle>信息</SectionTitle>
        <Card style={{padding: 0}}>
          {infoRows.map(([k, v], i) => (
            <View key={k}>
              <Row
                title={k}
                right={
                  <Text
                    style={{
                      color: t.colors.textMuted,
                      fontSize: 13,
                      maxWidth: 200,
                      textAlign: 'right',
                    }}
                    numberOfLines={2}>
                    {v ?? '-'}
                  </Text>
                }
              />
              {i < infoRows.length - 1 ? <Divider /> : null}
            </View>
          ))}
        </Card>

        <SectionTitle>多模态</SectionTitle>
        <Card style={{padding: 0}}>
          <Row
            title="视觉投影器 (mmproj)"
            subtitle={
              model.mmprojPath
                ? model.mmprojPath.split('/').pop()
                : '未绑定 · 绑定后可在对话中发送图片'
            }
            right={
              <Text style={{color: t.colors.primary, fontSize: 13}}>
                {model.mmprojPath ? '更换' : '绑定'}
              </Text>
            }
            onPress={() => void pickMmproj()}
          />
          {model.mmprojPath ? (
            <>
              <Divider />
              <Row
                title="解除绑定"
                titleStyle={{color: t.colors.danger}}
                onPress={() => updateModel(model.id, {mmprojPath: undefined})}
              />
            </>
          ) : null}
        </Card>

        {model.meta?.description ? (
          <>
            <SectionTitle>描述</SectionTitle>
            <Card>
              <Text style={{color: t.colors.text, fontSize: 14, lineHeight: 20}}>
                {model.meta.description}
              </Text>
            </Card>
          </>
        ) : null}

        {model.meta?.homepage ? (
          <Button
            title="在浏览器中查看来源"
            variant="ghost"
            onPress={() => Linking.openURL(model.meta!.homepage!)}
            style={{marginTop: t.spacing(4)}}
          />
        ) : null}

        <View style={{gap: t.spacing(2), marginTop: t.spacing(4)}}>
          <Button
            title={active ? '当前模型' : '设为当前模型'}
            onPress={() => setActiveModel(model.id)}
            disabled={active}
          />
          <Button title="删除模型" variant="danger" onPress={confirmRemove} />
        </View>
        <View style={{height: t.spacing(10)}} />
      </ScrollView>
    </SafeAreaView>
  );
}
