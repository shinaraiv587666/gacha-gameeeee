import { FileCode2, FileText } from 'lucide-react';
import type { AppView } from '../types/story';

interface EditorTabBarProps {
  activeView: AppView;
  hasActiveSession: boolean;
  hasFinale: boolean;
  onNavigate: (view: AppView) => void;
}

export function EditorTabBar({
  activeView,
  hasActiveSession,
  hasFinale,
  onNavigate,
}: EditorTabBarProps) {
  const tabs: Array<{
    id: AppView;
    filename: string;
    kind: 'kt' | 'md';
    disabled?: boolean;
  }> = [
    { id: 'setup', filename: 'SessionConfig.kt', kind: 'kt' },
    {
      id: 'stage',
      filename: 'StorySession.kt',
      kind: 'kt',
      disabled: !hasActiveSession,
    },
    {
      id: 'finale',
      filename: 'AuditReport.md',
      kind: 'md',
      disabled: !hasActiveSession && !hasFinale,
    },
  ];

  return (
    <div
      role="tablist"
      aria-label="编辑器文件标签"
      className="h-[34px] bg-[#2B2D30] border-b border-[#393B40] flex items-center overflow-x-auto shrink-0 select-none"
    >
      {tabs.map((tab) => {
        const isActive = activeView === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            disabled={tab.disabled}
            data-testid={`editor-tab-${tab.id}`}
            onClick={() => onNavigate(tab.id)}
            className={`relative h-full px-3.5 inline-flex items-center gap-2 text-xs font-mono border-r border-[#393B40] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              tab.disabled
                ? 'text-[#5A5D63] cursor-not-allowed bg-[#2B2D30]'
                : isActive
                ? 'bg-[#1E1F22] text-[#DFE1E5]'
                : 'bg-[#2B2D30] text-[#9DA0A8] hover:bg-[#313337] hover:text-[#DFE1E5]'
            }`}
          >
            {isActive && (
              <span
                aria-hidden="true"
                className="absolute top-0 left-0 right-0 h-[2px] bg-[#3574F0]"
              />
            )}
            {tab.kind === 'kt' ? (
              <FileCode2
                className={`w-3.5 h-3.5 shrink-0 ${
                  tab.disabled
                    ? 'text-[#5A5D63]'
                    : isActive
                    ? 'text-[#56A8F5]'
                    : 'text-[#56A8F5]/70'
                }`}
              />
            ) : (
              <FileText
                className={`w-3.5 h-3.5 shrink-0 ${
                  tab.disabled
                    ? 'text-[#5A5D63]'
                    : isActive
                    ? 'text-[#6AAB73]'
                    : 'text-[#6AAB73]/70'
                }`}
              />
            )}
            <span>{tab.filename}</span>
          </button>
        );
      })}
    </div>
  );
}
