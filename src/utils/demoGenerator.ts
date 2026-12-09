function canvasToBlobAsync(
  canvas: HTMLCanvasElement,
  mimeType: 'image/jpeg' | 'image/png',
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('無法生成測試相片'));
        }
      },
      mimeType,
      quality
    );
  });
}

/**
 * Inserts ISO/IEC 10918-1 compliant JPEG COM (0xFF 0xFE) comment segments
 * right after APP0/SOI to simulate iPhone ProRAW / Live Photo embedded size
 * without allocating huge multi-thousand-pixel canvases on mobile Safari.
 */
async function padJpegWithComSegments(
  blob: Blob,
  targetBytes: number
): Promise<Blob> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (bytes.length >= targetBytes || bytes.length < 4) {
    return blob;
  }

  let insertOffset = 2;
  if (
    bytes.length > 6 &&
    bytes[2] === 0xff &&
    (bytes[3] & 0xf0) === 0xe0
  ) {
    const appLen = (bytes[4] << 8) | bytes[5];
    if (4 + appLen < bytes.length) {
      insertOffset = 4 + appLen;
    }
  }

  const paddingNeeded = targetBytes - bytes.length;
  const maxPayloadPerSegment = 65500;
  const segments: Uint8Array[] = [];
  let remaining = paddingNeeded;

  while (remaining > 0) {
    const payloadLen = Math.min(maxPayloadPerSegment, Math.max(2, remaining - 4));
    const segLenField = payloadLen + 2;
    const seg = new Uint8Array(4 + payloadLen);
    seg[0] = 0xff;
    seg[1] = 0xfe;
    seg[2] = (segLenField >> 8) & 0xff;
    seg[3] = segLenField & 0xff;
    seg.fill(0x20, 4);
    segments.push(seg);
    remaining -= seg.length;
  }

  const totalExtra = segments.reduce((sum, s) => sum + s.length, 0);
  const out = new Uint8Array(bytes.length + totalExtra);
  out.set(bytes.subarray(0, insertOffset), 0);

  let cursor = insertOffset;
  for (const seg of segments) {
    out.set(seg, cursor);
    cursor += seg.length;
  }
  out.set(bytes.subarray(insertOffset), cursor);

  return new Blob([out], { type: 'image/jpeg' });
}

function drawHarbourSunsetScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  shiftX: number,
  shiftY: number,
  warmExposure: number
) {
  // Sunset sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
  sky.addColorStop(0, warmExposure > 0 ? '#1B234A' : '#151B3A');
  sky.addColorStop(0.45, warmExposure > 0 ? '#9D3B4F' : '#8A3348');
  sky.addColorStop(0.82, '#E87B35');
  sky.addColorStop(1, '#F6B95E');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h * 0.62);

  // Sun disk + glow
  ctx.save();
  ctx.translate(shiftX, shiftY);
  const sunX = w * 0.68;
  const sunY = h * 0.42;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 170);
  sunGlow.addColorStop(0, '#FFF5C0');
  sunGlow.addColorStop(0.25, 'rgba(255, 200, 92, 0.85)');
  sunGlow.addColorStop(1, 'rgba(255, 130, 50, 0)');
  ctx.fillStyle = sunGlow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 170, 0, Math.PI * 2);
  ctx.fill();

  // Sharp HK skyline silhouettes + illuminated windows
  const buildings = [
    { x: 40, bw: 90, bh: 210 },
    { x: 140, bw: 75, bh: 265 },
    { x: 225, bw: 110, bh: 320 },
    { x: 350, bw: 85, bh: 245 },
    { x: 445, bw: 120, bh: 380 },
    { x: 580, bw: 95, bh: 270 },
    { x: 690, bw: 115, bh: 345 },
    { x: 820, bw: 90, bh: 235 },
    { x: 925, bw: 125, bh: 300 },
    { x: 1065, bw: 95, bh: 220 },
  ];

  const horizonY = h * 0.62;
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    const topY = horizonY - b.bh;
    ctx.fillStyle = '#0D111C';
    ctx.fillRect(b.x, topY, b.bw, b.bh);

    // Spire on tall IFC-like tower
    if (i === 4 || i === 6) {
      ctx.fillRect(b.x + b.bw * 0.46, topY - 46, 8, 46);
    }

    // Crisp illuminated window grid for high Laplacian detail
    ctx.fillStyle = i % 2 === 0 ? '#FBBF24' : '#E2E8F0';
    for (let wy = topY + 18; wy < horizonY - 16; wy += 22) {
      for (let wx = b.x + 12; wx < b.x + b.bw - 14; wx += 18) {
        if ((wx + wy + i) % 3 !== 0) {
          ctx.fillRect(wx, wy, 7, 10);
        }
      }
    }
  }
  ctx.restore();

  // Victoria Harbour water & crisp horizontal reflections
  const sea = ctx.createLinearGradient(0, horizonY, 0, h);
  sea.addColorStop(0, '#1D2944');
  sea.addColorStop(0.5, '#0F172A');
  sea.addColorStop(1, '#070B14');
  ctx.fillStyle = sea;
  ctx.fillRect(0, horizonY, w, h - horizonY);

  for (let row = 0; row < 28; row++) {
    const ry = horizonY + 12 + row * 12;
    const widthFactor = 180 + Math.sin(row * 0.9) * 80;
    ctx.fillStyle = row % 2 === 0 ? 'rgba(251, 191, 36, 0.55)' : 'rgba(249, 115, 22, 0.4)';
    ctx.fillRect(w * 0.68 + shiftX - widthFactor / 2, ry, widthFactor, 3);
  }

  // Star Ferry silhouette on left
  ctx.fillStyle = '#E5E7EB';
  ctx.fillRect(165 + shiftX, horizonY + 62, 130, 18);
  ctx.fillStyle = '#065F46';
  ctx.fillRect(155 + shiftX, horizonY + 80, 150, 14);
}

function drawChaChaanTengScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  shiftX: number,
  shiftY: number
) {
  // Retro HK Cha Chaan Teng checkerboard floor/tabletop
  const tileSize = 90;
  for (let y = 0; y < h; y += tileSize) {
    for (let x = 0; x < w; x += tileSize) {
      const even = (Math.floor(x / tileSize) + Math.floor(y / tileSize)) % 2 === 0;
      ctx.fillStyle = even ? '#1F2937' : '#374151';
      ctx.fillRect(x, y, tileSize, tileSize);
    }
  }

  // Dark wooden tray
  ctx.save();
  ctx.translate(shiftX, shiftY);
  ctx.fillStyle = '#4B2E1E';
  ctx.strokeStyle = '#92400E';
  ctx.lineWidth = 8;
  ctx.fillRect(70, 140, w - 140, h - 280);
  ctx.strokeRect(70, 140, w - 140, h - 280);

  // Crisp ceramic plate with green rim
  const plateX = w * 0.48;
  const plateY = h * 0.42;
  ctx.fillStyle = '#F9FAFB';
  ctx.beginPath();
  ctx.arc(plateX, plateY, 220, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#047857';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(plateX, plateY, 195, 0, Math.PI * 2);
  ctx.stroke();

  // Pineapple bun (菠蘿油) with crispy diamond crust lines + thick butter slab
  ctx.fillStyle = '#D97706';
  ctx.beginPath();
  ctx.ellipse(plateX, plateY + 10, 135, 108, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#78350F';
  ctx.lineWidth = 6;
  for (let offset = -90; offset <= 90; offset += 36) {
    ctx.beginPath();
    ctx.moveTo(plateX + offset - 50, plateY - 75);
    ctx.lineTo(plateX + offset + 50, plateY + 85);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(plateX + offset + 50, plateY - 75);
    ctx.lineTo(plateX + offset - 50, plateY + 85);
    ctx.stroke();
  }
  // Golden butter slab
  ctx.fillStyle = '#FDE047';
  ctx.strokeStyle = '#CA8A04';
  ctx.lineWidth = 4;
  ctx.fillRect(plateX - 64, plateY + 8, 128, 34);
  ctx.strokeRect(plateX - 64, plateY + 8, 128, 34);

  // HK Milk Tea mug at bottom
  const mugX = w * 0.56;
  const mugY = h * 0.75;
  ctx.fillStyle = '#F3F4F6';
  ctx.beginPath();
  ctx.arc(mugX, mugY, 125, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#DC2626';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(mugX, mugY, 118, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#B45309';
  ctx.beginPath();
  ctx.arc(mugX, mugY, 92, 0, Math.PI * 2);
  ctx.fill();

  // Sharp text watermark card on table
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(110, 175, 210, 56);
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('冰室 鮮油菠蘿飽', 124, 213);
  ctx.restore();
}

function drawBlurryLowResUpscale(
  targetCtx: CanvasRenderingContext2D,
  w: number,
  h: number,
  variant: 'mongkok' | 'pocket'
) {
  const tinyW = variant === 'mongkok' ? 10 : 14;
  const tinyH = variant === 'mongkok' ? 13 : 18;
  const tiny = document.createElement('canvas');
  tiny.width = tinyW;
  tiny.height = tinyH;
  const tctx = tiny.getContext('2d')!;

  if (variant === 'mongkok') {
    const bg = tctx.createLinearGradient(0, 0, 0, tinyH);
    bg.addColorStop(0, '#1A1E2E');
    bg.addColorStop(0.55, '#252A3F');
    bg.addColorStop(1, '#232738');
    tctx.fillStyle = bg;
    tctx.fillRect(0, 0, tinyW, tinyH);

    // Soft out-of-focus neon bokeh blobs
    tctx.fillStyle = 'rgba(244, 63, 94, 0.42)';
    tctx.beginPath();
    tctx.arc(3, 4.5, 2.4, 0, Math.PI * 2);
    tctx.fill();
    tctx.fillStyle = 'rgba(56, 189, 248, 0.40)';
    tctx.beginPath();
    tctx.arc(6.8, 5.8, 2.5, 0, Math.PI * 2);
    tctx.fill();
    tctx.fillStyle = 'rgba(245, 158, 11, 0.42)';
    tctx.beginPath();
    tctx.arc(5.0, 9.0, 2.8, 0, Math.PI * 2);
    tctx.fill();

    const mid = document.createElement('canvas');
    mid.width = 32;
    mid.height = 42;
    const mctx = mid.getContext('2d')!;
    mctx.imageSmoothingEnabled = true;
    mctx.imageSmoothingQuality = 'high';
    mctx.drawImage(tiny, 0, 0, mid.width, mid.height);

    targetCtx.save();
    targetCtx.imageSmoothingEnabled = true;
    targetCtx.imageSmoothingQuality = 'high';
    targetCtx.drawImage(mid, 0, 0, w, h);
    targetCtx.restore();

    mid.width = 0;
    mid.height = 0;
  } else {
    const bg = tctx.createLinearGradient(0, 0, tinyW, tinyH);
    bg.addColorStop(0, '#27272A');
    bg.addColorStop(0.5, '#3F3F46');
    bg.addColorStop(1, '#18181B');
    tctx.fillStyle = bg;
    tctx.fillRect(0, 0, tinyW, tinyH);
    tctx.fillStyle = '#78716C';
    tctx.fillRect(3, 5, 8, 7);

    targetCtx.save();
    targetCtx.imageSmoothingEnabled = true;
    targetCtx.imageSmoothingQuality = 'high';
    targetCtx.drawImage(tiny, 0, 0, w, h);
    targetCtx.restore();
  }

  tiny.width = 0;
  tiny.height = 0;
}

function drawBoardingPassScreenshot(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
) {
  ctx.fillStyle = '#0B1120';
  ctx.fillRect(0, 0, w, h);

  // iOS status bar
  ctx.fillStyle = '#E2E8F0';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('09:41', 36, 46);
  ctx.fillText('5G  100%', w - 140, 46);

  // Header
  ctx.fillStyle = '#94A3B8';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('電子登機證 · WALLET', 36, 115);

  // Crisp boarding pass card
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(28, 145, w - 56, h - 220);

  // Airline green header band
  ctx.fillStyle = '#065F46';
  ctx.fillRect(28, 145, w - 56, 120);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('CX 504 · 登機證', 56, 205);
  ctx.font = '20px sans-serif';
  ctx.fillText('BOARDING PASS', 56, 240);

  // Airport codes
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText('HKG', 56, 365);
  ctx.fillText('NRT', w - 186, 365);
  ctx.fillStyle = '#059669';
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText('→', w / 2 - 22, 355);

  // Divider line
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(52, 420);
  ctx.lineTo(w - 52, 420);
  ctx.stroke();

  // Flight details
  const rows = [
    ['閘口 GATE', '24', '座位 SEAT', '18A'],
    ['登機時間', '10:35', '艙等 CLASS', '經濟客艙'],
    ['日期 DATE', '12 DEC', '旅客 NAME', 'CHAN / TAI MAN'],
  ];
  let y = 485;
  for (const [k1, v1, k2, v2] of rows) {
    ctx.fillStyle = '#64748B';
    ctx.font = '18px sans-serif';
    ctx.fillText(k1, 56, y);
    ctx.fillText(k2, w / 2 + 20, y);
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(v1, 56, y + 36);
    ctx.fillText(v2, w / 2 + 20, y + 36);
    y += 115;
  }

  // High-contrast QR block
  const qrSize = 210;
  const qrX = (w - qrSize) / 2;
  const qrY = 860;
  ctx.fillStyle = '#0F172A';
  for (let r = 0; r < 14; r++) {
    for (let c = 0; c < 14; c++) {
      if ((r * 7 + c * 11 + r * c) % 2 === 0 || r < 3 && c < 3 || r < 3 && c > 10 || r > 10 && c < 3) {
        ctx.fillRect(qrX + c * 15, qrY + r * 15, 13, 13);
      }
    }
  }
}

function drawFpsReceiptScreenshot(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
) {
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, w, h);

  // Status bar
  ctx.fillStyle = '#E2E8F0';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('14:22', 36, 46);
  ctx.fillText('Wi-Fi  88%', w - 145, 46);

  // Main receipt panel
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(28, 120, w - 56, h - 190);

  // Success circle
  ctx.fillStyle = '#10B981';
  ctx.beginPath();
  ctx.arc(w / 2, 235, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 22, 235);
  ctx.lineTo(w / 2 - 6, 252);
  ctx.lineTo(w / 2 + 24, 218);
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('轉數快 FPS 轉賬成功', 130, 340);

  ctx.fillStyle = '#047857';
  ctx.font = 'bold 54px sans-serif';
  ctx.fillText('HK$ 480.00', 140, 425);

  const items = [
    ['收款人', '大角咀手工拉麵'],
    ['交易參考編號', 'FPS-20261209-98421'],
    ['扣賬戶口', '港元儲蓄戶口 (•••482)'],
    ['交易時間', '2026-12-09 14:22:08'],
    ['備註', '午市聚餐 AA'],
  ];

  let y = 515;
  for (const [label, val] of items) {
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(56, y - 36);
    ctx.lineTo(w - 56, y - 36);
    ctx.stroke();

    ctx.fillStyle = '#64748B';
    ctx.font = '20px sans-serif';
    ctx.fillText(label, 56, y);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 23px sans-serif';
    ctx.fillText(val, 56, y + 34);
    y += 105;
  }
}

function drawMapRouteScreenshot(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
) {
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(0, 0, w, h);

  // Street grid
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 14;
  for (let x = 60; x < w; x += 110) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 25, h);
    ctx.stroke();
  }
  for (let y = 100; y < h; y += 120) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y - 30);
    ctx.stroke();
  }

  // Park block
  ctx.fillStyle = '#064E3B';
  ctx.fillRect(70, 290, 180, 210);

  // Bold route polyline
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 16;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(145, 760);
  ctx.lineTo(145, 510);
  ctx.lineTo(395, 480);
  ctx.lineTo(410, 240);
  ctx.stroke();

  // Destination pin
  ctx.fillStyle = '#F43F5E';
  ctx.beginPath();
  ctx.arc(410, 240, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(410, 240, 10, 0, Math.PI * 2);
  ctx.fill();

  // Top search pill
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(28, 64, w - 56, 74);
  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('🔍 中環九記牛腩 · 步行 8 分鐘', 52, 110);

  // Bottom sheet
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(20, h - 310, w - 40, 280);
  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('歌賦街 21 號 · 中環', 48, h - 245);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '22px sans-serif';
  ctx.fillText('港鐵上環站 E2 出口步行 600 米', 48, h - 195);
  ctx.fillStyle = '#10B981';
  ctx.fillRect(48, h - 145, w - 96, 68);
  ctx.fillStyle = '#052E16';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('開始導航 · 8 分鐘', 180, h - 102);
}

function drawCentralPortraitScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
) {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0F172A');
  bg.addColorStop(0.55, '#1E293B');
  bg.addColorStop(1, '#090D16');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Architectural glass frame lines (sharp contrast)
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 4;
  for (let x = 80; x <= w - 80; x += 140) {
    ctx.beginPath();
    ctx.moveTo(x, 60);
    ctx.lineTo(x, h - 120);
    ctx.stroke();
  }
  for (let y = 120; y <= h - 160; y += 160) {
    ctx.beginPath();
    ctx.moveTo(60, y);
    ctx.lineTo(w - 60, y);
    ctx.stroke();
  }

  // Warm rim light behind portrait
  const rim = ctx.createRadialGradient(w / 2, h * 0.45, 40, w / 2, h * 0.45, 320);
  rim.addColorStop(0, 'rgba(245, 158, 11, 0.75)');
  rim.addColorStop(0.5, 'rgba(244, 63, 94, 0.25)');
  rim.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, w, h);

  // Portrait silhouette + crisp scarf & camera outline
  ctx.fillStyle = '#090A0D';
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.41, 115, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.78, 230, 270, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(w / 2 - 230, h * 0.78, 460, h * 0.22);

  // Crisp gold rim highlight on silhouette edge
  ctx.strokeStyle = '#FBBF24';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.41, 117, -Math.PI * 0.75, Math.PI * 0.25);
  ctx.stroke();

  // Sharp foreground railing
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(0, h - 110, w, 14);
}

function drawDragonsBackHikeScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
) {
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.55);
  sky.addColorStop(0, '#0284C7');
  sky.addColorStop(0.6, '#38BDF8');
  sky.addColorStop(1, '#BAE6FD');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h * 0.55);

  // Sea & islands
  ctx.fillStyle = '#0369A1';
  ctx.fillRect(0, h * 0.5, w, h * 0.5);

  // Sunbeams
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.beginPath();
  ctx.moveTo(w * 0.8, 0);
  ctx.lineTo(w * 0.5, h * 0.55);
  ctx.lineTo(w * 0.65, h * 0.55);
  ctx.closePath();
  ctx.fill();

  // Layered sharp mountain ridges (Dragon's Back)
  ctx.fillStyle = '#065F46';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.62);
  ctx.lineTo(240, h * 0.38);
  ctx.lineTo(520, h * 0.52);
  ctx.lineTo(790, h * 0.32);
  ctx.lineTo(1060, h * 0.48);
  ctx.lineTo(w, h * 0.42);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#064E3B';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.78);
  ctx.lineTo(310, h * 0.54);
  ctx.lineTo(640, h * 0.68);
  ctx.lineTo(960, h * 0.49);
  ctx.lineTo(w, h * 0.62);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // Crisp white stone trail steps on ridge
  ctx.strokeStyle = '#F8FAFC';
  ctx.lineWidth = 10;
  ctx.setLineDash([24, 14]);
  ctx.beginPath();
  ctx.moveTo(90, h * 0.88);
  ctx.lineTo(320, h * 0.6);
  ctx.lineTo(630, h * 0.71);
  ctx.lineTo(960, h * 0.52);
  ctx.stroke();
  ctx.setLineDash([]);
}

export async function generateDemoPhotos(): Promise<File[]> {
  const specs: Array<{
    name: string;
    width: number;
    height: number;
    mimeType: 'image/jpeg' | 'image/png';
    targetBytes?: number;
    draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  }> = [
    {
      name: 'IMG_4821.JPG',
      width: 1200,
      height: 900,
      mimeType: 'image/jpeg',
      targetBytes: 4_250_000,
      draw: (ctx, w, h) => drawHarbourSunsetScene(ctx, w, h, 0, 0, 0),
    },
    {
      name: 'IMG_4822.JPG',
      width: 1200,
      height: 900,
      mimeType: 'image/jpeg',
      targetBytes: 1_820_000,
      draw: (ctx, w, h) => drawHarbourSunsetScene(ctx, w, h, 4, 2, 0),
    },
    {
      name: 'IMG_4823.JPG',
      width: 1200,
      height: 900,
      mimeType: 'image/jpeg',
      targetBytes: 1_740_000,
      draw: (ctx, w, h) => drawHarbourSunsetScene(ctx, w, h, 7, -2, 1),
    },
    {
      name: 'IMG_4830.JPG',
      width: 900,
      height: 1200,
      mimeType: 'image/jpeg',
      targetBytes: 1_620_000,
      draw: (ctx, w, h) => drawChaChaanTengScene(ctx, w, h, 0, 0),
    },
    {
      name: 'IMG_4831.JPG',
      width: 900,
      height: 1200,
      mimeType: 'image/jpeg',
      targetBytes: 1_580_000,
      draw: (ctx, w, h) => drawChaChaanTengScene(ctx, w, h, 5, -3),
    },
    {
      name: 'IMG_4845.JPG',
      width: 900,
      height: 1200,
      mimeType: 'image/jpeg',
      targetBytes: 1_450_000,
      draw: (ctx, w, h) => drawBlurryLowResUpscale(ctx, w, h, 'mongkok'),
    },
    {
      name: 'IMG_4852.JPG',
      width: 900,
      height: 1200,
      mimeType: 'image/jpeg',
      targetBytes: 1_240_000,
      draw: (ctx, w, h) => drawBlurryLowResUpscale(ctx, w, h, 'pocket'),
    },
    {
      name: 'IMG_4860.PNG',
      width: 585,
      height: 1266,
      mimeType: 'image/png',
      draw: drawBoardingPassScreenshot,
    },
    {
      name: 'IMG_4864.PNG',
      width: 585,
      height: 1266,
      mimeType: 'image/png',
      draw: drawFpsReceiptScreenshot,
    },
    {
      name: 'IMG_4871.PNG',
      width: 585,
      height: 1266,
      mimeType: 'image/png',
      draw: drawMapRouteScreenshot,
    },
    {
      name: 'IMG_4888.JPG',
      width: 900,
      height: 1200,
      mimeType: 'image/jpeg',
      targetBytes: 4_650_000,
      draw: drawCentralPortraitScene,
    },
    {
      name: 'IMG_4895.JPG',
      width: 1200,
      height: 900,
      mimeType: 'image/jpeg',
      targetBytes: 3_620_000,
      draw: drawDragonsBackHikeScene,
    },
  ];

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('無法建立畫布環境');
  }

  const files: File[] = [];
  const baseTime = Date.now();

  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i];
    canvas.width = spec.width;
    canvas.height = spec.height;
    ctx.clearRect(0, 0, spec.width, spec.height);
    spec.draw(ctx, spec.width, spec.height);

    let blob = await canvasToBlobAsync(
      canvas,
      spec.mimeType,
      spec.mimeType === 'image/jpeg' ? 0.92 : undefined
    );

    if (spec.mimeType === 'image/jpeg' && spec.targetBytes) {
      blob = await padJpegWithComSegments(blob, spec.targetBytes);
    }

    const file = new File([blob], spec.name, {
      type: spec.mimeType,
      lastModified: baseTime - (specs.length - i) * 60_000,
    });
    files.push(file);
  }

  // Release temporary canvas backing store
  canvas.width = 0;
  canvas.height = 0;

  return files;
}
