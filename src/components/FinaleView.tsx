import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  FileCode2,
  FileText,
  RefreshCw,
} from 'lucide-react';
import { computeSessionStats, exportNovelText } from '../game/engine';
import type { StorySession } from '../types/story';
import { formatDefectAwardTag } from '../utils/ideFormat';
import { downloadAwardCardPng } from '../utils/shareCardCanvas';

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
  const [activeTab, setActiveTab] = useState<'report' | 'transcript'>('report');
  const [includeEngineLogs, setIncludeEngineLogs] = useState<boolean>(false);
  const [selectedParticipantId, setSelectedParticipantId] = useState<string>(
    session.participants[0]?.id ?? ''
  );
  const [copiedCardText, setCopiedCardText] = useState<boolean>(false);

  const finale = session.finale;
  const stats = computeSessionStats(session.prologue, session.turns);

  const selectedIndex = Math.max(
    0,
    finale?.awards.findIndex((a) => a.participantId === selectedParticipantId) ?? 0
  );
  const selectedAward =
    finale?.awards[selectedIndex] ?? finale?.awards[0] ?? null;

  const handleExportTxt = () => {
    const content = exportNovelText(session, includeEngineLogs);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${finale?.absurdTitle || session.title}_transcript.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyCardCopy = () => {
    if (!finale || !selectedAward) return;
    const bugTag = formatDefectAwardTag(selectedAward.awardTitle, selectedIndex);
    const text = [
      `[app-core :: AuditReport.md]`,
      `Release Alias: ${finale.absurdTitle}`,
      `Assignee: ${selectedAward.participantName} -> ${bugTag}`,
      `QA Review: ${selectedAward.roastCommentary}`,
      `Evidence: “${selectedAward.highlightQuote}”`,
    ].join('\n');
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedCardText(true);
    window.setTimeout(() => setCopiedCardText(false), 1800);
  };

  const handleDownloadCard = () => {
    if (!finale || !selectedAward) return;
    downloadAwardCardPng(
      finale,
      selectedAward,
      selectedIndex,
      session.roomCode,
      stats.turnCount
    );
  };

  return (
    <main className="flex-1 min-h-0 overflow-y-auto ide-scroll bg-[#1E1F22] px-4 sm:px-6 py-5">
      <div className="max-w-[1080px] mx-auto space-y-5">
        {/* Sub-Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#393B40]">
          <div className="flex items-center gap-1 p-0.5 bg-[#2B2D30] border border-[#393B40] rounded">
            <button
              type="button"
              onClick={() => setActiveTab('report')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'report'
                  ? 'bg-[#2E436E] text-[#DFE1E5]'
                  : 'text-[#9DA0A8] hover:text-[#DFE1E5]'
              }`}
            >
              <FileText className="w-3.5 h-3.5 text-[#6AAB73]" />
              <span>AuditReport.md (验收复盘)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('transcript')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'transcript'
                  ? 'bg-[#2E436E] text-[#DFE1E5]'
                  : 'text-[#9DA0A8] hover:text-[#DFE1E5]'
              }`}
            >
              <FileCode2 className="w-3.5 h-3.5 text-[#56A8F5]" />
              <span>StoryTranscript.txt (全文归档)</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onReturnToStage}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono text-[#BCBEC4] bg-[#2B2D30] hover:bg-[#35373B] border border-[#393B40] rounded whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to StorySession.kt</span>
            </button>
            <button
              type="button"
              onClick={onStartNewGame}
              className="px-3.5 py-1.5 text-xs font-mono font-semibold text-[#1E1F22] bg-[#6AAB73] hover:bg-[#5E9B67] rounded whitespace-nowrap cursor-pointer"
            >
              New Session
            </button>
          </div>
        </div>

        {/* Tab 1: QA Audit & Code Review Report */}
        {activeTab === 'report' && (
          <div className="space-y-5">
            {isGenerating ? (
              <div className="bg-[#2B2D30] border border-[#393B40] rounded-md p-10 text-center space-y-2">
                <p className="font-mono text-sm font-semibold text-[#DFE1E5]">
                  &gt; Task :app-core:generateAuditReport RUNNING...
                </p>
                <p className="text-xs text-[#868A91]">
                  正在扫描全量提交记录，提炼翻车现场、缺陷标签与代码复盘毒舌评语…
                </p>
              </div>
            ) : errorMessage ? (
              <div
                role="alert"
                className="bg-[#2B2D30] border border-[#F75464]/50 rounded-md p-6 space-y-3"
              >
                <p className="font-mono text-sm font-semibold text-[#F75464]">
                  E/AuditReport: 验收复盘报告生成失败
                </p>
                <p className="text-xs text-[#BCBEC4]">{errorMessage}</p>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onRegenerateFinale}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-mono font-semibold text-[#DFE1E5] bg-[#2E436E] hover:bg-[#365184] border border-[#45639E] rounded cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry Build</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('transcript')}
                    className="px-3.5 py-1.5 text-xs font-mono text-[#BCBEC4] bg-[#1E1F22] border border-[#393B40] rounded cursor-pointer"
                  >
                    查看全文归档
                  </button>
                </div>
              </div>
            ) : !finale ? (
              <div className="bg-[#2B2D30] border border-[#393B40] rounded-md p-8 text-center space-y-3">
                <h1 className="font-mono text-base font-semibold text-[#DFE1E5]">
                  AuditReport.md 尚未生成
                </h1>
                <p className="text-xs text-[#868A91]">
                  点击下方按钮，基于全部 {stats.turnCount} 条流转记录生成测试验收与代码复盘报告。
                </p>
                <button
                  type="button"
                  onClick={onRegenerateFinale}
                  className="px-4 py-2 text-xs font-mono font-semibold text-[#1E1F22] bg-[#6AAB73] hover:bg-[#5E9B67] rounded cursor-pointer"
                >
                  Export QA Report
                </button>
              </div>
            ) : (
              <>
                {/* Report Summary Header Card */}
                <section className="bg-[#2B2D30] border border-[#393B40] rounded-md p-5 sm:p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#868A91] border-b border-[#393B40] pb-3">
                    <span>
                      # 测试验收与代码复盘报告 · branch: room/{session.roomCode} · 原标题《{session.title}》
                    </span>
                    <button
                      type="button"
                      onClick={onRegenerateFinale}
                      className="inline-flex items-center gap-1 text-[#56A8F5] hover:text-[#7BBBF7] cursor-pointer whitespace-nowrap"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Re-run Audit</span>
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-mono text-[#6AAB73]">
                      RELEASE_SUMMARY_TITLE
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-bold text-[#DFE1E5] tracking-tight">
                      《{finale.absurdTitle}》
                    </h1>
                    <p className="text-sm text-[#E0AF68] font-medium">
                      // {finale.subtitle}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-4 border-t border-[#393B40]">
                    <div className="lg:col-span-8 space-y-2">
                      <p className="text-[11px] font-mono uppercase tracking-wider text-[#868A91]">
                        ## 迭代剧情复盘摘要
                      </p>
                      <p className="text-[14px] leading-[1.85] text-[#DFE1E5]">
                        {finale.plotSummary}
                      </p>
                      <p className="text-xs font-mono text-[#868A91] pt-1">
                        &gt; Climax Checkpoint: {finale.climaxNote}
                      </p>
                    </div>

                    <div className="lg:col-span-4 grid grid-cols-2 gap-3 border-t lg:border-t-0 lg:border-l border-[#393B40] pt-4 lg:pt-0 lg:pl-5 content-start">
                      <div className="rounded bg-[#1E1F22] border border-[#393B40] p-2.5">
                        <p className="text-[11px] font-mono text-[#868A91]">Commits</p>
                        <p className="font-mono text-xl font-semibold text-[#DFE1E5] tabular-nums">
                          {stats.turnCount}
                        </p>
                      </div>
                      <div className="rounded bg-[#1E1F22] border border-[#393B40] p-2.5">
                        <p className="text-[11px] font-mono text-[#868A91]">Chars</p>
                        <p className="font-mono text-xl font-semibold text-[#DFE1E5] tabular-nums">
                          {stats.totalWords}
                        </p>
                      </div>
                      <div className="rounded bg-[#1E1F22] border border-[#393B40] p-2.5">
                        <p className="text-[11px] font-mono text-[#868A91]">Avg D20</p>
                        <p className="font-mono text-xl font-semibold text-[#6AAB73] tabular-nums">
                          {stats.averageRoll ?? '—'}
                        </p>
                      </div>
                      <div className="rounded bg-[#1E1F22] border border-[#393B40] p-2.5">
                        <p className="text-[11px] font-mono text-[#868A91]">P0 Crashes</p>
                        <p className="font-mono text-xl font-semibold text-[#F75464] tabular-nums">
                          {stats.critFailCount}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Iconic Quotes as Log Snippets */}
                  {finale.iconicQuotes.length > 0 && (
                    <div className="pt-4 border-t border-[#393B40] space-y-2.5">
                      <p className="text-[11px] font-mono uppercase tracking-wider text-[#868A91]">
                        ## 关键日志摘录 (Highlighted Snippets)
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        {finale.iconicQuotes.map((q, idx) => (
                          <blockquote
                            key={`${q.speaker}-${idx}`}
                            className="rounded bg-[#1E1F22] border border-[#393B40] p-3.5 space-y-1.5"
                          >
                            <p className="text-xs leading-relaxed text-[#DFE1E5]">
                              “{q.quote}”
                            </p>
                            <footer className="text-[11px] font-mono text-[#868A91]">
                              // {q.speaker} · {q.context}
                            </footer>
                          </blockquote>
                        ))}
                      </div>
                    </div>
                  )}
                </section>

                {/* Member Defect Tags Table + Exportable Darcula QA Card */}
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  <div className="lg:col-span-7 space-y-3">
                    <div>
                      <h2 className="font-mono text-sm font-semibold text-[#DFE1E5]">
                        ## 成员缺陷标签与复盘评定 (QA Defect Tags)
                      </h2>
                      <p className="text-xs text-[#868A91] mt-0.5">
                        点击任意成员行，右侧同步切换可导出的个人 QA 复盘报告卡片。
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      {finale.awards.map((award, idx) => {
                        const isSelected =
                          selectedAward?.participantId === award.participantId;
                        const defectTag = formatDefectAwardTag(
                          award.awardTitle,
                          idx
                        );
                        const isCriticalTag = defectTag.startsWith('[P0-');
                        const isWarnTag =
                          defectTag.startsWith('[WontFix-') ||
                          defectTag.startsWith('[P1-');

                        return (
                          <button
                            key={award.participantId}
                            type="button"
                            data-testid={`award-row-${idx}`}
                            onClick={() =>
                              setSelectedParticipantId(award.participantId)
                            }
                            className={`w-full text-left bg-[#2B2D30] rounded-md p-4 transition-colors cursor-pointer space-y-2 ${
                              isSelected
                                ? 'border border-[#3574F0] bg-[#262D3B]'
                                : 'border border-[#393B40] hover:border-[#565A62]'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`px-2 py-0.5 rounded font-mono text-xs font-semibold border ${
                                    isCriticalTag
                                      ? 'bg-[#402327] text-[#F75464] border-[#F75464]/50'
                                      : isWarnTag
                                      ? 'bg-[#3D3322] text-[#E0AF68] border-[#E0AF68]/45'
                                      : 'bg-[#253629] text-[#6AAB73] border-[#6AAB73]/45'
                                  }`}
                                >
                                  {defectTag}
                                </span>
                                <span className="text-sm font-semibold text-[#DFE1E5]">
                                  {award.participantName}
                                </span>
                              </div>
                              <span className="text-[11px] font-mono text-[#868A91] tabular-nums">
                                {award.participantKind === 'ai' ? 'MockBot' : 'Member'} ·{' '}
                                {award.turnsCount} commits
                                {award.avgRoll !== null ? ` · avg ${award.avgRoll}` : ''}
                              </span>
                            </div>

                            <p className="text-[13px] text-[#BCBEC4] leading-relaxed">
                              {award.roastCommentary}
                            </p>
                            <p className="text-xs font-mono text-[#868A91]">
                              evidence: “{award.highlightQuote}”
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Exportable Darcula QA Report Preview */}
                  {selectedAward && (
                    <div className="lg:col-span-5 space-y-3 lg:sticky lg:top-4">
                      <h2 className="font-mono text-sm font-semibold text-[#DFE1E5]">
                        ## 导出预览 (PNG / Copy)
                      </h2>

                      <div
                        data-testid="share-award-card"
                        className="bg-[#1E1F22] border border-[#393B40] rounded-md overflow-hidden"
                      >
                        <div className="h-1 w-full bg-[#6AAB73]" />
                        <div className="p-5 space-y-4">
                          <div className="flex items-center justify-between text-[11px] font-mono text-[#868A91] border-b border-[#393B40] pb-2.5">
                            <span>app-core :: AuditReport.md</span>
                            <span>
                              room/{session.roomCode} · {stats.turnCount} commits
                            </span>
                          </div>

                          <div className="space-y-1">
                            <p className="text-lg font-bold text-[#DFE1E5] leading-snug">
                              《{finale.absurdTitle}》
                            </p>
                            <p className="text-xs font-mono text-[#E0AF68]">
                              // {finale.subtitle}
                            </p>
                          </div>

                          <div className="bg-[#2B2D30] border border-[#393B40] rounded p-4 space-y-2">
                            <p className="text-[11px] font-mono text-[#56A8F5]">
                              assignee: {selectedAward.participantName} (
                              {selectedAward.participantKind === 'ai'
                                ? 'MockBot'
                                : 'Member'}
                              )
                            </p>
                            <p className="font-mono text-lg font-bold text-[#F75464]">
                              {formatDefectAwardTag(
                                selectedAward.awardTitle,
                                selectedIndex
                              )}
                            </p>
                            <p className="font-mono text-[11px] text-[#868A91] tabular-nums">
                              commits={selectedAward.turnsCount} · avg_score=
                              {selectedAward.avgRoll !== null
                                ? `${selectedAward.avgRoll}/20`
                                : 'N/A'}
                            </p>
                          </div>

                          <div className="space-y-1">
                            <p className="text-[11px] font-mono text-[#6AAB73]">
                              // QA 毒舌复盘评语
                            </p>
                            <p className="text-xs leading-relaxed text-[#DFE1E5]">
                              {selectedAward.roastCommentary}
                            </p>
                          </div>

                          <div className="bg-[#2B2D30] border border-[#393B40] rounded p-3 space-y-1">
                            <p className="text-[10px] font-mono text-[#868A91]">
                              STACK_TRACE_QUOTE
                            </p>
                            <p className="text-xs text-[#DFE1E5] leading-relaxed">
                              “{selectedAward.highlightQuote}”
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={handleDownloadCard}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-mono font-semibold text-[#1E1F22] bg-[#6AAB73] hover:bg-[#5E9B67] rounded whitespace-nowrap cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Export PNG Report</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleCopyCardCopy}
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-mono text-[#DFE1E5] bg-[#2B2D30] hover:bg-[#35373B] border border-[#393B40] rounded whitespace-nowrap cursor-pointer"
                        >
                          {copiedCardText ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#6AAB73]" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy Text</span>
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

        {/* Tab 2: Full Transcript Reader */}
        {activeTab === 'transcript' && (
          <article
            data-testid="novel-reader"
            className="max-w-[780px] mx-auto bg-[#2B2D30] border border-[#393B40] rounded-md p-6 sm:p-8 space-y-6"
          >
            <header className="border-b border-[#393B40] pb-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 p-0.5 bg-[#1E1F22] rounded border border-[#393B40]">
                  <button
                    type="button"
                    onClick={() => setIncludeEngineLogs(false)}
                    className={`px-2.5 py-1 text-xs font-mono rounded transition-colors cursor-pointer ${
                      !includeEngineLogs
                        ? 'bg-[#2E436E] text-[#DFE1E5]'
                        : 'text-[#868A91] hover:text-[#DFE1E5]'
                    }`}
                  >
                    Clean Prose
                  </button>
                  <button
                    type="button"
                    onClick={() => setIncludeEngineLogs(true)}
                    className={`px-2.5 py-1 text-xs font-mono rounded transition-colors cursor-pointer ${
                      includeEngineLogs
                        ? 'bg-[#2E436E] text-[#DFE1E5]'
                        : 'text-[#868A91] hover:text-[#DFE1E5]'
                    }`}
                  >
                    With Logcat Traces
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleExportTxt}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono text-[#DFE1E5] bg-[#1E1F22] hover:bg-[#35373B] border border-[#393B40] rounded cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export .txt</span>
                </button>
              </div>

              <div className="space-y-1">
                <h1 className="text-2xl font-bold text-[#DFE1E5]">
                  《{finale?.absurdTitle || session.title}》
                </h1>
                <p className="text-xs font-mono text-[#868A91]">
                  Contributors: {session.participants.map((p) => p.name).join(', ')} ·{' '}
                  {stats.totalWords} chars
                </p>
              </div>
            </header>

            <div className="space-y-5 text-[15px] leading-[1.9] text-[#DFE1E5]">
              <p className="whitespace-pre-wrap">{session.prologue}</p>

              {session.turns.map((turn) => (
                <div key={turn.id} className="space-y-3">
                  {includeEngineLogs && (
                    <p className="font-mono text-xs text-[#868A91] border-t border-[#393B40] pt-3">
                      // Commit #{turn.turnNumber} · {turn.authorName} · Assert「
                      {turn.conditionCard.prompt}」
                    </p>
                  )}
                  <p className="whitespace-pre-wrap">{turn.playerText}</p>
                  {includeEngineLogs && (
                    <p className="font-mono text-xs text-[#6AAB73]">
                      I/DiceEngine [{turn.gmOutcome.roll}/20] ·{' '}
                      {turn.gmOutcome.cardIntegrated ? 'ASSERT_PASS' : 'ASSERT_FAIL'}
                    </p>
                  )}
                  <p className="whitespace-pre-wrap text-[#BCBEC4]">
                    {turn.gmOutcome.gmContinuation}
                  </p>
                  {turn.gmOutcome.criticalTwist && (
                    <p className="whitespace-pre-wrap text-[#F75464]/95">
                      {turn.gmOutcome.criticalTwist}
                    </p>
                  )}
                </div>
              ))}
            </div>

            <footer className="border-t border-[#393B40] pt-4 text-center text-xs font-mono text-[#7A7E85]">
              // EOF — app-core/StoryTranscript.txt
            </footer>
          </article>
        )}
      </div>
    </main>
  );
}
