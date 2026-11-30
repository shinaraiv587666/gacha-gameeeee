import { GitBranch } from 'lucide-react';
import { isSupabaseConfigured } from '../lib/supabase';
import type { SessionTokenUsage } from '../types/story';
import { formatTokenHeapLabel } from '../utils/ideFormat';

interface IdeStatusBarProps {
  branchName: string;
  onlineCount: number;
  hasActiveSession: boolean;
  tokenUsage?: SessionTokenUsage;
  onTriggerBossKey: () => void;
}

export function IdeStatusBar({
  branchName,
  onlineCount,
  hasActiveSession,
  tokenUsage,
  onTriggerBossKey,
}: IdeStatusBarProps) {
  const supabaseReady = isSupabaseConfigured();
  const syncLabel = supabaseReady
    ? 'Supabase: Connected'
    : hasActiveSession
    ? `Supabase: Connected (${onlineCount} online)`
    : 'Supabase: Connected';

  const heapLabel =
    tokenUsage && tokenUsage.sessionTotal > 0
      ? formatTokenHeapLabel(tokenUsage.lastTotal, tokenUsage.sessionTotal)
      : null;

  const heapTitle =
    tokenUsage && tokenUsage.sessionTotal > 0
      ? `最近请求: ${tokenUsage.lastTotal} tok (in ${tokenUsage.lastPrompt ?? 0} / out ${tokenUsage.lastCompletion ?? 0}) · 本局累计: ${tokenUsage.sessionTotal} tok`
      : undefined;

  return (
    <footer
      data-testid="ide-status-bar"
      className="h-[22px] bg-[#2B2D30] border-t border-[#393B40] px-3 flex items-center justify-between gap-3 text-[11px] font-mono text-[#868A91] shrink-0 select-none"
    >
      <div className="flex items-center gap-3 min-w-0 truncate">
        <span className="inline-flex items-center gap-1 text-[#BCBEC4]">
          <GitBranch className="w-3 h-3 text-[#6AAB73]" />
          <span className="truncate">{branchName}</span>
        </span>
        <span className="hidden sm:inline text-[#4E5157]">|</span>
        <button
          type="button"
          onClick={onTriggerBossKey}
          className="hidden sm:inline text-[#7A7E85] hover:text-[#BCBEC4] transition-colors cursor-pointer"
          title="双击 Esc 或按 Alt+B 瞬间切换假代码"
        >
          BossKey: Esc×2 / Alt+B
        </button>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <span className="hidden md:inline">UTF-8</span>
        <span className="hidden md:inline text-[#4E5157]">|</span>
        <span className="hidden md:inline">LF</span>
        <span className="hidden md:inline text-[#4E5157]">|</span>
        <span className="hidden sm:inline">Kotlin</span>
        <span className="hidden sm:inline text-[#4E5157]">|</span>
        <span className="text-[#6AAB73]">{syncLabel}</span>
        {heapLabel && (
          <>
            <span className="text-[#4E5157]">|</span>
            <span
              data-testid="ide-heap-usage"
              title={heapTitle}
              className="text-[#6F737A] tabular-nums"
            >
              {heapLabel}
            </span>
          </>
        )}
      </div>
    </footer>
  );
}
