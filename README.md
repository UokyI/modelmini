# ModelMini

一个类 **PocketPal** 的本地大模型对话应用：在手机上直接加载 **GGUF** 模型（通过 `llama.rn` / llama.cpp）进行离线对话，支持从 **ModelScope / HuggingFace** 搜索下载模型，支持 Modelfile 式参数自定义、会话分支复制，以及轻量级 **语音播报(TTS)** 与 **语音输入(STT)**。

> 目标平台：**Android 优先**，架构上预留 Windows / macOS 扩展（RN 跨平台 + 服务层与 UI 解耦）。

---

## ✨ 功能

| 能力 | 说明 | 代码位置 |
| --- | --- | --- |
| 本地模型选择 | 导入本地 `.gguf`，扫描应用模型目录 | [src/store/modelStore.ts](src/store/modelStore.ts) · [src/screens/ModelsScreen.tsx](src/screens/ModelsScreen.tsx) |
| 模型社区搜索/下载 | 可配置 ModelScope、HuggingFace 及自定义镜像 | [src/services/registry](src/services/registry) · [src/screens/ModelSearchScreen.tsx](src/screens/ModelSearchScreen.tsx) |
| 模型详情 | 文件列表、量化、大小、许可证、README、浏览器打开 | [src/screens/RegistryDetailScreen.tsx](src/screens/RegistryDetailScreen.tsx) · [src/screens/LocalModelDetailScreen.tsx](src/screens/LocalModelDetailScreen.tsx) |
| 加载模型对话 | 单上下文管理、流式输出、tok/s 统计 | [src/services/llama/LlamaService.ts](src/services/llama/LlamaService.ts) · [src/store/chatStore.ts](src/store/chatStore.ts) |
| Modelfile 式参数 | n_ctx / temperature / top_k / top_p / min_p / repeat_penalty / seed / n_predict / 线程 / GPU 层 / system prompt / stop | [src/screens/SessionParamsScreen.tsx](src/screens/SessionParamsScreen.tsx) |
| 会话任意点复制（分支） | 长按任意消息 → “从此处复制会话” | [src/store/chatStore.ts](src/store/chatStore.ts) `duplicateFromMessage` |
| 语音播报 (TTS) | 系统引擎即用；预留 Kitten ONNX 后端；可随时关闭 | [src/services/tts/TtsService.ts](src/services/tts/TtsService.ts) |
| 语音输入 (STT) | Whisper 实时转写，聊天框麦克风按钮 | [src/services/stt/SttService.ts](src/services/stt/SttService.ts) · [src/components/ChatInput.tsx](src/components/ChatInput.tsx) |

---

## 🏗 架构

```
App.tsx
 └─ NavigationContainer
     └─ RootNavigator (Stack)
         ├─ Tabs (对话 / 模型 / 设置)
         └─ Sessions / ModelSearch / RegistryDetail / LocalModelDetail
            / SessionParams / VoiceSettings / RegistrySettings

src/
├─ services/            # 纯逻辑，未来 Windows/Mac 复用
│  ├─ llama/            # llama.rn 推理封装（单上下文）
│  ├─ registry/        # ModelScope / HuggingFace 提供者（可插拔）
│  ├─ download/        # react-native-fs 断点/进度下载
│  ├─ tts/             # 语音播报（system + kitten 后端接口）
│  └─ stt/             # whisper.rn 语音转文字
├─ store/               # zustand + AsyncStorage 持久化
├─ screens/ · components/ · navigation/ · theme/ · utils/ · types/
```

设计要点：**服务层不依赖 UI**，平台相关能力（推理、下载、语音）都抽象为可替换实现，因此后续接入 `react-native-windows` / `react-native-macos` 时主要替换/扩展 native 绑定即可。

---

## 🚀 快速开始

本仓库包含全部 **JS/TS 源码与配置**。React Native 的原生工程（`android/`、`ios/`）需用官方模板生成一次后合并，以保证 gradle / pod 版本与 RN `0.74.5` 完全匹配。

### 1. 安装依赖
```powershell
npm install
```

### 2. 原生工程
`android/` 原生工程**已包含在本仓库**（基于 RN 0.74.5 模板，包名 `com.modelmini`，已加入 `INTERNET`/`RECORD_AUDIO` 权限，`newArchEnabled=false`）。无需再执行 `init`。

> macOS 上如需 iOS，可用同版本模板生成 `ios/` 后合并，并 `cd ios && pod install`。

### 2.1 构建环境要求
构建 JVM 需为 **JDK 17**（AGP 8.2 不支持 JDK 8）。常用配置：

- **JDK 17**：安装 Android Studio 2024（自带 JBR 17）或独立 JDK 17，然后在
  `GRADLE_USER_HOME`（默认 `~/.gradle`）下的 `gradle.properties` 中设置
  `org.gradle.java.home=<你的 JDK17 路径>`。
- **SDK 路径**：在 `android/local.properties` 中配置 `sdk.dir=<你的 Android SDK 路径>`
  （该文件已被 `.gitignore` 排除，不会提交到仓库）。
- **Gradle 发行版**：默认从 `services.gradle.org` 下载；网络受限时可将
  `android/gradle/wrapper/gradle-wrapper.properties` 的 `distributionUrl`
  指向本地或内网镜像的 `gradle-8.5-all.zip`。
- **Maven 镜像**：国内/内网环境可在 `GRADLE_USER_HOME\init.gradle` 中把仓库指向
  镜像（如阿里云 / 公司 Nexus）的 `maven-public` / `google` / `gradle-plugin`。
- **RN 插件**：若需修改 `node_modules` 内的文件，请配合 `patch-package` 固化补丁（见 2.3），
  否则 `npm install` 后改动会被覆盖。

### 2.2 手动补齐 SDK 组件（网络受限时）
以下是 **Android SDK 包**（非 Maven 构件，镜像仓库一般不代理），缺少时需要手动安装：

| 组件 | 版本 |
| --- | --- |
| NDK | `26.1.10909125` |
| CMake | `3.22.1` |
| Platform | `android-34` |
| Build-Tools | `34.0.0` |

获取方式（二选一）：
1. 从一台能上网的机器的 SDK 里，把 `ndk/26.1.10909125`、`cmake/3.22.1`、`platforms/android-34`、
   `build-tools/34.0.0` 四个目录整包拷进你的 Android SDK 目录对应子目录；
2. 或给 Android Studio 的 SDK Manager 配置代理后在线下载。

### 2.3 固化 node_modules 补丁（可选但推荐）
```powershell
npm i -D patch-package
npx patch-package @react-native/gradle-plugin
# 并在 package.json 的 scripts 里加： "postinstall": "patch-package"
```

### 3. 运行
```powershell
npm start          # 启动 Metro
npm run android    # 连接设备/模拟器后构建安装
```

---

## 📦 使用你的 hunyuan 0.5B 模型

1. 准备 **GGUF** 权重（如 `Hunyuan-0.5B-Q4_K_M.gguf`）。
2. 应用内「模型」页 → **从本地导入 GGUF 文件**，选中该文件（会复制进应用私有目录）。
3. 或在「模型」页右上角 **搜索下载** → 选择 ModelScope，搜索 `hunyuan gguf` → 进入详情选择量化文件下载。
4. 将其 **设为当前模型**，回到「对话」页即可开始。

---

## 🎙 语音（高级设定）

进入 **设置 → 语音设置**：

- **语音播报 (TTS)**：开启后可在消息长按菜单「朗读 / 停止朗读」；开「自动播报」则每次回复完成自动朗读。默认用系统引擎；选择 *Kitten (本地)* 并导入 Kitten ONNX 模型文件即可切换（ONNX 推理后端见 `KittenTtsBackend` 接口，未注入时自动回退系统引擎）。
- **语音输入 (STT)**：导入 Whisper 的 `ggml/gguf` 模型并开启后，聊天输入框左侧出现 🎙 按钮，按下实时转写、再次按下停止并回填文本。

> 关闭对应开关即彻底停用播放/录音功能。

---

## 🗺 Windows / macOS 扩展路线

1. 引入 `react-native-windows` / `react-native-macos`。
2. `services/llama`、`services/stt`：桌面端可换用 `node-llama-cpp` / whisper.cpp 桌面绑定，保持 `LlamaService` / `SttService` 接口不变。
3. `services/tts`：桌面端接系统 TTS 或 Kitten ONNX（onnxruntime-node）。
4. UI 与 store 无需改动。

---

## ⚠️ 说明
- 模型权重体积大，`.gitignore` 已排除 `*.gguf`，请勿提交权重。
- 首次加载大模型会占用较多内存，移动端建议 0.5B~3B 量化模型（Q4_K_M 起步）。
