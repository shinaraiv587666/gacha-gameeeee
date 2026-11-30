import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileCode2,
  Folder,
  FolderOpen,
  GitBranch,
  Hammer,
  Play,
  Terminal,
  X,
} from 'lucide-react';

interface BossKeyOverlayProps {
  visible: boolean;
  onExit: () => void;
}

interface CodeLine {
  num: number;
  parts: Array<{ text: string; color?: string }>;
}

const KW = 'text-[#CF8E6D]'; // Darcula Kotlin keyword orange
const TY = 'text-[#BCBEC4]'; // Class/type light gray
const FN = 'text-[#56A8F5]'; // Function blue
const ST = 'text-[#6AAB73]'; // String green
const CM = 'text-[#7A7E85]'; // Comment muted gray
const AN = 'text-[#B3AE60]'; // Annotation yellow
const PR = 'text-[#C77DBB]'; // Property purple
const NU = 'text-[#2AACB8]'; // Number cyan
const PL = 'text-[#BCBEC4]';

const KOTLIN_SOURCE_LINES: CodeLine[] = [
  { num: 1, parts: [{ text: 'package ', color: KW }, { text: 'com.enterprise.appcore.data.sync', color: PL }] },
  { num: 2, parts: [] },
  { num: 3, parts: [{ text: 'import ', color: KW }, { text: 'kotlinx.coroutines.CoroutineDispatcher', color: PL }] },
  { num: 4, parts: [{ text: 'import ', color: KW }, { text: 'kotlinx.coroutines.flow.MutableStateFlow', color: PL }] },
  { num: 5, parts: [{ text: 'import ', color: KW }, { text: 'kotlinx.coroutines.flow.StateFlow', color: PL }] },
  { num: 6, parts: [{ text: 'import ', color: KW }, { text: 'kotlinx.coroutines.flow.asStateFlow', color: PL }] },
  { num: 7, parts: [{ text: 'import ', color: KW }, { text: 'kotlinx.coroutines.sync.Mutex', color: PL }] },
  { num: 8, parts: [{ text: 'import ', color: KW }, { text: 'kotlinx.coroutines.sync.withLock', color: PL }] },
  { num: 9, parts: [{ text: 'import ', color: KW }, { text: 'kotlinx.coroutines.withContext', color: PL }] },
  { num: 10, parts: [{ text: 'import ', color: KW }, { text: 'javax.inject.Inject', color: PL }] },
  { num: 11, parts: [{ text: 'import ', color: KW }, { text: 'javax.inject.Singleton', color: PL }] },
  { num: 12, parts: [] },
  { num: 13, parts: [{ text: '/**', color: CM }] },
  { num: 14, parts: [{ text: ' * Coordinates optimistic local state mutations with remote PostgreSQL / Realtime snapshots.', color: CM }] },
  { num: 15, parts: [{ text: ' * Guarantees strict monotonic version ordering and non-blocking retry backoff.', color: CM }] },
  { num: 16, parts: [{ text: ' */', color: CM }] },
  { num: 17, parts: [{ text: '@Singleton', color: AN }] },
  { num: 18, parts: [{ text: 'class ', color: KW }, { text: 'NetworkSyncRepository ', color: TY }, { text: '@Inject constructor', color: AN }, { text: '(', color: PL }] },
  { num: 19, parts: [{ text: '    private val ', color: KW }, { text: 'remoteDataSource', color: PR }, { text: ': RemoteSyncApi,', color: PL }] },
  { num: 20, parts: [{ text: '    private val ', color: KW }, { text: 'localCacheDao', color: PR }, { text: ': SessionSnapshotDao,', color: PL }] },
  { num: 21, parts: [{ text: '    @IoDispatcher private val ', color: KW }, { text: 'ioDispatcher', color: PR }, { text: ': CoroutineDispatcher', color: PL }] },
  { num: 22, parts: [{ text: ') {', color: PL }] },
  { num: 23, parts: [{ text: '    private val ', color: KW }, { text: 'commitMutex', color: PR }, { text: ' = Mutex()', color: PL }] },
  { num: 24, parts: [{ text: '    private val ', color: KW }, { text: '_syncHealth', color: PR }, { text: ' = MutableStateFlow(SyncHealth.IDLE)', color: PL }] },
  { num: 25, parts: [{ text: '    val ', color: KW }, { text: 'syncHealth', color: PR }, { text: ': StateFlow<SyncHealth> = _syncHealth.asStateFlow()', color: PL }] },
  { num: 26, parts: [] },
  { num: 27, parts: [{ text: '    suspend fun ', color: KW }, { text: 'reconcileSnapshot', color: FN }, { text: '(', color: PL }] },
  { num: 28, parts: [{ text: '        sessionId: String,', color: PL }] },
  { num: 29, parts: [{ text: '        expectedVersion: Long,', color: PL }] },
  { num: 30, parts: [{ text: '        payloadChecksum: String', color: PL }] },
  { num: 31, parts: [{ text: '    ): Result<SyncCheckpoint> = withContext(', color: PL }, { text: 'ioDispatcher', color: PR }, { text: ') {', color: PL }] },
  { num: 32, parts: [{ text: '        ', color: PL }, { text: 'commitMutex', color: PR }, { text: '.withLock {', color: PL }] },
  { num: 33, parts: [{ text: '            _syncHealth.value = SyncHealth.SYNCING', color: PL }] },
  { num: 34, parts: [{ text: '            val ', color: KW }, { text: 'cached', color: PL }, { text: ' = localCacheDao.findBySession(sessionId)', color: PL }] },
  { num: 35, parts: [{ text: '            if ', color: KW }, { text: '(cached != ', color: PL }, { text: 'null ', color: KW }, { text: '&& cached.version >= expectedVersion && cached.checksum == payloadChecksum) {', color: PL }] },
  { num: 36, parts: [{ text: '                _syncHealth.value = SyncHealth.UP_TO_DATE', color: PL }] },
  { num: 37, parts: [{ text: '                return@withLock ', color: KW }, { text: 'Result.success(cached.toCheckpoint())', color: PL }] },
  { num: 38, parts: [{ text: '            }', color: PL }] },
  { num: 39, parts: [] },
  { num: 40, parts: [{ text: '            return@withLock ', color: KW }, { text: 'runCatching {', color: PL }] },
  { num: 41, parts: [{ text: '                val ', color: KW }, { text: 'response', color: PL }, { text: ' = remoteDataSource.fetchDelta(', color: PL }] },
  { num: 42, parts: [{ text: '                    sessionId = sessionId,', color: PL }] },
  { num: 43, parts: [{ text: '                    sinceVersion = cached?.version ?: ', color: PL }, { text: '0L', color: NU }] },
  { num: 44, parts: [{ text: '                )', color: PL }] },
  { num: 45, parts: [{ text: '                localCacheDao.upsertAtomic(response.toEntity())', color: PL }] },
  { num: 46, parts: [{ text: '                _syncHealth.value = SyncHealth.UP_TO_DATE', color: PL }] },
  { num: 47, parts: [{ text: '                response.toCheckpoint()', color: PL }] },
  { num: 48, parts: [{ text: '            }.onFailure {', color: PL }] },
  { num: 49, parts: [{ text: '                _syncHealth.value = SyncHealth.DEGRADED', color: PL }] },
  { num: 50, parts: [{ text: '            }', color: PL }] },
  { num: 51, parts: [{ text: '        }', color: PL }] },
  { num: 52, parts: [{ text: '    }', color: PL }] },
  { num: 53, parts: [] },
  { num: 54, parts: [{ text: '    companion object ', color: KW }, { text: '{', color: PL }] },
  { num: 55, parts: [{ text: '        private const val ', color: KW }, { text: 'MAX_RETRY_ATTEMPTS', color: PR }, { text: ' = ', color: PL }, { text: '3', color: NU }] },
  { num: 56, parts: [{ text: '        private const val ', color: KW }, { text: 'DEFAULT_TIMEOUT_MS', color: PR }, { text: ' = ', color: PL }, { text: '12_000L', color: NU }] },
  { num: 57, parts: [{ text: '        private const val ', color: KW }, { text: 'TAG', color: PR }, { text: ' = ', color: PL }, { text: '"NetworkSyncRepository"', color: ST }] },
  { num: 58, parts: [{ text: '    }', color: PL }] },
  { num: 59, parts: [{ text: '}', color: PL }] },
];

const GRADLE_LOG_STEPS = [
  'Executing tasks: [:app-core:assembleDebug, :app-core:testDebugUnitTest]',
  '> Task :app-core:preBuild UP-TO-DATE',
  '> Task :app-core:preDebugBuild UP-TO-DATE',
  '> Task :app-core:checkDebugAarMetadata UP-TO-DATE',
  '> Task :app-core:generateDebugResValues UP-TO-DATE',
  '> Task :app-core:mapDebugSourceSetPaths UP-TO-DATE',
  '> Task :app-core:compileDebugKotlin',
  'w: file:///workspace/app-core/src/main/kotlin/com/enterprise/appcore/data/sync/NetworkSyncRepository.kt:55:27 Unused private constant MAX_RETRY_ATTEMPTS',
  '> Task :app-core:javaPreCompileDebug UP-TO-DATE',
  '> Task :app-core:compileDebugJavaWithJavac UP-TO-DATE',
  '> Task :app-core:dexBuilderDebug',
  '> Task :app-core:mergeDebugGlobalSynthetics UP-TO-DATE',
  '> Task :app-core:testDebugUnitTest',
  '  NetworkSyncRepositoryTest > reconcileSnapshot_skipsRemoteWhenChecksumMatches PASSED',
  '  NetworkSyncRepositoryTest > acquireOptimisticLock_rejectsStaleVersion PASSED',
  '  42 tests completed, 0 failed, 0 skipped',
  '> Task :app-core:assembleDebug',
  'BUILD SUCCESSFUL in 2s',
  '34 actionable tasks: 5 executed, 29 up-to-date',
];

export function BossKeyOverlay({ visible, onExit }: BossKeyOverlayProps) {
  const [visibleLogCount, setVisibleLogCount] = useState<number>(GRADLE_LOG_STEPS.length);
  const buildLogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!visible) return;
    setVisibleLogCount(8);
    const timer = window.setInterval(() => {
      setVisibleLogCount((prev) => {
        if (prev >= GRADLE_LOG_STEPS.length) {
          window.clearInterval(timer);
          return prev;
        }
        return prev + 3;
      });
    }, 120);
    return () => window.clearInterval(timer);
  }, [visible]);

  useEffect(() => {
    if (!visible || !buildLogRef.current) return;
    buildLogRef.current.scrollTop = buildLogRef.current.scrollHeight;
  }, [visible, visibleLogCount]);

  if (!visible) return null;

  const shownLogs = GRADLE_LOG_STEPS.slice(0, visibleLogCount);
  const buildFinished = visibleLogCount >= GRADLE_LOG_STEPS.length;

  return (
    <div
      data-testid="boss-key-overlay"
      role="dialog"
      aria-label="app-core — NetworkSyncRepository.kt"
      className="fixed inset-0 z-50 flex flex-col bg-[#1E1F22] text-[#BCBEC4] select-none"
    >
      {/* Realistic Android Studio Top Toolbar */}
      <div className="h-[40px] bg-[#2B2D30] border-b border-[#393B40] px-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded bg-[#393B40] flex items-center justify-center text-[11px] font-mono font-bold text-[#6AAB73]">
              A
            </span>
            <span className="text-xs font-semibold text-[#DFE1E5] font-mono">
              app-core
            </span>
          </div>
          <span className="text-[#4E5157]">/</span>
          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#1E1F22] border border-[#393B40] text-[11px] font-mono text-[#BCBEC4]">
            <GitBranch className="w-3 h-3 text-[#6AAB73]" />
            <span>release/v2.14-sync</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#1E1F22] border border-[#393B40] text-[11px] font-mono text-[#868A91]">
            <span>Pixel_8_Pro_API_35</span>
          </div>
          <span className="p-1.5 text-[#6AAB73]" aria-hidden="true">
            <Play className="w-3.5 h-3.5 fill-current" />
          </span>
          <span className="p-1.5 text-[#868A91]" aria-hidden="true">
            <Hammer className="w-3.5 h-3.5" />
          </span>
          <button
            type="button"
            data-testid="exit-boss-key-btn"
            onClick={onExit}
            title="恢复原工作区 (Alt+B 或双击 Esc)"
            className="ml-1 inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-mono text-[#868A91] hover:text-[#DFE1E5] hover:bg-[#393B40] transition-colors cursor-pointer"
          >
            <X className="w-3 h-3" />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {/* Main Split: Left Project Tree + Right Editor & Gradle Build */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Fake Project Tree */}
        <aside className="hidden md:flex w-[240px] bg-[#2B2D30] border-r border-[#393B40] flex-col shrink-0 text-xs font-mono">
          <div className="h-[32px] px-3 flex items-center justify-between border-b border-[#393B40] text-[#BCBEC4] font-semibold">
            <span>Project</span>
            <span className="text-[10px] text-[#868A91]">Android</span>
          </div>
          <div className="p-2 space-y-1 text-[12px] text-[#BCBEC4] overflow-y-auto ide-scroll">
            <div className="flex items-center gap-1.5 px-1.5 py-0.5">
              <ChevronDown className="w-3.5 h-3.5 text-[#868A91]" />
              <FolderOpen className="w-3.5 h-3.5 text-[#868A91]" />
              <span>app-core</span>
            </div>
            <div className="pl-4 space-y-1">
              <div className="flex items-center gap-1.5 px-1.5 py-0.5 text-[#868A91]">
                <ChevronRight className="w-3.5 h-3.5" />
                <Folder className="w-3.5 h-3.5" />
                <span>manifests</span>
              </div>
              <div className="flex items-center gap-1.5 px-1.5 py-0.5">
                <ChevronDown className="w-3.5 h-3.5 text-[#868A91]" />
                <FolderOpen className="w-3.5 h-3.5 text-[#56A8F5]" />
                <span>kotlin+java</span>
              </div>
              <div className="pl-4 space-y-1">
                <div className="flex items-center gap-1.5 px-1.5 py-0.5 text-[#868A91]">
                  <ChevronDown className="w-3.5 h-3.5" />
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span className="truncate">com.enterprise.appcore.data</span>
                </div>
                <div className="pl-4 space-y-0.5">
                  <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-[#2E436E] text-[#DFE1E5]">
                    <FileCode2 className="w-3.5 h-3.5 text-[#56A8F5] shrink-0" />
                    <span className="truncate">NetworkSyncRepository.kt</span>
                  </div>
                  <div className="flex items-center gap-1.5 px-2 py-1 text-[#9DA0A8]">
                    <FileCode2 className="w-3.5 h-3.5 text-[#56A8F5] shrink-0" />
                    <span className="truncate">SessionSnapshotDao.kt</span>
                  </div>
                  <div className="flex items-center gap-1.5 px-2 py-1 text-[#9DA0A8]">
                    <FileCode2 className="w-3.5 h-3.5 text-[#56A8F5] shrink-0" />
                    <span className="truncate">RemoteSyncApi.kt</span>
                  </div>
                  <div className="flex items-center gap-1.5 px-2 py-1 text-[#9DA0A8]">
                    <FileCode2 className="w-3.5 h-3.5 text-[#6AAB73] shrink-0" />
                    <span className="truncate">SyncHealth.kt</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 px-1.5 py-0.5 text-[#868A91]">
                <ChevronRight className="w-3.5 h-3.5" />
                <Folder className="w-3.5 h-3.5" />
                <span>res</span>
              </div>
              <div className="flex items-center gap-1.5 px-1.5 py-0.5 text-[#868A91]">
                <ChevronRight className="w-3.5 h-3.5" />
                <Folder className="w-3.5 h-3.5" />
                <span>Gradle Scripts</span>
              </div>
            </div>
          </div>
        </aside>

        {/* Right Editor + Bottom Build Output */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          {/* Fake Editor Tabs */}
          <div className="h-[34px] bg-[#2B2D30] border-b border-[#393B40] flex items-center text-xs font-mono shrink-0">
            <div className="h-full px-3 flex items-center gap-2 bg-[#1E1F22] border-t-2 border-t-[#3574F0] border-r border-r-[#393B40] text-[#DFE1E5]">
              <FileCode2 className="w-3.5 h-3.5 text-[#56A8F5]" />
              <span>NetworkSyncRepository.kt</span>
            </div>
            <div className="h-full px-3 flex items-center gap-2 border-r border-r-[#393B40] text-[#868A91]">
              <FileCode2 className="w-3.5 h-3.5 text-[#56A8F5]/70" />
              <span>SessionSnapshotDao.kt</span>
            </div>
            <div className="h-full px-3 flex items-center gap-2 border-r border-r-[#393B40] text-[#868A91]">
              <FileCode2 className="w-3.5 h-3.5 text-[#6AAB73]/70" />
              <span>build.gradle.kts</span>
            </div>
          </div>

          {/* Kotlin Source Code Editor */}
          <div className="flex-1 min-h-0 overflow-y-auto ide-scroll bg-[#1E1F22] py-3 font-mono text-[13px] leading-[1.65]">
            {KOTLIN_SOURCE_LINES.map((line) => (
              <div
                key={line.num}
                className={`flex px-2 hover:bg-[#26282E]/70 ${
                  line.num === 35 ? 'bg-[#26282E]' : ''
                }`}
              >
                <span className="w-11 shrink-0 text-right pr-4 text-[#4E5157] tabular-nums">
                  {line.num}
                </span>
                <span className="whitespace-pre">
                  {line.parts.length === 0 ? ' ' : null}
                  {line.parts.map((part, idx) => (
                    <span key={idx} className={part.color ?? PL}>
                      {part.text}
                    </span>
                  ))}
                </span>
              </div>
            ))}
          </div>

          {/* Bottom Gradle Build Tool Window */}
          <div className="h-[190px] bg-[#1E1F22] border-t border-[#393B40] flex flex-col shrink-0">
            <div className="h-[30px] bg-[#2B2D30] border-b border-[#393B40] px-3 flex items-center justify-between text-[11px] font-mono">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 text-[#DFE1E5] font-semibold">
                  <Terminal className="w-3.5 h-3.5 text-[#6AAB73]" />
                  Build Output
                </span>
                <span className="text-[#868A91]">Gradle Sync</span>
                <span className="text-[#868A91]">Logcat</span>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[#6AAB73]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {buildFinished ? 'BUILD SUCCESSFUL in 2s' : 'Building :app-core...'}
              </span>
            </div>
            <div
              ref={buildLogRef}
              className="flex-1 min-h-0 overflow-y-auto ide-scroll px-3 py-2 font-mono text-[12px] leading-[1.6] space-y-0.5"
            >
              {shownLogs.map((log, idx) => {
                const isSuccess = log.includes('BUILD SUCCESSFUL') || log.includes('PASSED');
                const isWarn = log.startsWith('w:');
                return (
                  <div
                    key={idx}
                    className={
                      isSuccess
                        ? 'text-[#6AAB73] font-semibold'
                        : isWarn
                        ? 'text-[#E0AF68]'
                        : 'text-[#9DA0A8]'
                    }
                  >
                    {log}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom 22px Status Bar */}
      <div className="h-[22px] bg-[#2B2D30] border-t border-[#393B40] px-3 flex items-center justify-between text-[11px] font-mono text-[#868A91] shrink-0">
        <div className="flex items-center gap-3">
          <span>Gradle build finished in 2s 148ms</span>
        </div>
        <div className="flex items-center gap-3">
          <span>35:18</span>
          <span>UTF-8</span>
          <span>LF</span>
          <span>Kotlin</span>
          <span className="text-[#6AAB73]">Daemon: Ready</span>
        </div>
      </div>
    </div>
  );
}
