import React, {useCallback, useEffect, useState} from 'react';
import {Alert, ScrollView, Switch, Text, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Card, Divider, Row, SectionTitle} from '@/components/ui';
import {useSettingsStore} from '@/store/settingsStore';
import {useModelStore} from '@/store/modelStore';
import {useSkillsStore} from '@/store/skillsStore';
import {useMcpStore} from '@/store/mcpStore';
import {useMediaStore} from '@/store/mediaStore';
import {shellService} from '@/services/shell/ShellService';
import {DEFAULT_SHELL} from '@/types';
import {useTheme} from '@/theme';
import {TabScreenProps} from '@/navigation/types';

export function SettingsScreen({navigation}: TabScreenProps<'SettingsTab'>) {
  const t = useTheme();
  const tts = useSettingsStore(s => s.tts);
  const stt = useSettingsStore(s => s.stt);
  const shell = useSettingsStore(s => s.shell) ?? DEFAULT_SHELL;
  const mediaCount = useMediaStore(
    s => s.providers.filter(p => p.enabled && p.endpoint).length,
  );
  const setShell = useSettingsStore(s => s.setShell);
  const registries = useModelStore(s => s.registries);
  const enabledCount = registries.filter(r => r.enabled).length;
  const skillCount = useSkillsStore(s => s.skills.length);
  const mcpCount = useMcpStore(s => s.servers.length);
  const [termuxInstalled, setTermuxInstalled] = useState(false);

  useEffect(() => {
    let alive = true;
    void shellService.status(true).then(s => {
      if (alive) {
        setTermuxInstalled(s.installed);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  const onToggleTermux = useCallback(
    async (v: boolean) => {
      if (!v) {
        setShell({termuxEnabled: false});
        return;
      }
      const status = await shellService.status(true);
      setTermuxInstalled(status.installed);
      if (!status.installed) {
        Alert.alert(
          '必须安装 Termux',
          '该功能依赖 Termux 提供的 Linux 环境，检测到本机未安装 Termux，开关无法开启。\n\n' +
            '请先安装 Termux（建议 F-Droid 或 GitHub Release 版本，应用商店的旧版不支持外部应用调用），' +
            '打开完成首次初始化后再回来开启。',
          [
            {text: '知道了'},
            {
              text: '查看步骤',
              onPress: () => navigation.navigate('Shell'),
            },
          ],
        );
        return;
      }
      if (!status.permission) {
        const ok = await shellService.requestPermission();
        if (!ok) {
          Alert.alert(
            '缺少权限',
            '未获得 com.termux.permission.RUN_COMMAND 权限，无法向 Termux 下发命令。',
          );
          return;
        }
      }
      setShell({termuxEnabled: true});
    },
    [navigation, setShell],
  );

  const chevron = (
    <Text style={{color: t.colors.textMuted, fontSize: 18}}>{'›'}</Text>
  );

  return (
    <SafeAreaView
      style={{flex: 1, backgroundColor: t.colors.background}}
      edges={['top']}>
      <ScrollView contentContainerStyle={{padding: t.spacing(4)}}>
        <Text
          style={{
            color: t.colors.text,
            fontSize: 22,
            fontWeight: '700',
            marginBottom: t.spacing(2),
          }}>
          设置
        </Text>

        <SectionTitle>模型社区</SectionTitle>
        <Card style={{padding: 0}}>
          <Row
            title="模型社区来源"
            subtitle={`已启用 ${enabledCount} / ${registries.length}`}
            right={chevron}
            onPress={() => navigation.navigate('RegistrySettings')}
          />
        </Card>

        <SectionTitle>高级设定</SectionTitle>
        <Card style={{padding: 0}}>
          <Row
            title="语音播报 (TTS)"
            subtitle={
              tts.enabled
                ? `已开启 · ${tts.engine === 'kitten' ? 'Kitten' : '系统'}`
                : '已关闭'
            }
            right={chevron}
            onPress={() => navigation.navigate('VoiceSettings')}
          />
          <Divider />
          <Row
            title="语音输入 (STT)"
            subtitle={stt.enabled ? '已开启 · Whisper' : '已关闭'}
            right={chevron}
            onPress={() => navigation.navigate('VoiceSettings')}
          />
          <Divider />
          <Row
            title="技能集 (Skills)"
            subtitle={
              skillCount > 0 ? `已导入 ${skillCount} 个 · 输入框 @ 调用` : '未导入'
            }
            right={chevron}
            onPress={() => navigation.navigate('Skills')}
          />
          <Divider />
          <Row
            title="MCP 服务"
            subtitle={
              mcpCount > 0
                ? `已配置 ${mcpCount} 个远端服务`
                : '仅支持远端 http/sse 服务'
            }
            right={chevron}
            onPress={() => navigation.navigate('Mcp')}
          />
          <Divider />
          <Row
            title="执行 Shell 脚本"
            subtitle={
              shell.shellEnabled
                ? '已开启 · App 沙箱内执行（无 root）'
                : '已关闭 · 点击查看说明'
            }
            right={
              <Switch
                value={shell.shellEnabled}
                onValueChange={v => setShell({shellEnabled: v})}
              />
            }
            onPress={() => navigation.navigate('Shell')}
          />
          <Divider />
          <Row
            title="操控 Termux 环境"
            subtitle={
              !termuxInstalled
                ? '未安装 Termux，无法开启'
                : shell.termuxEnabled
                ? `已开启 · AI 托管 Linux${shell.autoRun ? ' · 自动执行' : ' · 需确认'}`
                : '已关闭 · 让 AI 装环境、跑脚本、查目录'
            }
            right={
              <Switch
                value={shell.termuxEnabled}
                onValueChange={v => void onToggleTermux(v)}
              />
            }
            onPress={() => navigation.navigate('Shell')}
          />
          <Divider />
          <Row
            title="图片 / 视频生成"
            subtitle={
              mediaCount > 0
                ? `已启用 ${mediaCount} 个生成服务`
                : '未配置 · 接入 SD WebUI / ComfyUI / OpenAI 兼容接口'
            }
            right={chevron}
            onPress={() => navigation.navigate('MediaProviders')}
          />
          <Divider />
          <Row
            title="资源占用"
            subtitle="内存、存储与会话统计"
            right={chevron}
            onPress={() => navigation.navigate('Resources')}
          />
        </Card>

        <SectionTitle>关于</SectionTitle>
        <Card style={{padding: 0}}>
          <Row title="ModelMini" subtitle="本地 GGUF 大模型对话 (llama.rn)" />
          <Divider />
          <Row title="版本" right={<Text style={{color: t.colors.textMuted}}>0.1.0</Text>} />
        </Card>

        <View style={{height: t.spacing(10)}} />
      </ScrollView>
    </SafeAreaView>
  );
}
