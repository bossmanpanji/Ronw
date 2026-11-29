import { getJobByName, hexToRgba } from '../constants/jobs';
import {
  getCategoryConfig,
  normalizePartyCount,
  SLOTS_PER_TEAM,
} from '../constants/teams';
import type {
  GuildEventLeave,
  GuildLeagueSignup,
  GuildLineupParty,
  GuildLineupPartySlot,
} from '../types/signup';

const CANVAS_WIDTH = 1760;
const CANVAS_HEIGHT = 990;
const FONT_FAMILY =
  'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

interface RenderPartyScreenshotParams {
  party: GuildLineupParty;
  partySlots: GuildLineupPartySlot[];
  signups: GuildLeagueSignup[];
  leaveBySignupId?: Map<string, GuildEventLeave>;
  guildLogoUrl?: string | null;
}

export interface RenderedPartyScreenshot {
  dataUrl: string;
  blob: Blob;
  filename: string;
  width: number;
  height: number;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (maxWidth <= 0) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ellipsis = '…';
  let low = 0;
  let high = text.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    const candidate = `${text.slice(0, mid)}${ellipsis}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  return low > 0 ? `${text.slice(0, low)}${ellipsis}` : ellipsis;
}

async function loadImageElement(src: string): Promise<HTMLImageElement> {
  const loadDirect = (imageSrc: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Gagal memuat gambar logo'));
      img.src = imageSrc;
    });

  try {
    return await loadDirect(src);
  } catch (err) {
    if (src.startsWith('http://') || src.startsWith('https://')) {
      const response = await fetch(src, { mode: 'cors', cache: 'reload' });
      if (!response.ok) {
        throw err;
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      try {
        return await loadDirect(objectUrl);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    }
    throw err;
  }
}

function slugifyFilename(value: string): string {
  return (
    value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'party-raid'
  );
}

function formatWibTimestamp(): string {
  try {
    return `${new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date())} WIB`;
  } catch {
    return '';
  }
}

export async function renderPartyRaidLandscapePng({
  party,
  partySlots,
  signups,
  leaveBySignupId,
  guildLogoUrl,
}: RenderPartyScreenshotParams): Promise<RenderedPartyScreenshot> {
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung pembuatan gambar canvas.');
  }

  const categoryConfig = getCategoryConfig(party.category);
  const partyCount = normalizePartyCount(party.party_count);
  const totalSlots = partyCount * SLOTS_PER_TEAM;

  const signupMap = new Map<string, GuildLeagueSignup>();
  for (const s of signups) {
    signupMap.set(s.id, s);
  }

  const slotMap = new Map<string, GuildLineupPartySlot>();
  for (const slot of partySlots) {
    if (slot.party_id === party.id) {
      slotMap.set(slot.slot_key, slot);
    }
  }

  let filledCount = 0;
  for (let i = 1; i <= totalSlots; i += 1) {
    const slot = slotMap.get(`${party.id}:${i}`);
    if (slot && signupMap.has(slot.signup_id)) {
      filledCount += 1;
    }
  }

  // 1. Background gradient
  const bgGradient = ctx.createLinearGradient(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  bgGradient.addColorStop(0, '#EEF2FF');
  bgGradient.addColorStop(0.5, '#F8FAFC');
  bgGradient.addColorStop(1, '#F3E8FF');
  ctx.fillStyle = bgGradient;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Ambient soft glows
  const drawGlow = (cx: number, cy: number, r: number, color: string) => {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  };
  drawGlow(180, 140, 420, 'rgba(99, 102, 241, 0.16)');
  drawGlow(1600, 260, 380, 'rgba(139, 92, 246, 0.14)');
  drawGlow(900, 880, 440, 'rgba(56, 189, 248, 0.14)');

  // 2. Main Glass Container
  const outerX = 36;
  const outerY = 30;
  const outerW = CANVAS_WIDTH - 72;
  const outerH = CANVAS_HEIGHT - 60;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.08)';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 12;
  drawRoundedRect(ctx, outerX, outerY, outerW, outerH, 28);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.fill();
  ctx.restore();

  drawRoundedRect(ctx, outerX, outerY, outerW, outerH, 28);
  ctx.lineWidth = 2;
  ctx.strokeStyle = categoryConfig.softBorder;
  ctx.stroke();

  // 3. Header Section
  const padX = 76;
  const headerTop = 58;
  const logoSize = 76;

  let loadedLogo: HTMLImageElement | null = null;
  if (guildLogoUrl) {
    try {
      loadedLogo = await loadImageElement(guildLogoUrl);
    } catch {
      loadedLogo = null;
    }
  }

  ctx.save();
  drawRoundedRect(ctx, padX, headerTop, logoSize, logoSize, 20);
  ctx.clip();
  if (loadedLogo) {
    const scale = Math.max(logoSize / loadedLogo.width, logoSize / loadedLogo.height);
    const drawW = loadedLogo.width * scale;
    const drawH = loadedLogo.height * scale;
    ctx.drawImage(
      loadedLogo,
      padX + (logoSize - drawW) / 2,
      headerTop + (logoSize - drawH) / 2,
      drawW,
      drawH,
    );
  } else {
    ctx.fillStyle = '#3730A3';
    ctx.fillRect(padX, headerTop, logoSize, logoSize);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 28px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('JG', padX + logoSize / 2, headerTop + logoSize / 2 + 1);
  }
  ctx.restore();

  drawRoundedRect(ctx, padX, headerTop, logoSize, logoSize, 20);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#E2E8F0';
  ctx.stroke();

  const titleStartX = padX + logoSize + 22;

  // Category Pill
  ctx.font = `700 15px ${FONT_FAMILY}`;
  const catLabel = categoryConfig.label.toUpperCase();
  const catTextW = ctx.measureText(catLabel).width;
  const catPillW = catTextW + 28;
  const catPillH = 30;
  drawRoundedRect(ctx, titleStartX, headerTop + 2, catPillW, catPillH, 9);
  ctx.fillStyle = categoryConfig.color;
  ctx.fill();
  ctx.fillStyle = categoryConfig.textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(catLabel, titleStartX + catPillW / 2, headerTop + 2 + catPillH / 2 + 0.5);

  // Guild badge next to category pill
  const guildLabel = 'JAVAGLITCH';
  const guildTextW = ctx.measureText(guildLabel).width;
  const guildPillX = titleStartX + catPillW + 10;
  const guildPillW = guildTextW + 24;
  drawRoundedRect(ctx, guildPillX, headerTop + 2, guildPillW, catPillH, 9);
  ctx.fillStyle = '#EEF2FF';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#C7D2FE';
  ctx.stroke();
  ctx.fillStyle = '#3730A3';
  ctx.fillText(guildLabel, guildPillX + guildPillW / 2, headerTop + 2 + catPillH / 2 + 0.5);

  // Right stats box
  const statsTitle = `${filledCount}/${totalSlots} Anggota · ${partyCount} Party`;
  const timeStamp = formatWibTimestamp();
  ctx.font = `700 18px ${FONT_FAMILY}`;
  const statsW = Math.max(ctx.measureText(statsTitle).width, 200) + 44;
  const statsH = 72;
  const statsX = CANVAS_WIDTH - padX - statsW;
  const statsY = headerTop + 2;

  drawRoundedRect(ctx, statsX, statsY, statsW, statsH, 16);
  ctx.fillStyle = categoryConfig.softBg;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = categoryConfig.softBorder;
  ctx.stroke();

  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0F172A';
  ctx.font = `700 18px ${FONT_FAMILY}`;
  ctx.fillText(statsTitle, statsX + statsW - 22, statsY + 25);

  ctx.fillStyle = '#64748B';
  ctx.font = `600 13px ${FONT_FAMILY}`;
  ctx.fillText(timeStamp || 'Lineup Raid', statsX + statsW - 22, statsY + 50);

  // Party Raid Name
  const maxTitleWidth = statsX - titleStartX - 28;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0F172A';
  ctx.font = `800 34px ${FONT_FAMILY}`;
  const truncatedPartyName = truncateText(ctx, party.name, maxTitleWidth);
  ctx.fillText(truncatedPartyName, titleStartX, headerTop + 56);

  // Divider line under header
  const dividerY = 158;
  ctx.beginPath();
  ctx.moveTo(padX, dividerY);
  ctx.lineTo(CANVAS_WIDTH - padX, dividerY);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#E2E8F0';
  ctx.stroke();

  // 4. Party Cards Grid inside remaining landscape area
  const gridTop = 182;
  const gridBottom = 906;
  const availHeight = gridBottom - gridTop; // 724px
  const availWidth = CANVAS_WIDTH - padX * 2; // 1608px

  const cols =
    partyCount === 1
      ? 1
      : partyCount === 2
        ? 2
        : partyCount === 3
          ? 3
          : partyCount === 4
            ? 2
            : partyCount <= 6
              ? 3
              : 4;
  const rows = Math.ceil(partyCount / cols);
  const colGap = cols === 4 ? 18 : 24;
  const rowGap = 22;

  const cardWidth =
    partyCount === 1
      ? 920
      : Math.floor((availWidth - colGap * (cols - 1)) / cols);
  const gridStartX =
    partyCount === 1 ? Math.floor((CANVAS_WIDTH - cardWidth) / 2) : padX;

  const cardHeight =
    rows === 1
      ? Math.min(440, availHeight)
      : Math.floor((availHeight - rowGap * (rows - 1)) / rows);
  const gridStartY =
    rows === 1
      ? gridTop + Math.floor((availHeight - cardHeight) / 2)
      : gridTop;

  const miniHeaderH = rows === 1 ? 52 : 44;
  const slotRowH = (cardHeight - miniHeaderH) / SLOTS_PER_TEAM;

  const compactMode = cols === 4;

  for (let partyIdx = 0; partyIdx < partyCount; partyIdx += 1) {
    const rowIdx = Math.floor(partyIdx / cols);
    const colIdx = partyIdx % cols;

    // Center orphan cards in bottom row if e.g. 5 or 7 parties
    const cardsInThisRow =
      rowIdx === rows - 1 ? partyCount - rowIdx * cols : cols;
    const rowWidth = cardsInThisRow * cardWidth + (cardsInThisRow - 1) * colGap;
    const rowOffsetX =
      cardsInThisRow < cols
        ? padX + Math.floor((availWidth - rowWidth) / 2)
        : gridStartX;

    const cardX = rowOffsetX + colIdx * (cardWidth + colGap);
    const cardY = gridStartY + rowIdx * (cardHeight + rowGap);

    // Card background & border
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.04)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
    drawRoundedRect(ctx, cardX, cardY, cardWidth, cardHeight, 18);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.restore();

    drawRoundedRect(ctx, cardX, cardY, cardWidth, cardHeight, 18);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#E2E8F0';
    ctx.stroke();

    // Mini header background (top rounded)
    ctx.save();
    drawRoundedRect(ctx, cardX, cardY, cardWidth, cardHeight, 18);
    ctx.clip();
    ctx.fillStyle = categoryConfig.softBg;
    ctx.fillRect(cardX, cardY, cardWidth, miniHeaderH);
    ctx.restore();

    ctx.beginPath();
    ctx.moveTo(cardX, cardY + miniHeaderH);
    ctx.lineTo(cardX + cardWidth, cardY + miniHeaderH);
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = categoryConfig.softBorder;
    ctx.stroke();

    // Count filled in this sub-party
    const startSlot = partyIdx * SLOTS_PER_TEAM;
    let subFilled = 0;
    for (let s = 1; s <= SLOTS_PER_TEAM; s += 1) {
      const slot = slotMap.get(`${party.id}:${startSlot + s}`);
      if (slot && signupMap.has(slot.signup_id)) subFilled += 1;
    }

    // Mini header text
    const headerCenterY = cardY + miniHeaderH / 2 + 0.5;
    ctx.fillStyle = categoryConfig.color;
    ctx.beginPath();
    ctx.arc(cardX + 20, headerCenterY, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0F172A';
    ctx.font = `700 ${rows === 1 ? 18 : 16}px ${FONT_FAMILY}`;
    ctx.fillText(`Party ${partyIdx + 1}`, cardX + 34, headerCenterY);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#475569';
    ctx.font = `600 ${rows === 1 ? 15 : 13}px ${FONT_FAMILY}`;
    ctx.fillText(`${subFilled}/${SLOTS_PER_TEAM}`, cardX + cardWidth - 18, headerCenterY);

    // Draw 5 member slots
    for (let s = 1; s <= SLOTS_PER_TEAM; s += 1) {
      const globalSlot = startSlot + s;
      const slotTop = cardY + miniHeaderH + (s - 1) * slotRowH;
      const slotCenterY = slotTop + slotRowH / 2 + 0.5;

      if (s > 1) {
        ctx.beginPath();
        ctx.moveTo(cardX + 14, slotTop);
        ctx.lineTo(cardX + cardWidth - 14, slotTop);
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#F1F5F9';
        ctx.stroke();
      }

      // Slot index number
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#94A3B8';
      ctx.font = `600 ${compactMode ? 13 : 14}px ${FONT_FAMILY}`;
      ctx.fillText(`${s}.`, cardX + 16, slotCenterY);

      const slot = slotMap.get(`${party.id}:${globalSlot}`);
      const member = slot ? signupMap.get(slot.signup_id) : undefined;

      if (!member) {
        ctx.fillStyle = '#CBD5E1';
        ctx.font = `500 ${compactMode ? 13 : 15}px ${FONT_FAMILY}`;
        ctx.fillText('Slot kosong', cardX + 40, slotCenterY);
        continue;
      }

      const jobMeta = getJobByName(member.job);
      const memberLeave = leaveBySignupId?.get(member.id);

      // Subtle job-colored slot background + left accent bar
      ctx.save();
      if (s === SLOTS_PER_TEAM) {
        drawRoundedRect(ctx, cardX + 1, slotTop, cardWidth - 2, slotRowH - 1, 10);
        ctx.clip();
      }
      ctx.fillStyle = hexToRgba(jobMeta.color, 0.14);
      ctx.fillRect(cardX + 1, slotTop, cardWidth - 2, slotRowH);
      ctx.fillStyle = jobMeta.color;
      ctx.fillRect(cardX + 1, slotTop, 4, slotRowH);
      ctx.restore();

      // Re-draw slot index number cleanly on tinted background
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#475569';
      ctx.font = `600 ${compactMode ? 13 : 14}px ${FONT_FAMILY}`;
      ctx.fillText(`${s}.`, cardX + 16, slotCenterY);

      // Measure job badge on right
      const jobFontSize = compactMode ? 11.5 : 13;
      ctx.font = `700 ${jobFontSize}px ${FONT_FAMILY}`;
      const jobTextW = ctx.measureText(jobMeta.name).width;
      const jobPadX = compactMode ? 14 : 18;
      const jobBadgeW = jobTextW + jobPadX;
      const jobBadgeH = compactMode ? 24 : 28;
      const jobBadgeX = cardX + cardWidth - 14 - jobBadgeW;
      const jobBadgeY = slotCenterY - jobBadgeH / 2;

      drawRoundedRect(ctx, jobBadgeX, jobBadgeY, jobBadgeW, jobBadgeH, 7);
      ctx.fillStyle = jobMeta.color;
      ctx.fill();

      ctx.fillStyle = jobMeta.textColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(jobMeta.name, jobBadgeX + jobBadgeW / 2, slotCenterY + 0.5);

      // Optional Izin badge right before Job badge
      let rightBoundary = jobBadgeX - 10;
      if (memberLeave) {
        ctx.font = `700 10.5px ${FONT_FAMILY}`;
        const izinText = 'IZIN';
        const izinW = ctx.measureText(izinText).width + 12;
        const izinH = 20;
        const izinX = rightBoundary - izinW;
        const izinY = slotCenterY - izinH / 2;

        drawRoundedRect(ctx, izinX, izinY, izinW, izinH, 5);
        ctx.fillStyle = '#FEF3C7';
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#FCD34D';
        ctx.stroke();

        ctx.fillStyle = '#92400E';
        ctx.textAlign = 'center';
        ctx.fillText(izinText, izinX + izinW / 2, slotCenterY + 0.5);
        rightBoundary = izinX - 8;
      }

      // Nickname
      const nickX = cardX + 40;
      const maxNickWidth = rightBoundary - nickX;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#0F172A';
      ctx.font = `700 ${compactMode ? 14 : rows === 1 ? 17 : 15.5}px ${FONT_FAMILY}`;
      const safeNick = truncateText(ctx, member.nickname, maxNickWidth);
      ctx.fillText(safeNick, nickX, slotCenterY);
    }
  }

  // 5. Footer
  const footerY = 934;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#64748B';
  ctx.font = `600 13px ${FONT_FAMILY}`;
  ctx.fillText(`JAVAGLITCH · Lineup ${categoryConfig.label}`, padX, footerY);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#94A3B8';
  ctx.font = `600 13px ${FONT_FAMILY}`;
  ctx.fillText('Landscape View · 16:9', CANVAS_WIDTH - padX, footerY);

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Gagal membuat file gambar PNG.'))),
      'image/png',
    );
  });

  const filename = `javaglitch-${slugifyFilename(categoryConfig.label)}-${slugifyFilename(party.name)}-landscape.png`;

  return {
    dataUrl,
    blob,
    filename,
    width: CANVAS_WIDTH,
    height: CANVAS_HEIGHT,
  };
}
