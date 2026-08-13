import React, {useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Button, Card, Divider, EmptyState, Row, SectionTitle} from '@/components/ui';
import {MEDIA_PRESETS, mediaService} from '@/services/media/MediaService';
import {useMediaStore} from '@/store/mediaStore';
import {MediaProviderConfig} from '@/types';
import {useTheme} from '@/theme';
import {ScreenProps} from '@/navigation/types';

type Draft = MediaProviderConfig;

function Field({
  label,
  value,
  onChange,
  placeholder,
  multiline,
  keyboardType,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: 'default' | 'numeric';
  hint?: string;
}) {
  const t = useTheme();
  return (
    <View style={{marginBottom: t.spacing(3)}}>
      <Text style={{color: t.colors.textMuted, fontSize: 12, marginBottom: 4}}>
        {label}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={t.colors.textMuted}
        multiline={multiline}
        keyboardType={keyboardType ?? 'default'}
        autoCapitalize="none"
        autoCorrect={false}
        style={{
          color: t.colors.text,
          backgroundColor: t.colors.surfaceAlt,
          borderRadius: t.radius.md,
          paddingHorizontal: t.spacing(3),
          paddingVertical: t.spacing(2.5),
          fontSize: 14,
          minHeight: multiline ? 110 : undefined,
          textAlignVertical: multiline ? 'top' : 'center',
        }}
      />
      {hint ? (
        <Text style={{color: t.colors.textMuted, fontSize: 11, marginTop: 4}}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

export function MediaProvidersScreen({navigation}: ScreenProps<'MediaProviders'>) {
  const t = useTheme();
  const providers = useMediaStore(s => s.providers);
  const addProvider = useMediaStore(s => s.addProvider);
  const updateProvider = useMediaStore(s => s.updateProvider);
  const removeProvider = useMediaStore(s => s.removeProvider);
  const toggleProvider = useMediaStore(s => s.toggleProvider);

  const [editing, setEditing] = useState<Draft | null>(null);
  const [presetOpen, setPresetOpen] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testLog, setTestLog] = useState('');

  const grouped = useMemo(
    () => ({
      image: providers.filter(p => p.kind === 'image'),
      video: providers.filter(p => p.kind === 'video'),
    }),
    [providers],
  );

  const addFromPreset = (index: number) => {
    const preset = MEDIA_PRESETS[index];
    const id = addProvider({name: preset.label, ...preset.config});
    setPresetOpen(false);
    const created = useMediaStore.getState().providers.find(p => p.id === id);
    if (created) {
      setEditing({...created});
    }
  };

  const save = () => {
    if (!editing) {
      return;
    }
    if (!editing.endpoint.trim()) {
      Alert.alert('缺少接口地址', '请填写请求地址（Endpoint）。');
      return;
    }
    try {
      JSON.parse(
        editing.bodyTemplate
          .replace(/\{\{prompt\}\}/g, 'x')
          .replace(/\{\{[a-zA-Z]+\}\}/g, '1'),
      );
    } catch {
      Alert.alert('请求体不是合法 JSON', '请检查 bodyTemplate 的格式。');
      return;
    }
    updateProvider(editing.id, editing);
    setEditing(null);
    setTestLog('');
  };

  const test = async () => {
    if (!editing) {
      return;
    }
    setTesting(true);
    setTestLog('提交中…');
    try {
      const res = await mediaService.generate(
        editing,
        editing.kind === 'image'
          ? 'a small orange cat sitting on a windowsill, soft light'
          : 'a slow camera pan over a calm sea at sunrise',
        s => setTestLog(s),
      );
      setTestLog(
        `成功：${res.path.split('/').pop()}（${Math.round(
          (res.sizeBytes ?? 0) / 1024,
        )} KB）`,
      );
    } catch (e: any) {
      setTestLog(`失败：${e?.message ?? String(e)}`);
    } finally {
      setTesting(false);
    }
  };

  const confirmRemove = (p: MediaProviderConfig) =>
    Alert.alert('删除服务', `确定删除「${p.name}」？`, [
      {text: '取消', style: 'cancel'},
      {
        text: '删除',
        style: 'destructive',
        onPress: () => {
          removeProvider(p.id);
          setEditing(null);
        },
      },
    ]);

  const renderGroup = (title: string, items: MediaProviderConfig[]) => (
    <>
      <SectionTitle>{title}</SectionTitle>
      <Card>
        {items.length === 0 ? (
          <Text
            style={{
              color: t.colors.textMuted,
              fontSize: 13,
              padding: t.spacing(3),
            }}>
            尚未配置
          </Text>
        ) : (
          items.map((p, i) => (
            <React.Fragment key={p.id}>
              {i > 0 ? <Divider /> : null}
              <Row
                title={p.name}
                subtitle={p.endpoint || '未填写地址'}
                onPress={() => {
                  setEditing({...p});
                  setTestLog('');
                }}
                right={
                  <Switch
                    value={p.enabled}
                    onValueChange={() => toggleProvider(p.id)}
                  />
                }
              />
            </React.Fragment>
          ))
        )}
      </Card>
    </>
  );

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: t.colors.background}} edges={['top']}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: t.spacing(4),
          paddingVertical: t.spacing(3),
        }}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={{width: 60}}>
          <Text style={{color: t.colors.primary, fontSize: 16}}>‹ 返回</Text>
        </TouchableOpacity>
        <Text
          style={{
            flex: 1,
            textAlign: 'center',
            color: t.colors.text,
            fontSize: 17,
            fontWeight: '600',
          }}>
          图片 / 视频生成
        </Text>
        <View style={{width: 60}} />
      </View>

      <ScrollView contentContainerStyle={{padding: t.spacing(4)}}>
        <Card>
          <Text style={{color: t.colors.textMuted, fontSize: 13, lineHeight: 19}}>
            手机端无法本地跑扩散模型，图片和视频生成通过你自己的服务完成：可以是
            局域网里的 Stable Diffusion WebUI / ComfyUI，也可以是任意 OpenAI
            兼容的接口。配置并启用后，对话中直接说「画一只猫」，模型会自动调用。
          </Text>
        </Card>

        {renderGroup('图片生成', grouped.image)}
        {renderGroup('视频生成', grouped.video)}

        <View style={{marginTop: t.spacing(4), gap: t.spacing(2)}}>
          <Button title="从模板添加" onPress={() => setPresetOpen(true)} />
          <Button
            title="添加空白服务"
            variant="secondary"
            onPress={() => {
              const id = addProvider({name: '新服务'});
              const created = useMediaStore
                .getState()
                .providers.find(p => p.id === id);
              if (created) {
                setEditing({...created});
              }
            }}
          />
        </View>
      </ScrollView>

      {/* Preset picker */}
      <Modal
        visible={presetOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPresetOpen(false)}>
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setPresetOpen(false)}
          style={{
            flex: 1,
            backgroundColor: '#00000088',
            justifyContent: 'center',
            padding: t.spacing(6),
          }}>
          <View
            style={{
              backgroundColor: t.colors.surface,
              borderRadius: t.radius.lg,
              overflow: 'hidden',
            }}>
            {MEDIA_PRESETS.map((p, i) => (
              <React.Fragment key={p.label}>
                {i > 0 ? <Divider /> : null}
                <Row
                  title={p.label}
                  subtitle={p.hint}
                  onPress={() => addFromPreset(i)}
                />
              </React.Fragment>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Editor */}
      <Modal
        visible={!!editing}
        animationType="slide"
        onRequestClose={() => setEditing(null)}>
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
            <TouchableOpacity onPress={() => setEditing(null)} style={{width: 60}}>
              <Text style={{color: t.colors.primary, fontSize: 16}}>取消</Text>
            </TouchableOpacity>
            <Text
              style={{
                flex: 1,
                textAlign: 'center',
                color: t.colors.text,
                fontSize: 17,
                fontWeight: '600',
              }}>
              编辑服务
            </Text>
            <TouchableOpacity onPress={save} style={{width: 60, alignItems: 'flex-end'}}>
              <Text style={{color: t.colors.primary, fontSize: 16, fontWeight: '600'}}>
                保存
              </Text>
            </TouchableOpacity>
          </View>

          {editing ? (
            <ScrollView contentContainerStyle={{padding: t.spacing(4)}}>
              <Field
                label="名称"
                value={editing.name}
                onChange={v => setEditing({...editing, name: v})}
              />

              <View
                style={{
                  flexDirection: 'row',
                  gap: t.spacing(2),
                  marginBottom: t.spacing(3),
                }}>
                {(['image', 'video'] as const).map(k => (
                  <TouchableOpacity
                    key={k}
                    onPress={() => setEditing({...editing, kind: k})}
                    style={{
                      paddingVertical: 6,
                      paddingHorizontal: t.spacing(4),
                      borderRadius: t.radius.sm,
                      backgroundColor:
                        editing.kind === k ? t.colors.primary : t.colors.surfaceAlt,
                    }}>
                    <Text
                      style={{
                        color:
                          editing.kind === k ? t.colors.onPrimary : t.colors.textMuted,
                        fontSize: 13,
                      }}>
                      {k === 'image' ? '图片' : '视频'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Field
                label="请求地址"
                value={editing.endpoint}
                onChange={v => setEditing({...editing, endpoint: v})}
                placeholder="http://192.168.1.10:7860/sdapi/v1/txt2img"
              />
              <Field
                label="API Key（可选）"
                value={editing.apiKey ?? ''}
                onChange={v => setEditing({...editing, apiKey: v})}
                placeholder="留空则不发送 Authorization"
                hint="会以 Authorization: Bearer <key> 发送"
              />
              <Field
                label="模型名（可选）"
                value={editing.model ?? ''}
                onChange={v => setEditing({...editing, model: v})}
              />

              <View style={{flexDirection: 'row', gap: t.spacing(3)}}>
                <View style={{flex: 1}}>
                  <Field
                    label="宽"
                    value={String(editing.width)}
                    keyboardType="numeric"
                    onChange={v =>
                      setEditing({...editing, width: Number(v) || 0})
                    }
                  />
                </View>
                <View style={{flex: 1}}>
                  <Field
                    label="高"
                    value={String(editing.height)}
                    keyboardType="numeric"
                    onChange={v =>
                      setEditing({...editing, height: Number(v) || 0})
                    }
                  />
                </View>
                <View style={{flex: 1}}>
                  <Field
                    label="秒数"
                    value={String(editing.seconds)}
                    keyboardType="numeric"
                    onChange={v =>
                      setEditing({...editing, seconds: Number(v) || 0})
                    }
                  />
                </View>
              </View>

              <Field
                label="请求体模板 (JSON)"
                value={editing.bodyTemplate}
                onChange={v => setEditing({...editing, bodyTemplate: v})}
                multiline
                hint="可用占位符：{{prompt}} {{model}} {{width}} {{height}} {{seconds}} {{n}}"
              />
              <Field
                label="结果字段路径"
                value={editing.resultPath}
                onChange={v => setEditing({...editing, resultPath: v})}
                placeholder="data.0.url 或 images.0"
                hint="点号路径，数字表示数组下标"
              />

              <View
                style={{
                  flexDirection: 'row',
                  gap: t.spacing(2),
                  marginBottom: t.spacing(3),
                }}>
                {(['url', 'base64'] as const).map(k => (
                  <TouchableOpacity
                    key={k}
                    onPress={() => setEditing({...editing, resultType: k})}
                    style={{
                      paddingVertical: 6,
                      paddingHorizontal: t.spacing(4),
                      borderRadius: t.radius.sm,
                      backgroundColor:
                        editing.resultType === k
                          ? t.colors.primary
                          : t.colors.surfaceAlt,
                    }}>
                    <Text
                      style={{
                        color:
                          editing.resultType === k
                            ? t.colors.onPrimary
                            : t.colors.textMuted,
                        fontSize: 13,
                      }}>
                      {k === 'url' ? '结果是链接' : '结果是 Base64'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <SectionTitle>异步任务（可选）</SectionTitle>
              <Field
                label="任务 ID 字段路径"
                value={editing.taskIdPath ?? ''}
                onChange={v => setEditing({...editing, taskIdPath: v})}
                placeholder="留空表示同步返回结果"
              />
              <Field
                label="轮询地址"
                value={editing.pollEndpoint ?? ''}
                onChange={v => setEditing({...editing, pollEndpoint: v})}
                placeholder="http://.../result/{{taskId}}"
              />
              <Field
                label="状态字段路径"
                value={editing.pollStatusPath ?? ''}
                onChange={v => setEditing({...editing, pollStatusPath: v})}
                placeholder="status"
              />
              <Field
                label="完成时的状态值"
                value={editing.pollDoneValue ?? ''}
                onChange={v => setEditing({...editing, pollDoneValue: v})}
                placeholder="succeeded"
              />
              <View style={{flexDirection: 'row', gap: t.spacing(3)}}>
                <View style={{flex: 1}}>
                  <Field
                    label="轮询间隔（秒）"
                    value={String(editing.pollIntervalSec)}
                    keyboardType="numeric"
                    onChange={v =>
                      setEditing({...editing, pollIntervalSec: Number(v) || 1})
                    }
                  />
                </View>
                <View style={{flex: 1}}>
                  <Field
                    label="超时（秒）"
                    value={String(editing.timeoutSec)}
                    keyboardType="numeric"
                    onChange={v =>
                      setEditing({...editing, timeoutSec: Number(v) || 60})
                    }
                  />
                </View>
              </View>

              {testLog ? (
                <Card>
                  <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
                    {testing ? (
                      <ActivityIndicator size="small" color={t.colors.textMuted} />
                    ) : null}
                    <Text style={{color: t.colors.textMuted, fontSize: 12, flex: 1}}>
                      {testLog}
                    </Text>
                  </View>
                </Card>
              ) : null}

              <View style={{gap: t.spacing(2), marginTop: t.spacing(3)}}>
                <Button
                  title="测试生成"
                  variant="secondary"
                  loading={testing}
                  onPress={test}
                />
                <Button
                  title="删除此服务"
                  variant="danger"
                  onPress={() => confirmRemove(editing)}
                />
              </View>
            </ScrollView>
          ) : (
            <EmptyState title="无内容" />
          )}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}
