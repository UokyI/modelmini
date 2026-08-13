import React, {useState} from 'react';
import {
  Alert,
  Linking,
  ScrollView,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Button, Card, SectionTitle} from '@/components/ui';
import {RegistryConfig, RegistryKind} from '@/types';
import {useModelStore} from '@/store/modelStore';
import {useTheme} from '@/theme';
import {uid} from '@/utils/format';
import {ScreenProps} from '@/navigation/types';

export function RegistrySettingsScreen({
  navigation,
}: ScreenProps<'RegistrySettings'>) {
  const t = useTheme();
  const registries = useModelStore(s => s.registries);
  const toggleRegistry = useModelStore(s => s.toggleRegistry);
  const upsertRegistry = useModelStore(s => s.upsertRegistry);
  const removeRegistry = useModelStore(s => s.removeRegistry);

  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newBase, setNewBase] = useState('');
  const [newKind, setNewKind] = useState<RegistryKind>('modelscope');

  const addRegistry = () => {
    const name = newName.trim();
    const base = newBase.trim().replace(/\/$/, '');
    if (!name || !base) {
      Alert.alert('信息不完整', '请填写名称与网址。');
      return;
    }
    const reg: RegistryConfig = {
      id: uid(),
      kind: newKind,
      name,
      baseUrl: base,
      apiBaseUrl: base,
      enabled: true,
    };
    upsertRegistry(reg);
    setAdding(false);
    setNewName('');
    setNewBase('');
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
          模型社区
        </Text>
      </View>

      <ScrollView contentContainerStyle={{padding: t.spacing(4)}}>
        {registries.map(r => (
          <Card key={r.id} style={{marginBottom: t.spacing(3)}}>
            <View style={{flexDirection: 'row', alignItems: 'center'}}>
              <View style={{flex: 1}}>
                <Text style={{color: t.colors.text, fontSize: 15, fontWeight: '600'}}>
                  {r.name}
                </Text>
                <TouchableOpacity onPress={() => Linking.openURL(r.baseUrl)}>
                  <Text style={{color: t.colors.primary, fontSize: 12, marginTop: 2}}>
                    {r.baseUrl}
                  </Text>
                </TouchableOpacity>
              </View>
              <Switch
                value={r.enabled}
                onValueChange={v => toggleRegistry(r.id, v)}
              />
            </View>

            <Text style={{color: t.colors.textMuted, fontSize: 12, marginTop: t.spacing(3)}}>
              访问令牌 (可选，用于私有/限速仓库)
            </Text>
            <TextInput
              value={r.token ?? ''}
              onChangeText={v => upsertRegistry({...r, token: v.trim() || undefined})}
              placeholder="Bearer token"
              placeholderTextColor={t.colors.textMuted}
              autoCapitalize="none"
              secureTextEntry
              style={{
                color: t.colors.text,
                backgroundColor: t.colors.surfaceAlt,
                borderRadius: t.radius.sm,
                paddingHorizontal: t.spacing(3),
                paddingVertical: t.spacing(2),
                marginTop: t.spacing(1.5),
                fontSize: 13,
              }}
            />

            {!['modelscope', 'huggingface'].includes(r.id) ? (
              <Button
                title="删除此来源"
                variant="ghost"
                style={{marginTop: t.spacing(3)}}
                onPress={() => removeRegistry(r.id)}
              />
            ) : null}
          </Card>
        ))}

        <SectionTitle>自定义来源</SectionTitle>
        {adding ? (
          <Card>
            <TextInput
              value={newName}
              onChangeText={setNewName}
              placeholder="名称，如 My Mirror"
              placeholderTextColor={t.colors.textMuted}
              style={inputStyle(t)}
            />
            <TextInput
              value={newBase}
              onChangeText={setNewBase}
              placeholder="网址，如 https://www.modelscope.cn"
              placeholderTextColor={t.colors.textMuted}
              autoCapitalize="none"
              style={inputStyle(t)}
            />
            <View style={{flexDirection: 'row', gap: t.spacing(2), marginTop: t.spacing(2)}}>
              {(['modelscope', 'huggingface'] as RegistryKind[]).map(k => (
                <TouchableOpacity
                  key={k}
                  onPress={() => setNewKind(k)}
                  style={{
                    flex: 1,
                    paddingVertical: t.spacing(2),
                    borderRadius: t.radius.sm,
                    alignItems: 'center',
                    borderWidth: newKind === k ? 2 : 1,
                    borderColor: newKind === k ? t.colors.primary : t.colors.border,
                  }}>
                  <Text style={{color: t.colors.text, fontSize: 13}}>
                    {k === 'modelscope' ? 'ModelScope 协议' : 'HuggingFace 协议'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={{flexDirection: 'row', gap: t.spacing(2), marginTop: t.spacing(3)}}>
              <Button title="取消" variant="secondary" style={{flex: 1}} onPress={() => setAdding(false)} />
              <Button title="添加" style={{flex: 1}} onPress={addRegistry} />
            </View>
          </Card>
        ) : (
          <Button title="+ 添加自定义来源" variant="secondary" onPress={() => setAdding(true)} />
        )}
        <View style={{height: t.spacing(10)}} />
      </ScrollView>
    </SafeAreaView>
  );
}

function inputStyle(t: ReturnType<typeof useTheme>) {
  return {
    color: t.colors.text,
    backgroundColor: t.colors.surfaceAlt,
    borderRadius: t.radius.sm,
    paddingHorizontal: t.spacing(3),
    paddingVertical: t.spacing(2.5),
    marginBottom: t.spacing(2),
    fontSize: 14,
  } as const;
}
