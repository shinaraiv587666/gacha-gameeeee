import type { FinaleReport, ParticipantAward } from '../types/story';
import { formatDefectAwardTag } from './ideFormat';

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const lines: string[] = [];
  let current = '';
  for (const ch of text) {
    if (ch === '\n') {
      lines.push(current);
      current = '';
      continue;
    }
    const next = current + ch;
    if (ctx.measureText(next).width > maxWidth && current.length > 0) {
      lines.push(current);
      current = ch;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function downloadAwardCardPng(
  finale: FinaleReport,
  award: ParticipantAward,
  awardIndex: number,
  roomCode: string,
  totalTurns: number
): void {
  const width = 900;
  const height = 1180;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const defectTag = formatDefectAwardTag(award.awardTitle, awardIndex);

  // Android Studio Darcula Canvas (#1E1F22)
  ctx.fillStyle = '#1E1F22';
  ctx.fillRect(0, 0, width, height);

  // Outer panel frame (#2B2D30 header + #393B40 border)
  ctx.fillStyle = '#2B2D30';
  ctx.fillRect(42, 42, width - 84, 62);
  ctx.fillStyle = '#6AAB73';
  ctx.fillRect(42, 42, width - 84, 4);

  ctx.strokeStyle = '#393B40';
  ctx.lineWidth = 2;
  ctx.strokeRect(42, 42, width - 84, height - 84);

  // Header metadata
  ctx.fillStyle = '#DFE1E5';
  ctx.font = '600 20px "JetBrains Mono", monospace';
  ctx.fillText('app-core — AuditReport.md [Android Studio]', 76, 82);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#6AAB73';
  ctx.fillText(`room/${roomCode} · ${totalTurns} commits`, width - 76, 82);
  ctx.textAlign = 'left';

  // Release title
  ctx.fillStyle = '#6AAB73';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText('RELEASE_SUMMARY_TITLE', 80, 158);

  ctx.fillStyle = '#DFE1E5';
  ctx.font = '700 40px "Noto Sans SC", sans-serif';
  const titleLines = wrapLines(ctx, `《${finale.absurdTitle}》`, width - 160);
  let y = 216;
  for (const line of titleLines.slice(0, 2)) {
    ctx.fillText(line, 80, y);
    y += 54;
  }

  ctx.fillStyle = '#E0AF68';
  ctx.font = '500 22px "JetBrains Mono", "Noto Sans SC", sans-serif';
  ctx.fillText(`// ${finale.subtitle}`, 80, y + 6);

  // Defect Tag Panel
  y += 52;
  ctx.fillStyle = '#2B2D30';
  ctx.fillRect(80, y, width - 160, 232);
  ctx.strokeStyle = '#393B40';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(80, y, width - 160, 232);

  ctx.fillStyle = '#56A8F5';
  ctx.font = '600 22px "JetBrains Mono", "Noto Sans SC", sans-serif';
  ctx.fillText(
    `assignee: ${award.participantName} (${
      award.participantKind === 'ai' ? 'MockBot' : 'Member'
    })`,
    116,
    y + 56
  );

  ctx.fillStyle = '#F75464';
  ctx.font = '700 44px "JetBrains Mono", "Noto Sans SC", sans-serif';
  ctx.fillText(defectTag, 114, y + 134);

  ctx.fillStyle = '#868A91';
  ctx.font = '500 20px "JetBrains Mono", monospace';
  const statsLine = `commits=${award.turnsCount}  |  avg_d20=${
    award.avgRoll !== null ? `${award.avgRoll}/20` : 'N/A'
  }`;
  ctx.fillText(statsLine, 116, y + 192);

  // QA Roast Commentary
  y += 290;
  ctx.fillStyle = '#6AAB73';
  ctx.font = '600 20px "JetBrains Mono", "Noto Sans SC", sans-serif';
  ctx.fillText('// QA 验收复盘评语', 80, y);

  y += 42;
  ctx.fillStyle = '#DFE1E5';
  ctx.font = '400 25px "Noto Sans SC", sans-serif';
  const roastLines = wrapLines(ctx, award.roastCommentary, width - 160);
  for (const line of roastLines.slice(0, 5)) {
    ctx.fillText(line, 80, y);
    y += 40;
  }

  // Stack Trace Quote Box
  y += 28;
  ctx.fillStyle = '#2B2D30';
  ctx.fillRect(80, y, width - 160, 168);
  ctx.strokeStyle = '#393B40';
  ctx.lineWidth = 1;
  ctx.strokeRect(80, y, width - 160, 168);

  ctx.fillStyle = '#868A91';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText('STACK_TRACE_EVIDENCE', 112, y + 42);

  ctx.fillStyle = '#DFE1E5';
  ctx.font = '500 24px "Noto Sans SC", sans-serif';
  const quoteLines = wrapLines(ctx, `“${award.highlightQuote}”`, width - 224);
  let qy = y + 88;
  for (const line of quoteLines.slice(0, 2)) {
    ctx.fillText(line, 112, qy);
    qy += 38;
  }

  // Bottom Status Bar Strip
  ctx.fillStyle = '#2B2D30';
  ctx.fillRect(42, height - 92, width - 84, 50);
  ctx.strokeStyle = '#393B40';
  ctx.beginPath();
  ctx.moveTo(42, height - 92);
  ctx.lineTo(width - 42, height - 92);
  ctx.stroke();

  ctx.fillStyle = '#868A91';
  ctx.font = '500 18px "JetBrains Mono", monospace';
  ctx.fillText('main | UTF-8 | LF | Kotlin | QA Audit Passed', 76, height - 60);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#6AAB73';
  ctx.fillText('BUILD SUCCESSFUL', width - 76, height - 60);
  ctx.textAlign = 'left';

  const link = document.createElement('a');
  link.download = `AuditReport_${award.participantName}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
