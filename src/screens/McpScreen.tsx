import React, {useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import DocumentPicker from 'react-native-document-picker';
import {Button, Card, Divider, SectionTitle} from '@/components/ui';
import {useMcpStore} from '@/store/mcpStore';
import {useTheme} from '@/theme';
import {ScreenProps} from '@/navigation/types';

export function McpScreen({navigation}: ScreenProps<'Mcp'>) {
  const t = useTheme();
  const servers = useMcpStore(s => s.servers);
  const busy = useMcpStore(s => s.busy);
  const importFromFile = useMcpStore(s => s.importFromFile);
  const addServer = useMcpStore(s => s.addServer);
  const toggle = useMcpStore(s => s.toggle);
  const remove = useMcpStore(s => s.remove);
  const refresh = useMcpStore(s => s.refresh);

  const [name, setName] = useState('');
  const [url, setUrl] = useState('');

  const doImport = async () => {
    try {
      const {added, skipped} = await importFromFile();
      Alert.alert(
        '导入完成',
        [
          `已合并 ${added} 个远端服务（同名覆盖）`,
          skipped.length
            ? `已跳过 ${skipped.length} 个本地进程(stdio)服务：${skipped.join(
                '、',
              )}\nAndroid 无法启动本地子进程，仅支持 http/sse 远端服务。`
            : null,
        ]
          .filter(Boolean)
          .join('\n\n'),
      );
    } catch (e: any) {
      if (DocumentPicker.isCancel(e)) {
        return;
      }
      Alert.alert('导入失败', String(e?.message ?? e));
    }
  };

  const doAdd = () => {
    const n = name.trim();
    const u = url.trim();
    if (!n || !/^https?:\/\//i.test(u)) {
      Alert.alert('无法添加', '请填写名称，并使用 http:// 或 https:// 开头的地址');
      return;
    }
    addServer({name: n, url: u, enabled: true});
    setName('');
    setUrl('');
  };

  const input = (
    value: string,
    onChangeText: (v: string) => void,
    placeholder: string,
  ) => (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={t.colors.textMuted}
      autoCapitalize="none"
      autoCorrect={false}
      style={{
        backgroundColor: t.colors.surfaceAlt,
        borderRadius: t.radius.md,
        paddingHorizontal: t.spacing(3),
        paddingVertical: t.spacing(2.5),
        color: t.colors.text,
        fontSize: 14,
        marginTop: t.spacing(2),
      }}
    />
  );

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
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={{color: t.colors.primary, fontSize: 16}}>{'‹ 返回'}</Text>
        </TouchableOpacity>
        <Text
          style={{
            flex: 1,
            textAlign: 'center',
            color: t.colors.text,
            fontSize: 17,
            fontWeight: '600',
          }}>
          MCP 服务
        </Text>
        <View style={{width: 48}} />
      </View>

      <ScrollView contentContainerStyle={{padding: t.spacing(4)}}>
        <SectionTitle>导入配置</SectionTitle>
        <Card>
          <Text style={{color: t.colors.textMuted, fontSize: 13, lineHeight: 20}}>
            选择一个 mcp.json，按服务名合并：同名覆盖，不同名新增。
            仅支持带 url 的远端服务（Streamable HTTP / SSE）。
          </Text>
          <Button
            title="选择 mcp.json"
            style={{marginTop: t.spacing(3)}}
            onPress={doImport}
          />
        </Card>

        <SectionTitle>手动添加</SectionTitle>
        <Card>
          {input(name, setName, '服务名，例如 my-tools')}
          {input(url, setUrl, 'https://host/mcp')}
          <Button
            title="添加"
            variant="secondary"
            style={{marginTop: t.spacing(3)}}
            onPress={doAdd}
          />
        </Card>

        <SectionTitle>{`已配置（${servers.length}）`}</SectionTitle>
        <Card style={{padding: 0}}>
          {servers.length === 0 ? (
            <Text
              style={{
                color: t.colors.textMuted,
                padding: t.spacing(4),
                fontSize: 13,
              }}>
              暂无远端 MCP 服务。
            </Text>
          ) : (
            servers.map((s, i) => (
              <View key={s.name}>
                {i > 0 ? <Divider /> : null}
                <View style={{padding: t.spacing(4)}}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: t.spacing(3),
                    }}>
                    <View style={{flex: 1}}>
                      <Text
                        style={{
                          color: t.colors.text,
                          fontSize: 15,
                          fontWeight: '600',
                        }}>
                        {s.name}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={{
                          color: t.colors.textMuted,
                          fontSize: 12,
                          marginTop: 2,
                        }}>
                        {s.url}
                      </Text>
                    </View>
                    <Switch value={s.enabled} onValueChange={() => toggle(s.name)} />
                  </View>

                  <Text
                    style={{
                      color: s.lastError ? t.colors.danger : t.colors.textMuted,
                      fontSize: 12,
                      marginTop: t.spacing(2),
                    }}>
                    {s.lastError
                      ? `连接失败：${s.lastError}`
                      : s.tools
                      ? `可用工具 ${s.tools.length} 个${
                          s.tools.length
                            ? '：' +
                              s.tools
                                .slice(0, 6)
                                .map(x => x.name)
                                .join('、')
                            : ''
                        }`
                      : '尚未测试连接'}
                  </Text>

                  <View
                    style={{
                      flexDirection: 'row',
                      gap: t.spacing(3),
                      marginTop: t.spacing(3),
                      alignItems: 'center',
                    }}>
                    <TouchableOpacity
                      disabled={busy === s.name}
                      onPress={() => void refresh(s.name)}>
                      <Text style={{color: t.colors.primary, fontSize: 13}}>
                        测试连接
                      </Text>
                    </TouchableOpacity>
                    {busy === s.name ? (
                      <ActivityIndicator size="small" color={t.colors.primary} />
                    ) : null}
                    <View style={{flex: 1}} />
                    <TouchableOpacity
                      onPress={() =>
                        Alert.alert('删除服务', `确定删除 ${s.name}？`, [
                          {text: '取消', style: 'cancel'},
                          {
                            text: '删除',
                            style: 'destructive',
                            onPress: () => remove(s.name),
                          },
                        ])
                      }>
                      <Text style={{color: t.colors.danger, fontSize: 13}}>
                        删除
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            ))
          )}
        </Card>

        <Text
          style={{
            color: t.colors.textMuted,
            fontSize: 12,
            lineHeight: 18,
            marginTop: t.spacing(3),
          }}>
          说明：已启用服务的工具清单会写入系统提示，供模型参考。是否真正调用工具取决于模型的
          function-calling 能力，小参数模型通常不具备。
        </Text>

        <View style={{height: t.spacing(10)}} />
      </ScrollView>
    </SafeAreaView>
  );
}
