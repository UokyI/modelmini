import React, {useCallback, useEffect, useState} from 'react';
import {ScrollView, Text, TouchableOpacity, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import RNFS from 'react-native-fs';
import {Card, Divider, SectionTitle} from '@/components/ui';
import {useChatStore} from '@/store/chatStore';
import {useModelStore} from '@/store/modelStore';
import {useSkillsStore} from '@/store/skillsStore';
import {llamaService} from '@/services/llama/LlamaService';
import {formatBytes} from '@/utils/format';
import {AUDIO_DIR, MODELS_DIR, SKILLS_DIR, VOICE_DIR} from '@/utils/paths';
import {useTheme} from '@/theme';
import {ScreenProps} from '@/navigation/types';

interface Snapshot {
  rssBytes: number | null;
  vmSizeBytes: number | null;
  threads: number | null;
  jsHeapBytes: number | null;
  jsAllocatedBytes: number | null;
  dirs: {label: string; bytes: number; count: number}[];
  freeBytes: number | null;
  totalBytes: number | null;
}

/** Sums the size of all files directly under a directory. */
async function dirUsage(path: string): Promise<{bytes: number; count: number}> {
  try {
    if (!(await RNFS.exists(path))) {
      return {bytes: 0, count: 0};
    }
    const entries = await RNFS.readDir(path);
    let bytes = 0;
    let count = 0;
    for (const e of entries) {
      if (e.isFile()) {
        bytes += Number(e.size) || 0;
        count += 1;
      }
    }
    return {bytes, count};
  } catch {
    return {bytes: 0, count: 0};
  }
}

/** Reads the app's own /proc entry for real process memory (Android only). */
async function procStatus(): Promise<{
  rss: number | null;
  vmSize: number | null;
  threads: number | null;
}> {
  try {
    const raw = await RNFS.readFile('/proc/self/status', 'utf8');
    const pick = (key: string) => {
      const m = new RegExp(`^${key}:\\s+(\\d+)\\s*kB`, 'm').exec(raw);
      return m ? Number(m[1]) * 1024 : null;
    };
    const threadsMatch = /^Threads:\s+(\d+)/m.exec(raw);
    return {
      rss: pick('VmRSS'),
      vmSize: pick('VmSize'),
      threads: threadsMatch ? Number(threadsMatch[1]) : null,
    };
  } catch {
    return {rss: null, vmSize: null, threads: null};
  }
}

/** Hermes exposes JS heap counters through getInstrumentedStats(). */
function hermesStats(): {heap: number | null; allocated: number | null} {
  const hermes: any = (global as any).HermesInternal;
  try {
    const stats = hermes?.getInstrumentedStats?.();
    if (!stats) {
      return {heap: null, allocated: null};
    }
    return {
      heap: Number(stats.js_heapSize ?? stats.js_hermesHeapSize) || null,
      allocated: Number(stats.js_allocatedBytes) || null,
    };
  } catch {
    return {heap: null, allocated: null};
  }
}

export function ResourceScreen({navigation}: ScreenProps<'Resources'>) {
  const t = useTheme();
  const sessions = useChatStore(s => s.sessions);
  const models = useModelStore(s => s.models);
  const skills = useSkillsStore(s => s.skills);

  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [proc, m, v, s, a, fs] = await Promise.all([
        procStatus(),
        dirUsage(MODELS_DIR),
        dirUsage(VOICE_DIR),
        dirUsage(SKILLS_DIR),
        dirUsage(AUDIO_DIR),
        RNFS.getFSInfo().catch(() => null),
      ]);
      const js = hermesStats();
      setSnap({
        rssBytes: proc.rss,
        vmSizeBytes: proc.vmSize,
        threads: proc.threads,
        jsHeapBytes: js.heap,
        jsAllocatedBytes: js.allocated,
        dirs: [
          {label: '模型文件', bytes: m.bytes, count: m.count},
          {label: '语音模型', bytes: v.bytes, count: v.count},
          {label: '技能文件', bytes: s.bytes, count: s.count},
          {label: '录音缓存', bytes: a.bytes, count: a.count},
        ],
        freeBytes: fs ? Number(fs.freeSpace) : null,
        totalBytes: fs ? Number(fs.totalSpace) : null,
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const activeModel = models.find(m => m.id === llamaService.currentModelId);
  const messageCount = sessions.reduce((n, s) => n + s.messages.length, 0);
  const charCount = sessions.reduce(
    (n, s) => n + s.messages.reduce((k, m) => k + m.content.length, 0),
    0,
  );

  const row = (label: string, value: string) => (
    <View
      key={label}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: t.spacing(2.5),
        paddingHorizontal: t.spacing(4),
      }}>
      <Text style={{flex: 1, color: t.colors.text, fontSize: 14}}>{label}</Text>
      <Text style={{color: t.colors.textMuted, fontSize: 13}}>{value}</Text>
    </View>
  );

  const rows = (items: [string, string][]) =>
    items.map(([label, value], i) => (
      <View key={label}>
        {i > 0 ? <Divider /> : null}
        {row(label, value)}
      </View>
    ));

  const size = (v: number | null) => (v == null ? '不可用' : formatBytes(v));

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
          资源占用
        </Text>
        <TouchableOpacity onPress={() => void refresh()} disabled={loading}>
          <Text style={{color: t.colors.primary, fontSize: 14}}>
            {loading ? '刷新中' : '刷新'}
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{padding: t.spacing(4)}}>
        <SectionTitle>进程内存</SectionTitle>
        <Card style={{padding: 0}}>
          {rows([
            ['物理内存 (RSS)', size(snap?.rssBytes ?? null)],
            ['虚拟内存 (VmSize)', size(snap?.vmSizeBytes ?? null)],
            ['线程数', snap?.threads != null ? String(snap.threads) : '不可用'],
            ['JS 堆 (Hermes)', size(snap?.jsHeapBytes ?? null)],
            ['JS 已分配', size(snap?.jsAllocatedBytes ?? null)],
          ])}
        </Card>

        <SectionTitle>模型</SectionTitle>
        <Card style={{padding: 0}}>
          {rows([
            ['已加载模型', activeModel ? activeModel.name : '未加载'],
            [
              '模型文件大小',
              activeModel?.sizeBytes ? formatBytes(activeModel.sizeBytes) : '—',
            ],
            ['本地模型数量', String(models.length)],
          ])}
        </Card>

        <SectionTitle>存储</SectionTitle>
        <Card style={{padding: 0}}>
          {rows([
            ...((snap?.dirs ?? []).map(
              d => [d.label, `${formatBytes(d.bytes)} · ${d.count} 个`] as [
                string,
                string,
              ],
            ) as [string, string][]),
            ['设备可用空间', size(snap?.freeBytes ?? null)],
            ['设备总空间', size(snap?.totalBytes ?? null)],
          ])}
        </Card>

        <SectionTitle>会话与技能</SectionTitle>
        <Card style={{padding: 0}}>
          {rows([
            ['会话数', String(sessions.length)],
            ['消息总数', String(messageCount)],
            ['消息字符数', `${charCount.toLocaleString()} 字`],
            ['已导入技能', String(skills.length)],
          ])}
        </Card>

        <Text
          style={{
            color: t.colors.textMuted,
            fontSize: 12,
            lineHeight: 18,
            marginTop: t.spacing(3),
          }}>
          RSS 包含模型权重占用的内存；卸载模型或减小上下文长度可显著降低占用。
        </Text>

        <View style={{height: t.spacing(10)}} />
      </ScrollView>
    </SafeAreaView>
  );
}
