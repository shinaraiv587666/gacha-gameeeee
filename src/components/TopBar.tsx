import { useState } from 'react';
import {
  Check,
  EyeOff,
  GitBranch,
  Hammer,
  PanelLeft,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AppView } from '../types/story';

interface TopBarProps {
  activeView: AppView;
  roomCode: string;
  hasActiveSession: boolean;
  sidebarCollapsed: boolean;
  soundEnabled: boolean;
  isResolving: boolean;
  canRunAutoComplete: boolean;
  onToggleSidebar: () => void;
  onNavigate: (view: AppView) => void;
  onRunAutoComplete: () => void;
  onExportQaReport: () => void;
  onToggleSound: () => void;
  onToggleBossKey: () => void;
}

export function TopBar({
  activeView,
  roomCode,
  hasActiveSession,
  sidebarCollapsed,
  soundEnabled,
  isResolving,
  canRunAutoComplete,
  onToggleSidebar,
  onNavigate,
  onRunAutoComplete,
  onExportQaReport,
  onToggleSound,
  onToggleBossKey,
}: TopBarProps) {
  const [copiedBranch, setCopiedBranch] = useState<boolean>(false);

  const branchLabel = hasActiveSession ? `room/${roomCode}` : `main`;

  const handleCopyBranch = () => {
    const inviteUrl = `${window.location.origin}/?room=${roomCode}`;
    navigator.clipboard
      ?.writeText(
        hasActiveSession
          ? `room/${roomCode} | ${inviteUrl}`
          : `${roomCode} | ${inviteUrl}`
      )
      .catch(() => {});
    setCopiedBranch(true);
    window.setTimeout(() => setCopiedBranch(false), 1800);
  };

  return (
    <header
      data-testid="ide-top-toolbar"
      className="h-[40px] bg-[#2B2D30] border-b border-[#393B40] px-2.5 flex items-center justify-between gap-2 shrink-0 select-none z-30"
    >
      {/* Left: Sidebar Toggle + Android Project Brand + Git Branch Badge */}
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          data-testid="toggle-sidebar-btn"
          onClick={onToggleSidebar}
          aria-label={sidebarCollapsed ? '展开 Project 文件树' : '折叠 Project 文件树'}
          title={sidebarCollapsed ? '展开 Project 侧栏' : '折叠 Project 侧栏'}
          className={`p-1.5 rounded transition-colors cursor-pointer ${
            sidebarCollapsed
              ? 'text-[#868A91] hover:text-[#DFE1E5] hover:bg-[#393B40]'
              : 'text-[#DFE1E5] bg-[#393B40]/70 hover:bg-[#393B40]'
          }`}
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        {/* Android Studio Geometric Logo + app-core */}
        <button
          type="button"
          onClick={() => onNavigate('setup')}
          className="inline-flex items-center gap-2 px-1.5 py-1 rounded hover:bg-[#393B40]/60 transition-colors cursor-pointer shrink-0"
          title="New Session (SessionConfig.kt)"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 32 32"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="32" height="32" rx="6" fill="#1E1F22" stroke="#393B40" strokeWidth="2" />
            <path
              d="M8.5 23.5L14.5 8.5h3l6 15h-3.1l-1.3-3.5h-6.2l-1.3 3.5H8.5zm5.4-6.2h4.2L16 11.7l-2.1 5.6z"
              fill="#6AAB73"
            />
            <circle cx="24" cy="23" r="2.3" fill="#868A91" />
          </svg>
          <span className="font-mono text-xs font-semibold text-[#DFE1E5] whitespace-nowrap">
            app-core
          </span>
        </button>

        <span className="text-[#4E5157] font-mono text-xs shrink-0">/</span>

        {/* Git Branch Badge (Room Code Copy) */}
        <button
          type="button"
          data-testid="copy-branch-badge"
          onClick={handleCopyBranch}
          title="点击复制会话分支号与邀请链接"
          className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-[#1E1F22] hover:bg-[#26282E] border border-[#393B40] text-[11px] font-mono text-[#BCBEC4] transition-colors cursor-pointer min-w-0 max-w-[200px]"
        >
          {copiedBranch ? (
            <>
              <Check className="w-3.5 h-3.5 text-[#6AAB73] shrink-0" />
              <span className="text-[#6AAB73] truncate">Copied {roomCode}</span>
            </>
          ) : (
            <>
              <GitBranch className="w-3.5 h-3.5 text-[#6AAB73] shrink-0" />
              <span className="truncate">{branchLabel}</span>
            </>
          )}
        </button>
      </div>

      {/* Right: IDE Action Icons (Run / Auto-Complete, Hammer / QA Report, Mute, Boss Key) */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Run Configuration Pill */}
        <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#1E1F22] border border-[#393B40] text-[11px] font-mono text-[#9DA0A8]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#6AAB73]" />
          <span>StorySession</span>
        </div>

        {/* Green Play: Run / AI Auto-Complete */}
        <button
          type="button"
          data-testid="toolbar-run-btn"
          disabled={!canRunAutoComplete || isResolving}
          onClick={onRunAutoComplete}
          aria-label="Auto-Complete (AI 补位续写)"
          title={
            canRunAutoComplete
              ? 'Run Auto-Complete (呼叫 AI 补位 / AI 队友行动)'
              : '进入 StorySession.kt 后可用'
          }
          className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-[#393B40] text-[#6AAB73] disabled:text-[#4E5157] disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span className="hidden sm:inline font-mono text-[11px] text-[#BCBEC4]">
            Auto-Complete
          </span>
        </button>

        {/* Hammer: Export QA Report */}
        <button
          type="button"
          data-testid="toolbar-export-qa-btn"
          disabled={!hasActiveSession}
          onClick={onExportQaReport}
          aria-label="Export QA Report (生成验收复盘报告)"
          title={
            activeView === 'finale'
              ? '当前位于 AuditReport.md'
              : 'Export QA Report (结束会话并生成复盘报告)'
          }
          className={`inline-flex items-center gap-1 px-2 py-1 rounded transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
            activeView === 'finale'
              ? 'bg-[#2E436E] text-[#DFE1E5]'
              : 'hover:bg-[#393B40] text-[#BCBEC4]'
          }`}
        >
          <Hammer className="w-3.5 h-3.5 text-[#E0AF68]" />
          <span className="hidden md:inline font-mono text-[11px]">
            Export QA Report
          </span>
        </button>

        <span className="h-4 w-px bg-[#393B40] mx-0.5" aria-hidden="true" />

        {/* Mute Toggle (Default OFF) */}
        <button
          type="button"
          data-testid="toolbar-mute-btn"
          onClick={onToggleSound}
          aria-label={soundEnabled ? '关闭音效' : '开启音效'}
          aria-pressed={soundEnabled}
          title={soundEnabled ? '音效已开启（点击静音）' : '已静音（默认防社死）'}
          className={`p-1.5 rounded transition-colors cursor-pointer ${
            soundEnabled
              ? 'text-[#6AAB73] hover:bg-[#393B40]'
              : 'text-[#868A91] hover:text-[#DFE1E5] hover:bg-[#393B40]'
          }`}
        >
          {soundEnabled ? (
            <Volume2 className="w-3.5 h-3.5" />
          ) : (
            <VolumeX className="w-3.5 h-3.5" />
          )}
        </button>

        {/* Boss Key Toggle */}
        <button
          type="button"
          data-testid="toolbar-boss-key-btn"
          onClick={onToggleBossKey}
          aria-label="老板键伪装模式 (Alt+B 或双击 Esc)"
          title="老板键：瞬间切换至 Kotlin 源码与 Gradle 构建日志 (Alt+B 或非输入状态双击 Esc)"
          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#1E1F22] hover:bg-[#2E436E] border border-[#393B40] hover:border-[#45639E] text-[11px] font-mono text-[#BCBEC4] hover:text-[#DFE1E5] transition-colors cursor-pointer whitespace-nowrap"
        >
          <EyeOff className="w-3.5 h-3.5 text-[#E0AF68]" />
          <span className="hidden sm:inline">Build View</span>
        </button>
      </div>
    </header>
  );
}
