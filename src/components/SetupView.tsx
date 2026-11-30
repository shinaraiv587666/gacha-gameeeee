import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bot,
  Check,
  Copy,
  GitBranch,
  Play,
  Plus,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { DEFAULT_UNTITLED_STORY } from '../data/presets';
import { countCharacters } from '../game/engine';
import type { Participant } from '../types/story';
import { requestAiRandomTeammate } from '../utils/api';
import {
  formatParticipantFilename,
  normalizeRoomCodeInput,
  pickLocalRandomTeammate,
} from '../utils/ideFormat';

interface SetupViewProps {
  roomCode: string;
  initialJoinCode?: string;
  isJoiningRoom?: boolean;
  joinRoomError?: string;
  onStartStory: (config: {
    title: string;
    prologue: string;
    participants: Participant[];
  }) => void;
  onJoinRoom: (roomCode: string, nickname: string) => Promise<void>;
}

const HUMAN_ACCENTS = ['#56A8F5', '#6AAB73', '#E0AF68', '#C77DBB', '#2AACB8'];
const AI_ACCENTS = ['#6AAB73', '#2AACB8', '#E0AF68', '#C77DBB', '#56A8F5'];

export function SetupView({
  roomCode,
  initialJoinCode = '',
  isJoiningRoom = false,
  joinRoomError = '',
  onStartStory,
  onJoinRoom,
}: SetupViewProps) {
  // 100% blank freeform fields — zero presets, zero pre-filled copy
  const [hostName, setHostName] = useState<string>('');
  const [title, setTitle] = useState<string>('');
  const [prologue, setPrologue] = useState<string>('');

  // Default pure-human relay: zero pre-added AI teammates
  const [teammates, setTeammates] = useState<Participant[]>([]);

  // Inline add teammate panels
  const [addPanelMode, setAddPanelMode] = useState<'none' | 'ai' | 'human'>('none');
  const [newAiName, setNewAiName] = useState<string>('');
  const [newAiPersona, setNewAiPersona] = useState<string>('');
  const [newHumanName, setNewHumanName] = useState<string>('');
  const [teammateError, setTeammateError] = useState<string>('');
  const [isGeneratingRandomBot, setIsGeneratingRandomBot] = useState<boolean>(false);
  const [lastRandomBotName, setLastRandomBotName] = useState<string>('');

  // Join existing branch/session bar
  const [joinCode, setJoinCode] = useState<string>(initialJoinCode);
  const [joinNickname, setJoinNickname] = useState<string>('');
  const [localJoinError, setLocalJoinError] = useState<string>('');

  // Form validation & invite copy state
  const [formError, setFormError] = useState<string>('');
  const [copiedInvite, setCopiedInvite] = useState<boolean>(false);

  const prologueChars = countCharacters(prologue);
  const aiCount = teammates.filter((p) => p.kind === 'ai').length;
  const extraHumanCount = teammates.filter((p) => p.kind === 'human').length;

  const handleRandomGenerateAi = async () => {
    if (isGeneratingRandomBot) return;
    setIsGeneratingRandomBot(true);
    setTeammateError('');

    const existingNames = [
      hostName.trim(),
      ...teammates.map((p) => p.name),
    ].filter(Boolean);
    const avoidNames = lastRandomBotName
      ? [...existingNames, lastRandomBotName]
      : existingNames;

    try {
      const generated = await requestAiRandomTeammate({
        prologue: prologue.trim(),
        existingNames: avoidNames,
      });
      setNewAiName(generated.name);
      setNewAiPersona(generated.personality);
      setLastRandomBotName(generated.name);
    } catch {
      const fallback = pickLocalRandomTeammate(existingNames, lastRandomBotName);
      setNewAiName(fallback.name);
      setNewAiPersona(fallback.personality);
      setLastRandomBotName(fallback.name);
    } finally {
      setIsGeneratingRandomBot(false);
    }
  };

  const handleAddAiTeammate = () => {
    const cleanName = newAiName.trim();
    const cleanPersona = newAiPersona.trim();
    if (!cleanName) {
      setTeammateError('请填写 AI 队友昵称，或点击「AI 随机生成」。');
      return;
    }
    const existingNames = new Set([
      hostName.trim(),
      ...teammates.map((p) => p.name),
    ]);
    if (existingNames.has(cleanName)) {
      setTeammateError('队列中已有同名成员，请更换一个昵称。');
      return;
    }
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
    setTeammates((prev) => [...prev, nextAi]);
    setNewAiName('');
    setNewAiPersona('');
    setTeammateError('');
    setAddPanelMode('none');
  };

  const handleAddHuman = () => {
    const cleanName = newHumanName.trim();
    if (!cleanName) {
      setTeammateError('请输入成员昵称。');
      return;
    }
    const existingNames = new Set([
      hostName.trim(),
      ...teammates.map((p) => p.name),
    ]);
    if (existingNames.has(cleanName)) {
      setTeammateError('队列中已有同名成员，请更换一个昵称。');
      return;
    }
    const nextHuman: Participant = {
      id: `human-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName.slice(0, 16),
      kind: 'human',
      personaTitle: 'Local Member',
      styleTag: 'Dev',
      accentHex: HUMAN_ACCENTS[(extraHumanCount + 1) % HUMAN_ACCENTS.length],
    };
    setTeammates((prev) => [...prev, nextHuman]);
    setNewHumanName('');
    setTeammateError('');
    setAddPanelMode('none');
  };

  const handleRemoveTeammate = (id: string) => {
    setTeammates((prev) => prev.filter((p) => p.id !== id));
  };

  const handleMoveTeammate = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= teammates.length) return;
    setTeammates((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const handleCopyInvite = () => {
    const inviteUrl = `${window.location.origin}/?room=${roomCode}`;
    navigator.clipboard
      ?.writeText(`app-core 分支：room/${roomCode} | 联调链接：${inviteUrl}`)
      .catch(() => {});
    setCopiedInvite(true);
    window.setTimeout(() => setCopiedInvite(false), 2000);
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = normalizeRoomCodeInput(joinCode);
    const cleanName = joinNickname.trim();
    if (!cleanCode) {
      setLocalJoinError('请输入分支 / 会话号（如 room/ABC123 或 ABC123）。');
      return;
    }
    if (!cleanName) {
      setLocalJoinError('请输入你的昵称。');
      return;
    }
    setLocalJoinError('');
    await onJoinRoom(cleanCode, cleanName);
  };

  const handleStartSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanHost = hostName.trim();
    const cleanPrologue = prologue.trim();
    if (!cleanHost) {
      setFormError('请先填写你的成员昵称。');
      return;
    }
    if (!cleanPrologue) {
      setFormError('请先写下你的第一段开头内容。');
      return;
    }
    setFormError('');

    const hostParticipant: Participant = {
      id: 'human-host',
      name: cleanHost.slice(0, 16),
      kind: 'human',
      isHost: true,
      personaTitle: 'Session Owner',
      styleTag: 'QA',
      accentHex: HUMAN_ACCENTS[0],
    };

    onStartStory({
      title: title.trim() || DEFAULT_UNTITLED_STORY,
      prologue: cleanPrologue,
      participants: [hostParticipant, ...teammates],
    });
  };

  const displayedJoinError = localJoinError || joinRoomError;

  return (
    <main className="flex-1 min-h-0 overflow-y-auto ide-scroll bg-[#1E1F22] px-4 sm:px-8 py-5">
      <div className="max-w-[860px] mx-auto space-y-4">
        {/* Compact Entry 1: Checkout / Join Existing Session Branch */}
        <section
          aria-label="Checkout Existing Session"
          className="rounded-md bg-[#2B2D30] border border-[#393B40] px-4 py-3"
        >
          <form
            onSubmit={handleJoinSubmit}
            className="flex flex-col md:flex-row md:items-center justify-between gap-2.5"
          >
            <div className="flex items-center gap-2 text-xs font-mono text-[#DFE1E5] shrink-0">
              <GitBranch className="w-3.5 h-3.5 text-[#6AAB73] shrink-0" aria-hidden="true" />
              <span>Checkout Remote Session</span>
              <span className="text-[#7A7E85] font-sans hidden sm:inline">
                （已有房间号？直接加入）
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1 md:justify-end">
              <label htmlFor="join-room-code" className="sr-only">
                输入会话分支号
              </label>
              <input
                id="join-room-code"
                type="text"
                data-testid="join-room-code-input"
                value={joinCode}
                onChange={(e) => {
                  setJoinCode(e.target.value);
                  if (localJoinError) setLocalJoinError('');
                }}
                placeholder="分支号 / 房间号"
                maxLength={20}
                className="sm:w-40 px-2.5 py-1.5 text-xs font-mono bg-[#1E1F22] border border-[#393B40] rounded text-[#DFE1E5] placeholder-[#7A7E85] focus:outline-none focus:border-[#3574F0]"
              />
              <label htmlFor="join-room-nickname" className="sr-only">
                输入你的昵称
              </label>
              <input
                id="join-room-nickname"
                type="text"
                data-testid="join-nickname-input"
                value={joinNickname}
                onChange={(e) => {
                  setJoinNickname(e.target.value);
                  if (localJoinError) setLocalJoinError('');
                }}
                placeholder="你的昵称"
                maxLength={16}
                className="sm:w-36 px-2.5 py-1.5 text-xs bg-[#1E1F22] border border-[#393B40] rounded text-[#DFE1E5] placeholder-[#7A7E85] focus:outline-none focus:border-[#3574F0]"
              />
              <button
                type="submit"
                data-testid="join-room-submit"
                disabled={isJoiningRoom}
                className="px-3.5 py-1.5 text-xs font-mono font-semibold text-[#DFE1E5] bg-[#2E436E] hover:bg-[#365184] border border-[#45639E] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                {isJoiningRoom ? 'Syncing…' : 'Checkout & Join'}
              </button>
            </div>
          </form>

          {displayedJoinError && (
            <p role="alert" className="mt-2 text-xs font-mono text-[#F75464]">
              E/JoinSession: {displayedJoinError}
            </p>
          )}
        </section>

        {/* Main Editor Card: New Session Configuration */}
        <section
          aria-label="New Session 配置"
          className="rounded-md bg-[#2B2D30] border border-[#393B40] overflow-hidden"
        >
          {/* Code-like header strip */}
          <div className="px-4 py-3 bg-[#26282E] border-b border-[#393B40] flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <h1 className="font-mono text-sm font-semibold text-[#DFE1E5] flex items-center gap-2">
                <span className="text-[#CF8E6D]">class</span>
                <span>NewSessionConfig</span>
                <span className="text-[#7A7E85] font-sans font-normal text-xs">
                  // 自由开篇 · 无预设题材 · 无字数与时间限制
                </span>
              </h1>
            </div>

            <div className="flex items-center gap-2 text-[11px] font-mono text-[#868A91] shrink-0">
              <span className="px-2 py-0.5 rounded bg-[#1E1F22] border border-[#393B40] text-[#BCBEC4]">
                branch: room/{roomCode}
              </span>
              <button
                type="button"
                onClick={handleCopyInvite}
                className="inline-flex items-center gap-1 text-[#56A8F5] hover:text-[#7BBBF7] transition-colors cursor-pointer whitespace-nowrap"
              >
                {copiedInvite ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#6AAB73]" />
                    <span className="text-[#6AAB73]">已复制</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>复制分支链接</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <form onSubmit={handleStartSubmit} className="p-4 sm:p-5 space-y-4">
            {/* Row 1: Owner Name (Required) & Optional Title */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label
                  htmlFor="host-nickname-input"
                  className="block text-xs font-mono text-[#BCBEC4]"
                >
                  <span className="text-[#CF8E6D]">val</span> ownerName{' '}
                  <span className="text-[#F75464]">*</span>
                  <span className="text-[#7A7E85] font-sans ml-1.5">你的昵称</span>
                </label>
                <input
                  id="host-nickname-input"
                  type="text"
                  data-testid="host-nickname-input"
                  value={hostName}
                  onChange={(e) => {
                    setHostName(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="输入你的昵称（必填）"
                  maxLength={16}
                  className="w-full px-3 py-2 text-sm bg-[#1E1F22] border border-[#393B40] rounded text-[#DFE1E5] placeholder-[#7A7E85] focus:outline-none focus:border-[#3574F0]"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="story-title-input"
                  className="block text-xs font-mono text-[#BCBEC4]"
                >
                  <span className="text-[#CF8E6D]">val</span> sessionTitle
                  <span className="text-[#7A7E85] font-sans ml-1.5">
                    标题（选填）
                  </span>
                </label>
                <input
                  id="story-title-input"
                  type="text"
                  data-testid="story-title-input"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="留空默认「未命名故事」，结项复盘时自动生成标题"
                  maxLength={40}
                  className="w-full px-3 py-2 text-sm bg-[#1E1F22] border border-[#393B40] rounded text-[#DFE1E5] placeholder-[#7A7E85] focus:outline-none focus:border-[#3574F0]"
                />
              </div>
            </div>

            {/* Row 2: Freeform Opening Textarea with Editor Gutter Feel */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="story-prologue-input"
                  className="block text-xs font-mono text-[#BCBEC4]"
                >
                  <span className="text-[#CF8E6D]">val</span> initialContext{' '}
                  <span className="text-[#F75464]">*</span>
                  <span className="text-[#7A7E85] font-sans ml-1.5">
                    故事开头（任何题材与脑洞皆可）
                  </span>
                </label>
                <span className="font-mono text-[11px] text-[#7A7E85] tabular-nums">
                  {prologueChars} chars · unlimited
                </span>
              </div>
              <textarea
                id="story-prologue-input"
                data-testid="story-prologue-input"
                rows={5}
                value={prologue}
                onChange={(e) => {
                  setPrologue(e.target.value);
                  if (formError) setFormError('');
                }}
                placeholder="写下你的第一段开头，任何世界观和风格都可以，系统会自动适配语境与动态 Assert 词卡…"
                className="w-full px-3.5 py-2.5 text-[14px] leading-[1.8] bg-[#1E1F22] border border-[#393B40] rounded text-[#DFE1E5] placeholder-[#7A7E85] focus:outline-none focus:border-[#3574F0] resize-y"
              />
            </div>

            {/* Row 3: Teammate Queue + New Mock Bot with AI Random Generator */}
            <div className="pt-3.5 border-t border-[#393B40] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-[#9DA0A8]">
                  <span className="font-mono font-semibold text-[#DFE1E5]">
                    collaborators[]
                  </span>
                  <span className="text-[#7A7E85]">
                    {teammates.length === 0
                      ? '默认纯真人协作（建房后分享分支号邀请好友，或按需添加 Mock Bot）'
                      : `已配置 ${teammates.length} 位协作者（真人 ${extraHumanCount} · Mock Bot ${aiCount}）`}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="toggle-add-ai-btn"
                    onClick={() => {
                      setAddPanelMode((m) => (m === 'ai' ? 'none' : 'ai'));
                      setTeammateError('');
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono rounded border transition-colors whitespace-nowrap cursor-pointer ${
                      addPanelMode === 'ai'
                        ? 'bg-[#2E436E] text-[#DFE1E5] border-[#45639E]'
                        : 'bg-[#1E1F22] hover:bg-[#35373B] text-[#6AAB73] border-[#393B40]'
                    }`}
                  >
                    <Bot className="w-3.5 h-3.5" />
                    <span>+ New Mock Bot</span>
                  </button>
                  <button
                    type="button"
                    data-testid="toggle-add-human-btn"
                    onClick={() => {
                      setAddPanelMode((m) => (m === 'human' ? 'none' : 'human'));
                      setTeammateError('');
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono rounded border transition-colors whitespace-nowrap cursor-pointer ${
                      addPanelMode === 'human'
                        ? 'bg-[#2E436E] text-[#DFE1E5] border-[#45639E]'
                        : 'bg-[#1E1F22] hover:bg-[#35373B] text-[#BCBEC4] border-[#393B40]'
                    }`}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>+ Local Member</span>
                  </button>
                </div>
              </div>

              {/* Inline Add Mock Bot Panel with AI Random Generator */}
              {addPanelMode === 'ai' && (
                <div
                  data-testid="setup-add-ai-panel"
                  className="bg-[#1E1F22] border border-[#393B40] rounded p-3.5 space-y-2.5 animate-ide-fade"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-[#BCBEC4]">
                      // 添加 AI 协作成员（支持自定义或一键随机脑洞人设）
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        data-testid="setup-ai-random-bot-btn"
                        disabled={isGeneratingRandomBot}
                        onClick={() => void handleRandomGenerateAi()}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#2E436E] hover:bg-[#365184] border border-[#45639E] text-xs font-medium text-[#DFE1E5] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        <span>
                          {isGeneratingRandomBot ? 'AI 生成中…' : '🎲 AI 随机生成'}
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label="关闭添加 Mock Bot 面板"
                        onClick={() => setAddPanelMode('none')}
                        className="text-[#7A7E85] hover:text-[#DFE1E5] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      data-testid="custom-ai-name-input"
                      value={newAiName}
                      onChange={(e) => {
                        setNewAiName(e.target.value);
                        if (teammateError) setTeammateError('');
                      }}
                      placeholder="AI 队友昵称（如：王大爷、老陈）"
                      maxLength={16}
                      className="sm:w-44 px-3 py-2 text-xs sm:text-sm bg-[#2B2D30] border border-[#393B40] rounded text-[#DFE1E5] placeholder-[#7A7E85] focus:outline-none focus:border-[#3574F0]"
                    />
                    <input
                      type="text"
                      data-testid="custom-ai-persona-input"
                      value={newAiPersona}
                      onChange={(e) => setNewAiPersona(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddAiTeammate();
                        }
                      }}
                      placeholder="性格与说话风格（如：嘴硬心软的熬夜架构师、满脑子阴谋论的物业大爷…）"
                      maxLength={80}
                      className="flex-1 px-3 py-2 text-xs sm:text-sm bg-[#2B2D30] border border-[#393B40] rounded text-[#DFE1E5] placeholder-[#7A7E85] focus:outline-none focus:border-[#3574F0]"
                    />
                    <button
                      type="button"
                      data-testid="confirm-add-ai-btn"
                      onClick={handleAddAiTeammate}
                      className="inline-flex items-center justify-center gap-1 px-3.5 py-2 text-xs font-mono font-semibold text-[#1E1F22] bg-[#6AAB73] hover:bg-[#5E9B67] rounded whitespace-nowrap cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Bot</span>
                    </button>
                  </div>
                  {teammateError && (
                    <p role="alert" className="text-xs font-mono text-[#F75464]">
                      {teammateError}
                    </p>
                  )}
                </div>
              )}

              {/* Inline Add Local Human Member */}
              {addPanelMode === 'human' && (
                <div className="bg-[#1E1F22] border border-[#393B40] rounded p-3.5 space-y-2.5 animate-ide-fade">
                  <div className="flex items-center justify-between text-xs text-[#9DA0A8]">
                    <span className="font-mono">
                      // 预填同屏成员（远程同事开房后通过分支号加入即可）
                    </span>
                    <button
                      type="button"
                      aria-label="关闭添加本地成员面板"
                      onClick={() => setAddPanelMode('none')}
                      className="text-[#7A7E85] hover:text-[#DFE1E5] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      data-testid="local-human-name-input"
                      value={newHumanName}
                      onChange={(e) => {
                        setNewHumanName(e.target.value);
                        if (teammateError) setTeammateError('');
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddHuman();
                        }
                      }}
                      placeholder="输入成员昵称"
                      maxLength={16}
                      className="flex-1 px-3 py-2 text-xs sm:text-sm bg-[#2B2D30] border border-[#393B40] rounded text-[#DFE1E5] placeholder-[#7A7E85] focus:outline-none focus:border-[#3574F0]"
                    />
                    <button
                      type="button"
                      data-testid="confirm-add-human-btn"
                      onClick={handleAddHuman}
                      className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-mono font-semibold text-[#DFE1E5] bg-[#2E436E] hover:bg-[#365184] border border-[#45639E] rounded whitespace-nowrap cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  </div>
                  {teammateError && (
                    <p role="alert" className="text-xs font-mono text-[#F75464]">
                      {teammateError}
                    </p>
                  )}
                </div>
              )}

              {/* Configured Collaborators Queue */}
              {teammates.length > 0 && (
                <ol
                  data-testid="setup-roster"
                  className="divide-y divide-[#393B40] rounded border border-[#393B40] bg-[#1E1F22]"
                >
                  {teammates.map((p, idx) => (
                    <li
                      key={p.id}
                      className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono text-[11px] text-[#7A7E85] tabular-nums w-5 shrink-0">
                          {String(idx + 2).padStart(2, '0')}
                        </span>
                        <span className="font-mono text-[#56A8F5] shrink-0">
                          {formatParticipantFilename(p, idx + 1)}
                        </span>
                        <span className="font-medium text-[#DFE1E5] truncate">
                          {p.name}
                        </span>
                        <span className="text-[#868A91] truncate">
                          {p.kind === 'ai' ? `// ${p.personaTitle}` : '// Local Dev'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          aria-label={`上移 ${p.name}`}
                          disabled={idx === 0}
                          onClick={() => handleMoveTeammate(idx, -1)}
                          className="p-1 text-[#7A7E85] hover:text-[#DFE1E5] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`下移 ${p.name}`}
                          disabled={idx === teammates.length - 1}
                          onClick={() => handleMoveTeammate(idx, 1)}
                          className="p-1 text-[#7A7E85] hover:text-[#DFE1E5] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`移除 ${p.name}`}
                          onClick={() => handleRemoveTeammate(p.id)}
                          className="p-1 text-[#7A7E85] hover:text-[#F75464] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            {formError && (
              <div
                role="alert"
                data-testid="setup-form-error"
                className="rounded bg-[#402327] border border-[#F75464]/50 px-3 py-2 text-xs font-mono text-[#F75464]"
              >
                E/Validation: {formError}
              </div>
            )}

            {/* Primary Footer Action */}
            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-[11px] font-mono text-[#7A7E85]">
                Tip: 随时按 Alt+B 或非输入状态双击 Esc 瞬间切入 Kotlin 编译伪装界面。
              </p>
              <button
                type="submit"
                data-testid="start-story-submit"
                className="inline-flex items-center justify-center gap-2 px-5 py-2 text-xs font-mono font-semibold text-[#1E1F22] bg-[#6AAB73] hover:bg-[#5E9B67] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Run New Session</span>
              </button>
            </div>
          </form>
        </section>
      </div>
    </main>
  );
}
