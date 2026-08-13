import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Button, Card, Divider, Row, SectionTitle} from '@/components/ui';
import {shellService, TermuxStatus} from '@/services/shell/ShellService';
import {useSettingsStore} from '@/store/settingsStore';
import {DEFAULT_SHELL, ShellKind} from '@/types';
import {useTheme} from '@/theme';
import {ScreenProps} from '@/navigation/types';

const MONO = Platform.OS === 'android' ? 'monospace' : 'Menlo';

const SETUP_STEPS = [
  '1. 安装 Termux（建议 F-Droid 或 GitHub Release 版本，应用商店的旧版本不支持外部调用）。',
  '2. 打开 Termux 完成首次初始化，执行 pkg update。',
  '3. 允许外部应用下发命令：',
  '   mkdir -p ~/.termux && echo "allow-external-apps=true" >> ~/.termux/termux.properties && termux-reload-settings',
  '4. 需要读取手机存储时再执行：termux-setup-storage（之后 ~/storage/shared 指向 /sdcard）。',
  '5. 回到本页点击「授予权限」并「测试连通性」。',
];

const PROBES: {label: string; kind: ShellKind; cmd: string}[] = [
  {label: '系统信息', kind: 'termux', cmd: 'uname -a && echo && termux-info 2>/dev/null | head -20'},
  {label: 'Python 版本', kind: 'termux', cmd: 'command -v python && python -V || echo "未安装 python"'},
  {label: 'Node 版本', kind: 'termux', cmd: 'command -v node && node -v || echo "未安装 nodejs"'},
  {label: '家目录结构', kind: 'termux', cmd: 'ls -la ~ && echo --- && ls -la ~/storage 2>/dev/null || echo "未执行 termux-setup-storage"'},
  {label: '沙箱目录', kind: 'shell', cmd: 'id && echo --- && ls -la .'},
];

export function ShellScreen({navigation}: ScreenProps<'Shell'>) {
  const t = useTheme();
  const shell = useSettingsStore(s => s.shell) ?? DEFAULT_SHELL;
  const setShell = useSettingsStore(s => s.setShell);

  const [status, setStatus] = useState<TermuxStatus | null>(null);
  const [kind, setKind] = useState<ShellKind>('termux');
  const [command, setCommand] = useState('');
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState('');

  const probe = useCallback(async () => {
    setStatus(await shellService.status(true));
  }, []);

  useEffect(() => {
    void probe();
  }, [probe]);

  const requireTermux = (): boolean => {
    if (status?.installed) {
      return true;
    }
    Alert.alert(
      '必须安装 Termux',
      '该功能依赖 Termux 提供的 Linux 环境，检测到本机未安装 Termux，无法开启。\n\n' +
        '请先安装 Termux（建议 F-Droid 或 GitHub Release 版本，应用商店的旧版不支持外部应用调用），' +
        '完成首次初始化后再回到此页开启。',
    );
    return false;
  };

  const toggleTermux = async (v: boolean) => {
    if (!v) {
      setShell({termuxEnabled: false});
      return;
    }
    const fresh = await shellService.status(true);
    setStatus(fresh);
    if (!fresh.installed) {
      requireTermux();
      return;
    }
    if (!fresh.permission) {
      const ok = await shellService.requestPermission();
      setStatus(await shellService.status(true));
      if (!ok) {
        Alert.alert(
          '缺少权限',
          '未获得 com.termux.permission.RUN_COMMAND 权限，无法向 Termux 下发命令。',
        );
        return;
      }
    }
    setShell({termuxEnabled: true});
  };

  const run = async (k: ShellKind, cmd: string) => {
    const script = cmd.trim();
    if (!script || running) {
      return;
    }
    setRunning(true);
    setOutput(`$ ${script}\n`);
    try {
      const res = await shellService.run(k, script, {
        workdir: k === 'termux' ? shell.workdir : undefined,
        timeoutSec: shell.timeoutSec,
      });
      setOutput(
        `$ ${script}\n${res.stdout}${res.stderr ? `\n[stderr]\n${res.stderr}` : ''}\n[退出码 ${res.exitCode}]`,
      );
    } catch (e: any) {
      setOutput(`$ ${script}\n执行失败：${e?.message ?? String(e)}`);
    } finally {
      setRunning(false);
    }
  };

  const statusColor = (ok: boolean) =>
    ok ? t.colors.primary : t.colors.danger;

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
          命令执行
        </Text>
        <TouchableOpacity onPress={probe}>
          <Text style={{color: t.colors.primary, fontSize: 15}}>刷新</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{padding: t.spacing(4)}}>
        <SectionTitle>环境状态</SectionTitle>
        <Card style={{padding: 0}}>
          <Row
            title="Termux"
            subtitle={
              status?.installed
                ? `已安装${status.versionName ? ` · ${status.versionName}` : ''}`
                : '未安装'
            }
            right={
              <Text style={{color: statusColor(!!status?.installed), fontSize: 13}}>
                {status?.installed ? '✓' : '✕'}
              </Text>
            }
          />
          <Divider />
          <Row
            title="RUN_COMMAND 权限"
            subtitle={status?.permission ? '已授予' : '未授予，点击申请'}
            right={
              <Text style={{color: statusColor(!!status?.permission), fontSize: 13}}>
                {status?.permission ? '✓' : '✕'}
              </Text>
            }
            onPress={async () => {
              await shellService.requestPermission();
              await probe();
            }}
          />
          <Divider />
          <Row
            title="打开 Termux"
            subtitle="首次使用需先在 Termux 中完成初始化"
            right={<Text style={{color: t.colors.textMuted, fontSize: 18}}>{'›'}</Text>}
            onPress={async () => {
              const ok = await shellService.openTermux();
              if (!ok) {
                requireTermux();
              }
            }}
          />
        </Card>

        <SectionTitle>开关</SectionTitle>
        <Card style={{padding: 0}}>
          <Row
            title="执行 Shell 脚本"
            subtitle="在本 App 沙箱内执行命令，无 root，仅可做只读探测"
            right={
              <Switch
                value={shell.shellEnabled}
                onValueChange={v => setShell({shellEnabled: v})}
              />
            }
          />
          <Divider />
          <Row
            title="操控 Termux 环境"
            subtitle={
              status?.installed
                ? '让 AI 托管 Linux 环境：装包、跑脚本、查目录'
                : '未安装 Termux，无法开启'
            }
            right={
              <Switch
                value={shell.termuxEnabled}
                disabled={!status?.installed}
                onValueChange={v => void toggleTermux(v)}
              />
            }
          />
          <Divider />
          <Row
            title="自动执行（免确认）"
            subtitle="关闭时每条命令都需要你点「执行」，建议保持关闭"
            right={
              <Switch
                value={shell.autoRun}
                onValueChange={v => {
                  if (!v) {
                    setShell({autoRun: false});
                    return;
                  }
                  Alert.alert(
                    '确认开启自动执行',
                    '开启后模型生成的命令会直接在设备上运行，可能造成数据被修改或删除。请确认你信任当前模型。',
                    [
                      {text: '取消', style: 'cancel'},
                      {text: '仍然开启', style: 'destructive', onPress: () => setShell({autoRun: true})},
                    ],
                  );
                }}
              />
            }
          />
        </Card>

        <SectionTitle>启用步骤</SectionTitle>
        <Card>
          {SETUP_STEPS.map(line => (
            <Text
              key={line}
              selectable
              style={{
                color: t.colors.textMuted,
                fontSize: 12,
                lineHeight: 19,
                fontFamily: line.startsWith('   ') ? MONO : undefined,
              }}>
              {line}
            </Text>
          ))}
        </Card>

        <SectionTitle>环境自检</SectionTitle>
        <Card>
          <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing(2)}}>
            {PROBES.map(p => (
              <TouchableOpacity
                key={p.label}
                disabled={running}
                onPress={() => {
                  setKind(p.kind);
                  setCommand(p.cmd);
                  void run(p.kind, p.cmd);
                }}
                style={{
                  borderRadius: t.radius.sm,
                  borderWidth: 1,
                  borderColor: t.colors.border,
                  paddingVertical: 6,
                  paddingHorizontal: t.spacing(3),
                  opacity: running ? 0.5 : 1,
                }}>
                <Text style={{color: t.colors.text, fontSize: 13}}>{p.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </Card>

        <SectionTitle>手动控制台</SectionTitle>
        <Card>
          <View style={{flexDirection: 'row', gap: t.spacing(2)}}>
            {(['termux', 'shell'] as ShellKind[]).map(k => (
              <TouchableOpacity
                key={k}
                onPress={() => setKind(k)}
                style={{
                  borderRadius: t.radius.sm,
                  borderWidth: 1,
                  borderColor: kind === k ? t.colors.primary : t.colors.border,
                  backgroundColor:
                    kind === k ? t.colors.primary + '22' : 'transparent',
                  paddingVertical: 6,
                  paddingHorizontal: t.spacing(3),
                }}>
                <Text
                  style={{
                    color: kind === k ? t.colors.primary : t.colors.textMuted,
                    fontSize: 13,
                  }}>
                  {k === 'termux' ? 'Termux' : 'App Shell'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <TextInput
            value={command}
            onChangeText={setCommand}
            placeholder="输入命令，例如 pkg install -y python"
            placeholderTextColor={t.colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            multiline
            style={{
              backgroundColor: t.colors.surfaceAlt,
              borderRadius: t.radius.md,
              paddingHorizontal: t.spacing(3),
              paddingVertical: t.spacing(2.5),
              color: t.colors.text,
              fontFamily: MONO,
              fontSize: 13,
              minHeight: 72,
              marginTop: t.spacing(3),
              textAlignVertical: 'top',
            }}
          />
          <Button
            title={running ? '执行中…' : '运行'}
            loading={running}
            style={{marginTop: t.spacing(3)}}
            onPress={() => void run(kind, command)}
          />

          {output ? (
            <View
              style={{
                marginTop: t.spacing(3),
                padding: t.spacing(3),
                borderRadius: t.radius.md,
                backgroundColor: t.colors.surfaceAlt,
              }}>
              <Text
                selectable
                style={{
                  color: t.colors.textMuted,
                  fontFamily: MONO,
                  fontSize: 11,
                  lineHeight: 16,
                }}>
                {output}
              </Text>
            </View>
          ) : null}
          {running ? (
            <ActivityIndicator
              style={{marginTop: t.spacing(2)}}
              color={t.colors.textMuted}
            />
          ) : null}
        </Card>

        <Card style={{marginTop: t.spacing(4)}}>
          <Text style={{color: t.colors.textMuted, fontSize: 12, lineHeight: 19}}>
            开启后模型可以在对话中输出 run-termux / run-shell 代码块来执行命令，
            系统会把真实输出回传给模型，最多连续 {shell.maxRounds} 轮。
            命令具备真实破坏力，请只在信任的模型与场景下使用。
          </Text>
        </Card>

        <View style={{height: t.spacing(10)}} />
      </ScrollView>
    </SafeAreaView>
  );
}
