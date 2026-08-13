import React from 'react';
import {
  Alert,
  ScrollView,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import DocumentPicker, {types} from 'react-native-document-picker';
import RNFS from 'react-native-fs';
import {Button, Card, Divider, Row, SectionTitle} from '@/components/ui';
import {ParamRow} from '@/components/ParamRow';
import {useSettingsStore} from '@/store/settingsStore';
import {ttsService} from '@/services/tts/TtsService';
import {useTheme} from '@/theme';
import {basename, VOICE_DIR, ensureDir, joinPath} from '@/utils/paths';
import {ScreenProps} from '@/navigation/types';

async function pickIntoVoiceDir(): Promise<string | null> {
  try {
    const res = await DocumentPicker.pickSingle({
      type: [types.allFiles],
      copyTo: 'documentDirectory',
    });
    await ensureDir(VOICE_DIR);
    const name = res.name ?? `voice-${Date.now()}`;
    const dest = joinPath(VOICE_DIR, name);
    const src = (res.fileCopyUri ?? res.uri).replace('file://', '');
    if (src !== dest) {
      if (await RNFS.exists(dest)) {
        await RNFS.unlink(dest);
      }
      await RNFS.copyFile(src, dest);
    }
    return dest;
  } catch (e) {
    if (DocumentPicker.isCancel(e)) {
      return null;
    }
    Alert.alert('选择失败', e instanceof Error ? e.message : String(e));
    return null;
  }
}

export function VoiceSettingsScreen({navigation}: ScreenProps<'VoiceSettings'>) {
  const t = useTheme();
  const tts = useSettingsStore(s => s.tts);
  const stt = useSettingsStore(s => s.stt);
  const setTts = useSettingsStore(s => s.setTts);
  const setStt = useSettingsStore(s => s.setStt);

  const engineButton = (
    label: string,
    value: 'system' | 'kitten',
  ) => {
    const active = tts.engine === value;
    return (
      <TouchableOpacity
        onPress={() => setTts({engine: value})}
        style={{
          flex: 1,
          paddingVertical: t.spacing(2.5),
          borderRadius: t.radius.md,
          alignItems: 'center',
          borderWidth: active ? 2 : 1,
          borderColor: active ? t.colors.primary : t.colors.border,
          backgroundColor: t.colors.surface,
        }}>
        <Text style={{color: t.colors.text, fontWeight: active ? '700' : '400'}}>
          {label}
        </Text>
      </TouchableOpacity>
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
          paddingHorizontal: t.spacing(3),
          paddingVertical: t.spacing(2),
        }}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={{padding: 6}}>
          <Text style={{color: t.colors.text, fontSize: 22}}>{'‹'}</Text>
        </TouchableOpacity>
        <Text style={{flex: 1, color: t.colors.text, fontSize: 16, fontWeight: '600'}}>
          语音设置
        </Text>
      </View>

      <ScrollView contentContainerStyle={{padding: t.spacing(4)}}>
        {/* ---------------- TTS ---------------- */}
        <SectionTitle>语音播报 (TTS)</SectionTitle>
        <Card style={{padding: 0}}>
          <Row
            title="启用语音播报"
            subtitle="在消息长按菜单中朗读回复"
            right={
              <Switch
                value={tts.enabled}
                onValueChange={v => setTts({enabled: v})}
              />
            }
          />
          <Divider />
          <Row
            title="自动播报"
            subtitle="回复完成后自动朗读"
            right={
              <Switch
                value={tts.autoPlay}
                onValueChange={v => setTts({autoPlay: v})}
              />
            }
          />
        </Card>

        <View style={{flexDirection: 'row', gap: t.spacing(2), marginTop: t.spacing(3)}}>
          {engineButton('系统引擎', 'system')}
          {engineButton('Kitten (本地)', 'kitten')}
        </View>

        {tts.engine === 'kitten' ? (
          <Card style={{marginTop: t.spacing(3)}}>
            <Text style={{color: t.colors.text, fontWeight: '600'}}>
              Kitten TTS 模型 (ONNX)
            </Text>
            <Text
              style={{color: t.colors.textMuted, fontSize: 12, marginTop: 4}}
              numberOfLines={2}>
              {tts.kittenModelPath
                ? basename(tts.kittenModelPath)
                : '未选择模型文件'}
            </Text>
            <Button
              title="选择 Kitten 模型文件"
              variant="secondary"
              style={{marginTop: t.spacing(3)}}
              onPress={async () => {
                const path = await pickIntoVoiceDir();
                if (path) {
                  setTts({kittenModelPath: path});
                }
              }}
            />
            <Button
              title="选择音色/voices 文件 (可选)"
              variant="ghost"
              style={{marginTop: t.spacing(2)}}
              onPress={async () => {
                const path = await pickIntoVoiceDir();
                if (path) {
                  setTts({kittenVoicesPath: path});
                }
              }}
            />
          </Card>
        ) : null}

        <Card style={{paddingVertical: 0, marginTop: t.spacing(3)}}>
          <ParamRow
            label="语速"
            value={tts.speed}
            onChange={v => setTts({speed: v})}
            min={0.5}
            max={2}
            step={0.1}
            precision={1}
          />
          <ParamRow
            label="音调"
            value={tts.pitch}
            onChange={v => setTts({pitch: v})}
            min={0.5}
            max={2}
            step={0.1}
            precision={1}
          />
        </Card>

        <View style={{flexDirection: 'row', gap: t.spacing(2), marginTop: t.spacing(3)}}>
          <Button
            title="试听"
            style={{flex: 1}}
            onPress={async () => {
              if (!tts.enabled) {
                setTts({enabled: true});
              }
              try {
                await ttsService.speak('你好，这是语音播报测试。');
              } catch (e: any) {
                Alert.alert('无法播放', String(e?.message ?? e));
              }
            }}
          />
          <Button
            title="停止播放"
            variant="secondary"
            style={{flex: 1}}
            onPress={() => void ttsService.stop()}
          />
        </View>

        <Button
          title="语音引擎诊断"
          variant="ghost"
          style={{marginTop: t.spacing(2)}}
          onPress={async () => {
            const d = await ttsService.diagnose();
            Alert.alert(
              d.ready ? '语音引擎可用' : '语音引擎不可用',
              [
                d.error ? `错误：${d.error}` : null,
                `引擎：${d.engines.length ? d.engines.join('\n') : '未检测到'}`,
                `中文语音：${
                  d.voices.length ? d.voices.slice(0, 5).join('\n') : '未检测到'
                }`,
                '若无声，请检查系统媒体音量，以及系统设置中的"文字转语音输出"。',
              ]
                .filter(Boolean)
                .join('\n\n'),
            );
          }}
        />

        {/* ---------------- STT ---------------- */}
        <SectionTitle>语音输入 (STT)</SectionTitle>
        <Card style={{padding: 0}}>
          <Row
            title="启用语音输入"
            subtitle="在聊天输入框显示麦克风按钮"
            right={
              <Switch value={stt.enabled} onValueChange={v => setStt({enabled: v})} />
            }
          />
          <Divider />
          <Row
            title="实时转写"
            subtitle="边说边显示文字"
            right={
              <Switch value={stt.realtime} onValueChange={v => setStt({realtime: v})} />
            }
          />
        </Card>

        <Card style={{marginTop: t.spacing(3)}}>
          <Text style={{color: t.colors.text, fontWeight: '600'}}>
            Whisper 模型 (ggml/gguf)
          </Text>
          <Text
            style={{color: t.colors.textMuted, fontSize: 12, marginTop: 4}}
            numberOfLines={2}>
            {stt.modelPath ? basename(stt.modelPath) : '未选择模型文件'}
          </Text>
          <Button
            title="选择 Whisper 模型文件"
            variant="secondary"
            style={{marginTop: t.spacing(3)}}
            onPress={async () => {
              const path = await pickIntoVoiceDir();
              if (path) {
                setStt({modelPath: path});
              }
            }}
          />
        </Card>

        <SectionTitle>识别语言</SectionTitle>
        <TextInput
          value={stt.language}
          onChangeText={v => setStt({language: v.trim()})}
          placeholder="zh / en / auto"
          placeholderTextColor={t.colors.textMuted}
          autoCapitalize="none"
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
