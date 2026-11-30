import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bot,
  Check,
  Copy,
  DoorOpen,
  Plus,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { DEFAULT_UNTITLED_STORY } from '../data/presets';
import { countCharacters } from '../game/engine';
import type { Participant } from '../types/story';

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

const HUMAN_ACCENTS = ['#E53E3E', '#3B82F6', '#10B981', '#8B5CF6', '#F59E0B'];
const AI_ACCENTS = ['#10B981', '#D97706', '#06B6D4', '#A855F7', '#EC4899'];

export function SetupView({
  roomCode,
  initialJoinCode = '',
  isJoiningRoom = false,
  joinRoomError = '',
  onStartStory,
  onJoinRoom,
}: SetupViewProps) {
  // Blank initial fields — 100% freeform, zero pre-filled text
  const [hostName, setHostName] = useState<string>('');
  const [title, setTitle] = useState<string>('');
  const [prologue, setPrologue] = useState<string>('');

  // Default pure-human relay: zero pre-added AI teammates
  const [teammates, setTeammates] = useState<Participant[]>([]);

  // Lightweight inline add-teammate panels
  const [addPanelMode, setAddPanelMode] = useState<'none' | 'ai' | 'human'>('none');
  const [newAiName, setNewAiName] = useState<string>('');
  const [newAiPersona, setNewAiPersona] = useState<string>('');
  const [newHumanName, setNewHumanName] = useState<string>('');
  const [teammateError, setTeammateError] = useState<string>('');

  // Join existing room compact strip
  const [joinCode, setJoinCode] = useState<string>(initialJoinCode);
  const [joinNickname, setJoinNickname] = useState<string>('');
  const [localJoinError, setLocalJoinError] = useState<string>('');

  // Form validation & invite copy state
  const [formError, setFormError] = useState<string>('');
  const [copiedInvite, setCopiedInvite] = useState<boolean>(false);

  const prologueChars = countCharacters(prologue);
  const aiCount = teammates.filter((p) => p.kind === 'ai').length;
  const extraHumanCount = teammates.filter((p) => p.kind === 'human').length;

  const handleAddAiTeammate = () => {
    const cleanName = newAiName.trim();
    const cleanPersona = newAiPersona.trim();
    if (!cleanName) {
      setTeammateError('请填写 AI 队友的名字。');
      return;
    }
    const existingNames = new Set([
      hostName.trim(),
      ...teammates.map((p) => p.name),
    ]);
    if (existingNames.has(cleanName)) {
      setTeammateError('队列中已有同名角色，请换一个名字。');
      return;
    }
    const personaSummary = cleanPersona || '性格鲜明、反应机敏的自由接龙队友';
    const nextAi: Participant = {
      id: `ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName.slice(0, 16),
      kind: 'ai',
      personaTitle: cleanPersona ? cleanPersona.slice(0, 18) : '自定义 AI 队友',
      personaPrompt: `你叫${cleanName}，你的性格与说话风格设定为：${personaSummary}。`,
      styleTag: 'AI 客串',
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
      setTeammateError('请输入好友昵称。');
      return;
    }
    const existingNames = new Set([
      hostName.trim(),
      ...teammates.map((p) => p.name),
    ]);
    if (existingNames.has(cleanName)) {
      setTeammateError('队列中已有同名玩家，请换一个昵称。');
      return;
    }
    const nextHuman: Participant = {
      id: `human-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName.slice(0, 16),
      kind: 'human',
      personaTitle: '同屏好友',
      styleTag: '真人',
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
      ?.writeText(`来《骰笔奇谭》一起自由接龙写小说！房间号：${roomCode}，链接：${inviteUrl}`)
      .catch(() => {});
    setCopiedInvite(true);
    window.setTimeout(() => setCopiedInvite(false), 2000);
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = joinCode.trim().toUpperCase();
    const cleanName = joinNickname.trim();
    if (!cleanCode) {
      setLocalJoinError('请输入好友分享的房间号。');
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
      setFormError('请先填写你的昵称。');
      return;
    }
    if (!cleanPrologue) {
      setFormError('请先写下你的第一段故事开头。');
      return;
    }
    setFormError('');

    const hostParticipant: Participant = {
      id: 'human-host',
      name: cleanHost.slice(0, 16),
      kind: 'human',
      isHost: true,
      personaTitle: '房主',
      styleTag: '房主',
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
    <main className="max-w-[920px] mx-auto w-full px-4 sm:px-6 py-6 sm:py-9 space-y-5">
      {/* Compact Entry 1: Join Existing Room */}
      <section
        aria-label="已有房间号？直接加入"
        className="rounded-xl bg-[#161922] border border-white/[0.08] px-4 sm:px-5 py-3.5"
      >
        <form
          onSubmit={handleJoinSubmit}
          className="flex flex-col md:flex-row md:items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 text-sm font-medium text-[#E6E8EE] shrink-0">
            <DoorOpen className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
            <span>已有房间号？直接加入</span>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1 md:justify-end">
            <label htmlFor="join-room-code" className="sr-only">
              输入房间号
            </label>
            <input
              id="join-room-code"
              type="text"
              data-testid="join-room-code-input"
              value={joinCode}
              onChange={(e) => {
                setJoinCode(e.target.value.toUpperCase());
                if (localJoinError) setLocalJoinError('');
              }}
              placeholder="输入房间号"
              maxLength={12}
              className="sm:w-36 px-3 py-2 text-sm font-mono uppercase tracking-wider bg-[#0F1115] border border-white/[0.11] rounded-md text-[#F3F4F6] placeholder-[#60687A] focus:outline-none focus:border-amber-400/75"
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
              className="sm:w-36 px-3 py-2 text-sm bg-[#0F1115] border border-white/[0.11] rounded-md text-[#F3F4F6] placeholder-[#60687A] focus:outline-none focus:border-amber-400/75"
            />
            <button
              type="submit"
              data-testid="join-room-submit"
              disabled={isJoiningRoom}
              className="px-4 py-2 text-sm font-semibold text-[#0F1115] bg-amber-400 hover:bg-amber-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {isJoiningRoom ? '加入中…' : '进房接龙'}
            </button>
          </div>
        </form>

        {displayedJoinError && (
          <p role="alert" className="mt-2 text-xs text-rose-300">
            {displayedJoinError}
          </p>
        )}
      </section>

      {/* Main Focal Card: Start a 100% Freeform New Story */}
      <section
        aria-label="开始新接龙（房主开房）"
        className="rounded-xl bg-[#161922] border border-white/[0.09] p-5 sm:p-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.07]">
          <div>
            <h1 className="font-editorial text-xl sm:text-2xl font-bold text-[#F3F4F6] tracking-tight">
              开始新接龙（房主开房）
            </h1>
            <p className="text-xs sm:text-sm text-[#8E96A6] mt-1">
              不限题材、不限字数、不限时——AI 主持人会根据你写的开头自动适配世界观与词卡。
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-[#8E96A6] shrink-0">
            <span className="font-mono tabular-nums text-[#C5CBD6]">
              房间号 {roomCode}
            </span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={handleCopyInvite}
              className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copiedInvite ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  已复制邀请
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  复制邀请链接
                </>
              )}
            </button>
          </div>
        </div>

        <form onSubmit={handleStartSubmit} className="mt-5 space-y-5">
          {/* Row 1: Host Nickname (Required) & Story Title (Optional) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="host-nickname-input"
                className="block text-xs font-medium text-[#C5CBD6]"
              >
                你的昵称 <span className="text-rose-400">*</span>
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
                placeholder="输入你在本局的昵称"
                maxLength={16}
                className="w-full px-3.5 py-2.5 text-sm bg-[#0F1115] border border-white/[0.11] rounded-lg text-[#F3F4F6] placeholder-[#60687A] focus:outline-none focus:border-amber-400/75"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="story-title-input"
                className="block text-xs font-medium text-[#C5CBD6]"
              >
                故事标题 <span className="text-[#6F7788] font-normal">（选填）</span>
              </label>
              <input
                id="story-title-input"
                type="text"
                data-testid="story-title-input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="留空默认「未命名故事」，结案颁奖时由 AI 起名"
                maxLength={40}
                className="w-full px-3.5 py-2.5 text-sm bg-[#0F1115] border border-white/[0.11] rounded-lg text-[#F3F4F6] placeholder-[#60687A] focus:outline-none focus:border-amber-400/75"
              />
            </div>
          </div>

          {/* Row 2: Freeform Story Opening (Core Large Textarea) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="story-prologue-input"
                className="block text-xs font-medium text-[#C5CBD6]"
              >
                故事开头 <span className="text-rose-400">*</span>
              </label>
              <span className="font-mono text-[11px] text-[#6F7788] tabular-nums">
                {prologueChars} 字 · 无字数限制
              </span>
            </div>
            <textarea
              id="story-prologue-input"
              data-testid="story-prologue-input"
              rows={6}
              value={prologue}
              onChange={(e) => {
                setPrologue(e.target.value);
                if (formError) setFormError('');
              }}
              placeholder="写下你的第一段故事，任何题材和脑洞都可以，大家会顺着你的开头往下接龙…"
              className="w-full px-4 py-3 text-[15px] font-editorial leading-[1.85] bg-[#0F1115] border border-white/[0.11] rounded-lg text-[#F3F4F6] placeholder-[#60687A] focus:outline-none focus:border-amber-400/75 resize-y"
            />
          </div>

          {/* Row 3: Lightweight Teammates Config (Default Pure Human) */}
          <div className="pt-4 border-t border-white/[0.07] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-[#8E96A6]">
                <span className="font-medium text-[#C5CBD6]">队友设置</span>
                <span aria-hidden="true">·</span>
                <span>
                  {teammates.length === 0
                    ? '默认纯真人接龙（开房后分享房间号给好友加入）'
                    : `当前已配 ${teammates.length} 位队友（真人 ${extraHumanCount} · AI ${aiCount}）`}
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
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                    addPanelMode === 'ai'
                      ? 'bg-amber-400/15 text-amber-300 border-amber-400/40'
                      : 'bg-white/[0.04] hover:bg-white/[0.08] text-[#E6E8EE] border-white/[0.1]'
                  }`}
                >
                  <Bot className="w-3.5 h-3.5 text-amber-400" />
                  添加 AI 客串队友
                </button>
                <button
                  type="button"
                  data-testid="toggle-add-human-btn"
                  onClick={() => {
                    setAddPanelMode((m) => (m === 'human' ? 'none' : 'human'));
                    setTeammateError('');
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                    addPanelMode === 'human'
                      ? 'bg-white/[0.12] text-white border-white/[0.25]'
                      : 'bg-white/[0.03] hover:bg-white/[0.07] text-[#C5CBD6] border-white/[0.09]'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  预填同屏好友
                </button>
              </div>
            </div>

            {/* Inline Custom AI Teammate Creator */}
            {addPanelMode === 'ai' && (
              <div className="bg-[#0F1115] border border-white/[0.08] rounded-lg p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs text-[#98A0B0]">
                  <span>自定义 AI 客串队友（名字与性格完全由你定）</span>
                  <button
                    type="button"
                    aria-label="关闭添加 AI 队友面板"
                    onClick={() => setAddPanelMode('none')}
                    className="text-[#6F7788] hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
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
                    placeholder="AI 名字（如：话痨账房、失忆剑客）"
                    maxLength={16}
                    className="sm:w-44 px-3 py-2 text-xs sm:text-sm bg-[#161922] border border-white/[0.1] rounded-md text-[#F3F4F6] placeholder-[#60687A] focus:outline-none focus:border-amber-400/75"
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
                    placeholder="性格与说话风格（如：爱拆台但讲义气、动不动就脑补阴谋…）"
                    maxLength={80}
                    className="flex-1 px-3 py-2 text-xs sm:text-sm bg-[#161922] border border-white/[0.1] rounded-md text-[#F3F4F6] placeholder-[#60687A] focus:outline-none focus:border-amber-400/75"
                  />
                  <button
                    type="button"
                    data-testid="confirm-add-ai-btn"
                    onClick={handleAddAiTeammate}
                    className="inline-flex items-center justify-center gap-1 px-3.5 py-2 text-xs sm:text-sm font-medium text-[#0F1115] bg-[#E6E8EE] hover:bg-white rounded-md whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    加入队列
                  </button>
                </div>
                {teammateError && (
                  <p role="alert" className="text-xs text-rose-300">
                    {teammateError}
                  </p>
                )}
              </div>
            )}

            {/* Inline Local Co-op Human Creator */}
            {addPanelMode === 'human' && (
              <div className="bg-[#0F1115] border border-white/[0.08] rounded-lg p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs text-[#98A0B0]">
                  <span>预填同屏好友（远程好友开房后凭房间号加入即可）</span>
                  <button
                    type="button"
                    aria-label="关闭添加好友面板"
                    onClick={() => setAddPanelMode('none')}
                    className="text-[#6F7788] hover:text-white cursor-pointer"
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
                    placeholder="输入同屏好友昵称"
                    maxLength={16}
                    className="flex-1 px-3 py-2 text-xs sm:text-sm bg-[#161922] border border-white/[0.1] rounded-md text-[#F3F4F6] placeholder-[#60687A] focus:outline-none focus:border-amber-400/75"
                  />
                  <button
                    type="button"
                    data-testid="confirm-add-human-btn"
                    onClick={handleAddHuman}
                    className="inline-flex items-center gap-1 px-3.5 py-2 text-xs sm:text-sm font-medium text-[#0F1115] bg-[#E6E8EE] hover:bg-white rounded-md whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    添加
                  </button>
                </div>
                {teammateError && (
                  <p role="alert" className="text-xs text-rose-300">
                    {teammateError}
                  </p>
                )}
              </div>
            )}

            {/* Added Teammates List (Clean hairline rows, only rendered if added) */}
            {teammates.length > 0 && (
              <ol
                data-testid="setup-roster"
                className="divide-y divide-white/[0.06] border-t border-white/[0.06]"
              >
                {teammates.map((p, idx) => (
                  <li
                    key={p.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono text-[11px] text-[#6F7788] tabular-nums w-5 shrink-0">
                        {String(idx + 2).padStart(2, '0')}
                      </span>
                      <span className="font-medium text-[#F3F4F6] truncate">
                        {p.name}
                      </span>
                      <span className="text-xs text-[#8E96A6] truncate">
                        {p.kind === 'ai'
                          ? `AI 队友 · ${p.personaTitle}`
                          : '真人好友'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`上移 ${p.name}`}
                        disabled={idx === 0}
                        onClick={() => handleMoveTeammate(idx, -1)}
                        className="p-1 text-[#7D8596] hover:text-white disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`下移 ${p.name}`}
                        disabled={idx === teammates.length - 1}
                        onClick={() => handleMoveTeammate(idx, 1)}
                        className="p-1 text-[#7D8596] hover:text-white disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`移出 ${p.name}`}
                        onClick={() => handleRemoveTeammate(p.id)}
                        className="p-1 text-[#7D8596] hover:text-rose-400 cursor-pointer"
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
              className="rounded-lg bg-rose-950/60 border border-rose-500/35 px-3.5 py-2 text-xs text-rose-200"
            >
              {formError}
            </div>
          )}

          {/* Primary Action Footer */}
          <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-[#6F7788]">
              开局后随时可在舞台中呼叫 AI 补位、重抽动态词卡或提前完结颁奖。
            </p>
            <button
              type="submit"
              data-testid="start-story-submit"
              className="px-6 py-2.5 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              创建房间并开始接龙
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}
