/**
 * Pure TypeScript Zero-Dependency SVG Chart Generator & Report Builder
 */

export interface ChartDataSeries {
  name: string;
  color: string;
  points: Array<{ x: number; y: number; yLower?: number; yUpper?: number }>;
}

export function generateSvgLineChart(
  title: string,
  xLabel: string,
  yLabel: string,
  series: ChartDataSeries[],
  xRange: [number, number],
  yRange: [number, number],
  width: number = 720,
  height: number = 400
): string {
  const pad = { top: 40, right: 140, bottom: 50, left: 60 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const scaleX = (x: number) => pad.left + ((x - xRange[0]) / (xRange[1] - xRange[0])) * plotW;
  const scaleY = (y: number) => pad.top + plotH - ((y - yRange[0]) / (yRange[1] - yRange[0])) * plotH;

  // Grid lines & Y ticks
  let yTicks = '';
  for (let i = 0; i <= 5; i++) {
    const val = yRange[0] + (i / 5) * (yRange[1] - yRange[0]);
    const yPos = scaleY(val);
    yTicks += `
      <line x1="${pad.left}" y1="${yPos}" x2="${pad.left + plotW}" y2="${yPos}" stroke="#e2e8f0" stroke-dasharray="3,3" />
      <text x="${pad.left - 10}" y="${yPos + 4}" font-size="11" font-family="sans-serif" text-anchor="end" fill="#64748b">${val.toFixed(2)}</text>
    `;
  }

  // X ticks
  let xTicks = '';
  for (let i = 0; i <= 5; i++) {
    const val = xRange[0] + (i / 5) * (xRange[1] - xRange[0]);
    const xPos = scaleX(val);
    xTicks += `
      <line x1="${xPos}" y1="${pad.top}" x2="${xPos}" y2="${pad.top + plotH}" stroke="#e2e8f0" stroke-dasharray="3,3" />
      <text x="${xPos}" y="${pad.top + plotH + 20}" font-size="11" font-family="sans-serif" text-anchor="middle" fill="#64748b">${Math.round(val)}</text>
    `;
  }

  // Series lines and confidence bands
  let seriesSvg = '';
  let legendSvg = '';

  series.forEach((s, sIdx) => {
    // Confidence band if present
    if (s.points.some((p) => p.yLower !== undefined && p.yUpper !== undefined)) {
      const upperPath = s.points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${scaleX(p.x)} ${scaleY(p.yUpper ?? p.y)}`).join(' ');
      const lowerPath = s.points.slice().reverse().map((p) => `L ${scaleX(p.x)} ${scaleY(p.yLower ?? p.y)}`).join(' ');
      seriesSvg += `<path d="${upperPath} ${lowerPath} Z" fill="${s.color}" fill-opacity="0.15" />`;
    }

    // Main line
    const linePath = s.points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${scaleX(p.x)} ${scaleY(p.y)}`).join(' ');
    seriesSvg += `<path d="${linePath}" fill="none" stroke="${s.color}" stroke-width="2.5" />`;

    // Legend item
    const legendY = pad.top + 20 + sIdx * 24;
    legendSvg += `
      <rect x="${width - pad.right + 15}" y="${legendY - 8}" width="14" height="4" fill="${s.color}" />
      <text x="${width - pad.right + 35}" y="${legendY - 4}" font-size="11" font-family="sans-serif" fill="#1e293b">${s.name}</text>
    `;
  });

  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
      <rect width="${width}" height="${height}" fill="#ffffff" />
      <text x="${width / 2}" y="24" font-size="14" font-weight="bold" font-family="sans-serif" text-anchor="middle" fill="#0f172a">${title}</text>
      ${yTicks}
      ${xTicks}
      <line x1="${pad.left}" y1="${pad.top + plotH}" x2="${pad.left + plotW}" y2="${pad.top + plotH}" stroke="#94a3b8" stroke-width="1.5" />
      <line x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${pad.top + plotH}" stroke="#94a3b8" stroke-width="1.5" />
      <text x="${width / 2}" y="${height - 10}" font-size="12" font-family="sans-serif" text-anchor="middle" fill="#475569">${xLabel}</text>
      <text x="18" y="${height / 2}" font-size="12" font-family="sans-serif" text-anchor="middle" transform="rotate(-90, 18, ${height / 2})" fill="#475569">${yLabel}</text>
      ${seriesSvg}
      ${legendSvg}
    </svg>
  `;
}

export function generateSvgBarChart(
  title: string,
  categories: string[],
  series: Array<{ name: string; color: string; values: number[] }>,
  yRange: [number, number],
  width: number = 720,
  height: number = 380
): string {
  const pad = { top: 40, right: 140, bottom: 50, left: 60 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const scaleY = (y: number) => pad.top + plotH - ((y - yRange[0]) / (yRange[1] - yRange[0])) * plotH;

  // Grid lines
  let yTicks = '';
  for (let i = 0; i <= 5; i++) {
    const val = yRange[0] + (i / 5) * (yRange[1] - yRange[0]);
    const yPos = scaleY(val);
    yTicks += `
      <line x1="${pad.left}" y1="${yPos}" x2="${pad.left + plotW}" y2="${yPos}" stroke="#e2e8f0" stroke-dasharray="3,3" />
      <text x="${pad.left - 10}" y="${yPos + 4}" font-size="11" font-family="sans-serif" text-anchor="end" fill="#64748b">${Math.round(val)}</text>
    `;
  }

  const numCats = categories.length;
  const catWidth = plotW / numCats;
  const numSeries = series.length;
  const barWidth = (catWidth * 0.7) / numSeries;

  let barsSvg = '';
  let xLabels = '';

  categories.forEach((cat, cIdx) => {
    const catCenter = pad.left + cIdx * catWidth + catWidth / 2;
    xLabels += `<text x="${catCenter}" y="${pad.top + plotH + 20}" font-size="11" font-family="sans-serif" text-anchor="middle" fill="#475569">${cat}</text>`;

    series.forEach((s, sIdx) => {
      const val = s.values[cIdx] || 0;
      const barX = catCenter - (numSeries * barWidth) / 2 + sIdx * barWidth;
      const barY = scaleY(val);
      const barH = scaleY(yRange[0]) - barY;
      barsSvg += `
        <rect x="${barX}" y="${barY}" width="${barWidth - 2}" height="${Math.max(0, barH)}" fill="${s.color}" rx="2" />
        <text x="${barX + (barWidth - 2) / 2}" y="${barY - 5}" font-size="10" font-family="sans-serif" text-anchor="middle" fill="#334155">${Math.round(val)}</text>
      `;
    });
  });

  let legendSvg = '';
  series.forEach((s, sIdx) => {
    const legendY = pad.top + 20 + sIdx * 24;
    legendSvg += `
      <rect x="${width - pad.right + 15}" y="${legendY - 8}" width="12" height="12" fill="${s.color}" rx="2" />
      <text x="${width - pad.right + 35}" y="${legendY + 2}" font-size="11" font-family="sans-serif" fill="#1e293b">${s.name}</text>
    `;
  });

  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
      <rect width="${width}" height="${height}" fill="#ffffff" />
      <text x="${width / 2}" y="24" font-size="14" font-weight="bold" font-family="sans-serif" text-anchor="middle" fill="#0f172a">${title}</text>
      ${yTicks}
      <line x1="${pad.left}" y1="${pad.top + plotH}" x2="${pad.left + plotW}" y2="${pad.top + plotH}" stroke="#94a3b8" stroke-width="1.5" />
      <line x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${pad.top + plotH}" stroke="#94a3b8" stroke-width="1.5" />
      ${barsSvg}
      ${xLabels}
      ${legendSvg}
    </svg>
  `;
}

