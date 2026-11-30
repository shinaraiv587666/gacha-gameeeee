import { useState } from 'react';
import {
  Bot,
  ChevronDown,
  ChevronRight,
  Eye,
  FileCode2,
  FolderOpen,
  Lock,
  Plus,
  SkipForward,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type { Participant, StorySession } from '../types/story';
import { requestAiRandomTeammate } from '../utils/api';
import {
  formatParticipantFilename,
  pickLocalRandomTeammate,
} from '../utils/ideFormat';

interface IdeSidebarProps {
  collapsed: boolean;
  session: StorySession | null;
  onlineCount: number;
  isResolving: boolean;
  onReleaseLock: () => void;
  onSkipTurn: () => void;
  onKickParticipant: (participantId: string) => void;
  onSwitchViewer: (viewerId: string) => void;
  onAddAiTeammate: (participant: Participant) => void;
}

const AI_ACCENTS = ['#6AAB73', '#56A8F5', '#E0AF68', '#C77DBB', '#2AACB8'];

export function IdeSidebar({
  collapsed,
  session,
  onlineCount,
  isResolving,
  onReleaseLock,
  onSkipTurn,
  onKickParticipant,
  onSwitchViewer,
  onAddAiTeammate,
}: IdeSidebarProps) {
  const [treeExpanded, setTreeExpanded] = useState<boolean>(true);
  const [showAddBot, setShowAddBot] = useState<boolean>(false);
  const [botName, setBotName] = useState<string>('');
  const [botPersona, setBotPersona] = useState<string>('');
  const [botError, setBotError] = useState<string>('');
  const [isGeneratingRandom, setIsGeneratingRandom] = useState<boolean>(false);
  const [lastRandomName, setLastRandomName] = useState<string>('');

  if (collapsed) return null;

  const activeViewer = session
    ? session.participants.find((p) => p.id === session.activeViewerId) ?? null
    : null;
  const isViewerHost = activeViewer?.isHost === true;

  const handleRandomBot = async () => {
    if (isGeneratingRandom) return;
    setIsGeneratingRandom(true);
    setBotError('');
    const existingNames = session
      ? session.participants.map((p) => p.name)
      : [];
    const avoidNames = lastRandomName
      ? [...existingNames, lastRandomName]
      : existingNames;

    try {
      const generated = await requestAiRandomTeammate({
        prologue: session?.prologue ?? '',
        existingNames: avoidNames,
      });
      setBotName(generated.name);
      setBotPersona(generated.personality);
      setLastRandomName(generated.name);
    } catch {
      const fallback = pickLocalRandomTeammate(existingNames, lastRandomName);
      setBotName(fallback.name);
      setBotPersona(fallback.personality);
      setLastRandomName(fallback.name);
    } finally {
      setIsGeneratingRandom(false);
    }
  };

  const handleConfirmAddBot = () => {
    if (!session) return;
    const cleanName = botName.trim();
    const cleanPersona = botPersona.trim();
    if (!cleanName) {
      setBotError('请输入 Mock Bot 名字，或点击随机生成。');
      return;
    }
    if (session.participants.some((p) => p.name === cleanName)) {
      setBotError('队列中已有同名成员，请更换名字。');
      return;
    }
    const aiCount = session.participants.filter((p) => p.kind === 'ai').length;
    const personaSummary = cleanPersona || '性格鲜明、反应机敏的协作队友';
    const nextAi: Participant = {
      id: `ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName.slice(0, 16),
      kind: 'ai',
      personaTitle: cleanPersona ? cleanPersona.slice(0, 18) : 'Mock Bot',
      personaPrompt: `你叫${cleanName}，你的性格与说话风格设定为：${personaSummary}。`,
      styleTag: 'Mock Bot',
      accentHex: AI_ACCENTS[aiCount % AI_ACCENTS.length],
    };
    onAddAiTeammate(nextAi);
    setBotName('');
    setBotPersona('');
    setBotError('');
    setShowAddBot(false);
  };

  return (
    <aside
      data-testid="ide-project-sidebar"
      aria-label="Project 文件树与协作成员"
      className="w-[248px] bg-[#2B2D30] border-r border-[#393B40] flex flex-col shrink-0 overflow-hidden select-none"
    >
      {/* Tool Window Title */}
      <div className="h-[34px] px-3 border-b border-[#393B40] flex items-center justify-between text-xs font-mono shrink-0">
        <span className="font-semibold text-[#DFE1E5]">Project</span>
        <span className="text-[11px] text-[#868A91]">
          {session ? `${onlineCount} online` : 'app-core'}
        </span>
      </div>

      {/* Tree Content */}
      <div className="flex-1 min-h-0 overflow-y-auto ide-scroll p-2 space-y-3 text-xs font-mono">
        {/* Root Module Node */}
        <div>
          <button
            type="button"
            onClick={() => setTreeExpanded((v) => !v)}
            className="w-full flex items-center gap-1.5 px-1.5 py-1 rounded hover:bg-[#393B40]/60 text-[#DFE1E5] cursor-pointer text-left"
          >
            {treeExpanded ? (
              <ChevronDown className="w-3.5 h-3.5 text-[#868A91] shrink-0" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-[#868A91] shrink-0" />
            )}
            <FolderOpen className="w-3.5 h-3.5 text-[#56A8F5] shrink-0" />
            <span className="truncate font-semibold">app-core</span>
            <span className="text-[10px] text-[#7A7E85] ml-auto">kotlin</span>
          </button>

          {treeExpanded && (
            <div className="pl-3 mt-1 space-y-1">
              <div className="flex items-center gap-1.5 px-1.5 py-0.5 text-[#9DA0A8]">
                <ChevronDown className="w-3 h-3 text-[#7A7E85] shrink-0" />
                <FolderOpen className="w-3.5 h-3.5 text-[#868A91] shrink-0" />
                <span className="truncate">src/main/session</span>
              </div>

              {!session ? (
                <div className="pl-5 py-2 space-y-1.5 text-[11px] text-[#7A7E85]">
                  <div className="flex items-center gap-1.5 text-[#BCBEC4]">
                    <FileCode2 className="w-3.5 h-3.5 text-[#56A8F5]" />
                    <span>SessionConfig.kt</span>
                  </div>
                  <p className="leading-relaxed font-sans text-[#7A7E85]">
                    创建或加入会话后，协作成员队列将以 .kt 模块树呈现。
                  </p>
                </div>
              ) : (
                <ul
                  data-testid="sidebar-participant-tree"
                  className="pl-3 space-y-0.5"
                >
                  {session.participants.map((p, idx) => {
                    const isCurrent = idx === session.currentTurnIndex;
                    const isLockedHere =
                      session.isTurnLocked && session.lockedById === p.id;
                    const fileName = formatParticipantFilename(p, idx);

                    return (
                      <li
                        key={p.id}
                        className={`group rounded px-2 py-1.5 transition-colors ${
                          isLockedHere
                            ? 'bg-[#2E436E] text-[#DFE1E5]'
                            : isCurrent
                            ? 'bg-[#2E436E]/45 text-[#DFE1E5]'
                            : 'text-[#BCBEC4] hover:bg-[#393B40]/55'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {p.kind === 'ai' ? (
                              <Bot className="w-3.5 h-3.5 text-[#6AAB73] shrink-0" />
                            ) : (
                              <FileCode2 className="w-3.5 h-3.5 text-[#56A8F5] shrink-0" />
                            )}
                            <span
                              className="truncate text-[12px]"
                              title={`${p.name} (${p.personaTitle})`}
                            >
                              {fileName}
                            </span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {isLockedHere && (
                              <Lock
                                className="w-3 h-3 text-[#E0AF68]"
                                aria-label="锁定执笔中"
                              />
                            )}
                            {isCurrent && !isLockedHere && (
                              <span className="w-1.5 h-1.5 rounded-full bg-[#6AAB73]" />
                            )}
                            {isViewerHost && !p.isHost && (
                              <button
                                type="button"
                                aria-label={`移除 ${p.name}`}
                                disabled={isResolving}
                                onClick={() => onKickParticipant(p.id)}
                                className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 text-[#868A91] hover:text-[#F75464] cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="mt-0.5 pl-5 flex items-center justify-between gap-1 text-[10px] font-sans text-[#868A91]">
                          <span className="truncate">
                            {p.name}
                            {p.isHost ? ' · Host' : ''}
                            {p.kind === 'ai' ? ` · ${p.personaTitle}` : ''}
                          </span>
                          {isLockedHere && (
                            <span className="font-mono text-[#E0AF68] shrink-0">
                              LOCKED
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Host Actions & + New Mock Bot (Active Session) */}
        {session && (
          <div className="pt-2 border-t border-[#393B40] space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] uppercase tracking-wider text-[#7A7E85]">
                Session Controls
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                data-testid="sidebar-new-mock-bot-btn"
                onClick={() => {
                  setShowAddBot((v) => !v);
                  setBotError('');
                }}
                className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded bg-[#1E1F22] hover:bg-[#35373B] border border-[#393B40] text-[11px] text-[#6AAB73] cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3 h-3" />
                <span>New Mock Bot</span>
              </button>

              {isViewerHost && session.isTurnLocked && (
                <button
                  type="button"
                  data-testid="sidebar-unlock-btn"
                  disabled={isResolving}
                  onClick={onReleaseLock}
                  title="收回当前锁"
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded bg-[#1E1F22] hover:bg-[#35373B] border border-[#393B40] text-[11px] text-[#E0AF68] cursor-pointer disabled:opacity-40"
                >
                  <Unlock className="w-3 h-3" />
                  <span>Unlock</span>
                </button>
              )}

              {isViewerHost && (
                <button
                  type="button"
                  data-testid="sidebar-skip-btn"
                  disabled={isResolving}
                  onClick={onSkipTurn}
                  title="Skip Task (跳过当前成员)"
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded bg-[#1E1F22] hover:bg-[#35373B] border border-[#393B40] text-[11px] text-[#BCBEC4] cursor-pointer disabled:opacity-40"
                >
                  <SkipForward className="w-3 h-3" />
                  <span>Skip</span>
                </button>
              )}
            </div>

            {/* Inline + New Mock Bot Form with AI Random Generator */}
            {showAddBot && (
              <div
                data-testid="sidebar-add-bot-panel"
                className="rounded bg-[#1E1F22] border border-[#393B40] p-2.5 space-y-2 font-sans animate-ide-fade"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-mono font-semibold text-[#DFE1E5]">
                    + New Mock Bot
                  </span>
                  <button
                    type="button"
                    aria-label="关闭添加 Mock Bot"
                    onClick={() => setShowAddBot(false)}
                    className="text-[#7A7E85] hover:text-[#DFE1E5] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  data-testid="sidebar-ai-random-bot-btn"
                  disabled={isGeneratingRandom}
                  onClick={() => void handleRandomBot()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded bg-[#2E436E] hover:bg-[#365184] border border-[#45639E] text-[11px] font-medium text-[#DFE1E5] transition-colors cursor-pointer disabled:opacity-60"
                >
                  <span>
                    {isGeneratingRandom ? '正在生成人设…' : '🎲 AI 随机生成'}
                  </span>
                </button>

                <input
                  type="text"
                  data-testid="sidebar-bot-name-input"
                  value={botName}
                  onChange={(e) => {
                    setBotName(e.target.value);
                    if (botError) setBotError('');
                  }}
                  placeholder="AI 队友昵称"
                  maxLength={16}
                  className="w-full px-2 py-1.5 text-xs bg-[#2B2D30] border border-[#393B40] rounded text-[#DFE1E5] placeholder-[#7A7E85] focus:outline-none focus:border-[#3574F0]"
                />
                <textarea
                  rows={2}
                  data-testid="sidebar-bot-persona-input"
                  value={botPersona}
                  onChange={(e) => setBotPersona(e.target.value)}
                  placeholder="性格与说话风格描述…"
                  maxLength={80}
                  className="w-full px-2 py-1.5 text-xs bg-[#2B2D30] border border-[#393B40] rounded text-[#DFE1E5] placeholder-[#7A7E85] focus:outline-none focus:border-[#3574F0] resize-none"
                />

                {botError && (
                  <p role="alert" className="text-[11px] text-[#F75464]">
                    {botError}
                  </p>
                )}

                <button
                  type="button"
                  data-testid="sidebar-confirm-bot-btn"
                  onClick={handleConfirmAddBot}
                  className="w-full px-2.5 py-1.5 rounded bg-[#6AAB73] hover:bg-[#5E9B67] text-[#1E1F22] font-semibold text-xs cursor-pointer"
                >
                  注入队列
                </button>
              </div>
            )}

            {/* Local Run Profile / Perspective Switcher */}
            <div className="pt-2 border-t border-[#393B40] space-y-1.5">
              <div className="flex items-center gap-1.5 px-1 text-[10px] uppercase tracking-wider text-[#7A7E85]">
                <Eye className="w-3 h-3" />
                <span>Run As (本地视角)</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {session.participants
                  .filter((p) => p.kind === 'human')
                  .map((p) => {
                    const selected = session.activeViewerId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onSwitchViewer(p.id)}
                        className={`px-2 py-0.5 rounded text-[11px] font-sans border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#2E436E] border-[#45639E] text-[#DFE1E5]'
                            : 'bg-[#1E1F22] border-[#393B40] text-[#868A91] hover:text-[#DFE1E5]'
                        }`}
                      >
                        {p.name}
                      </button>
                    );
                  })}
                <button
                  type="button"
                  onClick={() => onSwitchViewer('spectator')}
                  className={`px-2 py-0.5 rounded text-[11px] font-sans border transition-colors cursor-pointer ${
                    session.activeViewerId === 'spectator'
                      ? 'bg-[#2E436E] border-[#45639E] text-[#DFE1E5]'
                      : 'bg-[#1E1F22] border-[#393B40] text-[#868A91] hover:text-[#DFE1E5]'
                  }`}
                >
                  Observer
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
