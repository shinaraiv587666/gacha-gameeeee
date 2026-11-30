import type { AppView } from '../types/story';

interface TopBarProps {
  activeView: AppView;
  hasActiveSession: boolean;
  hasFinale: boolean;
  onNavigate: (view: AppView) => void;
  onPrimaryAction: () => void;
  primaryLabel?: string;
}

export function TopBar({
  activeView,
  hasActiveSession,
  hasFinale,
  onNavigate,
  onPrimaryAction,
  primaryLabel,
}: TopBarProps) {
  const navItems: Array<{ id: AppView; label: string; disabled?: boolean }> = [
    { id: 'setup', label: '开房 / 进房' },
    { id: 'stage', label: '接龙舞台', disabled: !hasActiveSession },
    { id: 'finale', label: '结案颁奖', disabled: !hasActiveSession && !hasFinale },
  ];

  return (
    <header className="border-b border-white/[0.08] bg-[#0F1115]/95 backdrop-blur-md sticky top-0 z-30 shrink-0">
      <div className="max-w-[1040px] mx-auto px-4 sm:px-6 h-13 sm:h-14 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('setup')}
          className="font-editorial text-lg sm:text-xl font-bold tracking-tight text-[#F3F4F6] whitespace-nowrap shrink-0 cursor-pointer hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-400"
        >
          骰笔奇谭
        </button>

        {/* Zone 2: Clean Navigation Links */}
        <nav
          aria-label="主导航"
          className="flex items-center gap-5 sm:gap-8 overflow-x-auto no-scrollbar"
        >
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={item.disabled}
                onClick={() => onNavigate(item.id)}
                className={`relative py-2 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-400 ${
                  item.disabled
                    ? 'text-[#4B5262] cursor-not-allowed'
                    : isActive
                    ? 'text-[#F3F4F6]'
                    : 'text-[#8E96A6] hover:text-[#E6E8EE]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 bottom-0 h-[2px] bg-gradient-to-r from-rose-500 to-amber-400"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Contextual Primary Action (hidden on blank setup) */}
        <div className="shrink-0 min-w-[76px] flex justify-end">
          {primaryLabel ? (
            <button
              type="button"
              onClick={onPrimaryAction}
              className="px-3 sm:px-4 py-1.5 text-xs sm:text-sm font-medium text-[#0F1115] bg-[#E6E8EE] hover:bg-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
            >
              {primaryLabel}
            </button>
          ) : null}
        </div>
      </div>
    </header>
  );
}
