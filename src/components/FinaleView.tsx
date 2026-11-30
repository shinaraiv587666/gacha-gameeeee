import { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Copy,
  Download,
  RefreshCw,
  Trophy,
} from 'lucide-react';
import { computeSessionStats, exportNovelText } from '../game/engine';
import { downloadAwardCardPng } from '../utils/shareCardCanvas';
import type { StorySession } from '../types/story';

interface FinaleViewProps {
  session: StorySession;
  isGenerating: boolean;
  errorMessage: string;
  onRegenerateFinale: () => void;
  onReturnToStage: () => void;
  onStartNewGame: () => void;
}

export function FinaleView({
  session,
  isGenerating,
  errorMessage,
  onRegenerateFinale,
  onReturnToStage,
  onStartNewGame,
}: FinaleViewProps) {
  const [activeTab, setActiveTab] = useState<'awards' | 'reader'>('awards');
  const [includeGmInReader, setIncludeGmInReader] = useState<boolean>(false);
  const [selectedParticipantId, setSelectedParticipantId] = useState<string>(
    session.participants[0]?.id ?? ''
  );
  const [copiedCardText, setCopiedCardText] = useState<boolean>(false);

  const finale = session.finale;
  const stats = computeSessionStats(session.prologue, session.turns);

  const selectedAward =
    finale?.awards.find((a) => a.participantId === selectedParticipantId) ??
    finale?.awards[0] ??
    null;

  const handleExportTxt = () => {
    const content = exportNovelText(session, includeGmInReader);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${finale?.absurdTitle || session.title}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyCardCopy = () => {
    if (!finale || !selectedAward) return;
    const text = [
      `【骰笔奇谭 · 暗夜结案战报】`,
      `新书名：《${finale.absurdTitle}》`,
      `${selectedAward.participantName} 获得专属称号：「${selectedAward.awardTitle}」`,
      `毒舌评语：${selectedAward.roastCommentary}`,
      `名场面：“${selectedAward.highlightQuote}”`,
    ].join('\n');
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedCardText(true);
    setTimeout(() => setCopiedCardText(false), 1800);
  };

  const handleDownloadCard = () => {
    if (!finale || !selectedAward) return;
    downloadAwardCardPng(
      finale,
      selectedAward,
      session.genreName,
      stats.turnCount
    );
  };

  return (
    <main className="max-w-[1160px] mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      {/* Top Toolbar & Mode Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div className="flex items-center gap-1 p-1 bg-[#161920] border border-white/[0.08] rounded-lg self-start">
          <button
            type="button"
            onClick={() => setActiveTab('awards')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'awards'
                ? 'bg-amber-400 text-[#0F1115]'
                : 'text-[#98A0B0] hover:text-white'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            结案颁奖礼与战报卡片
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('reader')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'reader'
                ? 'bg-amber-400 text-[#0F1115]'
                : 'text-[#98A0B0] hover:text-white'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            完整小说阅读模式
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onReturnToStage}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#E6E8EE] bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.12] rounded-md whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            返回舞台继续加更
          </button>
          <button
            type="button"
            onClick={onStartNewGame}
            className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-md whitespace-nowrap cursor-pointer"
          >
            新开一局
          </button>
        </div>
      </div>

      {/* Tab 1: Awards Ceremony & Shareable Card */}
      {activeTab === 'awards' && (
        <div className="space-y-10">
          {isGenerating ? (
            <div className="bg-[#161920] border border-white/[0.08] rounded-xl p-12 text-center space-y-3">
              <p className="font-editorial text-2xl font-bold text-[#F3F4F6]">
                AI 主持人正在通读全文，筹备暗夜离谱颁奖礼…
              </p>
              <p className="text-sm text-[#8E96A6]">
                正在提炼全员翻车名场面、起离谱新书名并撰写毒舌评语
              </p>
            </div>
          ) : errorMessage ? (
            <div
              role="alert"
              className="bg-[#18141A] border border-rose-500/40 rounded-xl p-8 space-y-4"
            >
              <p className="font-editorial text-xl font-bold text-rose-400">
                结案战报生成暂时受阻
              </p>
              <p className="text-sm text-[#C5CBD6]">{errorMessage}</p>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onRegenerateFinale}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-md cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  重新生成结案战报
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('reader')}
                  className="px-4 py-2 text-sm font-medium text-[#E6E8EE] bg-white/[0.06] border border-white/[0.12] rounded-md cursor-pointer"
                >
                  先看完整小说阅读模式
                </button>
              </div>
            </div>
          ) : !finale ? (
            <div className="bg-[#161920] border border-white/[0.08] rounded-xl p-10 text-center space-y-4">
              <h1 className="font-editorial text-2xl font-bold text-[#F3F4F6]">
                尚未生成本局结案战报
              </h1>
              <p className="text-sm text-[#8E96A6]">
                点击下方按钮，让 AI 通读全部 {stats.turnCount} 个回合，颁发专属搞笑称号与离谱新书名。
              </p>
              <button
                type="button"
                onClick={onRegenerateFinale}
                className="px-6 py-2.5 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-md cursor-pointer"
              >
                立即生成 AI 离谱颁奖礼
              </button>
            </div>
          ) : (
            <>
              {/* Grand Book Finale Header */}
              <section className="bg-[#161920] border border-white/[0.08] rounded-xl p-7 sm:p-10 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#8E96A6]">
                  <span>
                    结案官方重命名 · 原暂定名《{session.title}》 · {session.genreName}
                  </span>
                  <button
                    type="button"
                    onClick={onRegenerateFinale}
                    className="inline-flex items-center gap-1 text-[#98A0B0] hover:text-amber-400 cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    换一版毒舌颁奖词
                  </button>
                </div>

                <div className="space-y-2">
                  <h1 className="font-editorial text-3xl sm:text-4xl font-bold text-[#F3F4F6] text-balance">
                    《{finale.absurdTitle}》
                  </h1>
                  <p className="text-base text-amber-400 font-medium">
                    {finale.subtitle}
                  </p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4 border-t border-white/[0.07]">
                  <div className="lg:col-span-8 space-y-2">
                    <p className="text-xs font-semibold text-[#8E96A6]">
                      剧情神总结
                    </p>
                    <p className="font-editorial text-base leading-[1.9] text-[#E6E8EE]">
                      {finale.plotSummary}
                    </p>
                    <p className="text-xs text-[#8E96A6] pt-1">
                      收官定格：{finale.climaxNote}
                    </p>
                  </div>

                  <div className="lg:col-span-4 grid grid-cols-2 gap-4 border-t lg:border-t-0 lg:border-l border-white/[0.07] pt-4 lg:pt-0 lg:pl-6 content-start">
                    <div>
                      <p className="text-xs text-[#8E96A6]">总回合</p>
                      <p className="font-mono text-2xl font-semibold text-[#F3F4F6] tabular-nums">
                        {stats.turnCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#8E96A6]">总字数</p>
                      <p className="font-mono text-2xl font-semibold text-[#F3F4F6] tabular-nums">
                        {stats.totalWords}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#8E96A6]">平均掷骰</p>
                      <p className="font-mono text-2xl font-semibold text-amber-300 tabular-nums">
                        {stats.averageRoll ?? '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#8E96A6]">大失败反转</p>
                      <p className="font-mono text-2xl font-semibold text-rose-400 tabular-nums">
                        {stats.critFailCount}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Iconic Quotes */}
                {finale.iconicQuotes.length > 0 && (
                  <div className="pt-5 border-t border-white/[0.07] space-y-3">
                    <p className="text-xs font-semibold text-[#8E96A6]">
                      全场名场面金句榜
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {finale.iconicQuotes.map((q, idx) => (
                        <blockquote
                          key={`${q.speaker}-${idx}`}
                          className="rounded-lg bg-[#0F1115] border border-white/[0.08] p-4 space-y-2"
                        >
                          <p className="font-editorial text-sm leading-relaxed text-[#E6E8EE]">
                            “{q.quote}”
                          </p>
                          <footer className="text-xs text-[#8E96A6]">
                            —— {q.speaker} · {q.context}
                          </footer>
                        </blockquote>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* Participant Awards + Exportable Share Card */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                <div className="lg:col-span-7 space-y-4">
                  <div>
                    <h2 className="font-editorial text-2xl font-bold text-[#F3F4F6]">
                      全员专属颁奖礼（含 AI 队友）
                    </h2>
                    <p className="text-xs text-[#8E96A6] mt-1">
                      点击任意成员，右侧即刻切换 TA 的可导出个人离谱战报海报。
                    </p>
                  </div>

                  <div className="space-y-3">
                    {finale.awards.map((award) => {
                      const isSelected =
                        selectedAward?.participantId === award.participantId;
                      return (
                        <button
                          key={award.participantId}
                          type="button"
                          onClick={() =>
                            setSelectedParticipantId(award.participantId)
                          }
                          className={`w-full text-left bg-[#161920] rounded-xl p-5 transition-all cursor-pointer space-y-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
                            isSelected
                              ? 'ring-2 ring-amber-400 border border-transparent'
                              : 'border border-white/[0.08] hover:border-white/[0.2]'
                          }`}
                        >
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <div className="flex items-baseline gap-2">
                              <span className="font-editorial text-xl font-bold text-[#F3F4F6]">
                                「{award.awardTitle}」
                              </span>
                              <span className="text-sm font-medium text-amber-400">
                                {award.participantName}
                              </span>
                            </div>
                            <span className="text-xs text-[#8E96A6] font-mono tabular-nums">
                              {award.participantKind === 'ai' ? 'AI 队友' : '真人玩家'} ·{' '}
                              {award.turnsCount} 回合
                              {award.avgRoll !== null ? ` · 均骰 ${award.avgRoll}` : ''}
                            </span>
                          </div>
                          <p className="text-sm text-[#C5CBD6] leading-relaxed">
                            {award.roastCommentary}
                          </p>
                          <p className="text-xs font-editorial text-[#8E96A6]">
                            代表名场面：“{award.highlightQuote}”
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Shareable Personal Poster Card Preview */}
                {selectedAward && (
                  <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-20">
                    <h2 className="font-editorial text-xl font-bold text-[#F3F4F6]">
                      个人离谱战报卡片预览
                    </h2>

                    <div
                      data-testid="share-award-card"
                      className="bg-[#0F1115] border border-white/[0.14] rounded-xl overflow-hidden shadow-xl"
                    >
                      <div className="h-1 w-full bg-gradient-to-r from-rose-600 via-amber-400 to-rose-600" />
                      <div className="p-6 space-y-5">
                        <div className="flex items-center justify-between text-[11px] text-[#8E96A6] border-b border-white/[0.08] pb-3">
                          <span>骰笔奇谭 · 暗夜结案战报</span>
                          <span className="font-mono tabular-nums">
                            {session.genreName} · {stats.turnCount} 回合
                          </span>
                        </div>

                        <div className="space-y-1">
                          <p className="font-editorial text-xl font-bold text-[#F3F4F6] leading-snug">
                            《{finale.absurdTitle}》
                          </p>
                          <p className="text-xs text-amber-400/90">
                            {finale.subtitle}
                          </p>
                        </div>

                        <div className="bg-[#161920] border border-amber-400/30 rounded-lg p-5 space-y-2">
                          <p className="text-xs font-semibold text-amber-400">
                            {selectedAward.participantName} ·{' '}
                            {selectedAward.participantKind === 'ai'
                              ? 'AI 队友'
                              : '真人玩家'}
                          </p>
                          <p className="font-editorial text-2xl font-bold text-white">
                            「{selectedAward.awardTitle}」
                          </p>
                          <p className="font-mono text-xs text-[#8E96A6] tabular-nums">
                            执笔 {selectedAward.turnsCount} 回合 · 平均掷骰{' '}
                            {selectedAward.avgRoll !== null
                              ? `${selectedAward.avgRoll} / 20`
                              : '观战吃瓜'}
                          </p>
                        </div>

                        <div className="space-y-1.5">
                          <p className="text-xs font-semibold text-rose-400">
                            主持毒舌评语
                          </p>
                          <p className="font-editorial text-sm leading-relaxed text-[#E6E8EE]">
                            {selectedAward.roastCommentary}
                          </p>
                        </div>

                        <div className="bg-[#14171F] border border-white/[0.08] rounded-lg p-4 space-y-1">
                          <p className="text-[11px] text-[#8E96A6]">个人名场面金句</p>
                          <p className="font-editorial text-sm font-semibold text-[#F3F4F6] leading-relaxed">
                            “{selectedAward.highlightQuote}”
                          </p>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-white/[0.08] text-[11px] text-[#8E96A6]">
                          <span>高自由度 AI 轻跑团小说接龙</span>
                          <span className="px-2 py-0.5 border border-rose-500 text-rose-400 font-editorial font-bold">
                            结案
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={handleDownloadCard}
                        className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#0F1115] bg-amber-400 hover:bg-amber-300 rounded-md whitespace-nowrap cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        导出战报图片 (PNG)
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyCardCopy}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-medium text-[#E6E8EE] bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.12] rounded-md whitespace-nowrap cursor-pointer"
                      >
                        {copiedCardText ? (
                          <>
                            <Check className="w-4 h-4 text-emerald-400" />
                            已复制文案
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4" />
                            复制文案
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}

      {/* Tab 2: Full Novel Reader Mode */}
      {activeTab === 'reader' && (
        <article
          data-testid="novel-reader"
          className="max-w-[780px] mx-auto bg-[#161920] border border-white/[0.08] rounded-xl p-7 sm:p-11 space-y-8"
        >
          <header className="border-b border-white/[0.08] pb-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-[#0F1115] rounded-md border border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setIncludeGmInReader(false)}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                    !includeGmInReader
                      ? 'bg-[#E6E8EE] text-[#0F1115]'
                      : 'text-[#8E96A6] hover:text-white'
                  }`}
                >
                  纯享小说版
                </button>
                <button
                  type="button"
                  onClick={() => setIncludeGmInReader(true)}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                    includeGmInReader
                      ? 'bg-[#E6E8EE] text-[#0F1115]'
                      : 'text-[#8E96A6] hover:text-white'
                  }`}
                >
                  含跑团骰子实录
                </button>
              </div>

              <button
                type="button"
                onClick={handleExportTxt}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#E6E8EE] bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.12] rounded-md whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                导出全文 TXT
              </button>
            </div>

            <div className="space-y-2 pt-2">
              <h1 className="font-editorial text-3xl font-bold text-[#F3F4F6]">
                《{finale?.absurdTitle || session.title}》
              </h1>
              <p className="text-xs text-[#8E96A6]">
                {session.genreName} · 共同作者：
                {session.participants.map((p) => p.name).join('、')} · 全文{' '}
                {stats.totalWords} 字
              </p>
            </div>
          </header>

          <div className="space-y-6 font-editorial text-[16.5px] leading-[2] text-[#E6E8EE]">
            <p className="whitespace-pre-wrap">{session.prologue}</p>

            {session.turns.map((turn) => (
              <div key={turn.id} className="space-y-4">
                {includeGmInReader && (
                  <p className="font-sans text-xs text-[#8E96A6] border-t border-white/[0.07] pt-4">
                    第 {turn.turnNumber} 回合 · {turn.authorName} · 条件卡「
                    {turn.conditionCard.prompt}」
                  </p>
                )}
                <p className="whitespace-pre-wrap">{turn.playerText}</p>
                {includeGmInReader && (
                  <p className="font-sans text-xs text-amber-400 font-mono tabular-nums">
                    [AI 主持判定 · D20 = {turn.gmOutcome.roll} ·{' '}
                    {turn.gmOutcome.tierLabel} ·{' '}
                    {turn.gmOutcome.cardIntegrated ? '已自然融入' : '未触发词卡'}]
                  </p>
                )}
                <p className="whitespace-pre-wrap text-[#CBD0DC]">
                  {turn.gmOutcome.gmContinuation}
                </p>
                {turn.gmOutcome.criticalTwist && (
                  <p className="whitespace-pre-wrap text-rose-200/95">
                    {turn.gmOutcome.criticalTwist}
                  </p>
                )}
              </div>
            ))}
          </div>

          <footer className="border-t border-white/[0.08] pt-6 text-center text-xs text-[#6F7788]">
            —— 全书完 · 骰笔奇谭暗夜接龙档案 ——
          </footer>
        </article>
      )}
    </main>
  );
}
