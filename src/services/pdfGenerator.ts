import { jsPDF } from 'jspdf';
import {
  formatCurrencyPKR,
  splitContactNameAndNickname,
  translateCategory,
  translateDriverStatus,
  translateUnit,
  TRANSLATIONS,
} from '../i18n';
import {
  AddaSettings,
  BiltyRecord,
  DriverEntry,
  Language,
  RooznamchaEntry,
} from '../types';

import {
  loadHalftoneTruckCanvas,
  loadImageAsset,
  MANAGER_SIGNATURE_DATA_URL,
  TRUCK_WATERMARK_URL,
} from './biltyArtwork';

const PAGE_W = 1240; // High-DPI A4 portrait canvas width
const PAGE_H = 1754; // High-DPI A4 portrait canvas height
const MARGIN = 64;

function getFont(lang: Language, weight: 400 | 600 | 700, size: number): string {
  const family =
    lang === 'ur'
      ? '"Noto Sans Arabic", "Plus Jakarta Sans", sans-serif'
      : '"Plus Jakarta Sans", "Noto Sans Arabic", sans-serif';
  return `${weight} ${size}px ${family}`;
}

function getNastaliqFont(weight: 400 | 600 | 700, size: number): string {
  return `${weight} ${size}px "Noto Nastaliq Urdu", "Gulzar", "Noto Sans Arabic", serif`;
}

function getCondensedFont(weight: 600 | 700, size: number): string {
  return `${weight} ${size}px "Oswald", "IBM Plex Mono", sans-serif`;
}

function getCleanDataFont(weight: 400 | 600 | 700, size: number): string {
  return `${weight} ${size}px "Plus Jakarta Sans", "Noto Sans Arabic", sans-serif`;
}

function getMonoFont(weight: 400 | 600 | 700, size: number): string {
  return `${weight} ${size}px "IBM Plex Mono", monospace`;
}

function createPageCanvas(
  lang: Language,
  width = PAGE_W,
  height = PAGE_H,
  scale = 1
): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d')!;
  if (scale !== 1) {
    ctx.scale(scale, scale);
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.direction = lang === 'ur' ? 'rtl' : 'ltr';
  ctx.textBaseline = 'middle';
  return { canvas, ctx };
}

function drawLetterhead(
  ctx: CanvasRenderingContext2D,
  settings: AddaSettings,
  lang: Language,
  reportTitle: string,
  subtitle: string
): number {
  const isRtl = lang === 'ur';
  const startX = isRtl ? PAGE_W - MARGIN : MARGIN;
  const oppX = isRtl ? MARGIN : PAGE_W - MARGIN;

  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(MARGIN, MARGIN, PAGE_W - MARGIN * 2, 10);

  ctx.fillStyle = '#0f172a';
  ctx.font = getFont(lang, 700, 34);
  ctx.textAlign = isRtl ? 'right' : 'left';
  const addaTitle = lang === 'ur' ? settings.addaNameUrdu : settings.addaName;
  ctx.fillText(addaTitle, startX, MARGIN + 48);

  ctx.fillStyle = '#475569';
  ctx.font = getFont(lang, 400, 18);
  const addaAddr = lang === 'ur' ? settings.addressUrdu : settings.address;
  ctx.fillText(`${addaAddr}  ·  ${settings.phone}`, startX, MARGIN + 84);

  ctx.fillStyle = '#1e3a8a';
  ctx.font = getFont(lang, 700, 24);
  ctx.textAlign = isRtl ? 'left' : 'right';
  ctx.fillText(reportTitle, oppX, MARGIN + 48);

  ctx.fillStyle = '#64748b';
  ctx.font = getFont(lang, 400, 17);
  ctx.fillText(subtitle, oppX, MARGIN + 84);

  const lineY = MARGIN + 114;
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(MARGIN, lineY);
  ctx.lineTo(PAGE_W - MARGIN, lineY);
  ctx.stroke();

  return lineY + 28;
}

function drawFooter(
  ctx: CanvasRenderingContext2D,
  lang: Language,
  pageNum: number,
  totalPages: number
) {
  const y = PAGE_H - 42;
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(MARGIN, y - 22);
  ctx.lineTo(PAGE_W - MARGIN, y - 22);
  ctx.stroke();

  ctx.fillStyle = '#64748b';
  ctx.font = getFont(lang, 400, 16);
  ctx.textAlign = 'left';
  ctx.fillText(
    `${TRANSLATIONS[lang].appTitle} · ${new Date().toLocaleDateString()}`,
    MARGIN,
    y
  );
  ctx.textAlign = 'right';
  ctx.fillText(`Page ${pageNum} / ${totalPages}`, PAGE_W - MARGIN, y);
}

function canvasesToPdfBlob(
  canvases: HTMLCanvasElement[],
  orientation: 'portrait' | 'landscape' = 'portrait',
  compression: 'NONE' | 'FAST' = 'FAST'
): Blob {
  const pdf = new jsPDF({
    orientation,
    unit: 'pt',
    format: 'a4',
    compress: true,
  });
  const pdfW = pdf.internal.pageSize.getWidth();
  const pdfH = pdf.internal.pageSize.getHeight();

  canvases.forEach((canvas, idx) => {
    if (idx > 0) pdf.addPage();
    const imgData = canvas.toDataURL('image/png', 1.0);
    pdf.addImage(imgData, 'PNG', 0, 0, pdfW, pdfH, undefined, compression);
  });

  return pdf.output('blob');
}

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (!text) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 4
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width <= maxWidth) {
      cur = next;
    } else {
      if (cur) lines.push(cur);
      cur = w;
      if (lines.length >= maxLines) break;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}

export async function generateDriverRegisterPdfBlob(
  drivers: DriverEntry[],
  filterSummary: string,
  settings: AddaSettings,
  lang: Language
): Promise<Blob> {
  if (typeof document !== 'undefined' && document.fonts) {
    await document.fonts.ready;
  }
  const t = TRANSLATIONS[lang];
  const isRtl = lang === 'ur';
  const rowsPerPage = 24;
  const totalPages = Math.max(1, Math.ceil(drivers.length / rowsPerPage));
  const canvases: HTMLCanvasElement[] = [];

  const cols = [
    { key: 'date', label: t.date, w: 125 },
    { key: 'gari', label: t.gariNumber, w: 150 },
    { key: 'feet', label: t.gariFeet, w: 135 },
    { key: 'city', label: t.city, w: 155 },
    { key: 'driver', label: t.driverName, w: 175 },
    { key: 'mobile', label: t.mobileNumber, w: 165 },
    { key: 'wazan', label: t.weightCapacity, w: 110 },
    { key: 'status', label: t.status, w: 97 },
  ];

  for (let p = 0; p < totalPages; p++) {
    const { canvas, ctx } = createPageCanvas(lang);
    let y = drawLetterhead(ctx, settings, lang, t.driverPageTitle, filterSummary);

    const tableW = PAGE_W - MARGIN * 2;
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(MARGIN, y, tableW, 44);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(MARGIN, y, tableW, 44);

    ctx.fillStyle = '#0f172a';
    ctx.font = getFont(lang, 700, 17);
    let curX = isRtl ? PAGE_W - MARGIN : MARGIN;
    for (const col of cols) {
      ctx.textAlign = isRtl ? 'right' : 'left';
      const padX = isRtl ? curX - 10 : curX + 10;
      ctx.fillText(fitText(ctx, col.label, col.w - 16), padX, y + 22);
      curX += isRtl ? -col.w : col.w;
    }
    y += 44;

    const slice = drivers.slice(p * rowsPerPage, (p + 1) * rowsPerPage);
    slice.forEach((d, idx) => {
      const rowH = 52;
      if (idx % 2 === 1) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(MARGIN, y, tableW, rowH);
      }
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.strokeRect(MARGIN, y, tableW, rowH);

      const capText = d.weightCapacity
        ? `${d.weightCapacity} ${translateUnit(d.weightUnit, lang)}`
        : '—';

      const vals = [
        d.date || '—',
        d.gariNumber || '—',
        d.gariFeet || '—',
        d.city || '—',
        d.driverName || '—',
        d.mobileNumber || '—',
        capText,
        translateDriverStatus(d.status, lang),
      ];

      let cx = isRtl ? PAGE_W - MARGIN : MARGIN;
      cols.forEach((col, cIdx) => {
        ctx.fillStyle = cIdx === 1 || cIdx === 5 ? '#0f172a' : '#334155';
        ctx.font =
          cIdx === 0 || cIdx === 1 || cIdx === 5
            ? getMonoFont(600, 16)
            : getFont(lang, cIdx === 4 ? 600 : 400, 16);
        ctx.textAlign = isRtl ? 'right' : 'left';
        const px = isRtl ? cx - 10 : cx + 10;
        ctx.fillText(fitText(ctx, vals[cIdx], col.w - 16), px, y + rowH / 2);
        cx += isRtl ? -col.w : col.w;
      });
      y += rowH;
    });

    drawFooter(ctx, lang, p + 1, totalPages);
    canvases.push(canvas);
  }

  return canvasesToPdfBlob(canvases, 'portrait');
}

function wrapAllTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = (text || '').split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width <= maxWidth) {
      cur = next;
    } else {
      if (cur) lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

/**
 * Generates an ultra-crisp 300 DPI (2480 x 3508) A4 Portrait Official Urdu PDF
 * matching Warraich Mini Mazda Goods Samundri stationery with full-height freight space
 * and one numbered Urdu clause per line in the Terms box.
 */
export async function generateBiltyPdfBlob(
  bilty: BiltyRecord,
  settings: AddaSettings,
  _lang: Language
): Promise<Blob> {
  if (typeof document !== 'undefined' && document.fonts) {
    await Promise.allSettled([
      document.fonts.load('400 18px "Gulzar"'),
      document.fonts.load('400 24px "Gulzar"'),
      document.fonts.load('400 72px "Gulzar"'),
      document.fonts.load('400 18px "Noto Nastaliq Urdu"'),
      document.fonts.load('700 24px "Noto Nastaliq Urdu"'),
      document.fonts.load('700 72px "Noto Nastaliq Urdu"'),
      document.fonts.load('700 32px "Oswald"'),
      document.fonts.load('700 28px "IBM Plex Mono"'),
      document.fonts.load('600 22px "Plus Jakarta Sans"'),
      document.fonts.ready,
    ]);
  }

  const [truckRes, sigRes] = await Promise.allSettled([
    loadHalftoneTruckCanvas(TRUCK_WATERMARK_URL),
    loadImageAsset(MANAGER_SIGNATURE_DATA_URL),
  ]);
  const truckCanvas =
    truckRes.status === 'fulfilled' ? truckRes.value : null;
  const sigImg = sigRes.status === 'fulfilled' ? sigRes.value : null;

  // Logical A4 portrait coordinates backed by 2x HiDPI (2480 x 3508 = 300 DPI)
  const W = 1240;
  const H = 1754;
  const M = 16;
  const { canvas, ctx } = createPageCanvas('ur', W, H, 2);
  const st = settings.biltyStationery;

  const innerX = M;
  const innerW = W - M * 2; // 1208px
  const rightEdge = innerX + innerW; // 1224px
  let y = 14;

  // ── TOP BANNER (Enlarged Header & Balanced A4 Portrait) ──
  const rightHalfW = 688;
  const rightZoneStart = rightEdge - rightHalfW; // 536px
  const leftHalfW = innerW - rightHalfW - 16; // 504px

  // 1) Centered 786 alone at top of right panel
  const sloganClean = (st.topSloganUrdu || '').replace(/[·•]/g, ' ').trim();
  const isDefaultSlogan =
    sloganClean.includes('جیوے') && sloganClean.includes('786');
  const brandCenterX = rightZoneStart + rightHalfW / 2;

  ctx.fillStyle = '#0f172a';
  if (isDefaultSlogan || sloganClean.includes('786')) {
    ctx.font = getCleanDataFont(700, 30);
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.fillText('786', brandCenterX, y + 18);
    ctx.direction = 'rtl';
  } else {
    ctx.font = getNastaliqFont(700, 21);
    ctx.textAlign = 'center';
    ctx.fillText(st.topSloganUrdu, brandCenterX, y + 18);
  }

  // 2) Masthead Block: جیوے above start of وڑائچ, رجسٹرڈ above end of گڈز, Larger Full-Width Business Name
  const mastheadY = y + 126;
  const titleTrimmed = (st.brandTitleUrdu || '').trim();
  const hasSamundriSuffix =
    titleTrimmed.endsWith('سمندری') && titleTrimmed.length > 7;
  const mainMasthead = hasSamundriSuffix
    ? titleTrimmed.slice(0, titleTrimmed.length - 'سمندری'.length).trim()
    : titleTrimmed;
  const citySuffix = hasSamundriSuffix ? 'سمندری' : '';

  ctx.fillStyle = '#0f172a';
  ctx.font = getNastaliqFont(700, 22);
  ctx.textAlign = 'right';
  ctx.fillText('جیوے', rightEdge - 4, mastheadY - 46);
  ctx.textAlign = 'left';
  ctx.fillText('رجسٹرڈ', rightZoneStart + 4, mastheadY - 46);

  const mastheadLeftBound = rightZoneStart + 4;
  const mastheadRightBound = rightEdge - 4;
  const mastheadCenterX = (mastheadLeftBound + mastheadRightBound) / 2;
  const targetMastheadW = Math.max(200, mastheadRightBound - mastheadLeftBound);

  ctx.save();
  ctx.translate(mastheadCenterX, mastheadY);
  ctx.rotate(-0.007);

  let mastFontSize = 68;
  const gapW = 12;
  const measureHeadline = (sz: number) => {
    ctx.font = getNastaliqFont(700, sz);
    const mW = ctx.measureText(mainMasthead).width;
    let cW = 0;
    if (citySuffix) {
      ctx.font = getNastaliqFont(700, Math.round(sz * 0.7));
      cW = ctx.measureText(citySuffix).width + gapW;
    }
    return {
      mW,
      cW,
      total: mW + cW,
    };
  };

  let dims = measureHeadline(mastFontSize);
  if (dims.total > targetMastheadW) {
    mastFontSize = Math.max(
      44,
      Math.floor(mastFontSize * (targetMastheadW / Math.max(1, dims.total)))
    );
    dims = measureHeadline(mastFontSize);
  }
  const stretchX = Math.max(
    0.65,
    Math.min(2.05, targetMastheadW / Math.max(1, dims.total))
  );
  ctx.scale(stretchX, 1);

  const startRight = dims.total / 2;
  const mainCenterX = startRight - dims.mW / 2;
  const cityCenterX =
    startRight - dims.mW - (dims.cW > 0 ? dims.cW / 2 : 0);

  ctx.font = getNastaliqFont(700, mastFontSize);
  ctx.textAlign = 'center';

  // Standout Business Name: Extra-Bold Yellow fill (#fde047) + Thick Red outline (#dc2626) + Dark 3D shadow
  ctx.save();
  ctx.shadowColor = '#0f172a';
  ctx.shadowOffsetX = 4;
  ctx.shadowOffsetY = 4;
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 13;
  ctx.lineJoin = 'round';
  ctx.strokeText(mainMasthead, mainCenterX, 0);
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 1.8;
  ctx.lineJoin = 'round';
  ctx.strokeText(mainMasthead, mainCenterX, 0);
  ctx.fillStyle = '#fde047';
  ctx.fillText(mainMasthead, mainCenterX, 0);
  ctx.restore();

  if (citySuffix) {
    ctx.font = getNastaliqFont(700, Math.round(mastFontSize * 0.7));
    ctx.save();
    ctx.shadowColor = '#0f172a';
    ctx.shadowOffsetX = 2.5;
    ctx.shadowOffsetY = 2.5;
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 6.5;
    ctx.lineJoin = 'round';
    ctx.strokeText(citySuffix, cityCenterX, 6);
    ctx.restore();
    ctx.fillStyle = '#fde047';
    ctx.fillText(citySuffix, cityCenterX, 6);
  }

  ctx.restore();

  // 3) Deduplicated Subtitle flanked by triple horizontal rules
  const subY = y + 226;
  const subtitleClean = (st.brandSubtitleUrdu || '')
    .trim()
    .replace(/^گڈز\s+/, '');
  ctx.fillStyle = '#0f172a';
  ctx.font = getNastaliqFont(700, 19);
  ctx.textAlign = 'center';
  const subText = fitText(ctx, subtitleClean, rightHalfW - 72);
  const subTextW = ctx.measureText(subText).width;
  ctx.fillText(subText, brandCenterX, subY);

  const ruleGap = 12;
  const leftRuleEnd = brandCenterX - subTextW / 2 - ruleGap;
  const rightRuleStart = brandCenterX + subTextW / 2 + ruleGap;
  [-5, 0, 5].forEach((offset, i) => {
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = i === 1 ? 1.2 : 1.8;
    if (leftRuleEnd > rightZoneStart + 6) {
      ctx.beginPath();
      ctx.moveTo(rightZoneStart, subY + offset);
      ctx.lineTo(leftRuleEnd, subY + offset);
      ctx.stroke();
    }
    if (rightEdge > rightRuleStart + 6) {
      ctx.beginPath();
      ctx.moveTo(rightRuleStart, subY + offset);
      ctx.lineTo(rightEdge, subY + offset);
      ctx.stroke();
    }
  });

  // 4) Left Side Contact Cards (Larger Imran Haider Box + Taller Double-Bordered Egg/Oval Stamps)
  const badgeColW = 152;
  const yellowW = leftHalfW - badgeColW - 10; // 342px
  const yellowX = innerX + badgeColW + 10;
  const bannerBoxH = 276;

  // Yellow Box: Multi-line natural Nastaliq name with full breathing room + tightly stacked phone numbers
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(yellowX, y, yellowW, bannerBoxH);
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 2.4;
  ctx.strokeRect(yellowX, y, yellowW, bannerBoxH);

  const phonesToDraw = st.primaryContactPhones.slice(0, 4);
  const phoneLineStep = 29;
  const bottomPhoneY = y + bannerBoxH - 18;
  const topPhoneY =
    bottomPhoneY - Math.max(0, phonesToDraw.length - 1) * phoneLineStep;
  const titleAreaTop = y + 8;
  const titleAreaBottom = topPhoneY - 22;
  const titleAreaHeight = Math.max(60, titleAreaBottom - titleAreaTop);
  const usableTitleW = yellowW - 18;
  const { mainName: contactMainName, nickname: contactNickname } =
    splitContactNameAndNickname(st.primaryContactTitle);

  if (contactNickname) {
    const mainY = titleAreaTop + Math.round(titleAreaHeight * 0.31);
    const nickY = titleAreaTop + Math.round(titleAreaHeight * 0.78);

    // Line 1: Enlarged Primary Name (عمران حیدر وڑائچ)
    ctx.font = getNastaliqFont(700, 38);
    const rawMainW = Math.max(1, ctx.measureText(contactMainName).width);
    const mainScaleX =
      rawMainW > usableTitleW ? Math.max(0.55, usableTitleW / rawMainW) : 1;
    ctx.save();
    ctx.translate(yellowX + yellowW / 2, mainY);
    if (mainScaleX < 1) {
      ctx.scale(mainScaleX, 1);
    }
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 0.9;
    ctx.lineJoin = 'round';
    ctx.fillStyle = '#dc2626';
    ctx.textAlign = 'center';
    ctx.strokeText(contactMainName, 0, 0);
    ctx.fillText(contactMainName, 0, 0);
    ctx.restore();

    // Line 2: Smaller Bracketed Nickname in Same Bold Red ((چاچا وڑائچ)) with generous clearance
    ctx.font = getNastaliqFont(700, 21);
    const rawNickW = Math.max(1, ctx.measureText(contactNickname).width);
    const nickScaleX =
      rawNickW > usableTitleW ? Math.max(0.55, usableTitleW / rawNickW) : 1;
    ctx.save();
    ctx.translate(yellowX + yellowW / 2, nickY);
    if (nickScaleX < 1) {
      ctx.scale(nickScaleX, 1);
    }
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 0.65;
    ctx.lineJoin = 'round';
    ctx.fillStyle = '#dc2626';
    ctx.textAlign = 'center';
    ctx.strokeText(contactNickname, 0, 0);
    ctx.fillText(contactNickname, 0, 0);
    ctx.restore();
  } else {
    let titleFontSize = 28;
    ctx.font = getNastaliqFont(700, titleFontSize);
    let titleLines = wrapTextLines(ctx, contactMainName, usableTitleW, 3);
    if (titleLines.length > 2) {
      titleFontSize = 22;
      ctx.font = getNastaliqFont(700, titleFontSize);
      titleLines = wrapTextLines(ctx, contactMainName, usableTitleW, 3);
    }
    const titleLineStep = titleLines.length > 2 ? 36 : 48;
    const totalTitleBlockH = (titleLines.length - 1) * titleLineStep;
    const firstTitleY =
      titleAreaTop + Math.max(20, (titleAreaHeight - totalTitleBlockH) / 2);

    titleLines.forEach((line, lIdx) => {
      const rawLineW = Math.max(1, ctx.measureText(line).width);
      const lineScaleX =
        rawLineW > usableTitleW ? Math.max(0.55, usableTitleW / rawLineW) : 1;
      ctx.save();
      ctx.translate(yellowX + yellowW / 2, firstTitleY + lIdx * titleLineStep);
      if (lineScaleX < 1) {
        ctx.scale(lineScaleX, 1);
      }
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 0.75;
      ctx.lineJoin = 'round';
      ctx.fillStyle = '#dc2626';
      ctx.textAlign = 'center';
      ctx.strokeText(line, 0, 0);
      ctx.fillText(line, 0, 0);
      ctx.restore();
    });
  }

  ctx.fillStyle = '#dc2626';
  ctx.direction = 'ltr';
  phonesToDraw.forEach((ph, idx) => {
    const py = topPhoneY + idx * phoneLineStep;
    ctx.font = getCondensedFont(700, 32);
    const numW = Math.max(1, ctx.measureText(ph).width);
    const numScaleX = Math.max(0.85, Math.min(2.25, (yellowW - 18) / numW));
    ctx.save();
    ctx.translate(yellowX + yellowW / 2, py);
    ctx.scale(numScaleX, 1);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#dc2626';
    ctx.fillText(ph, 0, 0);
    ctx.restore();
  });
  ctx.direction = 'rtl';

  // Paired Double-Bordered Egg/Oval Stamps (Red 43 Group Top + Green 24hr Service Bottom)
  const drawDoubleOvalStamp = (
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    bgColor: string
  ) => {
    const cxOval = sx + sw / 2;
    const cyOval = sy + sh / 2;
    const rx = sw / 2 - 2;
    const ry = sh / 2 - 2;
    ctx.save();
    ctx.strokeStyle = bgColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(cxOval, cyOval, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = bgColor;
    ctx.beginPath();
    ctx.ellipse(cxOval, cyOval, rx - 4.5, ry - 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(cxOval, cyOval, rx - 5.2, ry - 5.2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  };

  const stickerGap = 8;
  const stickerH = (bannerBoxH - stickerGap) / 2; // 132px each
  const badgeCx = innerX + badgeColW / 2;

  // Top Oval Badge: 43 گروپ قلندر پاک زندہ باد (Red)
  drawDoubleOvalStamp(innerX, y, badgeColW, stickerH, '#dc2626');
  const groupText = (st.groupBadgeUrdu || '').trim();
  const groupParts = groupText.startsWith('43 گروپ')
    ? ['43 گروپ', groupText.slice('43 گروپ'.length).trim()]
    : [groupText];
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  if (groupParts.length === 2) {
    ctx.font = getNastaliqFont(700, 18);
    ctx.fillText(groupParts[0], badgeCx, y + stickerH / 2 - 20);
    ctx.font = getNastaliqFont(700, 14.5);
    ctx.fillText(
      fitText(ctx, groupParts[1], badgeColW - 28),
      badgeCx,
      y + stickerH / 2 + 18
    );
  } else {
    ctx.font = getNastaliqFont(700, 17);
    ctx.fillText(
      fitText(ctx, groupText, badgeColW - 28),
      badgeCx,
      y + stickerH / 2
    );
  }

  // Bottom Oval Badge: 24 گھنٹے سروس (Green, equal height)
  const sy2 = y + stickerH + stickerGap;
  drawDoubleOvalStamp(innerX, sy2, badgeColW, stickerH, '#0f7a38');
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = getCleanDataFont(700, 28);
  ctx.fillText('24', badgeCx, sy2 + stickerH / 2 - 19);
  ctx.font = getNastaliqFont(700, 17.5);
  ctx.fillText('گھنٹے سروس', badgeCx, sy2 + stickerH / 2 + 20);

  y += bannerBoxH + 26;

  // ── PHYSICAL-PAD METADATA LAYOUT (Larger Entries & Clearer Row Spacing) ──
  const drawFieldLine = (
    xStartRight: number,
    width: number,
    yPos: number,
    label: string,
    val: string,
    mono = false,
    drawUnderline = true,
    valFontSize = 24
  ) => {
    ctx.fillStyle = '#dc2626';
    ctx.font = getNastaliqFont(700, 22);
    ctx.textAlign = 'right';
    ctx.fillText(label, xStartRight, yPos);
    const labelW = ctx.measureText(label).width + 12;

    ctx.fillStyle = '#0f172a';
    ctx.font = mono
      ? getMonoFont(700, valFontSize)
      : getCleanDataFont(700, valFontSize);
    if (mono) ctx.direction = 'ltr';
    ctx.textAlign = mono ? 'left' : 'right';
    const valX = mono ? xStartRight - width + 8 : xStartRight - labelW;
    ctx.fillText(fitText(ctx, val || '', width - labelW - 12), valX, yPos);
    ctx.direction = 'rtl';

    if (drawUnderline) {
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(xStartRight - width + 8, yPos + 21);
      ctx.lineTo(xStartRight, yPos + 21);
      ctx.stroke();
    }
  };

  const rightMetaW = 590;
  const leftMetaW = innerW - rightMetaW - 20; // 598px

  // Line 1: Right = Bilty No | Left = Date + Gari No
  drawFieldLine(rightEdge, 280, y, 'بلٹی نمبر', bilty.biltyNumber, true, false, 29);
  drawFieldLine(innerX + leftMetaW, 290, y, 'تاریخ:', bilty.date, true, true, 23);
  drawFieldLine(innerX + 296, 296, y, 'گاڑی نمبر:', bilty.gariNumber, true, true, 23);

  y += 58;

  // Line 2: Right = Az + Ta | Left = Cream Double-Bordered 2-Line Driver Box
  drawFieldLine(rightEdge, 288, y + 12, 'از:', bilty.fromCity);
  drawFieldLine(rightEdge - 302, 288, y + 12, 'تا:', bilty.toCity);

  // Cream Double-Bordered 2-Line Driver Box
  ctx.strokeStyle = '#15803d';
  ctx.lineWidth = 2;
  ctx.strokeRect(innerX, y - 26, leftMetaW, 78);
  ctx.fillStyle = '#fef9c3';
  ctx.fillRect(innerX + 3.5, y - 22.5, leftMetaW - 7, 71);
  ctx.strokeRect(innerX + 3.5, y - 22.5, leftMetaW - 7, 71);

  ctx.fillStyle = '#dc2626';
  ctx.font = getNastaliqFont(700, 18);
  ctx.textAlign = 'right';
  ctx.fillText('ڈرائیور کا نام', innerX + leftMetaW - 14, y - 6);
  ctx.fillText('اور موبائل نمبر:', innerX + leftMetaW - 14, y + 23);
  const drvLblW = 162;

  const drvLineLeft = innerX + 16;
  const drvLineRight = innerX + leftMetaW - drvLblW;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(drvLineLeft, y + 7);
  ctx.lineTo(drvLineRight, y + 7);
  ctx.moveTo(drvLineLeft, y + 37);
  ctx.lineTo(drvLineRight, y + 37);
  ctx.stroke();

  if (bilty.driverName) {
    ctx.fillStyle = '#0f172a';
    ctx.font = getCleanDataFont(700, 22);
    ctx.textAlign = 'right';
    ctx.fillText(
      fitText(ctx, bilty.driverName, drvLineRight - drvLineLeft - 8),
      drvLineRight,
      y - 7
    );
  }

  if (bilty.driverPhone) {
    ctx.fillStyle = '#0f172a';
    ctx.font = getMonoFont(700, 21);
    ctx.direction = 'ltr';
    ctx.textAlign = 'right';
    ctx.fillText(
      fitText(ctx, bilty.driverPhone, drvLineRight - drvLineLeft - 8),
      drvLineRight,
      y + 23
    );
    ctx.direction = 'rtl';
  }

  y += 84;

  // Line 3: Side-by-Side Sender (بھیجنے والے:) + Receiver (وصول کرنے والے:) with IDENTICAL Blank Line Lengths
  const halfMetaW = (innerW - 20) / 2; // 594px
  const drawMatchedPartyField = (
    xStartRight: number,
    width: number,
    yPos: number,
    label: string,
    val: string
  ) => {
    const fixedLabelSlot = 144;
    ctx.fillStyle = '#dc2626';
    ctx.font = getNastaliqFont(700, 22);
    ctx.textAlign = 'right';
    ctx.fillText(label, xStartRight, yPos);

    const lineRight = xStartRight - fixedLabelSlot;
    const lineLeft = xStartRight - width + 8;

    ctx.fillStyle = '#0f172a';
    ctx.font = getCleanDataFont(700, 24);
    ctx.fillText(fitText(ctx, val || '', lineRight - lineLeft - 8), lineRight, yPos);

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(lineLeft, yPos + 21);
    ctx.lineTo(lineRight, yPos + 21);
    ctx.stroke();
  };

  drawMatchedPartyField(
    rightEdge,
    halfMetaW,
    y,
    'بھیجنے والے:',
    [bilty.senderName, bilty.senderPhone].filter(Boolean).join(' · ')
  );
  drawMatchedPartyField(
    innerX + halfMetaW,
    halfMetaW,
    y,
    'وصول کرنے والے:',
    [bilty.receiverName, bilty.receiverPhone].filter(Boolean).join(' · ')
  );

  y += 40;

  // ── BALANCED 6-COLUMN GREEN CONSIGNMENT TABLE (~16.5% SHORTER BOX TO FIT ENLARGED HEADER) ──
  const footerH = 208;
  const footerY = H - 14 - footerH; // 1532px
  const headerH = 52;
  const bodyH = Math.max(460, footerY - 14 - y - headerH);

  const totalFreight = Math.max(0, Number(bilty.freightAmount) || 0);
  const advanceVal = Math.max(0, Number(bilty.advancePaid) || 0);
  const basePayable = Math.max(0, totalFreight - advanceVal);
  const biltyFee = Math.max(0, Number(bilty.biltyFee) || 0);
  const mazdooriFee = Math.max(0, Number(bilty.mazdooriFee) || 0);
  const hasExtraCharges = biltyFee > 0 || mazdooriFee > 0;
  const finalPayable = Math.max(0, basePayable + biltyFee + mazdooriFee);
  const remarksText = (bilty.notes || '').trim();

  ctx.font = getCleanDataFont(600, 17);
  const remarkLines = remarksText
    ? wrapTextLines(ctx, remarksText, 374 - 24, 4)
    : [];
  const remarkLineH = 24;
  const remarksBandH =
    remarkLines.length > 0 ? Math.max(38, remarkLines.length * remarkLineH + 16) : 0;

  const cols = [
    { label: 'تعداد', w: 120, val: bilty.packagesCount || '', mono: false },
    { label: 'تفصیل مال', w: 374, val: bilty.goodsDescription || '', mono: false },
    { label: 'وزن', w: 110, val: bilty.weight || '', mono: false },
    {
      label: 'کل کرایہ',
      w: 156,
      val: totalFreight > 0 ? totalFreight.toLocaleString('en-PK') : '',
      mono: true,
    },
    {
      label: 'پیشگی',
      w: 144,
      val: advanceVal > 0 ? advanceVal.toLocaleString('en-PK') : '',
      mono: true,
    },
    {
      label: 'کرایہ قابل ادا',
      w: 304,
      val: totalFreight > 0 || basePayable > 0 ? basePayable.toLocaleString('en-PK') : '',
      mono: true,
    },
  ];

  // Green header fill + outer table border
  ctx.fillStyle = '#0f7a38';
  ctx.fillRect(innerX, y, innerW, headerH);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(innerX, y, innerW, headerH + bodyH);

  // Side-view halftone Mazda watermark centered across the entire 6-column table box
  if (truckCanvas) {
    ctx.save();
    ctx.globalAlpha = 0.19;
    const aspect = truckCanvas.width / Math.max(1, truckCanvas.height);
    let drawW = innerW * 0.74;
    let drawH = drawW / aspect;
    const maxDrawH = bodyH * 0.78;
    if (drawH > maxDrawH) {
      drawH = maxDrawH;
      drawW = drawH * aspect;
    }
    const wmCenterX = innerX + innerW / 2;
    const wmX = wmCenterX - drawW / 2;
    const wmY = y + headerH + (bodyH - drawH) / 2;
    ctx.drawImage(truckCanvas, wmX, wmY, drawW, drawH);
    ctx.restore();
  }

  let cx = rightEdge;
  let tafseelCellRight = rightEdge;
  let tafseelCellW = 374;

  cols.forEach((col, idx) => {
    if (idx === 1) {
      tafseelCellRight = cx;
      tafseelCellW = col.w;
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = getNastaliqFont(700, 22);
    ctx.textAlign = 'center';
    ctx.fillText(col.label, cx - col.w / 2, y + headerH / 2 + 1);

    if (idx < cols.length - 1) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - col.w, y);
      ctx.lineTo(cx - col.w, y + headerH);
      ctx.stroke();

      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - col.w, y + headerH);
      ctx.lineTo(cx - col.w, y + headerH + bodyH);
      ctx.stroke();
    }

    ctx.fillStyle = '#0f172a';
    if (col.mono) {
      ctx.font = getMonoFont(700, 28);
      ctx.direction = 'ltr';
      ctx.textAlign = 'center';
      ctx.fillText(col.val, cx - col.w / 2, y + headerH + 78);
      ctx.direction = 'rtl';

      if (idx === 5 && hasExtraCharges) {
        const cellLeft = cx - col.w;
        const boxX = cellLeft + 14;
        const boxW = col.w - 28;
        const boxH = 44;
        let extraY = y + headerH + 122;

        const extraRows: { label: string; amount: number }[] = [];
        if (biltyFee > 0) extraRows.push({ label: 'بلٹی', amount: biltyFee });
        if (mazdooriFee > 0) extraRows.push({ label: 'مزدوری', amount: mazdooriFee });

        extraRows.forEach((item) => {
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(boxX, extraY, boxW, boxH);
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(boxX, extraY, boxW, boxH);

          ctx.fillStyle = '#dc2626';
          ctx.font = getNastaliqFont(700, 17);
          ctx.textAlign = 'right';
          ctx.fillText(item.label, boxX + boxW - 12, extraY + boxH / 2 + 1);

          ctx.fillStyle = '#0f172a';
          ctx.font = getMonoFont(700, 20);
          ctx.direction = 'ltr';
          ctx.textAlign = 'left';
          ctx.fillText(
            item.amount.toLocaleString('en-PK'),
            boxX + 12,
            extraY + boxH / 2 + 1
          );
          ctx.direction = 'rtl';
          extraY += boxH + 10;
        });
      }
    } else {
      ctx.font = getCleanDataFont(700, 24);
      ctx.textAlign = 'center';
      const bottomClearance = idx === 1 ? 150 + remarksBandH : 130;
      const maxGoodsLines = Math.max(1, Math.floor((bodyH - bottomClearance) / 42));
      const lines = wrapTextLines(ctx, col.val, col.w - 24, maxGoodsLines);
      lines.forEach((ln, li) => {
        ctx.fillText(ln, cx - col.w / 2, y + headerH + 68 + li * 42);
      });
    }

    cx -= col.w;
  });

  // Bottom Grand Total Bar spanning the 3 Freight Columns (کل کرایہ + پیشگی + کرایہ قابل ادا)
  if (hasExtraCharges) {
    const freightSpanW = 156 + 144 + 304; // 604px from innerX
    const totalBarH = 54;
    const totalBarY = y + headerH + bodyH - totalBarH;

    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(innerX + 1, totalBarY, freightSpanW - 2, totalBarH - 1);

    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(innerX, totalBarY);
    ctx.lineTo(innerX + freightSpanW, totalBarY);
    ctx.stroke();

    // Keep right divider of کل کرایہ crisp down through total bar
    ctx.beginPath();
    ctx.moveTo(innerX + freightSpanW, totalBarY);
    ctx.lineTo(innerX + freightSpanW, y + headerH + bodyH);
    ctx.stroke();

    ctx.fillStyle = '#dc2626';
    ctx.font = getNastaliqFont(700, 18.5);
    ctx.textAlign = 'right';
    ctx.fillText('کل قابل ادا', innerX + freightSpanW - 18, totalBarY + totalBarH / 2 + 1);

    ctx.fillStyle = '#0f172a';
    ctx.font = getMonoFont(700, 26);
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.fillText(
      finalPayable.toLocaleString('en-PK'),
      innerX + 20,
      totalBarY + totalBarH / 2 + 1
    );
    ctx.direction = 'rtl';

    // Re-stroke outer frame cleanly over total bar edges
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(innerX, y, innerW, headerH + bodyH);
  }

  // Motto + Permanent Blue Ballpoint Manager Signature inside bottom of Tafseel Maal cell (+ optional Full-Width Remarks row directly above it)
  const mottoClean = (st.mottoUrdu || '')
    .replace(/\s*[☆★]?\s*دستخط منیجر\s*$/, '')
    .trim();
  const mottoY = y + headerH + bodyH - 22;

  if (remarkLines.length > 0) {
    const bandBottomY = mottoY - 34;
    const bandTopY = bandBottomY - remarksBandH;
    const cellLeftX = tafseelCellRight - tafseelCellW;

    ctx.fillStyle = 'rgba(254, 249, 195, 0.45)';
    ctx.fillRect(cellLeftX + 2, bandTopY, tafseelCellW - 4, remarksBandH);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cellLeftX + 2, bandTopY);
    ctx.lineTo(tafseelCellRight - 2, bandTopY);
    ctx.moveTo(cellLeftX + 2, bandBottomY);
    ctx.lineTo(tafseelCellRight - 2, bandBottomY);
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = getCleanDataFont(600, 17);
    ctx.textAlign = 'right';
    remarkLines.forEach((rl, rIdx) => {
      ctx.fillText(rl, tafseelCellRight - 12, bandTopY + 18 + rIdx * remarkLineH);
    });
  }

  ctx.fillStyle = '#dc2626';
  ctx.font = getNastaliqFont(700, 12.5);
  ctx.textAlign = 'right';
  ctx.fillText(`${mottoClean} ★`, tafseelCellRight - 10, mottoY);

  const sigLineLeft = tafseelCellRight - tafseelCellW + 10;
  const sigLineW = 116;
  const sigLineY = mottoY + 11;

  ctx.fillStyle = '#dc2626';
  ctx.font = getNastaliqFont(700, 12.5);
  ctx.textAlign = 'left';
  ctx.fillText('دستخط منیجر', sigLineLeft + sigLineW + 6, mottoY);

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(sigLineLeft, sigLineY);
  ctx.lineTo(sigLineLeft + sigLineW, sigLineY);
  ctx.stroke();

  if (sigImg) {
    ctx.save();
    ctx.globalAlpha = 0.95;
    ctx.drawImage(sigImg, sigLineLeft + 2, mottoY - 26, sigLineW - 4, 34);
    ctx.restore();
  }

  ctx.save();
  ctx.translate(sigLineLeft + sigLineW / 2, mottoY - 8);
  ctx.rotate(-0.07);
  ctx.font = getNastaliqFont(700, 15.5);
  ctx.textAlign = 'center';
  ctx.strokeStyle = '#1d4ed8';
  ctx.lineWidth = 0.55;
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#1d4ed8';
  ctx.strokeText('زاہدان نصر وڑائچ', 0, 0);
  ctx.fillText('زاہدان نصر وڑائچ', 0, 0);
  ctx.restore();

  // ── FOOTER: TOP-RIGHT BOLD شرائط (BOLD 1 SENTENCE PER LINE) + FILLED PATRON BOX ──
  const patronW = 344;
  const termsGap = 14;
  const termsW = innerW - patronW - termsGap; // 850px
  const termsX = innerX + patronW + termsGap;

  // Yellow Terms Box
  ctx.fillStyle = '#fef9c3';
  ctx.fillRect(termsX, footerY, termsW, footerH);
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 2;
  ctx.strokeRect(termsX, footerY, termsW, footerH);

  // Top-right BOLD "شرائط:" heading
  ctx.fillStyle = '#dc2626';
  ctx.font = getNastaliqFont(700, 17.5);
  ctx.textAlign = 'right';
  ctx.save();
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 0.7;
  ctx.strokeText('شرائط:', termsX + termsW - 14, footerY + 17);
  ctx.fillText('شرائط:', termsX + termsW - 14, footerY + 17);
  ctx.restore();

  // One numbered sentence per line (1–7) in crisp bold Nastaliq with automatic horizontal fit
  const clauses = st.termsUrdu.filter(Boolean);
  const clauseRightX = termsX + termsW - 14;
  const usableClauseW = termsW - 28;
  const clauseTopY = footerY + 41;
  const clauseStep =
    clauses.length > 1
      ? Math.min(23, (footerH - 52) / (clauses.length - 1))
      : 23;

  ctx.fillStyle = '#7f1d1d';
  ctx.textAlign = 'right';
  clauses.forEach((clause, cIdx) => {
    const cy = clauseTopY + cIdx * clauseStep;
    ctx.font = getNastaliqFont(700, 14.8);
    const rawW = Math.max(1, ctx.measureText(clause).width);
    const lineScaleX = rawW > usableClauseW ? Math.max(0.55, usableClauseW / rawW) : 1;

    ctx.save();
    ctx.translate(clauseRightX, cy);
    if (lineScaleX < 1) {
      ctx.scale(lineScaleX, 1);
    }
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 0.65;
    ctx.lineJoin = 'round';
    ctx.strokeText(clause, 0, 0);
    ctx.fillText(clause, 0, 0);
    ctx.restore();
  });

  // Patron Box (Left) adjusted and filled edge-to-edge cleanly inside compact footer
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(innerX, footerY, patronW, footerH);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.strokeRect(innerX, footerY, patronW, footerH);

  const pCenter = innerX + patronW / 2;
  const usablePatronW = patronW - 22;

  // 1. Upper Designation Banner (مرکزی صدر)
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(innerX + 10, footerY + 7, patronW - 20, 24);
  ctx.fillStyle = '#ffffff';
  ctx.font = getNastaliqFont(700, 15);
  ctx.textAlign = 'center';
  ctx.fillText(st.patronLabelUrdu, pCenter, footerY + 19);

  // 2. Primary Name (شہزاد حیدر وڑائچ) — Natural width bold Nastaliq without stretching, unclipped with white outline
  ctx.font = getNastaliqFont(700, 30);
  const rawNameW = Math.max(1, ctx.measureText(st.patronNameUrdu).width);
  const nameScaleX =
    rawNameW > usablePatronW * 0.96
      ? Math.max(0.68, (usablePatronW * 0.96) / rawNameW)
      : 1;
  ctx.save();
  ctx.translate(pCenter, footerY + 58);
  if (nameScaleX < 1) {
    ctx.scale(nameScaleX, 1);
  }
  ctx.textAlign = 'center';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4.2;
  ctx.lineJoin = 'round';
  ctx.strokeText(st.patronNameUrdu, 0, 0);
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 0.65;
  ctx.strokeText(st.patronNameUrdu, 0, 0);
  ctx.fillStyle = '#dc2626';
  ctx.fillText(st.patronNameUrdu, 0, 0);
  ctx.restore();

  // 3. Union Name (Single horizontal auto-fitted line, smaller than Name above)
  ctx.fillStyle = '#0f172a';
  const unionText = (st.patronDesignationUrdu || '').replace(/\s*\n\s*/g, ' ').trim();
  ctx.font = getNastaliqFont(700, 14.8);
  const rawUnionW = Math.max(1, ctx.measureText(unionText).width);
  const unionScaleX =
    rawUnionW > usablePatronW * 0.96
      ? Math.max(0.5, (usablePatronW * 0.96) / rawUnionW)
      : 1;
  ctx.save();
  ctx.translate(pCenter, footerY + 99);
  if (unionScaleX !== 1) ctx.scale(unionScaleX, 1);
  ctx.fillText(unionText, 0, 0);
  ctx.restore();

  // 4. Mobile Number (0300-7689443) — Bold dark, fitted across box width
  ctx.fillStyle = '#0f172a';
  ctx.font = getCleanDataFont(700, 30);
  ctx.direction = 'ltr';
  const rawPhoneW = Math.max(1, ctx.measureText(st.patronPhone).width);
  const phoneScaleX = Math.max(0.85, Math.min(1.75, (usablePatronW * 0.96) / rawPhoneW));
  ctx.save();
  ctx.translate(pCenter, footerY + 139);
  ctx.scale(phoneScaleX, 1);
  ctx.fillText(st.patronPhone, 0, 0);
  ctx.restore();
  ctx.direction = 'rtl';

  // 5. Bottom Complaint Guidance
  ctx.fillStyle = '#0f172a';
  ctx.font = getNastaliqFont(700, 13.2);
  const noteLines = wrapTextLines(ctx, st.patronNoteUrdu, usablePatronW, 2);
  noteLines.forEach((nl, ni) => {
    ctx.fillText(nl, pCenter, footerY + 172 + ni * 18);
  });

  return canvasesToPdfBlob([canvas], 'portrait', 'NONE');
}

export async function generateRooznamchaPdfBlob(
  entries: RooznamchaEntry[],
  dateRangeLabel: string,
  openingBalance: number,
  totalIncome: number,
  totalExpense: number,
  closingBalance: number,
  settings: AddaSettings,
  lang: Language
): Promise<Blob> {
  if (typeof document !== 'undefined' && document.fonts) {
    await document.fonts.ready;
  }
  const t = TRANSLATIONS[lang];
  const isRtl = lang === 'ur';
  const rowsPerPage = 22;
  const totalPages = Math.max(1, Math.ceil(entries.length / rowsPerPage));
  const canvases: HTMLCanvasElement[] = [];

  const cols = [
    { label: t.date, w: 130 },
    { label: t.entryType, w: 140 },
    { label: t.category, w: 200 },
    { label: t.description, w: 312 },
    { label: t.reference, w: 150 },
    { label: t.amountPKR, w: 180 },
  ];

  for (let p = 0; p < totalPages; p++) {
    const { canvas, ctx } = createPageCanvas(lang);
    let y = drawLetterhead(ctx, settings, lang, t.roozPageTitle, dateRangeLabel);

    if (p === 0) {
      const totalW = PAGE_W - MARGIN * 2;
      const gap = 16;
      const cardW = (totalW - gap * 3) / 4;
      const summaries = [
        { label: t.openingBalance, value: formatCurrencyPKR(openingBalance), color: '#0f172a' },
        { label: t.totalIncome, value: formatCurrencyPKR(totalIncome), color: '#16a34a' },
        { label: t.totalExpense, value: formatCurrencyPKR(totalExpense), color: '#dc2626' },
        { label: t.closingBalance, value: formatCurrencyPKR(closingBalance), color: '#1e3a8a' },
      ];
      summaries.forEach((s, idx) => {
        const bx = isRtl
          ? PAGE_W - MARGIN - (idx + 1) * cardW - idx * gap
          : MARGIN + idx * (cardW + gap);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(bx, y, cardW, 84);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bx, y, cardW, 84);

        ctx.fillStyle = '#475569';
        ctx.font = getFont(lang, 600, 15);
        ctx.textAlign = isRtl ? 'right' : 'left';
        ctx.fillText(fitText(ctx, s.label, cardW - 24), isRtl ? bx + cardW - 12 : bx + 12, y + 26);

        ctx.fillStyle = s.color;
        ctx.font = getMonoFont(700, 22);
        ctx.fillText(fitText(ctx, s.value, cardW - 24), isRtl ? bx + cardW - 12 : bx + 12, y + 58);
      });
      y += 108;
    }

    const tableW = PAGE_W - MARGIN * 2;
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(MARGIN, y, tableW, 44);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(MARGIN, y, tableW, 44);

    ctx.fillStyle = '#0f172a';
    ctx.font = getFont(lang, 700, 17);
    let curX = isRtl ? PAGE_W - MARGIN : MARGIN;
    for (const col of cols) {
      ctx.textAlign = isRtl ? 'right' : 'left';
      const padX = isRtl ? curX - 10 : curX + 10;
      ctx.fillText(fitText(ctx, col.label, col.w - 16), padX, y + 22);
      curX += isRtl ? -col.w : col.w;
    }
    y += 44;

    const slice = entries.slice(p * rowsPerPage, (p + 1) * rowsPerPage);
    slice.forEach((e, idx) => {
      const rowH = 50;
      if (idx % 2 === 1) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(MARGIN, y, tableW, rowH);
      }
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.strokeRect(MARGIN, y, tableW, rowH);

      const vals = [
        e.date,
        e.type === 'income' ? t.incomeLabel : t.expenseLabel,
        translateCategory(e.category, lang),
        e.description || '—',
        e.reference || '—',
        formatCurrencyPKR(e.amount),
      ];

      let cx = isRtl ? PAGE_W - MARGIN : MARGIN;
      cols.forEach((col, cIdx) => {
        ctx.fillStyle =
          cIdx === 1 || cIdx === 5
            ? e.type === 'income'
              ? '#16a34a'
              : '#dc2626'
            : '#334155';
        ctx.font =
          cIdx === 0 || cIdx === 5
            ? getMonoFont(600, 16)
            : getFont(lang, cIdx === 1 ? 600 : 400, 16);
        ctx.textAlign = isRtl ? 'right' : 'left';
        const px = isRtl ? cx - 10 : cx + 10;
        ctx.fillText(fitText(ctx, vals[cIdx], col.w - 16), px, y + rowH / 2);
        cx += isRtl ? -col.w : col.w;
      });
      y += rowH;
    });

    drawFooter(ctx, lang, p + 1, totalPages);
    canvases.push(canvas);
  }

  return canvasesToPdfBlob(canvases, 'portrait');
}

export { downloadBlobLocally } from '../utils/download';
