import React from 'react';
import {
  ScrollView,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Card, SectionTitle} from '@/components/ui';
import {ParamRow} from '@/components/ParamRow';
import {useChatStore} from '@/store/chatStore';
import {useModelStore} from '@/store/modelStore';
import {useTheme} from '@/theme';
import {DEFAULT_REASONING} from '@/types';
import {ScreenProps} from '@/navigation/types';

export function SessionParamsScreen({
  route,
  navigation,
}: ScreenProps<'SessionParams'>) {
  const t = useTheme();
  const {sessionId} = route.params;
  const session = useChatStore(s => s.sessions.find(x => x.id === sessionId));
  const updateParams = useChatStore(s => s.updateSessionParams);
  const setSessionModel = useChatStore(s => s.setSessionModel);
  const models = useModelStore(s => s.models);

  if (!session) {
    return (
      <SafeAreaView style={{flex: 1, backgroundColor: t.colors.background}}>
        <Text style={{color: t.colors.text, padding: t.spacing(6)}}>
          会话不存在
        </Text>
      </SafeAreaView>
    );
  }

  const p = session.params;
  const set = (patch: Partial<typeof p>) => updateParams(sessionId, patch);
  const reasoning = {...DEFAULT_REASONING, ...(p.reasoning ?? {})};
  const setReasoning = (patch: Partial<typeof reasoning>) =>
    set({reasoning: {...reasoning, ...patch}});
  const unlimitedCtx = p.contextLength <= 0;

  const toggleRow = (
    label: string,
    hint: string,
    value: boolean,
    onValueChange: (v: boolean) => void,
  ) => (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: t.spacing(3),
      }}>
      <View style={{flex: 1, paddingRight: t.spacing(3)}}>
        <Text style={{color: t.colors.text, fontSize: 15}}>{label}</Text>
        {hint ? (
          <Text
            style={{color: t.colors.textMuted, fontSize: 12, marginTop: 2}}>
            {hint}
          </Text>
        ) : null}
      </View>
      <Switch value={value} onValueChange={onValueChange} />
    </View>
  );

  const tagField = (
    label: string,
    value: string,
    onChangeText: (v: string) => void,
    placeholder: string,
  ) => (
    <View style={{paddingVertical: t.spacing(2)}}>
      <Text style={{color: t.colors.text, fontSize: 14, marginBottom: 6}}>
        {label}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder={placeholder}
        placeholderTextColor={t.colors.textMuted}
        style={{
          color: t.colors.text,
          backgroundColor: t.colors.surfaceAlt,
          borderRadius: t.radius.sm,
          paddingVertical: 8,
          paddingHorizontal: 10,
          fontSize: 14,
        }}
      />
    </View>
  );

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
        <Text style={{flex: 1, color: t.colors.text, fontSize: 16, fontWeight: '600'}}>
          对话参数
        </Text>
      </View>

      <ScrollView contentContainerStyle={{padding: t.spacing(4)}}>
        <SectionTitle>模型</SectionTitle>
        <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing(2)}}>
          {models.map(m => {
            const active = m.id === session.modelId;
            return (
              <TouchableOpacity
                key={m.id}
                onPress={() => setSessionModel(sessionId, m.id)}
                style={{
                  paddingVertical: t.spacing(2),
                  paddingHorizontal: t.spacing(3),
                  borderRadius: t.radius.md,
                  borderWidth: active ? 2 : 1,
                  borderColor: active ? t.colors.primary : t.colors.border,
                  backgroundColor: t.colors.surface,
                }}>
                <Text style={{color: t.colors.text, fontSize: 13}}>{m.name}</Text>
              </TouchableOpacity>
            );
          })}
          {models.length === 0 ? (
            <Text style={{color: t.colors.textMuted}}>暂无模型</Text>
          ) : null}
        </View>

        <SectionTitle>系统提示词 (System Prompt)</SectionTitle>
        <TextInput
          value={p.systemPrompt}
          onChangeText={v => set({systemPrompt: v})}
          multiline
          placeholder="You are a helpful assistant."
          placeholderTextColor={t.colors.textMuted}
          style={{
            color: t.colors.text,
            backgroundColor: t.colors.surface,
            borderColor: t.colors.border,
            borderWidth: 1,
            borderRadius: t.radius.md,
            padding: t.spacing(3),
            minHeight: 90,
            textAlignVertical: 'top',
            fontSize: 14,
          }}
        />

        <SectionTitle>采样参数</SectionTitle>
        <Card style={{paddingVertical: 0}}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              paddingVertical: t.spacing(3),
            }}>
            <View style={{flex: 1}}>
              <Text style={{color: t.colors.text, fontSize: 15}}>
                不限制上下文长度
              </Text>
              <Text
                style={{
                  color: t.colors.textMuted,
                  fontSize: 12,
                  marginTop: 2,
                }}>
                开启后使用模型训练时的最大上下文 (n_ctx=0)
              </Text>
            </View>
            <Switch
              value={unlimitedCtx}
              onValueChange={on => set({contextLength: on ? 0 : 4096})}
            />
          </View>
          {unlimitedCtx ? null : (
            <ParamRow
              label="上下文长度 (n_ctx)"
              hint="模型记忆的最大 token 数，修改后会重新加载"
              value={p.contextLength}
              onChange={v => set({contextLength: v})}
              min={512}
              max={32768}
              step={512}
            />
          )}
          <ParamRow
            label="温度 (temperature)"
            hint="越高越随机，越低越确定"
            value={p.temperature}
            onChange={v => set({temperature: v})}
            min={0}
            max={2}
            step={0.05}
            precision={2}
          />
          <ParamRow
            label="Top K"
            value={p.topK}
            onChange={v => set({topK: v})}
            min={0}
            max={200}
            step={1}
          />
          <ParamRow
            label="Top P"
            value={p.topP}
            onChange={v => set({topP: v})}
            min={0}
            max={1}
            step={0.01}
            precision={2}
          />
          <ParamRow
            label="Min P"
            value={p.minP}
            onChange={v => set({minP: v})}
            min={0}
            max={1}
            step={0.01}
            precision={2}
          />
          <ParamRow
            label="重复惩罚 (repeat_penalty)"
            value={p.repeatPenalty}
            onChange={v => set({repeatPenalty: v})}
            min={1}
            max={2}
            step={0.05}
            precision={2}
          />
          <ParamRow
            label="惩罚回看 (repeat_last_n)"
            value={p.repeatLastN}
            onChange={v => set({repeatLastN: v})}
            min={0}
            max={512}
            step={16}
          />
          <ParamRow
            label="随机种子 (seed)"
            hint="-1 表示每次随机"
            value={p.seed}
            onChange={v => set({seed: v})}
            min={-1}
            max={999999}
            step={1}
          />
          <ParamRow
            label="最大生成 (n_predict)"
            hint="-1 表示直到结束符/EOS"
            value={p.maxTokens}
            onChange={v => set({maxTokens: v})}
            min={-1}
            max={8192}
            step={64}
          />
        </Card>

        <SectionTitle>运行时</SectionTitle>
        <Card style={{paddingVertical: 0}}>
          <ParamRow
            label="CPU 线程数 (0=自动)"
            value={p.nThreads}
            onChange={v => set({nThreads: v})}
            min={0}
            max={16}
            step={1}
          />
          <ParamRow
            label="GPU 卸载层数 (n_gpu_layers)"
            hint="0 表示纯 CPU 推理"
            value={p.nGpuLayers}
            onChange={v => set({nGpuLayers: v})}
            min={0}
            max={100}
            step={1}
          />
        </Card>

        <SectionTitle>高级：思考 / 回复标签</SectionTitle>
        <Card style={{paddingVertical: 0}}>
          {toggleRow(
            '启用标签解析',
            '把模型输出中的思考块折叠显示，仅展示回复内容',
            reasoning.enabled,
            v => setReasoning({enabled: v}),
          )}
          {reasoning.enabled ? (
            <View>
              {tagField(
                '思考起始标签',
                reasoning.thinkStart,
                v => setReasoning({thinkStart: v}),
                '<think>',
              )}
              {tagField(
                '思考结束标签',
                reasoning.thinkEnd,
                v => setReasoning({thinkEnd: v}),
                '</think>',
              )}
              {tagField(
                '回复起始标签（可留空）',
                reasoning.answerStart,
                v => setReasoning({answerStart: v}),
                '<answer>',
              )}
              {tagField(
                '回复结束标签（可留空）',
                reasoning.answerEnd,
                v => setReasoning({answerEnd: v}),
                '</answer>',
              )}
              {toggleRow(
                '思考默认展开',
                '关闭时思考块折叠，输出中会显示灰色转圈',
                reasoning.defaultExpanded,
                v => setReasoning({defaultExpanded: v}),
              )}
            </View>
          ) : null}
        </Card>

        <SectionTitle>停止词 (逗号分隔)</SectionTitle>
        <TextInput
          value={p.stop.join(', ')}
          onChangeText={v =>
            set({
              stop: v
                .split(',')
                .map(s => s.trim())
                .filter(Boolean),
            })
          }
          placeholder="例如：</s>, User:"
          placeholderTextColor={t.colors.textMuted}
          style={{
            color: t.colors.text,
            backgroundColor: t.colors.surface,
            borderColor: t.colors.border,
            borderWidth: 1,
            borderRadius: t.radius.md,
            padding: t.spacing(3),
            fontSize: 14,
          }}
        />
        <View style={{height: t.spacing(12)}} />
      </ScrollView>
    </SafeAreaView>
  );
}
