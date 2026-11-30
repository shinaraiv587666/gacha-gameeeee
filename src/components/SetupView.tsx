import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  Copy,
  DoorOpen,
  RefreshCw,
  UserPlus,
  X,
} from 'lucide-react';
import {
  AI_TEAMMATE_PRESETS,
  GENRE_PRESETS,
  HERO_TABLETOP_IMAGE,
} from '../data/presets';
import type { GenrePreset, Participant } from '../types/story';

interface SetupViewProps {
  roomCode: string;
  initialJoinCode?: string;
  isJoiningRoom?: boolean;
  joinRoomError?: string;
  onStartStory: (config: {
    genre: GenrePreset;
    title: string;
    prologue: string;
    participants: Participant[];
  }) => void;
  onJoinRoom: (roomCode: string, nickname: string) => Promise<void>;
  onLoadDemo: () => void;
}

const HUMAN_ACCENTS = ['#E53E3E', '#3B82F6', '#10B981', '#8B5CF6', '#F59E0B'];

export function SetupView({
  roomCode,
  initialJoinCode = '',
  isJoiningRoom = false,
  joinRoomError = '',
  onStartStory,
  onJoinRoom,
  onLoadDemo,
}: SetupViewProps) {
  const [selectedGenreId, setSelectedGenreId] = useState<string>(
    GENRE_PRESETS[0].id
  );
  const [title, setTitle] = useState<string>(GENRE_PRESETS[0].defaultTitle);
  const [prologue, setPrologue] = useState<string>(
    GENRE_PRESETS[0].openingPrologue
  );
  const [altIndex, setAltIndex] = useState<number>(0);

  const [hostName, setHostName] = useState<string>('林叙');
  const [participants, setParticipants] = useState<Participant[]>([
    {
      id: 'human-host',
      name: '林叙',
      kind: 'human',
      isHost: true,
      personaTitle: '房主 · 主笔玩家',
      styleTag: '房主',
      accentHex: '#E53E3E',
    },
    AI_TEAMMATE_PRESETS[0], // 阿哲
    AI_TEAMMATE_PRESETS[2], // 白小姐
  ]);

  const [friendName, setFriendName] = useState<string>('');
  const [friendError, setFriendError] = useState<string>('');
  const [formError, setFormError] = useState<string>('');
  const [copiedInvite, setCopiedInvite] = useState<boolean>(false);
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});

  // Live Multiplayer Room Join Form
  const [joinCodeInput, setJoinCodeInput] = useState<string>(initialJoinCode);
  const [joinNickname, setJoinNickname] = useState<string>('');
  const [localJoinError, setLocalJoinError] = useState<string>('');

  const selectedGenre =
    GENRE_PRESETS.find((g) => g.id === selectedGenreId) ?? GENRE_PRESETS[0];

  const handleSelectGenre = (genre: GenrePreset) => {
    setSelectedGenreId(genre.id);
    setTitle(genre.defaultTitle);
    setPrologue(genre.openingPrologue);
    setAltIndex(0);
    setFormError('');
  };

  const handleCycleOpening = () => {
    const pool = [selectedGenre.openingPrologue, ...selectedGenre.altOpenings];
    const next = (altIndex + 1) % pool.length;
    setAltIndex(next);
    setPrologue(pool[next]);
  };

  const handleHostNameChange = (value: string) => {
    setHostName(value);
    setParticipants((prev) =>
      prev.map((p) => (p.isHost ? { ...p, name: value.trim() || '房主' } : p))
    );
  };

  const handleAddFriend = () => {
    const trimmed = friendName.trim();
    if (!trimmed) {
      setFriendError('请输入好友昵称后再添加。');
      return;
    }
    if (participants.some((p) => p.name === trimmed)) {
      setFriendError('队列中已有同名参与者，请换一个昵称。');
      return;
    }
    const humanCount = participants.filter((p) => p.kind === 'human').length;
    const newHuman: Participant = {
      id: `human-${Date.now()}`,
      name: trimmed,
      kind: 'human',
      personaTitle: '受邀好友 · 真人玩家',
      styleTag: '好友',
      accentHex: HUMAN_ACCENTS[humanCount % HUMAN_ACCENTS.length],
    };
    setParticipants((prev) => [...prev, newHuman]);
    setFriendName('');
    setFriendError('');
  };

  const toggleAiTeammate = (preset: Participant) => {
    setParticipants((prev) => {
      const exists = prev.some((p) => p.id === preset.id);
      if (exists) {
        return prev.filter((p) => p.id !== preset.id);
      }
      return [...prev, preset];
    });
  };

  const moveParticipant = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= participants.length) return;
    setParticipants((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const removeParticipant = (id: string) => {
    setParticipants((prev) => prev.filter((p) => p.id !== id || p.isHost));
  };

  const handleCopyInvite = () => {
    const shareUrl = `${window.location.origin}/?room=${roomCode}`;
    const inviteText = `来《骰笔奇谭》一起暗夜跑团写小说！房间号：${roomCode}，直达链接：${shareUrl}`;
    navigator.clipboard?.writeText(inviteText).catch(() => {});
    setCopiedInvite(true);
    setTimeout(() => setCopiedInvite(false), 1800);
  };

  const handleSubmitJoin = async () => {
    const code = joinCodeInput.trim().toUpperCase();
    const nick = joinNickname.trim();
    if (!code) {
      setLocalJoinError('请输入房主分享的房间号。');
      return;
    }
    if (!nick) {
      setLocalJoinError('请输入你的加入昵称。');
      return;
    }
    setLocalJoinError('');
    await onJoinRoom(code, nick);
  };

  const handleSubmitStart = () => {
    const cleanTitle = title.trim();
    const cleanPrologue = prologue.trim();
    if (!cleanTitle) {
      setFormError('请先填写故事暂定书名。');
      return;
    }
    if (!cleanPrologue) {
      setFormError('请填写开篇序章，或点击“换一个灵感开头”。');
      return;
    }
    setFormError('');
    onStartStory({
      genre: selectedGenre,
      title: cleanTitle,
      prologue: cleanPrologue,
      participants: participants.map((p) =>
        p.isHost ? { ...p, name: hostName.trim() || '房主' } : p
      ),
    });
  };

  const humanCount = participants.filter((p) => p.kind === 'human').length;
  const aiCount = participants.filter((p) => p.kind === 'ai').length;
  const displayJoinError = localJoinError || joinRoomError;

  return (
    <main className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-12">
      {/* Split Noir Tabletop Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-between py-2 space-y-6">
          <div className="space-y-4">
            <p className="text-xs font-medium tracking-wider text-amber-400">
              暗夜单线接力 · 多人实时锁坑 · OpenAI 兼容服务端主持
            </p>
            <h1 className="font-editorial text-3xl sm:text-5xl font-bold leading-[1.18] tracking-tight text-[#F3F4F6] text-balance">
              掷一颗骰子，把正经小说写进离谱轨道
            </h1>
            <p className="text-base text-[#98A0B0] leading-relaxed max-w-xl">
              单人带性格各异的 AI 队友开局，或与好友凭房间号实时联机接棒。每回合空投实体词卡、服务端 AI 主持人掷 D20 判定推进，1 至 5 点直接触发意料之外的大失败反转。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3.5 pt-2">
            <button
              type="button"
              onClick={handleSubmitStart}
              className="px-6 py-3 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-md transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
            >
              创建房间并开始接龙
            </button>
            <button
              type="button"
              onClick={onLoadDemo}
              className="px-5 py-3 text-sm font-medium text-[#E6E8EE] bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.12] rounded-md transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
            >
              进入示范剧目（含大失败实录）
            </button>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="relative h-64 sm:h-80 lg:h-full min-h-[290px] w-full overflow-hidden rounded-xl border border-white/[0.1] bg-[#161920]">
            {!imgErrors.hero ? (
              <>
                <img
                  src={HERO_TABLETOP_IMAGE}
                  alt="黄铜二十面骰子、钢笔、书稿纸与红色火漆印章摆放在书桌上"
                  referrerPolicy="no-referrer"
                  onError={() => setImgErrors((prev) => ({ ...prev, hero: true }))}
                  className="w-full h-full object-cover brightness-90 contrast-105"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#0F1115]/80 via-transparent to-[#0F1115]/25"
                />
              </>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center text-[#E6E8EE]">
                <BookOpen className="w-10 h-10 mb-3 opacity-80" />
                <p className="font-editorial text-xl">骰笔奇谭 · 暗夜桌游席</p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Multiplayer Live Room Join Strip */}
      <section
        aria-label="加入好友联机房间"
        className="bg-[#161920] border border-amber-400/25 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F3F4F6]">
            <DoorOpen className="w-4 h-4 text-amber-400" />
            <span>已有好友开房？输入房间号实时加入接龙</span>
          </div>
          <p className="text-xs text-[#8E96A6]">
            加入后自动同步完整剧情流与实时锁坑状态，防止多人同时提交冲突。
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <input
            type="text"
            aria-label="输入房间号"
            data-testid="join-room-code-input"
            value={joinCodeInput}
            onChange={(e) => {
              setJoinCodeInput(e.target.value.toUpperCase());
              if (localJoinError) setLocalJoinError('');
            }}
            placeholder="房间号（如 DICE44）"
            className="w-full sm:w-40 px-3 py-2 text-xs font-mono uppercase tracking-wider bg-[#0F1115] border border-white/[0.12] rounded-md text-[#F3F4F6] placeholder-[#5B6272] focus:outline-none focus:border-amber-400/70"
          />
          <input
            type="text"
            aria-label="输入你的联机昵称"
            data-testid="join-nickname-input"
            value={joinNickname}
            onChange={(e) => {
              setJoinNickname(e.target.value);
              if (localJoinError) setLocalJoinError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleSubmitJoin();
              }
            }}
            placeholder="你的昵称（如 周明）"
            className="w-full sm:w-44 px-3 py-2 text-xs bg-[#0F1115] border border-white/[0.12] rounded-md text-[#F3F4F6] placeholder-[#5B6272] focus:outline-none focus:border-amber-400/70"
          />
          <button
            type="button"
            data-testid="join-room-submit"
            disabled={isJoiningRoom}
            onClick={() => void handleSubmitJoin()}
            className="px-4 py-2 text-xs font-semibold text-[#0F1115] bg-amber-400 hover:bg-amber-300 rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            {isJoiningRoom ? '加入中…' : '加入联机房间'}
          </button>
        </div>
      </section>
      {displayJoinError && (
        <p className="text-xs text-rose-400 -mt-8 px-1" role="alert">
          {displayJoinError}
        </p>
      )}

      {/* Four-Column Core Mechanics Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-6 border-y border-white/[0.08] py-6">
        <div>
          <p className="font-mono text-xs text-amber-400/90 tabular-nums">01 / 自由度</p>
          <p className="mt-1 font-medium text-[#F3F4F6]">不限时 · 不限字数</p>
          <p className="mt-1 text-xs text-[#8E96A6] leading-relaxed">
            一句话动作或长段细腻描写都由 AI 主持自适应承接。
          </p>
        </div>
        <div>
          <p className="font-mono text-xs text-amber-400/90 tabular-nums">02 / 实时锁坑</p>
          <p className="mt-1 font-medium text-[#F3F4F6]">多人原子锁定防冲突</p>
          <p className="mt-1 text-xs text-[#8E96A6] leading-relaxed">
            支持实时房间同步，卡壳掉线不烂尾，房主随时收回或呼叫 AI 补位。
          </p>
        </div>
        <div>
          <p className="font-mono text-xs text-rose-400 tabular-nums">03 / D20 判定</p>
          <p className="mt-1 font-medium text-[#F3F4F6]">铁面词卡 + 大失败反转</p>
          <p className="mt-1 text-xs text-[#8E96A6] leading-relaxed">
            每回合空投实体词卡或突发事件，敷衍跑题扣分惩罚，1-5 点触发反转冲击。
          </p>
        </div>
        <div>
          <p className="font-mono text-xs text-amber-400/90 tabular-nums">04 / 自由收官</p>
          <p className="mt-1 font-medium text-[#F3F4F6]">AI 离谱结案颁奖礼</p>
          <p className="mt-1 text-xs text-[#8E96A6] leading-relaxed">
            随时收官生成离谱新书名、毒舌称号与可导出的暗夜战报海报。
          </p>
        </div>
      </section>

      {/* Section 01: Genre & Opening Setup */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="font-editorial text-2xl font-bold text-[#F3F4F6]">
              01. 选择故事题材与开篇序章
            </h2>
            <p className="text-sm text-[#8E96A6] mt-1">
              选定怪谈或奇谭世界观基调，或直接改写下方的书名与开局场景。
            </p>
          </div>
          <span className="text-xs text-amber-400">
            当前基调：{selectedGenre.name}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {GENRE_PRESETS.map((genre) => {
            const isSelected = genre.id === selectedGenreId;
            return (
              <button
                key={genre.id}
                type="button"
                onClick={() => handleSelectGenre(genre)}
                className={`group text-left rounded-xl overflow-hidden bg-[#161920] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
                  isSelected
                    ? 'ring-2 ring-amber-400 border border-transparent'
                    : 'border border-white/[0.08] hover:border-white/[0.2]'
                }`}
              >
                <div
                  className="aspect-[4/3] w-full overflow-hidden relative"
                  style={{ backgroundColor: genre.fallbackBg }}
                >
                  {!imgErrors[genre.id] ? (
                    <img
                      src={genre.coverImage}
                      alt={`${genre.name}题材封面插画`}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setImgErrors((prev) => ({ ...prev, [genre.id]: true }))
                      }
                      className="w-full h-full object-cover scale-[1.12] brightness-90 transition-transform duration-200 group-hover:scale-[1.16]"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#E6E8EE] font-editorial text-lg">
                      {genre.name}
                    </div>
                  )}
                </div>
                <div className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-editorial text-base font-bold text-[#F3F4F6]">
                      {genre.name}
                    </span>
                    <span
                      className={`text-xs font-medium ${
                        isSelected ? 'text-amber-400' : 'text-[#6F7788]'
                      }`}
                    >
                      {isSelected ? '已选用' : '选择'}
                    </span>
                  </div>
                  <p className="text-xs text-[#8E96A6] leading-relaxed">
                    {genre.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Title & Prologue Form */}
        <div className="bg-[#161920] border border-white/[0.08] rounded-xl p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            <div className="md:col-span-7 space-y-1.5">
              <label
                htmlFor="story-title"
                className="block text-sm font-medium text-[#E6E8EE]"
              >
                故事暂定书名
              </label>
              <input
                id="story-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="输入一个暂定书名（完结时 AI 会根据离谱走向重命名）"
                className="w-full px-3.5 py-2.5 text-sm bg-[#0F1115] border border-white/[0.12] rounded-md text-[#F3F4F6] placeholder-[#5B6272] focus:outline-none focus:border-amber-400/70"
              />
            </div>

            <div className="md:col-span-5 space-y-1.5">
              <label
                htmlFor="host-nickname"
                className="block text-sm font-medium text-[#E6E8EE]"
              >
                你的笔名（房主）
              </label>
              <input
                id="host-nickname"
                type="text"
                value={hostName}
                onChange={(e) => handleHostNameChange(e.target.value)}
                placeholder="输入你的称呼"
                className="w-full px-3.5 py-2.5 text-sm bg-[#0F1115] border border-white/[0.12] rounded-md text-[#F3F4F6] placeholder-[#5B6272] focus:outline-none focus:border-amber-400/70"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-4">
              <label
                htmlFor="story-prologue"
                className="block text-sm font-medium text-[#E6E8EE]"
              >
                开篇序章（可自由改写，无字数限制）
              </label>
              <button
                type="button"
                onClick={handleCycleOpening}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 hover:text-amber-300 whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                换一个灵感开头
              </button>
            </div>
            <textarea
              id="story-prologue"
              rows={4}
              value={prologue}
              onChange={(e) => setPrologue(e.target.value)}
              placeholder="写下故事的第一幕场景，留出让大家自由接棒的空间……"
              className="w-full px-4 py-3 text-sm leading-relaxed font-editorial bg-[#0F1115] border border-white/[0.12] rounded-md text-[#E6E8EE] placeholder-[#5B6272] focus:outline-none focus:border-amber-400/70"
            />
          </div>
        </div>
      </section>

      {/* Section 02: Roster & AI Teammates */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="font-editorial text-2xl font-bold text-[#F3F4F6]">
              02. 编排单线接力队列
            </h2>
            <p className="text-sm text-[#8E96A6] mt-1">
              可单人配 AI 队友开玩，也可添加真人好友或分享房间号邀请好友在线加入。
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs text-[#8E96A6]">
            <span className="font-mono tabular-nums">房间号 {roomCode}</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={handleCopyInvite}
              className="inline-flex items-center gap-1 font-medium text-[#E6E8EE] hover:text-amber-400 cursor-pointer whitespace-nowrap"
            >
              {copiedInvite ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  已复制房间链接
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  复制房间邀请链接
                </>
              )}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Current Relay Queue */}
          <div className="lg:col-span-6 bg-[#161920] border border-white/[0.08] rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-lg font-bold text-[#F3F4F6]">
                当前接棒顺序
              </h3>
              <span className="text-xs text-[#8E96A6] tabular-nums">
                共 {participants.length} 位 · 真人 {humanCount} · AI {aiCount}
              </span>
            </div>

            <ol className="divide-y divide-white/[0.06]" data-testid="setup-roster">
              {participants.map((member, index) => (
                <li
                  key={member.id}
                  className="py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span className="font-mono text-xs text-[#6F7788] w-6 tabular-nums shrink-0">
                      0{index + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-sm text-[#F3F4F6] truncate">
                          {member.name}
                        </span>
                        <span className="text-xs text-[#8E96A6] shrink-0">
                          {member.kind === 'ai'
                            ? `AI 队友 · ${member.personaTitle}`
                            : member.isHost
                            ? '房主'
                            : '真人好友'}
                        </span>
                      </div>
                      <p className="text-xs text-[#6F7788] truncate">
                        {member.styleTag}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveParticipant(index, -1)}
                      disabled={index === 0}
                      aria-label={`上移 ${member.name}`}
                      className="p-2 text-[#8E96A6] hover:text-white disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveParticipant(index, 1)}
                      disabled={index === participants.length - 1}
                      aria-label={`下移 ${member.name}`}
                      className="p-2 text-[#8E96A6] hover:text-white disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    {!member.isHost && (
                      <button
                        type="button"
                        onClick={() => removeParticipant(member.id)}
                        aria-label={`移出 ${member.name}`}
                        className="p-2 text-[#6F7788] hover:text-rose-400 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ol>

            {/* Add Human Friend */}
            <div className="pt-4 border-t border-white/[0.06] space-y-2">
              <label
                htmlFor="add-friend-input"
                className="block text-xs font-medium text-[#98A0B0]"
              >
                预填同屏好友（或开局后把房间号发给好友远程加入）
              </label>
              <div className="flex gap-2">
                <input
                  id="add-friend-input"
                  type="text"
                  value={friendName}
                  onChange={(e) => {
                    setFriendName(e.target.value);
                    if (friendError) setFriendError('');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddFriend();
                    }
                  }}
                  placeholder="输入好友昵称，如：周明"
                  className="flex-1 px-3 py-2 text-sm bg-[#0F1115] border border-white/[0.12] rounded-md text-[#F3F4F6] placeholder-[#5B6272] focus:outline-none focus:border-amber-400/70"
                />
                <button
                  type="button"
                  onClick={handleAddFriend}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-[#F3F4F6] bg-white/[0.08] hover:bg-white/[0.14] rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  添加玩家
                </button>
              </div>
              {friendError && (
                <p className="text-xs text-rose-400" role="alert">
                  {friendError}
                </p>
              )}
            </div>
          </div>

          {/* AI Teammate Bench */}
          <div className="lg:col-span-6 bg-[#161920] border border-white/[0.08] rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-lg font-bold text-[#F3F4F6]">
                客串 AI 队友阵容
              </h3>
              <span className="text-xs text-[#8E96A6]">
                点击加入或移出接力队列
              </span>
            </div>

            <div className="divide-y divide-white/[0.06]">
              {AI_TEAMMATE_PRESETS.map((preset) => {
                const active = participants.some((p) => p.id === preset.id);
                return (
                  <div
                    key={preset.id}
                    className="py-4 first:pt-1 last:pb-1 flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-sm">
                        <span className="font-semibold text-[#F3F4F6]">
                          {preset.name}
                        </span>
                        <span aria-hidden="true" className="text-[#4B5262]">
                          ·
                        </span>
                        <span className="text-amber-400 font-medium text-xs">
                          {preset.personaTitle}
                        </span>
                        <span aria-hidden="true" className="text-[#4B5262]">
                          ·
                        </span>
                        <span className="text-xs text-[#8E96A6]">
                          {preset.styleTag}
                        </span>
                      </div>
                      <p className="text-xs text-[#8E96A6] leading-relaxed">
                        {preset.personaPrompt}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleAiTeammate(preset)}
                      aria-label={
                        active
                          ? `移出 AI 队友 ${preset.name}`
                          : `加入 AI 队友 ${preset.name}`
                      }
                      className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-amber-400 text-[#0F1115] hover:bg-amber-300'
                          : 'bg-white/[0.05] text-[#E6E8EE] border border-white/[0.12] hover:border-white/[0.28]'
                      }`}
                    >
                      {active ? '已在队列' : '加入队列'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Bottom Launch Bar */}
      <section className="border-t border-white/[0.08] pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm font-medium text-[#F3F4F6]">
            准备就绪：《{title.trim() || '未命名故事'}》
          </p>
          <p className="text-xs text-[#8E96A6]">
            {selectedGenre.name} · {participants.length} 位接力成员 · 不限字数与回合 · 支持实时房间锁坑同步
          </p>
          {formError && (
            <p className="text-xs text-rose-400 font-medium" role="alert">
              {formError}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={handleSubmitStart}
          className="px-7 py-3 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-md transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
        >
          开始接龙
        </button>
      </section>
    </main>
  );
}
