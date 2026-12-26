# NineGrid 原生 Android 客户端设计文档

- **日期**：2026-12-26
- **目标平台**：Android（手机竖屏单手优先，兼顾横屏与大屏基础自适应）
- **仓库位置**：`android/`（与现有 `crates/`、`web/` 同级 monorepo）
- **核心引擎**：复用既有平台无关 Rust 核心 [`crates/sudoku-core`](../../../crates/sudoku-core/src/lib.rs)

---

## 1. 意图与目标（Intent & Why）

为 NineGrid 构建一个**专业级、可作为工程标杆的原生 Android 客户端**，在能力上完整对齐已完成重构的 Web 端（5 种数独变体、4 档校准难度、同种子每日挑战、禅意对局与两阶段逻辑提示、收藏与历史档案、个人记录、23 节全变体技巧学院），视觉上延续 Paper & Ink Craft（纸墨手作）气质，但在导航结构、手势、弹窗、触感反馈与单手操作上彻底尊重 Android 原生游戏应用的使用习惯，而非将网页交互硬搬到手机上。

### 1.1 目标（Goals）
1. **全能力对齐 Web 端**：
   - 5 种变体：经典（Classic）、对角线（Diagonal）、杀手（Killer）、锯齿（Jigsaw）、无马步（AntiKnight）；4 档难度（入门 / 进阶 / 困难 / 专家）。
   - 每日挑战：与 Web 端逐比特一致的每日推荐变体与 50-bit 确定性种子，确保两端每日同题。
   - 禅意对局：9×9 变体棋盘、选格/同行同列同宫/同数字/无马步日字格高亮、实时冲突检测、候选数笔记、落子自动清理同伴笔记、一键填充/清空全盘合法候选数、200 步上限撤销/重做、两阶段逻辑提示（含删数标记与强弱链矢量连线）、暂停防窥遮罩、自动落盘与中途放弃归档。
   - 对局档案：收藏夹（支持 80 字备注编辑、同步该题最佳用时、删除撤销）与上限 100 条的历史记录（含已通关与有进度的未完成局，支持按玩法与状态双维度筛选、复制/分享种子、原种子重玩）。
   - 个人记录：模式征服环（x/20）、技巧掌握环（x/23）、累计通关、最快通关、近 28 天每日挑战印章足迹、5×4 变体征服矩阵。
   - 技巧学院：完整覆盖 5 大章节共 23 节经过求解器校验的互动课程（入门 3 + 进阶 5 + 高手 4 + 大师 2 + 变体专项 9），每课含分步动画演示与单步交互实战题。
2. **原生 Android 游戏化体验**：
   - **去底栏、主大厅直达（Hub-and-Spoke）**：首页即纯净纸墨游戏大厅，所有子页全屏沉浸推入，配合 Android 原生预测性返回手势（Predictive Back）流畅返回。
   - **单手拇指工学**：全宽 1:1 棋盘、非遮挡内联提示条、底部拇指数字键盘（默认选格填数 + 长按数字键锁定连填）、M3 `ModalBottomSheet` 替代桌面端浮层/表单。
   - **系统深度融合**：Edge-to-Edge 沉浸系统栏、三态主题（浅色 / 深色 / 跟随系统，默认跟随系统）、分层触感反馈（HapticFeedback）、系统剪贴板与系统分享（ShareSheet）、前后台生命周期自动暂停与落盘、可选对局屏幕常亮。
3. **专业级工程质量**：
   - 严格的多模块 Gradle 架构（`build-logic` + `libs.versions.toml` + `:app` + `:core:*` + `:feature:*`）、单一数据流（UDF）、编译期模块隔离、离线 SQLite/DataStore 事务一致性、完善的纯 JVM 单元测试与 Compose UI/Preview 覆盖。

### 1.2 非目标（Non-Goals，首版明确不做）
- 不做云端账号、云存档同步、排行榜或任何网络请求（保持 100% 纯粹离线单机）。
- 不做桌面小组件（Glance Widgets）、Wear OS 或 Android TV 适配。
- 不做 JSON 存档导入/导出功能。
- 不为平板/折叠屏单独定制复杂双栏交互（仅通过自适应容器与最大内容宽度约束保证横屏与大屏显示自然不失真）。
- 不接入第三方埋点、广告或崩溃上报 SDK。

### 1.3 反目标（Anti-Goals，必须避免的失败形态）
- **禁止企业工具化死板布局**：不使用底部 4-Tab `NavigationBar`，不把游戏包装成表格/后台管理软件。
- **禁止用 Kotlin 重写数独引擎**：不得另起一套随机出题或求解器导致难度漂移、种子与 Web 不一致。
- **禁止用 Material You Dynamic Color 覆盖纸墨色板**：动态取色会破坏 Paper & Ink Craft 的暖纸、藏青墨与朱砂/翡翠语义对比。
- **禁止主线程阻塞**：Rust 生成难题、提示计算和 Room/DataStore I/O 严禁运行在主线程。
- **命名硬性约束**：整个 Android 工程（Gradle 模块名、Kotlin 包名、目录名与文档）严禁出现 `domain` 一词。

---

## 2. 约束条件（Constraints）

- **SDK 与兼容性**：
  - `minSdk = 26`（Android 8.0，原生支持 `java.time.LocalDate`、自适应图标与现代触感 API，覆盖绝大多数存量设备）。
  - `compileSdk = 35` / `targetSdk = 35`（Android 15，原生 Edge-to-Edge 与 Predictive Back 支持）。
  - `applicationId` / 命名空间前缀：`dev.ninegrid.sudoku`。
- **原生 ABI 覆盖**：`arm64-v8a`（主力真机与 Apple Silicon 模拟器）、`armeabi-v7a`（兼容旧 32 位设备）、`x86_64`（Intel 模拟器与 CI）。
- **工具链**：Kotlin 2.1+、Jetpack Compose BOM + Material 3 1.3+、KSP（用于 Room 与 Hilt）、Rust 2024 edition + `cargo-ndk` + 本机 Android NDK（已安装 28–30）。
- **代码风格与提交规范**：
  - Kotlin / Rust 代码均保持清晰逻辑空行分隔，并在公开 API、核心状态转移、不变量与绘制逻辑处编写详尽 KDoc/注释。
  - 实施阶段按功能单元粒度分组提交，使用规范 Conventional Commits，禁止无意义的 `phaseN` 提交信息。

---

## 3. 技术方案对比与选型（Approaches）

在架构设计阶段共评估了 3 套可行方案：

| 维度 | 方案 1：标准多模块 + 极薄 JNI/JSON（已选定） | 方案 2：标准多模块 + UniFFI 代码生成 | 方案 3：精简双模块 + JNI/JSON |
|---|---|---|---|
| **工程结构** | `build-logic` + `:app` + `:core:{model,engine,data,ui}` + `:feature:{home,play,archive,records,academy}` | 同方案 1 | 仅 `:app` + `:engine`，功能按包组织 |
| **Rust 桥接** | `crates/sudoku-jni`（3 个 JNI 入口），复用 `sudoku-core` 的 `camelCase` JSON 协议 + `kotlinx.serialization` | `crates/sudoku-ffi` + Mozilla UniFFI 自动生成 Kotlin 绑定 | 同方案 1 |
| **优势** | 生产级模块隔离与增量构建；零 JNA 依赖与 R8 混淆负担；无缝兼容 Rust 2024 与 NDK 28–30；81 格 JSON 编解码 < 0.2ms 无感 | 编译期生成跨语言类型绑定，无需 JSON 编解码 | 初期 Gradle 脚手架最少 |
| **劣势** | 初期需搭建多模块 Convention Plugins；两端字段名依赖共享测试校验 | `[u8; 81]` 仍需手写 FFI DTO 包装；引入约 1–2MB JNA AAR 与额外 `uniffi-bindgen` 构建环节 | 缺乏编译器级模块边界，体量偏中小型个人项目 |

**最终选定：方案 1**。它在工程专业度（多模块编译边界、清晰分层、独立可测）与跨语言构建稳定性（无 JNA/codegen 脆弱链路、直接复用 Web 已验证的 `camelCase` 协议）之间取得最佳平衡。

---

## 4. 跨端共享层设计（Rust Core & Academy Asset）

为了确保 Web 端与 Android 端在出题、提示、每日挑战和学院课程上**永不漂移**，在构建 Android 之前对共享层做两处轻量收口：

### 4.1 统一 Rust 协议与每日种子（`crates/sudoku-core` + `crates/sudoku-jni`）
1. **`crates/sudoku-core/src/daily.rs`**：
   - 将 [`web/src/lib/dailySeed.ts`](../../../web/src/lib/dailySeed.ts) 中的两项确定性算法原样沉淀进 `sudoku-core`：
     - `daily_featured_variant(date_str: &str) -> (VariantKind, Difficulty)`：对 UTF-16/ASCII 字符执行 32-bit 多项式哈希 `hash = hash.wrapping_mul(31).wrapping_add(ch)`，对 `VARIANT_LIST`（顺序固定为 `[Classic, Diagonal, Killer, Jigsaw, AntiKnight]`）取模，难度固定为 `Medium`。
     - `compute_daily_seed(date_str: &str, variant: VariantKind, difficulty: Difficulty) -> u64`：对 `"ninegrid:{date}:{variant}:{difficulty}"` 计算 FNV-1a 64-bit（offset `0xcbf29ce484222325`, prime `0x100000001b3`），掩码折叠至 50-bit 正整数（若为 `0` 则返回 `1`）。
   - 用同一组黄金测试向量（Golden Test Vectors）同时在 Rust 单元测试、Kotlin 单元测试与 Web Vitest 中断言输出完全一致。
2. **`crates/sudoku-core/src/dispatch.rs`**：
   - 将当前位于 [`crates/sudoku-wasm/src/dispatch.rs`](../../../crates/sudoku-wasm/src/dispatch.rs) 的纯 Rust 请求/响应类型（`GenerateRequest`、`HintRequest`、`SolveRequest`、`SolveResponse`）、变体约束防呆校验（`validate_variant_constraints`）与分发函数（`dispatch_generate`、`dispatch_hint`、`dispatch_solve`）上移至 `sudoku-core::dispatch`（仅依赖 `sudoku-core` 已有的 `serde`）。
   - `crates/sudoku-wasm` 直接调用 `sudoku_core::dispatch`，保持既有 JS/WASM 契约不变。
3. **`crates/sudoku-jni`（新增 Workspace 成员）**：
   - `crate-type = ["cdylib", "rlib"]`，依赖 `sudoku-core`、`jni`、`serde_json`。
   - 暴露 4 个 `extern "system"` JNI 静态方法给 `dev.ninegrid.sudoku.core.engine.NativeSudokuBridge`：
     - `nativeGeneratePuzzle(requestJson: String): String` -> 返回 `{"ok": Puzzle}` 或 `{"err": String}`
     - `nativeGetHint(requestJson: String): String` -> 返回 `{"ok": Hint}` 或 `{"err": String}`
     - `nativeSolvePuzzle(requestJson: String): String` -> 返回 `{"ok": SolveResponse}` 或 `{"err": String}`
     - `nativeComputeDailyInfo(dateStr: String): String` -> 返回 `{"variant": VariantKind, "difficulty": Difficulty, "seed": Long}`
   - 所有 JNI 入口使用 `std::panic::catch_unwind` 防御任何意外 panic 跨越 FFI 边界导致进程崩溃，并统一返回结构化错误 JSON。
   - **Cargo Profile 隔离（架构裁定）**：根目录 `Cargo.toml` 既有 `[profile.release]` 保留 `panic = "abort"` 以保障 `sudoku-wasm` 产物体积不变；新增工作区 Profile `[profile.release-android]`（`inherits = "release"`, `panic = "unwind"`），确保 Android Release `.so` 中 `catch_unwind` 真实生效而非退化为 `SIGABRT`。
   - **构建集成**：提供 `android/scripts/build-rust-jni.sh`（调用 `cargo ndk -t arm64-v8a -t armeabi-v7a -t x86_64 -o android/core/engine/src/main/jniLibs build --profile release-android -p sudoku-jni`），并在 `:core:engine` 的 Gradle 构建脚本中提供可选自动触发任务（`./gradlew :core:engine:buildRustJni`）。

### 4.2 跨端共享 23 节技巧学院资产
- 现有 23 节学院课程（含 46 个经过求解器验证的盘面、步进高亮、链连线与实战题）维持 TypeScript 编写体验，新增确定性导出脚本 `web/scripts/export-academy-json.mjs`，将其序列化为规范静态文件 `shared/academy/lessons.json`。
- Web 端测试增加一致性校验（确保 `shared/academy/lessons.json` 与 `ACADEMY_LESSONS` 同步，且无遗漏/过期）；Android 端 `:feature:academy` 通过 Gradle 资源拷贝任务将 `shared/academy/lessons.json` 打包进 `assets/academy_lessons.json`，启动学院页时在 `Dispatchers.IO` 懒加载并内存缓存，同时通过纯 JVM 单元测试验证反序列化完整性（恰好 23 课、5 个章节、每课盘面均为 81 格）。

---

## 5. Android 多模块工程架构

### 5.1 目录与 Gradle 模块规划

```text
android/
├── build-logic/                     # Gradle Convention Plugins（消除重复 build.gradle.kts 配置）
│   └── convention/                  #   ninegrid.android.application / library / compose / hilt / jvm.library
├── gradle/
│   └── libs.versions.toml           # 统一版本目录（AGP, Kotlin, Compose BOM, Hilt, Room, DataStore, Serialization, Coroutines, Test）
├── scripts/
│   └── build-rust-jni.sh            # cargo-ndk 交叉编译生成 jniLibs/*.so
├── app/                             # :app（Application, MainActivity, NavHost, AppScaffold, DI 装配）
├── core/
│   ├── model/                       # :core:model（纯 Kotlin JVM 模块：Puzzle, Hint, Cage, VariantKind, Difficulty, 冲突与候选数纯算法）
│   ├── engine/                      # :core:engine（JNI 桥接, SudokuEngine 接口与实现, 协程调度, 预取缓存, 每日挑战调度）
│   ├── data/                        # :core:data（Room Database/DAO/Entities, Preferences DataStore, 事务型 Repositories）
│   └── ui/                          # :core:ui（Paper & Ink Theme, 自定义 Canvas SudokuBoard, VariantArtwork, Haptics, 共享卡片/Sheet）
└── feature/
    ├── home/                        # :feature:home（游戏主大厅、继续对局卡、每日挑战卡、5 变体画廊、难度选择 Sheet、设置 Sheet）
    ├── play/                        # :feature:play（禅意对局页、纯函数 GameReducer、两阶段提示、胜利 Sheet、暂停遮罩）
    ├── archive/                     # :feature:archive（收藏夹与 80 字备注 Sheet、100 条可筛选历史记录）
    ├── records/                     # :feature:records（掌握度圆环、28 天每日印章、5×4 变体征服矩阵）
    └── academy/                     # :feature:academy（23 节课程目录、分步动画演示器、单步交互实战器）
```

### 5.2 模块依赖规则（严格单向无环）

```mermaid
flowchart TD
    app[":app"]
    fHome[":feature:home"]
    fPlay[":feature:play"]
    fArchive[":feature:archive"]
    fRecords[":feature:records"]
    fAcademy[":feature:academy"]
    cUi[":core:ui"]
    cData[":core:data"]
    cEngine[":core:engine"]
    cModel[":core:model"]

    app --> fHome & fPlay & fArchive & fRecords & fAcademy & cUi & cData & cEngine & cModel
    fHome --> cUi & cData & cEngine & cModel
    fPlay --> cUi & cData & cEngine & cModel
    fArchive --> cUi & cData & cModel
    fRecords --> cUi & cData & cModel
    fAcademy --> cUi & cData & cModel
    cUi --> cModel
    cData --> cModel
    cEngine --> cModel
```

- **铁律**：
  1. 任何 `:feature:*` 模块之间严禁互相依赖；页面跳转意图通过 `:app` 的类型安全导航路由与回调函数注入。
  2. `:core:model` 保持纯 Kotlin JVM 模块（无任何 `android.*` 依赖），包含 81 格坐标几何、变体同伴计算（`getPeerCells`）、冲突集合计算（`findConflictCells`）、9-bit 候选数掩码计算（`computeCandidateMasks`）和中文技巧文案映射，确保与 Web 端 [`conflicts.ts`](../../../web/src/lib/conflicts.ts) / [`hintFormatter.ts`](../../../web/src/features/play/model/hintFormatter.ts) 完全一致且能在毫秒级纯 JVM 单元测试中回归。

---

## 6. 核心基础设施详细设计

### 6.1 引擎调度与并发控制（`:core:engine`）
- **对外接口 `SudokuEngine`**（便于单元测试注入 Fake 实现，脱离真机 `.so` 也能跑完所有 ViewModel 测试）：
  ```kotlin
  interface SudokuEngine {
      suspend fun generatePuzzle(variant: VariantKind, difficulty: Difficulty, seed: Long? = null): EngineResult<Puzzle>
      suspend fun getHint(puzzle: Puzzle, currentBoard: IntArray): EngineResult<Hint>
      suspend fun solvePuzzle(variant: VariantKind, board: IntArray, regions: IntArray?, cages: List<Cage>): EngineResult<SolveResult>
      suspend fun getDailyChallengeInfo(date: LocalDate): DailyChallengeInfo
      fun prefetch(variant: VariantKind, difficulty: Difficulty)
      fun cancelPendingGeneration()
  }
  ```
- **线程模型与无状态并发治理（架构裁定）**：`sudoku-core` 与 `sudoku-jni` 保持无状态纯同步，不在核心求解循环内侵入取消令牌；Kotlin 侧 `:core:engine` 将重型出题调用隔离在独立限流调度池（`Dispatchers.Default.limitedParallelism(2)`），并将轻量的 `getHint` / `solvePuzzle` 放在独立专用通道（`Dispatchers.Default.limitedParallelism(1)`），确保快速切换变体/难度时既不会饿死主 `Dispatchers.Default` 池、也不会阻塞提示响应；同时内部维护递增序列号，自动丢弃过期请求结果（对齐 Web 的 `reqSeqRef` / `hintSeqRef` 语义）。
- **后台预取缓存**：对局加载完成后延迟 120ms 触发后台低优先级协程，为当前 `(variant, difficulty)` 预生成最多 1 题缓存于内存 `Mutex` 保护的槽位中；当玩家点击「下一局 / 再来一局」（未指定固定种子）时零等待秒开。

### 6.2 离线持久化设计（`:core:data`）

#### A. Room SQLite 数据库（`NineGridDatabase`，`version = 1`）
使用 Room + Kotlin Coroutines `Flow` 提供响应式数据流，导出 Schema JSON 供未来迁移审计：

| 表名 / Entity | 主键 | 关键字段与不变量 |
|---|---|---|
| `active_sessions` | `slotKey: String` (`"daily"` 或 `"variant:<VariantKind>"`) | `puzzleJson`, `valuesJson` (81 ints), `notesJson` (81 masks), `elapsedSeconds`, `mistakes`, `hintsUsed`, `isDaily`, `savedAt`。严格隔离每日挑战槽位与 5 变体各自槽位。 |
| `match_records` | `id: String` (UUID) | `outcome` (`WON`/`ABANDONED`), `date` (`YYYY-MM-DD`), `finishedAt`, `variant`, `difficulty`, `seed`, `seconds`, `mistakes`, `hintsUsed`, `progressPct` (`null` for won, `0..100` for abandoned), `isDaily`。每次写入后在事务内按 `finishedAt DESC` 保留最新 **100 条**。 |
| `bookmarks` | `key: String` (`"<variant>:<difficulty>:<seed>"`) | `variant`, `difficulty`, `seed`, `note` (trim + max 80 chars), `createdAt`, `bestSeconds: Int?`。 |
| `stat_buckets` | `key: String` (`"<variant>:<difficulty>"`) | `variant`, `difficulty`, `completedCount`, `bestSeconds: Int?`。 |
| `daily_completions` | `date: String` (`YYYY-MM-DD`) | `completedAt`。 |
| `lesson_progress` | `lessonId: String` | `completedAt`。 |

- **关键事务不变量（`RecordsRepository` & `SessionRepository`）**：
  - `recordCompletion(...)` 在单一 `database.withTransaction` 内原子执行 5 步：更新 `stat_buckets` -> 插入 `match_records` 并截断至 100 条 -> 若 `isDaily` 则 upsert `daily_completions` -> 若该题已收藏则刷新 `bookmarks.bestSeconds` -> 清除对应的 `active_sessions` 槽位。
  - `recordAbandonedGame(...)` 仅当 `hasSessionProgress(givens, values, notes)` 为真（至少填过 1 格数字或记过 1 处笔记）时才写入 `match_records`（对齐 Web 避免污染历史记录）。
  - `toggleBookmark(...)` 新增收藏时自动扫描历史中同 `(variant, difficulty, seed)` 的已通关局回填 `bestSeconds`。
  - `observePrimarySession(today)` 实时汇总全部 5 变体存档与今日未完成的每日挑战存档，按 `savedAt` 降序选出唯一「继续上次对局」卡片目标。
- **零高频写入纪律**：对局中的 1 秒时钟 `TICK` 仅更新 ViewModel 内存状态，**绝不触发 Room 写入**；仅在实质盘面改动（填数/笔记/撤销/重做/提示）、主动暂停、页面 `ON_STOP` / `ON_PAUSE` 或退出对局时落盘，落盘时携带最新 `elapsedSeconds`。

#### B. Preferences DataStore（`UserPreferencesRepository`）
存储轻量用户偏好并暴露 `Flow<UserPreferences>`：
- `themeMode: ThemeMode`（`SYSTEM` / `LIGHT` / `DARK`，默认 `SYSTEM`）
- `hapticsEnabled: Boolean`（默认 `true`）
- `keepScreenOn: Boolean`（默认 `false`）
- `conflictHighlightEnabled: Boolean`（默认 `true`）
- `digitLockEnabled: Boolean`（默认 `true`，控制长按数字键锁定连填开关）

---

## 7. 视觉系统与自定义 `SudokuBoard`（`:core:ui`）

### 7.1 Paper & Ink Craft 主题映射
严格继承 [`web/src/styles/tokens.css`](../../../web/src/styles/tokens.css) 的纸墨双色体系，通过 `LocalPaperInkColors` CompositionLocal 暴露语义颜色，并映射到 Material 3 `ColorScheme`（显式关闭 Dynamic Color）：

| 语义令牌 | 暖纸浅色（Light） | 深墨护眼（Dark） | 用途 |
|---|---|---|---|
| `bgCanvas` | `#F5F0E6` | `#14161A` | 页面主画布背景 |
| `bgSurface` / `bgSurfaceAlt` | `#FDFAF3` / `#F0E9DB` | `#1C1F25` / `#242830` | 卡片、Sheet、次级容器 |
| `bgBoard` | `#FFFDF8` | `#191C22` | 9×9 棋盘底纸 |
| `inkPrimary` / `inkSecondary` / `inkMuted` | `#1E2329` / `#5A6069` / `#8A8F98` | `#EAE4D8` / `#A5ABB6` / `#707784` | 已知数、正文、弱辅助文案 |
| `accentPrimary` / `inkUser` | `#2254A3` | `#6EA8FE` | 玩家填入数字、选中焦距、主按钮 |
| `accentGold` | `#A67416` | `#E0B04F` | 每日挑战、同数字高亮、主对角线底纹 |
| `accentCrimson` | `#C73E3A` | `#EF6C68` | 冲突错误、提示报错、删数划线 |
| `accentJade` | `#237A57` | `#4EC28F` | 通关印章、最佳纪录、提示目标/正确落子 |
| `accentViolet` | `#6B48A8` | `#B18EF2` | 无马步日字格同伴高亮、弱链辅助 |
| `jigsawPalette[0..8]` | 9 组柔和低饱和粉彩色（14%–15% 透明度） | 同色相深色适配（16% 透明度） | 锯齿不规则宫底色 |

- **字体排版**：正文/盘面数字采用支持等宽数字特性（`fontFeatureSettings = "tnum"`）的无衬线字体，标题/印章点缀衬线体（`FontFamily.Serif`），种子编号与计时器使用等宽字体（`FontFamily.Monospace` + `tnum`）防止计时跳动。

### 7.2 自定义 Jetpack Compose `Canvas` 棋盘（`SudokuBoard`）
作为整个客户端最核心的视觉组件，使用单次渲染管线的 `Canvas` + `TextMeasurer` 缓存绘制，确保中端机也能稳定 60/120fps：

- **绘制层级（自底向上）**：
  1. 棋盘圆角纸面底板与细微纸张投影。
  2. 变体底层几何：锯齿 9 色粉彩区域填充；对角线两条主对角线淡金底色与柔和斜线。
  3. 动态单元格状态：同伴格淡蓝底 -> 无马步日字格淡紫底 -> 同数字暖金底 -> 选中格深蓝高亮 -> 冲突格朱砂底纹 -> 提示/学院步骤高亮（`primary` / `secondary` / `target` / `focus`）。
  4. 网格线：1dp 细格线 + 2.2dp 粗宫线（经典/对角线/杀手/无马步为标准 3×3；锯齿按相邻两格 `regions[a] != regions[b]` 动态描边）。
  5. 杀手笼子层：沿每个笼子外边界内缩 3.5dp 绘制虚线路径，左上角最小索引格内挖空白底绘制总和角标（若笼内已有数字超和或重复则自动转朱砂警示）。
  6. 数字与候选数层：已知数（墨黑加粗）、玩家填数（藏青蓝，冲突转朱砂）、3×3 微型候选数九宫（支持提示与学院的删数红圈/斜线与强调色标记）。
  7. 矢量推理链层：绘制 `HintLink` / `ChainLink`（强链实线 + 箭头，弱链虚线 + 箭头；起止点精确定位到单元格中心或指定候选数小格中心，重叠路径自动微弧偏移避免互相遮挡）。
- **交互与无障碍**：
  - 支持点击选格与单指在棋盘上轻滑连续切换选中格（scrub selection）。
  - 为 TalkBack 提供清晰的无障碍语义与自定义读屏描述（如「第 3 行第 4 列，玩家填入 7，存在冲突」或「第 2 行第 5 列，空格，候选数 1、4、9」）。
  - 通过 `readOnly = true` 轻量模式复用于首页变体画廊缩略预览与学院课程卡片，不再单独写第二套棋盘绘制代码。

### 7.3 分层触感反馈（`NineGridHaptics`）
基于 `HapticFeedback` 与 `VibrationEffect`（API 26+）按操作语义分级，受 `hapticsEnabled` 偏好控制：
- **轻触（Tick）**：选格、切换笔记模式、标/消单个候选数、学院切换步骤。
- **落子（Click）**：填入数字、擦除、撤销/重做、长按锁定数字。
- **警示（Reject）**：填错数字或触发规则冲突、实战题选错目标。
- **捷报（Confirm）**：通关解出整盘、完成学院实战题。

---

## 8. 导航流与各页面交互设计

### 8.1 游戏式主大厅导航（无底部导航栏）

```text
                        ┌──────────────────────┐
                        │   HomeRoute (主大厅)  │
                        └──────────┬───────────┘
         ┌──────────────┬──────────┴──────────┬──────────────┐
         ▼              ▼                     ▼              ▼
  ┌────────────┐ ┌────────────┐        ┌────────────┐ ┌────────────┐
  │ PlayRoute  │ │ArchiveRoute│        │RecordsRoute│ │AcademyRoute│
  │ (沉浸对局) │ │ (对局档案) │        │ (个人记录) │ │ (技巧学院) │
  └────────────┘ └─────┬──────┘        └─────┬──────┘ └─────┬──────┘
                       │ 重玩种子            │ 查看学院      │ 选课进入
                       └──────► PlayRoute    └─► Academy    ▼
                                                      ┌────────────┐
                                                      │LessonRoute │
                                                      │(演示+实战) │
                                                      └────────────┘
```

- 采用 **Navigation Compose 类型安全路由**（`@Serializable` route objects/data classes）。
- 所有界面均开启 `enableEdgeToEdge()`，内容正确避让状态栏与手势导航条（`WindowInsets.safeDrawing`）。
- 支持 Android 14/15 原生 **Predictive Back** 侧滑返回动画。
- 基础大屏/横屏适配：在宽度 ≥ 600dp 时，非对局页面内容居中并限制最大阅读宽度（`widthIn(max = 720.dp)`），对局页在横屏宽窗下自动将棋盘置左、工具栏与数字键盘置右，确保横竖屏都不挤压裁切。

### 8.2 首页主大厅（`:feature:home`）
- **顶栏**：左侧 `NineGrid` 衬线标识 + 「九宫纸墨」副标，右侧单枚设置图标按钮（点击弹出「偏好设置 `ModalBottomSheet`」：主题三态切换、触感反馈、冲突提示、对局屏幕常亮、长按数字连填开关）。
- **继续对局卡（条件展示）**：存在未完成存档时高亮浮现于顶部，展示变体微图、难度徽章、已用时间、填充进度百分比，点击直接无缝恢复对局。
- **今日每日挑战主卡**：暖金描边纸卡，展示今日日期（`MM.DD`）、轮换变体名称与规则简述、是否已完成朱砂/翡翠印章；未完成显示「开始今日挑战」（若有当日中途进度则显示「继续今日挑战」）；**已完成时与 Web 端保持一致（架构裁定）**：主卡显示「今日已完成」印章并禁用重复每日挑战入口（避免污染每日存档槽位或重复计入统计），如需重刷同一盘面可直接前往「对局档案 → 历史记录」按原种子以普通模式重玩。
- **自由开局 · 5 变体画廊**：可横向滑动的高质感变体卡片（`HorizontalPager` / `LazyRow` + 吸附效果），每张卡内置精简 `SudokuBoard` 静态几何预览（如杀手虚线笼、锯齿彩色宫、对角线）与一句话规则；点击任意变体弹出 **开局配置 `ModalBottomSheet`**（4 档难度卡片附带个人最佳耗时，若该变体有未完成进度则提供「继续原进度」与「开始新局」双入口；底部附可折叠的**「指定种子（可选）」**输入栏，支持校验 50-bit 正整数 `1..1125899906842623` 及一键从剪贴板解析粘贴 `#seed` 文本，完整对齐 Web 端 `ModesView` 的指定种子能力）。
- **底部功能入口区**：3 枚触感清晰的纸墨入口卡（2+1 或三等分紧凑网格）：
  - `技巧学院`（显示 `已掌握 x / 23 课` 进度条）
  - `对局档案`（显示 `收藏 x · 历史 y`）
  - `个人记录`（显示 `征服 x / 20 · 最快 MM:SS`）

### 8.3 禅意对局页（`:feature:play`）
- **纯函数状态机 `GameReducer`**（完整对齐 [`gameState.ts`](../../../web/src/features/play/model/gameState.ts)）：
  - 维护 `puzzle`、`values(81)`、`notes(81)`、`selectedCell`、`notesMode`、`lockedDigit: Int?`、`history(max 200)`、`future(max 200)`、`elapsedSeconds`、`paused`、`status(Idle/Playing/Won)`、`mistakes`、`hintsUsed`、`activeHint`、`isDaily`。
  - **填数与连填交互**：
    - 普通态（`lockedDigit == null`）：点棋盘选格，再点数字键盘填入（或笔记模式下切换候选数）；再点同一数字可擦除；填入正确或任意数字时自动清除所有变体同伴格中的该候选数。
    - 锁定连填态（当 `digitLockEnabled = true` 时，**长按数字键 1–9** 锁定该数字，按键呈现藏青实心高亮环与小锁角标）：此时直接点击棋盘任意空格即刻连续填入或标/消该候选数；点击其他数字键可切换锁定数字，再次点击当前锁定数字键或按返回键解除锁定。
  - **失误与提示规则**：
    - 填入与唯一解不符的数字使 `mistakes + 1`（笔记与擦除不计失误）。
    - **两阶段逻辑提示**：点击「提示」发起异步求解（期间展示轻柔加载态，再次点击关闭当前提示）——第一阶段在棋盘高亮 `focusCells` / `targetCell` / `eliminations` / `links`，并在棋盘正下方展开**非遮挡内联提示条**给出中文推理摘要与「填入」按钮；点击「填入」进入第二阶段落子并记录撤销栈；若盘面已有错格则返回 `MistakeFound` 并标红所有错格。
- **页面布局（竖屏一屏完整可见）**：
  1. **精简顶栏**：返回箭头、可点击的「变体 · 难度」胶囊（点击弹出**对局详情 `ModalBottomSheet`**：完整变体规则、难度评级分、种子 `#xxxx` 一键复制/系统分享、重新开始/换新题）、等宽计时器 + 暂停按钮、星标收藏按钮。
  2. **1:1 纸墨棋盘**：左右 12dp 留白全宽呈现；暂停时叠加半透明纸纹防窥遮罩（「已暂停 · 点击继续」），隐藏盘面数字。
  3. **内联提示条槽位**：无提示时收起不占视觉焦点（或展示轻量化失误/进度微信息），有提示时平滑展开，绝不盖住棋盘任意一格。
  4. **操作工具条**：`撤销`、`重做`、`擦除`、`笔记`（切换高亮态）、`全盘候选数`（一键填满/清空全部空格合法候选数）、`提示`。
  5. **拇指数字键盘（1–9）**：单行 9 键或双行大触控目标（单键高度 ≥ 52dp，满足 48dp+ 无障碍触控标准），每个数字附带剩余未填数量小角标，填满 9 个后自动淡化灰显。
- **胜利结算 `ModalBottomSheet`**：通关瞬间触发捷报触感并弹出纸墨结算卡（用时、失误数、提示数、是否刷新纪录徽章、星标收藏、复制/分享种子、「再来一局」与「返回大厅」）。
  - **种子分享格式（架构裁定）**：系统 `ShareSheet` 分享标准纯文本（格式如 `NineGrid · 杀手数独（进阶）#123456789`），离线可用且可直接在开局配置 Sheet 的「指定种子」框中自动提取 `#` 后数字并还原同题，首版不引入自定义 URL Scheme / Deep Link。
- **退出与新局归档**：返回大厅不放弃当前对局（保留进度）；主动选择「换新题」时若当前局已有进度则自动写入未完成历史并开启新局。

### 8.4 对局档案页（`:feature:archive`）
- 顶部返回栏 + M3 `PrimaryTabRow` 切换 `收藏夹 (N)` 与 `历史记录 (M)`。
- **收藏夹**：卡片列表展示变体图标、变体名、难度与最佳用时徽章、`#seed`、当前备注（点击卡片备注区弹出底部输入 `ModalBottomSheet`，自动拉起键盘并带 `0/80` 字数统计）、复制/分享种子图标、删除（带 `Snackbar` 撤销机会）、主按钮「开始挑战」。
- **历史记录**：顶部两条可横向滑动的 M3 `FilterChip` 筛选栏（按玩法：`全部 / 经典 / 对角线 / 杀手 / 锯齿 / 无马步`；按状态：`全部状态 / 已通关 / 未完成 / 每日挑战`）；列表行展示变体、难度、每日/通关/未完成百分比徽章、种子、用时/失误/提示/日期，并提供星标收藏切换、复制种子与「重玩」按钮；筛选无结果时提供一键「重置筛选」。

### 8.5 个人记录页（`:feature:records`）
- 对齐 [`RecordsView.tsx`](../../../web/src/features/records/RecordsView.tsx) 的全部数据维度，针对手机竖屏重构为清晰纵向卡片流：
  1. **成就双圆环行**：自定义 Compose `Canvas` 平滑动画圆环「模式征服 `x / 20`」（藏青）与「技巧掌握 `x / 23`」（翡翠，点击直达技巧学院）。
  2. **核心指标双卡**：「累计通关」与「最快通关」（附带最快纪录所属变体金色徽章）。
  3. **近 28 天每日挑战足迹卡**：7 列 × 4 行纸墨印章格，已完成日期呈现朱砂/藏青实心印记，今日带高亮外框，点击任意格子弹出轻量提示显示具体日期与完成状态。
  4. **5×4 变体征服矩阵卡**：5 个变体逐行展开，展示 4 个难度征服小圆点与 4 枚战绩瓷砖（已通关显示最佳用时与完成局数，未通关呈浅纸虚线格）。

### 8.6 技巧学院页（`:feature:academy`）
- **目录页（`AcademyRoute`）**：顶部显示总体进度条（`已掌握 x / 23 课`）与章节筛选胶囊，按 5 大章节（入门基础 3、进阶必备 5、高手进阶 4、大师之路 2、变体专项 9）分组列出全部 23 课；每张课程卡展示编号、中文名、英文名、所属变体徽章、一句话核心思路及「已掌握」翡翠印章。
- **课程详情页（`LessonRoute`）**：
  - 顶栏显示课程名 + 所属变体徽章；下方 M3 `SingleChoiceSegmentedButtonRow` 在 `演示讲解` 与 `互动实战` 间切换。
  - **小屏零遮挡布局**：9×9 `SudokuBoard` 固定置于视口上半区始终完整可见；下方为紧凑讲义与交互区：
    - **演示模式**：步进指示器（`步骤 k / N`）、当前步标题与解说（默认 3–4 行紧凑展示，点击可展开查看本课「核心原理 / 使用时机 / 口诀」折叠卡片）、底部固定 `上一步 / 下一步 / 重置` 步进栏。
    - **实战模式**：展示任务提示语（区分 `eliminate` 删数模式与 `place` 落子模式）：
      - `eliminate` 模式：点击含目标候选数的格子后，下方弹出该格候选数选择条供玩家精准点选要删除的候选数（避免手机上直接戳 3×3 微型小字误触！）。
      - `place` 模式：点击空格后用底部 1–9 精简键盘填入目标数字。
      - 命中 `drill.targets` 中**任意一个合法目标**即判定实战通过（与 Web 端 `PracticeDrill` 及共享 `lessons.json` 中的「点击任意一个…」文案严格一致），触发捷报触感、展示 `successExplanation` 讲解卡、自动写入 Room 标记本课已掌握，并提供「进入下一课」按钮。

---

## 9. 测试、预览与验收策略

1. **Rust 层验证**：
   - `cargo clippy --workspace --all-targets -- -D warnings`
   - `cargo test --workspace`（覆盖 `sudoku-core::daily` 与 Web 黄金向量一致性、`sudoku-core::dispatch` 约束防呆、`sudoku-jni` JSON 编解码与异常捕获）。
2. **Android 纯 JVM 单元测试（`./gradlew testDebugUnitTest`）**：
   - `:core:model`：5 种变体同伴计算、冲突判定、候选数掩码、每日种子一致性。
   - `:feature:play`：`GameReducer` 全动作覆盖（填数、笔记清理同伴、锁定连填、200 步撤销重做、两阶段提示、错格计数、通关判定）。
   - `:feature:academy`：`assets/academy_lessons.json` 解析完整性校验（23 课、5 章节、全 81 格校验）。
   - ViewModel 状态流测试（使用 Fake `SudokuEngine` 与内存 Fake Repositories，验证并发取消、防抖落盘、胜利去重与中途放弃归档）。
3. **数据与 UI 验收**：
   - `:core:data`：Room 内存数据库测试（验证 `recordCompletion` 原子事务、100 条历史截断、每日与变体槽位隔离、收藏最佳用时同步）。
   - Compose `@Preview`：为棋盘（5 变体 × 明暗主题 × 提示链叠加）与 5 大页面编写完整预览，通过 `compose-preview` 渲染核验视觉还原度。
   - 模拟器实机端到端验证：编译 `.so` 与 Debug APK，通过 `android run` 部署到 Android 模拟器，跑通每日挑战、变体开局、长按连填、两阶段提示、收藏备注、记录统计与学院实战闭环。

---

## 10. 留给实施者的合理自主空间（Left to Builder）

以下细节不改变产品形态与架构约束，交由后续实施计划与开发过程按 Android 最佳实践拍板：
- 具体 Material 3 过渡动画时长、弹性插值曲线与卡片内边距微调。
- 5 个变体在 `VariantArtwork` 中的具体 Jetpack Compose `ImageVector` 矢量路径设计。
- `libs.versions.toml` 中各依赖（Compose BOM、Room、Hilt、Navigation、Coroutines、Serialization）在搭建当下解析到的最新稳定补丁版本号。
- Compose `@Preview` 使用的静态预览假数据构造细节。
