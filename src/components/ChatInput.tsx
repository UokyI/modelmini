import React, {useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  PermissionsAndroid,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import DocumentPicker, {types} from 'react-native-document-picker';
import RNFS from 'react-native-fs';
import {useTheme} from '@/theme';
import {sttService, RealtimeHandle} from '@/services/stt/SttService';
import {useSettingsStore} from '@/store/settingsStore';
import {useSkillsStore} from '@/store/skillsStore';
import {withBuiltins} from '@/skills/builtin';
import {Attachment} from '@/types';
import {MEDIA_DIR, ensureDir} from '@/utils/paths';
import {uid} from '@/utils/format';

async function ensureMicPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }
  try {
    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
    );
    return granted === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
}

export function ChatInput({
  onSend,
  isGenerating,
  onStop,
  disabled,
  canAttachImage,
}: {
  onSend: (text: string, attachments?: Attachment[]) => void;
  isGenerating: boolean;
  onStop: () => void;
  disabled?: boolean;
  /** Only true when the active model has a multimodal projector bound. */
  canAttachImage?: boolean;
}) {
  const t = useTheme();
  const [text, setText] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [recording, setRecording] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const handleRef = useRef<RealtimeHandle | null>(null);
  const baseTextRef = useRef('');
  const inputRef = useRef<TextInput>(null);
  const sttEnabled = useSettingsStore(s => s.stt.enabled && !!s.stt.modelPath);

  const imported = useSkillsStore(s => s.skills);
  const skills = useMemo(() => withBuiltins(imported), [imported]);
  // Caret position, kept in sync so "@" completion knows what to replace.
  const [caret, setCaret] = useState(0);
  const [pickerOpen, setPickerOpen] = useState(false);

  /** The "@partial" token immediately left of the caret, if any. */
  const mention = useMemo(() => {
    const upto = text.slice(0, caret);
    const m = /@([^\s@]*)$/.exec(upto);
    if (!m) {
      return null;
    }
    return {query: m[1], start: caret - m[0].length};
  }, [text, caret]);

  const suggestions = useMemo(() => {
    if (skills.length === 0) {
      return [];
    }
    const q = (pickerOpen ? '' : mention?.query ?? '').toLowerCase();
    const list = q
      ? skills.filter(
          s =>
            s.name.toLowerCase().includes(q) ||
            s.description.toLowerCase().includes(q),
        )
      : skills;
    return list.slice(0, 20);
  }, [skills, mention, pickerOpen]);

  const showSuggestions =
    (pickerOpen || mention !== null) && suggestions.length > 0;

  /** Replaces the in-progress "@partial" (or inserts at caret) with the skill. */
  const applySkill = (name: string) => {
    const token = `@${name} `;
    const start = mention ? mention.start : caret;
    const end = mention ? mention.start + 1 + mention.query.length : caret;
    const next = text.slice(0, start) + token + text.slice(end);
    setText(next);
    setCaret(start + token.length);
    setPickerOpen(false);
    inputRef.current?.focus();
  };

  const submit = () => {
    const value = text.trim();
    if (!value && attachments.length === 0) {
      return;
    }
    onSend(value, attachments.length ? attachments : undefined);
    setText('');
    setAttachments([]);
    setCaret(0);
    setPickerOpen(false);
  };

  /**
   * Picks an image and copies it into the app sandbox: content:// URIs are not
   * readable by the native inference layer, it needs a real file path.
   */
  const pickImage = async () => {
    try {
      const [file] = await DocumentPicker.pick({
        type: [types.images],
        copyTo: 'cachesDirectory',
      });
      const src = file.fileCopyUri ?? file.uri;
      if (!src) {
        return;
      }
      await ensureDir(MEDIA_DIR);
      const ext = (file.name?.split('.').pop() || 'jpg').toLowerCase();
      const dest = `${MEDIA_DIR}/in-${Date.now()}.${ext}`;
      await RNFS.copyFile(decodeURI(src.replace('file://', '')), dest);
      setAttachments(prev => [
        ...prev,
        {
          id: uid(),
          type: 'image',
          uri: dest,
          mime: file.type ?? undefined,
          sizeBytes: file.size ?? undefined,
        },
      ]);
    } catch (e: any) {
      if (DocumentPicker.isCancel(e)) {
        return;
      }
      Alert.alert('选择图片失败', e?.message ?? String(e));
    }
  };

  const startVoice = async () => {
    if (!(await ensureMicPermission())) {
      return;
    }
    setPreparing(true);
    baseTextRef.current = text ? text + ' ' : '';
    handleRef.current = await sttService.startRealtime(
      partial => setText(baseTextRef.current + partial),
      final => {
        setText((baseTextRef.current + final).trim());
        setRecording(false);
      },
      () => {
        setRecording(false);
        setPreparing(false);
      },
    );
    setPreparing(false);
    setRecording(true);
  };

  const stopVoice = async () => {
    await handleRef.current?.stop();
    handleRef.current = null;
    setRecording(false);
  };

  const micColor = recording ? t.colors.danger : t.colors.textMuted;

  return (
    <View
      style={{
        borderTopWidth: 1,
        borderTopColor: t.colors.border,
        backgroundColor: t.colors.surface,
      }}>
      {showSuggestions ? (
        <View
          style={{
            maxHeight: 200,
            borderBottomWidth: 1,
            borderBottomColor: t.colors.border,
          }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: t.spacing(4),
              paddingTop: t.spacing(2),
            }}>
            <Text
              style={{flex: 1, color: t.colors.textMuted, fontSize: 12}}>
              选择技能（可在前后继续输入）
            </Text>
            <TouchableOpacity onPress={() => setPickerOpen(false)}>
              <Text style={{color: t.colors.textMuted, fontSize: 12}}>
                关闭
              </Text>
            </TouchableOpacity>
          </View>
          <ScrollView keyboardShouldPersistTaps="always">
            {suggestions.map(s => (
              <TouchableOpacity
                key={s.name}
                onPress={() => applySkill(s.name)}
                style={{
                  paddingHorizontal: t.spacing(4),
                  paddingVertical: t.spacing(2.5),
                }}>
                <Text
                  style={{
                    color: t.colors.text,
                    fontSize: 14,
                    fontWeight: '600',
                  }}>
                  @{s.name}
                </Text>
                {s.description ? (
                  <Text
                    numberOfLines={2}
                    style={{
                      color: t.colors.textMuted,
                      fontSize: 12,
                      marginTop: 2,
                    }}>
                    {s.description}
                  </Text>
                ) : null}
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {attachments.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: t.spacing(3),
            paddingTop: t.spacing(2),
            gap: t.spacing(2),
          }}>
          {attachments.map(a => (
            <View key={a.id}>
              <Image
                source={{uri: 'file://' + a.uri}}
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: t.radius.md,
                  backgroundColor: t.colors.surfaceAlt,
                }}
              />
              <TouchableOpacity
                onPress={() =>
                  setAttachments(prev => prev.filter(x => x.id !== a.id))
                }
                style={{
                  position: 'absolute',
                  top: -6,
                  right: -6,
                  width: 20,
                  height: 20,
                  borderRadius: 10,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: t.colors.danger,
                }}>
                <Text style={{color: '#fff', fontSize: 12, lineHeight: 14}}>
                  ×
                </Text>
              </TouchableOpacity>
            </View>
          ))}
        </ScrollView>
      ) : null}

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-end',
          gap: t.spacing(2),
          paddingHorizontal: t.spacing(3),
          paddingVertical: t.spacing(2),
        }}>
      {canAttachImage ? (
        <TouchableOpacity
          onPress={pickImage}
          disabled={disabled}
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: t.colors.surfaceAlt,
          }}>
          <Text style={{fontSize: 17, color: t.colors.textMuted}}>🖼</Text>
        </TouchableOpacity>
      ) : null}

      {sttEnabled ? (
        <TouchableOpacity
          onPress={recording ? stopVoice : startVoice}
          disabled={preparing}
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: recording
              ? t.colors.danger + '22'
              : t.colors.surfaceAlt,
          }}>
          {preparing ? (
            <ActivityIndicator size="small" color={micColor} />
          ) : (
            <Text style={{fontSize: 18, color: micColor}}>
              {recording ? '■' : '🎙'}
            </Text>
          )}
        </TouchableOpacity>
      ) : null}

      {skills.length > 0 ? (
        <TouchableOpacity
          onPress={() => setPickerOpen(o => !o)}
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pickerOpen
              ? t.colors.primary + '22'
              : t.colors.surfaceAlt,
          }}>
          <Text
            style={{
              fontSize: 18,
              color: pickerOpen ? t.colors.primary : t.colors.textMuted,
            }}>
            @
          </Text>
        </TouchableOpacity>
      ) : null}

      <TextInput
        ref={inputRef}
        value={text}
        onChangeText={v => {
          setText(v);
          // onSelectionChange lands after onChangeText; keep caret at the end
          // of the freshly typed text so "@" detection is immediate.
          setCaret(v.length);
        }}
        onSelectionChange={e => setCaret(e.nativeEvent.selection.end)}
        placeholder={recording ? '正在听…' : '发消息…（@ 调用技能）'}
        placeholderTextColor={t.colors.textMuted}
        multiline
        editable={!disabled}
        style={{
          flex: 1,
          maxHeight: 120,
          minHeight: 40,
          color: t.colors.text,
          backgroundColor: t.colors.surfaceAlt,
          borderRadius: t.radius.lg,
          paddingHorizontal: t.spacing(3.5),
          paddingTop: t.spacing(2.5),
          paddingBottom: t.spacing(2.5),
          fontSize: 15,
        }}
      />

      {isGenerating ? (
        <TouchableOpacity
          onPress={onStop}
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: t.colors.danger,
          }}>
          <Text style={{color: '#fff', fontSize: 16}}>{'■'}</Text>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity
          onPress={submit}
          disabled={disabled || !text.trim()}
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: text.trim() ? t.colors.primary : t.colors.surfaceAlt,
          }}>
          <Text
            style={{
              color: text.trim() ? '#fff' : t.colors.textMuted,
              fontSize: 18,
            }}>
            {'↑'}
          </Text>
        </TouchableOpacity>
      )}
      </View>
    </View>
  );
}
