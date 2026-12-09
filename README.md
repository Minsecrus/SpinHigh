# 青春转盘 · SpinHigh

[![Deploy to GitHub Pages](https://github.com/Minsecrus/SpinHigh/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/Minsecrus/SpinHigh/actions/workflows/deploy-pages.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-e53f52.svg)](./LICENSE)

> **在线体验**：https://minsecrus.github.io/SpinHigh/
>
> 1:1 极简白底「小决定」风格加权转盘 + 实时权重微调 + **解耦可插拔的自动化抽取流水线**（Vite + React + TypeScript）。默认内置完整复刻的 **「用转盘创造一个高中生」** 主题包（104 个联动转盘 · 1003 个选项）。

## 核心特性

- **高还原转盘与音画引擎**：高 DPI Canvas 绘制、8 色原版彩虹循环、不等权重扇区、白色中心圆盘与 12 点钟一体式三角指针、自适应径向文字、旋转中顶部实时刷新、停止时非中奖扇区柔和淡出高亮（稀有命中附微彩带）。
- **离线音效与语音播报**：Web Audio API 合成拨片哒哒声与停止提示音，结合 Web Speech API（`zh-CN`）中文语音播报中奖结果；支持自定义音效包与 TTS 插件替换。
- **实时权重微调**：转盘页左下角「快捷微调权重」浮层，拖动滑块实时改变扇区角度与百分比；完整编辑器带实时缩略图预览、7 种权重分布预设、6 套配色方案、批量文本导入（`选项:权重`）及单转盘一键还原默认。
- **智能自动化抽取流水线**：
  - 4 档节奏（录屏节奏 / 标准 / 快速 / 极速），支持暂停、继续、停止、跳过、单步重抽与**一键瞬抽全部**。
  - 声明式条件分支 + 动态抽取次数 + 多次不重复 + **约束违规自动重抽**（如起床晚于到校、入睡早于放学含跨零点识别、选科后课代表未选科目自动重抽）。
- **档案卡与录屏纯净模式**：自动评定专属称号、数据驱动的折线走势图与对比条、历史存档管理（按主题包隔离），支持导出 **高清 PNG 长图 / Markdown 文案 / JSON**；设置中可一键切回 1:1 三栏「录屏纯净模式」。
- **解耦 & 可插拔主题包系统**：内置 **主题包与插件中心**，支持一键切换主题包、热导入/导出独立 `.pack.json`（无需改代码）、下载示例模板、查看所有已挂载插件。

## 内置主题包

| 主题包 | ID | 模式 | 转盘数 | 说明 |
| :--- | :--- | :--- | ---: | :--- |
| **创造一个高中生**（默认） | `high-school` | 智能流水线 | 104 | 完整 1:1 复刻（1003 项），含像素反推原版权重、3+1+2/3+3 选科分流、作息/科目重抽与高考分数走势 |
| **修仙人生（示例包）** | `xiuxian-mini` | 智能流水线 | 9 | 演示外部插件如何独立注册分支规则、专属称号与境界突破曲线 |
| **日常小决定** | `daily-decisions` | 自由合集 | 6 | 吃饭、下午茶、二选一、周末出行、专注任务、聚会真心话 |

## 架构设计（严格单向依赖）

```text
src/
├── core/                       # 100% 领域无关内核（零外部业务依赖）
│   ├── types.ts                # 通用类型与全部插件接口契约
│   ├── registry.ts             # 可观察的 PluginRegistry 注册中心
│   ├── weights.ts              # 扇区弧度、加权随机、颜色混合与批量解析
│   ├── pipelineEngine.ts       # 通用流水线引擎（动态派发规则与重抽约束插件）
│   ├── storage.ts              # StorageAdapter 接口 + 按 packId 隔离的持久化仓库
│   ├── audioEngine.ts          # 音效与 TTS 插件调度器
│   ├── profileExport.ts        # 通用 Markdown / 高清 PNG 长图导出器
│   ├── packSerializer.ts       # .pack.json 校验、热包装与序列化
│   ├── useSpinPipeline.ts      # 无头 React 控制器 Hook
│   └── index.ts                # 内核统一导出
├── plugins/
│   ├── builtin/                # 通用内置插件（配色/权重预设/音效/TTS/时间与去重约束）
│   └── packs/                  # 独立主题包插件
│       ├── highSchool/         # 「创造一个高中生」完整插件包
│       ├── xiuxianMini/        # 「修仙人生」示例插件包
│       └── dailyDecisions/     # 「日常小决定」插件包
├── components/                 # 通用展示组件（仅依赖 core/）
├── App.tsx                     # 精简壳层（支持注入自定义 registry / storage）
└── main.tsx                    # 插件装配入口
```

### 扩展方式

1. **零代码扩展（JSON 热插拔）**：在应用内打开「主题包与插件中心」→ 下载 `spinhigh-starter.pack.json` 模板 → 编辑转盘、权重与 `conditions` / `drawCount` / `rerollConstraint` → 导入即可热加载并独立保存档案。
2. **代码扩展（TypeScript 插件）**：在 `src/main.tsx` 中向 `PluginRegistry` 注册：
   - `registerPack(WheelPackPlugin)` — 主题包（可自带专属规则、约束、称号评定与档案图表）
   - `registerRuleEvaluator(RuleEvaluatorPlugin)` — 自定义分支条件评估器
   - `registerConstraint(ConstraintPlugin)` — 自定义自动重抽约束
   - `registerWeightPreset(WeightPresetPlugin)` — 权重分布算法
   - `registerPalette(PalettePlugin)` — 配色方案
   - `registerSoundPack(SoundPackPlugin)` — Web Audio 音效包
   - `registerTtsProvider(TtsProviderPlugin)` — 语音播报后端（如替换浏览器 TTS 为云端接口）

## 本地开发

```bash
npm install
npm run dev      # 启动开发服务器（http://localhost:5173）
npm run build    # TypeScript 类型检查 + 生产构建
npm run preview  # 预览生产构建产物
```

### 桌面端快捷键

- `Space`：旋转 / 暂停或继续自动流水线
- `N`：切换到下一个待抽转盘
- `L`：打开转盘列表
- `Esc`：关闭当前弹窗或抽屉

## License

[MIT](./LICENSE) © 2026 Minsecrus
