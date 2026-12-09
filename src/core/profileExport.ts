import { buildCategoryMap, getCategoryDef } from './registry';
import { computePackArchetype } from './pipelineEngine';
import type {
  LineChartWidgetData,
  ProfileSession,
  WheelDefinition,
  WheelPackPlugin,
} from './types';

/**
 * Domain-agnostic Markdown exporter driven purely by WheelPackPlugin metadata.
 */
export function formatSessionMarkdown(
  pack: WheelPackPlugin,
  session: ProfileSession,
  wheels: WheelDefinition[]
): string {
  const catMap = buildCategoryMap(pack.categories);
  const arch = computePackArchetype(pack, wheels, session.records);
  const lines: string[] = [];
  lines.push(`# ${session.name} · 「${arch.title}」`);
  lines.push(`> ${pack.name} · ${arch.subtitle} — ${arch.summary}`);
  lines.push('');
  if (arch.tags.length) {
    lines.push(`标签：${arch.tags.map((t) => `#${t}`).join(' ')}`);
    lines.push('');
  }

  const byCat = new Map<string, Array<{ title: string; value: string; note?: string }>>();
  for (const w of wheels) {
    const rec = session.records[w.id];
    if (!rec || rec.skipped || rec.results.length === 0) continue;
    const list = byCat.get(w.category) || [];
    list.push({
      title: rec.wheelTitle,
      value: rec.results.join('、'),
      note: rec.rerollCount ? `（重抽 ${rec.rerollCount} 次）` : undefined,
    });
    byCat.set(w.category, list);
  }

  const cats = Array.from(byCat.keys()).sort(
    (a, b) => getCategoryDef(catMap, a).order - getCategoryDef(catMap, b).order
  );
  for (const catId of cats) {
    lines.push(`## ${getCategoryDef(catMap, catId).label}`);
    for (const item of byCat.get(catId)!) {
      lines.push(`- **${item.title}**：${item.value}${item.note || ''}`);
    }
    lines.push('');
  }
  lines.push('---');
  lines.push(`由 青春转盘 SpinHigh（${pack.name}）生成 · ${new Date(session.updatedAt).toLocaleString('zh-CN')}`);
  return lines.join('\n');
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

/**
 * Domain-agnostic high-DPI vertical PNG card exporter.
 * Automatically renders any Pack's `lineChart` widget if >= 2 points exist.
 */
export function exportSessionPng(
  pack: WheelPackPlugin,
  session: ProfileSession,
  wheels: WheelDefinition[],
  topStripColors: readonly string[] = [
    '#E53F45', '#F5AE09', '#8FD94A', '#22D488',
    '#19CED8', '#4F83E8', '#9B4AEE', '#E146B0',
  ]
): void {
  const catMap = buildCategoryMap(pack.categories);
  const arch = computePackArchetype(pack, wheels, session.records);
  const widgets = pack.buildProfileWidgets?.({ wheels, records: session.records }) ?? [];
  const lineWidget = widgets.find(
    (w): w is LineChartWidgetData => w.kind === 'lineChart' && w.points.length >= 2
  );

  const grouped: Array<{
    catId: string;
    label: string;
    color: string;
    bg: string;
    items: Array<{ title: string; value: string; dot: string }>;
  }> = [];

  const catIds = Array.from(new Set(wheels.map((w) => w.category))).sort(
    (a, b) => getCategoryDef(catMap, a).order - getCategoryDef(catMap, b).order
  );

  for (const catId of catIds) {
    const def = getCategoryDef(catMap, catId);
    const items: Array<{ title: string; value: string; dot: string }> = [];
    for (const w of wheels) {
      if (w.category !== catId) continue;
      const rec = session.records[w.id];
      if (!rec || rec.skipped || !rec.results.length) continue;
      items.push({
        title: rec.wheelTitle.replace(/\([^)]*\)|（[^）]*）/g, '').trim() || rec.wheelTitle,
        value: rec.results.join(' / '),
        dot: rec.colors[0] || def.color,
      });
    }
    if (items.length > 0) {
      grouped.push({ catId, label: def.label, color: def.color, bg: def.bg, items });
    }
  }

  const W = 900;
  const pad = 44;

  let totalH = 260;
  if (lineWidget) totalH += 225;
  for (const g of grouped) {
    const rows = Math.ceil(g.items.length / 2);
    totalH += 56 + rows * 58 + 24;
  }
  totalH += 90;

  const canvas = document.createElement('canvas');
  canvas.width = W * 2;
  canvas.height = totalH * 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(2, 2);

  ctx.fillStyle = '#F7F8FA';
  ctx.fillRect(0, 0, W, totalH);

  const segW = W / Math.max(1, topStripColors.length);
  topStripColors.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(i * segW, 0, segW + 1, 8);
  });

  // Hero card
  let y = 34;
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(15, 23, 42, 0.06)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 6;
  drawRoundedRect(ctx, pad, y, W - pad * 2, 198, 22);
  ctx.fill();
  ctx.shadowColor = 'transparent';

  const badgeText = `SpinHigh · ${pack.name}`;
  ctx.font = '600 13px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
  const badgeW = Math.min(340, ctx.measureText(badgeText).width + 26);
  ctx.fillStyle = arch.accentColor + '18';
  drawRoundedRect(ctx, pad + 28, y + 26, badgeW, 30, 15);
  ctx.fill();
  ctx.fillStyle = arch.accentColor;
  ctx.fillText(badgeText, pad + 41, y + 46);

  ctx.fillStyle = '#111827';
  ctx.font = '800 36px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
  ctx.fillText(`「${arch.title}」`, pad + 24, y + 104);

  const titleW = ctx.measureText(`「${arch.title}」`).width;
  ctx.fillStyle = '#6B7280';
  ctx.font = '500 16px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
  ctx.fillText(session.name, pad + 34 + titleW, y + 102);

  ctx.fillStyle = '#4B5563';
  ctx.font = '400 15px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
  ctx.fillText(arch.summary.slice(0, 50), pad + 28, y + 138);

  let tx = pad + 28;
  ctx.font = '500 13px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
  for (const tag of arch.tags.slice(0, 6)) {
    const tw = ctx.measureText(tag).width + 22;
    if (tx + tw > W - pad - 24) break;
    ctx.fillStyle = '#F3F4F6';
    drawRoundedRect(ctx, tx, y + 154, tw, 26, 13);
    ctx.fill();
    ctx.fillStyle = '#374151';
    ctx.fillText(tag, tx + 11, y + 172);
    tx += tw + 8;
  }

  y += 222;

  // Optional Pack Line Chart
  if (lineWidget) {
    const ch = 198;
    const strokeCol = lineWidget.accentColor || '#E9435A';
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRect(ctx, pad, y, W - pad * 2, ch, 20);
    ctx.fill();

    ctx.fillStyle = '#111827';
    ctx.font = '700 16px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
    ctx.fillText(lineWidget.title, pad + 24, y + 32);

    const ptsRaw = lineWidget.points;
    const gx0 = pad + 88;
    const gx1 = W - pad - 56;
    const gy0 = y + 60;
    const gy1 = y + ch - 42;
    const rawMin = Math.min(...ptsRaw.map((p) => p.value));
    const rawMax = Math.max(...ptsRaw.map((p) => p.value));
    const padVal = Math.max(1, (rawMax - rawMin) * 0.25 || 20);
    const minV = lineWidget.minBound !== undefined ? Math.max(lineWidget.minBound, rawMin - padVal) : rawMin - padVal;
    const maxV = lineWidget.maxBound !== undefined ? Math.min(lineWidget.maxBound, rawMax + padVal) : rawMax + padVal;
    const spanV = Math.max(1, maxV - minV);

    ctx.strokeStyle = '#F1F5F9';
    ctx.lineWidth = 1;
    for (let g = 0; g <= 3; g++) {
      const ly = gy0 + ((gy1 - gy0) * g) / 3;
      ctx.beginPath();
      ctx.moveTo(pad + 64, ly);
      ctx.lineTo(W - pad - 36, ly);
      ctx.stroke();
      const vLabel = Math.round(maxV - (spanV * g) / 3);
      ctx.fillStyle = '#9CA3AF';
      ctx.font = '500 11px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(String(vLabel), pad + 54, ly + 4);
    }
    ctx.textAlign = 'left';

    const pts = ptsRaw.map((p, idx) => ({
      ...p,
      px: gx0 + ((gx1 - gx0) * idx) / Math.max(1, ptsRaw.length - 1),
      py: gy1 - ((p.value - minV) / spanV) * (gy1 - gy0),
    }));

    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.px, p.py) : ctx.lineTo(p.px, p.py)));
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.stroke();

    pts.forEach((p) => {
      ctx.beginPath();
      ctx.arc(p.px, p.py, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = strokeCol;
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.fillText(p.label, p.px, p.py - 12);

      ctx.fillStyle = '#6B7280';
      ctx.font = '500 12px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
      ctx.fillText(p.stage, p.px, gy1 + 22);
    });
    ctx.textAlign = 'left';
    y += ch + 22;
  }

  // Categorized grid sections
  for (const g of grouped) {
    const rows = Math.ceil(g.items.length / 2);
    const cardH = 54 + rows * 58 + 12;
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRect(ctx, pad, y, W - pad * 2, cardH, 18);
    ctx.fill();

    ctx.font = '700 13px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
    const pillW = Math.max(82, ctx.measureText(g.label).width + 28);
    ctx.fillStyle = g.bg;
    drawRoundedRect(ctx, pad + 20, y + 16, pillW, 26, 13);
    ctx.fill();
    ctx.fillStyle = g.color;
    ctx.textAlign = 'center';
    ctx.fillText(g.label, pad + 20 + pillW / 2, y + 34);
    ctx.textAlign = 'left';

    const boxW = (W - pad * 2 - 54) / 2;
    g.items.forEach((item, idx) => {
      const r = Math.floor(idx / 2);
      const c = idx % 2;
      const iy = y + 54 + r * 58;
      const bx = pad + 20 + c * (boxW + 14);

      ctx.fillStyle = '#F9FAFB';
      drawRoundedRect(ctx, bx, iy, boxW, 48, 12);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(bx + 14, iy + 24, 4, 0, Math.PI * 2);
      ctx.fillStyle = item.dot;
      ctx.fill();

      ctx.fillStyle = '#6B7280';
      ctx.font = '500 12px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
      ctx.fillText(item.title.slice(0, 14), bx + 26, iy + 20);

      ctx.fillStyle = '#111827';
      ctx.font = '700 14px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
      const valText = item.value.length > 22 ? item.value.slice(0, 21) + '…' : item.value;
      ctx.fillText(valText, bx + 26, iy + 39);
    });

    y += cardH + 18;
  }

  ctx.fillStyle = '#9CA3AF';
  ctx.font = '500 13px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    `青春转盘 SpinHigh · ${pack.name} · ${new Date(session.updatedAt).toLocaleDateString('zh-CN')}`,
    W / 2,
    totalH - 36
  );

  const link = document.createElement('a');
  const safeName = `${pack.entityLabel}档案_${arch.title}_${session.name}`.replace(
    /[^\w\u4e00-\u9fa5-]/g,
    ''
  );
  link.download = `${safeName}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
