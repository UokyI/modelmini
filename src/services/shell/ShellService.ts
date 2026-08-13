import {NativeModules, PermissionsAndroid, Platform} from 'react-native';

export interface ShellResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export interface TermuxInfo {
  installed: boolean;
  versionName: string;
  home: string;
  prefix: string;
}

export interface TermuxStatus extends TermuxInfo {
  /** com.termux.permission.RUN_COMMAND granted to us. */
  permission: boolean;
}

interface MiniShellNative {
  isTermuxInstalled(): Promise<TermuxInfo>;
  openTermux(): Promise<boolean>;
  runShell(script: string, timeoutMs: number): Promise<ShellResult>;
  runTermux(
    script: string,
    workdir: string | null,
    timeoutMs: number,
  ): Promise<ShellResult>;
}

const native: MiniShellNative | undefined = NativeModules.MiniShell;

export const TERMUX_PERMISSION = 'com.termux.permission.RUN_COMMAND';
export const TERMUX_HOME = '/data/data/com.termux/files/home';
export const TERMUX_PREFIX = '/data/data/com.termux/files/usr';

const OFFLINE: TermuxStatus = {
  installed: false,
  versionName: '',
  home: TERMUX_HOME,
  prefix: TERMUX_PREFIX,
  permission: false,
};

/**
 * Two command backends:
 *
 *  - `shell`  — this app's own sandbox. Always available, but heavily confined
 *               by SELinux: no package manager, no root, mostly useful for
 *               `ls` / `getprop` / `df` style introspection.
 *  - `termux` — a real Linux userland. Requires the Termux app plus
 *               `allow-external-apps=true` in ~/.termux/termux.properties.
 */
class ShellService {
  private cached: TermuxStatus | null = null;

  get available(): boolean {
    return Platform.OS === 'android' && !!native;
  }

  /** Cached status; pass true to re-probe (e.g. after the user installs Termux). */
  async status(refresh = false): Promise<TermuxStatus> {
    if (this.cached && !refresh) {
      return this.cached;
    }
    if (!native) {
      this.cached = OFFLINE;
      return OFFLINE;
    }
    const info = await native.isTermuxInstalled();
    let permission = false;
    if (info.installed) {
      try {
        permission = await PermissionsAndroid.check(TERMUX_PERMISSION as any);
      } catch {
        permission = false;
      }
    }
    this.cached = {...info, permission};
    return this.cached;
  }

  async requestPermission(): Promise<boolean> {
    if (!native) {
      return false;
    }
    try {
      const res = await PermissionsAndroid.request(TERMUX_PERMISSION as any);
      const granted = res === PermissionsAndroid.RESULTS.GRANTED;
      if (this.cached) {
        this.cached = {...this.cached, permission: granted};
      }
      return granted;
    } catch {
      return false;
    }
  }

  async openTermux(): Promise<boolean> {
    if (!native) {
      return false;
    }
    return native.openTermux();
  }

  async runShell(script: string, timeoutSec = 30): Promise<ShellResult> {
    if (!native) {
      throw new Error('当前平台不支持执行命令');
    }
    return native.runShell(script, Math.max(1, timeoutSec) * 1000);
  }

  async runTermux(
    script: string,
    opts: {workdir?: string; timeoutSec?: number} = {},
  ): Promise<ShellResult> {
    if (!native) {
      throw new Error('当前平台不支持执行命令');
    }
    const status = await this.status();
    if (!status.installed) {
      throw new Error(
        '未安装 Termux。请先安装 Termux（建议 F-Droid 或 GitHub 版本）后再开启此功能',
      );
    }
    if (!status.permission) {
      const ok = await this.requestPermission();
      if (!ok) {
        throw new Error(
          '未获得 Termux 的 RUN_COMMAND 权限，无法下发命令。请在系统设置中允许该权限',
        );
      }
    }
    return native.runTermux(
      script,
      opts.workdir ?? null,
      Math.max(1, opts.timeoutSec ?? 120) * 1000,
    );
  }

  /** Runs a command with whichever backend the caller asks for. */
  async run(
    kind: 'shell' | 'termux',
    script: string,
    opts: {workdir?: string; timeoutSec?: number} = {},
  ): Promise<ShellResult> {
    return kind === 'termux'
      ? this.runTermux(script, opts)
      : this.runShell(script, opts.timeoutSec ?? 30);
  }
}

export const shellService = new ShellService();
