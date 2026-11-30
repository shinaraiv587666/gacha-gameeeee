import type { FinaleReport, ParticipantAward } from '../types/story';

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
  genreName: string,
  totalTurns: number
): void {
  const width = 900;
  const height = 1220;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Midnight Noir Tabletop Canvas
  ctx.fillStyle = '#0F1115';
  ctx.fillRect(0, 0, width, height);

  // Subtle top crimson glow accent
  const topGrad = ctx.createLinearGradient(0, 0, width, 0);
  topGrad.addColorStop(0, '#E53E3E');
  topGrad.addColorStop(0.5, '#F59E0B');
  topGrad.addColorStop(1, '#E53E3E');
  ctx.fillStyle = topGrad;
  ctx.fillRect(42, 42, width - 84, 4);

  // Outer & Inner frames
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(42, 42, width - 84, height - 84);

  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  ctx.strokeRect(54, 54, width - 108, height - 108);

  // Header metadata
  ctx.fillStyle = '#98A0B0';
  ctx.font = '500 22px "Noto Sans SC", sans-serif';
  ctx.fillText('骰笔奇谭 · 暗夜结案战报', 92, 118);

  ctx.textAlign = 'right';
  ctx.fillText(`${genreName} · 共 ${totalTurns} 回合`, width - 92, 118);
  ctx.textAlign = 'left';

  // Horizontal rule
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.beginPath();
  ctx.moveTo(92, 144);
  ctx.lineTo(width - 92, 144);
  ctx.stroke();

  // Absurd book title
  ctx.fillStyle = '#E6E8EE';
  ctx.font = '700 44px "Noto Serif SC", Georgia, serif';
  const titleLines = wrapLines(ctx, `《${finale.absurdTitle}》`, width - 184);
  let y = 216;
  for (const line of titleLines.slice(0, 2)) {
    ctx.fillText(line, 92, y);
    y += 58;
  }

  ctx.fillStyle = '#F59E0B';
  ctx.font = '400 24px "Noto Sans SC", sans-serif';
  ctx.fillText(finale.subtitle, 92, y + 6);

  // Noir award dossier card
  y += 58;
  ctx.fillStyle = '#161920';
  ctx.fillRect(92, y, width - 184, 240);
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(92, y, width - 184, 240);

  ctx.fillStyle = '#F59E0B';
  ctx.font = '600 22px "Noto Sans SC", sans-serif';
  ctx.fillText(
    `${award.participantName} · ${award.participantKind === 'ai' ? 'AI 队友' : '真人玩家'}`,
    128,
    y + 56
  );

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 54px "Noto Serif SC", Georgia, serif';
  ctx.fillText(`「${award.awardTitle}」`, 124, y + 138);

  ctx.fillStyle = '#98A0B0';
  ctx.font = '500 22px "JetBrains Mono", monospace';
  const statsLine = `执笔 ${award.turnsCount} 回合  ·  平均掷骰 ${
    award.avgRoll !== null ? `${award.avgRoll} / 20` : '观战吃瓜'
  }`;
  ctx.fillText(statsLine, 128, y + 198);

  // Roast commentary
  y += 302;
  ctx.fillStyle = '#F43F5E';
  ctx.font = '600 22px "Noto Sans SC", sans-serif';
  ctx.fillText('主持毒舌评语', 92, y);

  y += 46;
  ctx.fillStyle = '#E6E8EE';
  ctx.font = '400 27px "Noto Serif SC", Georgia, serif';
  const roastLines = wrapLines(ctx, award.roastCommentary, width - 184);
  for (const line of roastLines.slice(0, 5)) {
    ctx.fillText(line, 92, y);
    y += 42;
  }

  // Highlight quote box
  y += 28;
  ctx.fillStyle = '#14171D';
  ctx.fillRect(92, y, width - 184, 176);
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.lineWidth = 1;
  ctx.strokeRect(92, y, width - 184, 176);

  ctx.fillStyle = '#98A0B0';
  ctx.font = '500 20px "Noto Sans SC", sans-serif';
  ctx.fillText('个人名场面金句', 124, y + 44);

  ctx.fillStyle = '#F3F4F6';
  ctx.font = '600 26px "Noto Serif SC", Georgia, serif';
  const quoteLines = wrapLines(ctx, `“${award.highlightQuote}”`, width - 248);
  let qy = y + 92;
  for (const line of quoteLines.slice(0, 2)) {
    ctx.fillText(line, 124, qy);
    qy += 40;
  }

  // Footer stamp
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.beginPath();
  ctx.moveTo(92, height - 128);
  ctx.lineTo(width - 92, height - 128);
  ctx.stroke();

  ctx.fillStyle = '#98A0B0';
  ctx.font = '400 20px "Noto Sans SC", sans-serif';
  ctx.fillText('高自由度 AI 轻跑团小说接龙 · 暗夜结案档案', 92, height - 84);

  // Crimson stamp
  ctx.strokeStyle = '#E53E3E';
  ctx.lineWidth = 3;
  ctx.strokeRect(width - 166, height - 116, 74, 46);
  ctx.fillStyle = '#F43F5E';
  ctx.font = '700 22px "Noto Serif SC", serif';
  ctx.fillText('结案', width - 151, height - 85);

  const link = document.createElement('a');
  link.download = `骰笔奇谭_${award.participantName}_离谱战报.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
