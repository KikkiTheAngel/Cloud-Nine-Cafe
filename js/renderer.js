/**
 * CLOUD NINE CAFÉ — 2.5D CANVAS RENDERER
 * -------------------------------------
 * Lightweight rendering pipeline:
 * - Caches static venue backdrop (sky, walls, window frames, floor tiles, counters,
 *   coaster slots, and Dish Tub base) onto an offscreen canvas per location.
 * - Reuses a pre-allocated Y-depth sort buffer to minimize per-frame GC allocations.
 */
(function () {
  'use strict';
  try {

  const shadeCache = Object.create(null);

  function shadeHexColor(hex, percent) {
    if (!hex || hex[0] !== '#' || (hex.length !== 7 && hex.length !== 4)) return '#cbd5e1';
    const key = hex + '|' + percent;
    if (shadeCache[key]) return shadeCache[key];

    const full =
      hex.length === 4
        ? '#' + hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3]
        : hex;
    const num = parseInt(full.slice(1), 16);
    const amt = Math.round(2.55 * percent);
    const r = Math.min(255, Math.max(0, (num >> 16) + amt));
    const g = Math.min(255, Math.max(0, ((num >> 8) & 0x00ff) + amt));
    const b = Math.min(255, Math.max(0, (num & 0x0000ff) + amt));
    const out = '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
    shadeCache[key] = out;
    return out;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const radii = Array.isArray(r) ? r : [r || 0, r || 0, r || 0, r || 0];
    const maxR = Math.max(0, Math.min(Math.abs(w) / 2, Math.abs(h) / 2));
    const tl = Math.min(maxR, Math.max(0, radii[0] || 0));
    const tr = Math.min(maxR, Math.max(0, radii[1] !== undefined ? radii[1] : tl));
    const br = Math.min(maxR, Math.max(0, radii[2] !== undefined ? radii[2] : tl));
    const bl = Math.min(maxR, Math.max(0, radii[3] !== undefined ? radii[3] : tr));

    ctx.beginPath();
    ctx.moveTo(x + tl, y);
    ctx.lineTo(x + w - tr, y);
    if (tr > 0) ctx.arcTo(x + w, y, x + w, y + tr, tr);
    else ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + h - br);
    if (br > 0) ctx.arcTo(x + w, y + h, x + w - br, y + h, br);
    else ctx.lineTo(x + w, y + h);
    ctx.lineTo(x + bl, y + h);
    if (bl > 0) ctx.arcTo(x, y + h, x, y + h - bl, bl);
    else ctx.lineTo(x, y + h);
    ctx.lineTo(x, y + tl);
    if (tl > 0) ctx.arcTo(x, y, x + tl, y, tl);
    else ctx.lineTo(x, y);
    ctx.closePath();
  }

  if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      roundRectPath(this, x, y, w, h, r);
    };
  }

  function fillRoundRect(ctx, x, y, w, h, r, fill, stroke, lineWidth) {
    roundRectPath(ctx, x, y, w, h, r);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth || 2;
      ctx.stroke();
    }
  }

  function fillEllipse(ctx, x, y, rx, ry, fill, stroke, lineWidth, rot) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth || 1.8;
      ctx.stroke();
    }
  }

  function drawSpeechPill(ctx, cx, cy, w, h, r, fill, stroke, text, textColor, font) {
    fillRoundRect(ctx, cx - w / 2, cy, w, h, r, fill, stroke, stroke ? 2 : 0);
    ctx.fillStyle = textColor;
    ctx.font = font || 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(text, cx, cy + h * 0.72);
  }

  function drawChibiCharacter(targetCtx, x, y, look, opts, loadedSprites) {
    const scale = (opts && opts.scale) || 1;
    const hop = (opts && opts.hop) || 0;
    const spriteKey = opts && opts.spriteKey;

    targetCtx.save();
    targetCtx.translate(x, y - hop);
    targetCtx.scale(scale, scale);

    if (spriteKey && loadedSprites && loadedSprites[spriteKey]) {
      targetCtx.drawImage(loadedSprites[spriteKey], -42, -92, 84, 98);
      targetCtx.restore();
      return;
    }

    const hairStyle = look.hairStyle || 'Fluffy Bob';
    const hairFill = look.hairColor || '#fef08a';
    const hairStroke = shadeHexColor(hairFill, -22);
    const hasBun = hairStyle === 'Cloud Bun';

    // 1. Ground shadow (golden aura for VIP Critics)
    fillEllipse(
      targetCtx,
      0,
      4,
      look.isVip ? 24 : 20,
      look.isVip ? 9 : 7,
      look.isVip ? 'rgba(250, 204, 21, 0.42)' : 'rgba(59, 45, 74, 0.16)'
    );

    // 2. Angel wings
    const isSilk = look.wings === 'Seraphim Silk';
    const isTri = look.wings === 'Seraph Tri-Wing' || isSilk;
    const wingSpan = isTri ? 32 : look.wings === 'Mini Fluff' ? 20 : 26;
    const wingFill = isSilk ? '#fef3c7' : '#ffffff';
    const wingStroke = isSilk ? '#f59e0b' : '#ddd6fe';

    for (let dir = -1; dir <= 1; dir += 2) {
      fillEllipse(targetCtx, dir * (wingSpan * 0.65), -28, wingSpan * 0.55, 11, wingFill, wingStroke, 2, dir * -0.35);
      if (isTri) {
        fillEllipse(targetCtx, dir * (wingSpan * 0.52), -20, wingSpan * 0.42, 8, wingFill, wingStroke, 2, dir * -0.15);
      }
    }

    // 3. Back hair layer
    targetCtx.fillStyle = hairFill;
    targetCtx.strokeStyle = hairStroke;
    targetCtx.lineWidth = 1.6;

    if (hairStyle === 'Long Waves') {
      targetCtx.beginPath();
      targetCtx.moveTo(-17, -50);
      targetCtx.bezierCurveTo(-24, -36, -25, -20, -20, -11);
      targetCtx.quadraticCurveTo(-10, -8, 0, -11);
      targetCtx.quadraticCurveTo(10, -8, 20, -11);
      targetCtx.bezierCurveTo(25, -20, 24, -36, 17, -50);
      targetCtx.closePath();
      targetCtx.fill();
      targetCtx.stroke();
    } else if (hairStyle === 'Twin Curls') {
      for (let dir = -1; dir <= 1; dir += 2) {
        fillEllipse(targetCtx, dir * 18.5, -42, 6.5, 9, hairFill, hairStroke, 1.6, dir * 0.22);
        fillEllipse(targetCtx, dir * 20, -31, 6, 8.5, hairFill, hairStroke, 1.6, dir * 0.12);
      }
    } else if (hairStyle === 'Fluffy Bob') {
      targetCtx.beginPath();
      targetCtx.arc(0, -47, 19.5, Math.PI * 0.12, Math.PI * 0.88);
      targetCtx.quadraticCurveTo(-21, -35, -18, -48);
      targetCtx.arc(0, -49, 18.5, Math.PI, 0);
      targetCtx.quadraticCurveTo(21, -35, 18, -48);
      targetCtx.closePath();
      targetCtx.fill();
      targetCtx.stroke();
    } else if (hairStyle === 'Cloud Bun') {
      targetCtx.beginPath();
      targetCtx.arc(-5.5, -66.5, 5.5, 0, Math.PI * 2);
      targetCtx.arc(5.5, -66.5, 5.5, 0, Math.PI * 2);
      targetCtx.arc(0, -69.5, 6.8, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.stroke();
    } else {
      targetCtx.beginPath();
      targetCtx.arc(0, -48, 17.5, Math.PI * 0.85, Math.PI * 2.15);
      targetCtx.fill();
    }

    // 4. Outfit & apron
    targetCtx.fillStyle = look.outfitColor || '#f472b6';
    targetCtx.beginPath();
    targetCtx.moveTo(-15, -10);
    targetCtx.lineTo(-11, -34);
    targetCtx.lineTo(11, -34);
    targetCtx.lineTo(15, -10);
    targetCtx.closePath();
    targetCtx.fill();
    fillRoundRect(targetCtx, -9, -29, 18, 17, 4, '#ffffff');

    // 5. Head & facial features
    targetCtx.fillStyle = look.skin || '#ffe7d6';
    targetCtx.beginPath();
    targetCtx.arc(0, -47, 16, 0, Math.PI * 2);
    targetCtx.fill();

    targetCtx.fillStyle = '#3b2d4a';
    if (look.expression === 'Cozy Calm') {
      targetCtx.strokeStyle = '#3b2d4a';
      targetCtx.lineWidth = 1.8;
      targetCtx.beginPath();
      targetCtx.arc(-5.5, -46, 2.6, 0.1 * Math.PI, 0.9 * Math.PI);
      targetCtx.stroke();
      targetCtx.beginPath();
      targetCtx.arc(5.5, -46, 2.6, 0.1 * Math.PI, 0.9 * Math.PI);
      targetCtx.stroke();
    } else {
      targetCtx.beginPath();
      targetCtx.arc(-5.5, -46, 2.2, 0, Math.PI * 2);
      if (look.expression === 'Wink & Sparkle') {
        targetCtx.fillRect(3.5, -47, 5, 2);
      } else {
        targetCtx.arc(5.5, -46, 2.2, 0, Math.PI * 2);
      }
      targetCtx.fill();
    }

    targetCtx.fillStyle = 'rgba(244, 114, 182, 0.45)';
    targetCtx.beginPath();
    targetCtx.arc(-9, -42, 3, 0, Math.PI * 2);
    targetCtx.arc(9, -42, 3, 0, Math.PI * 2);
    targetCtx.fill();

    targetCtx.strokeStyle = '#3b2d4a';
    targetCtx.lineWidth = 1.6;
    targetCtx.beginPath();
    if (look.expression === 'Determined') {
      targetCtx.moveTo(-3, -41);
      targetCtx.lineTo(3, -41);
    } else {
      targetCtx.arc(0, -42, 3.5, 0.15 * Math.PI, 0.85 * Math.PI);
    }
    targetCtx.stroke();

    // 6. Front hair cap & framing locks
    targetCtx.fillStyle = hairFill;
    targetCtx.strokeStyle = hairStroke;
    targetCtx.lineWidth = 1.4;
    targetCtx.beginPath();
    targetCtx.arc(0, -49, 17, Math.PI * 1.02, Math.PI * 1.98);
    targetCtx.quadraticCurveTo(13, -49.5, 8.5, -52.5);
    targetCtx.quadraticCurveTo(4.5, -49.5, 0, -52.5);
    targetCtx.quadraticCurveTo(-4.5, -49.5, -8.5, -52.5);
    targetCtx.quadraticCurveTo(-13, -49.5, -17, -49);
    targetCtx.closePath();
    targetCtx.fill();
    targetCtx.stroke();

    if (hairStyle === 'Fluffy Bob' || hairStyle === 'Long Waves') {
      const endY = hairStyle === 'Long Waves' ? -20 : -34;
      const ctrlY = hairStyle === 'Long Waves' ? -36 : -42;
      for (let dir = -1; dir <= 1; dir += 2) {
        targetCtx.beginPath();
        targetCtx.moveTo(dir * 15, -51);
        targetCtx.quadraticCurveTo(dir * 20, ctrlY, dir * 14.5, endY);
        targetCtx.quadraticCurveTo(dir * 12.5, -38, dir * 14, -49);
        targetCtx.closePath();
        targetCtx.fill();
        targetCtx.stroke();
      }
    } else if (hairStyle === 'Short Crop') {
      for (let dir = -1; dir <= 1; dir += 2) {
        targetCtx.beginPath();
        targetCtx.moveTo(dir * 15.5, -51);
        targetCtx.lineTo(dir * 17.5, -43);
        targetCtx.lineTo(dir * 14.5, -43);
        targetCtx.closePath();
        targetCtx.fill();
      }
    }

    // 7. Headwear
    const hw = look.headwear;
    if (hw === 'Mini Crown' || hw === 'Comet Tiara') {
      targetCtx.save();
      targetCtx.translate(0, hasBun ? -59.5 : -63);
      if (hasBun) targetCtx.scale(0.85, 0.85);
      targetCtx.fillStyle = hw === 'Comet Tiara' ? '#38bdf8' : '#fbbf24';
      targetCtx.strokeStyle = hw === 'Comet Tiara' ? '#1d4ed8' : '#b45309';
      targetCtx.lineWidth = 1.2;
      targetCtx.beginPath();
      targetCtx.moveTo(-7, 0);
      targetCtx.lineTo(-4.5, -8);
      targetCtx.lineTo(0, -2.5);
      targetCtx.lineTo(4.5, -8);
      targetCtx.lineTo(7, 0);
      targetCtx.closePath();
      targetCtx.fill();
      targetCtx.stroke();
      targetCtx.restore();
    } else if (hw === 'Critic Beret') {
      fillEllipse(targetCtx, 2, hasBun ? -59 : -62, 12, 5.5, '#8b5cf6', '#4c1d95', 1.2, 0.18);
    } else if (hw === 'Ribbon Bow') {
      const bowY = hasBun ? -61 : -63.5;
      fillEllipse(targetCtx, -5.5, bowY, 5, 3, '#ec4899', '#9d174d', 1.1, -0.25);
      fillEllipse(targetCtx, 5.5, bowY, 5, 3, '#ec4899', '#9d174d', 1.1, 0.25);
      targetCtx.fillStyle = '#ec4899';
      targetCtx.beginPath();
      targetCtx.arc(0, bowY, 2.2, 0, Math.PI * 2);
      targetCtx.fill();
    } else if (hw === 'Café Visor') {
      fillRoundRect(targetCtx, -14.5, -58.5, 29, 5, 2.5, '#ffffff', '#cbd5e1', 1.2);
    } else if (hw === 'Star Clip') {
      targetCtx.save();
      targetCtx.translate(-11.5, -54.5);
      targetCtx.fillStyle = '#fde047';
      targetCtx.strokeStyle = '#d97706';
      targetCtx.lineWidth = 1;
      targetCtx.beginPath();
      for (let i = 0; i < 5; i++) {
        const oa = (i * 2 * Math.PI) / 5 - Math.PI / 2;
        const ia = oa + Math.PI / 5;
        if (i === 0) targetCtx.moveTo(Math.cos(oa) * 4.5, Math.sin(oa) * 4.5);
        else targetCtx.lineTo(Math.cos(oa) * 4.5, Math.sin(oa) * 4.5);
        targetCtx.lineTo(Math.cos(ia) * 2, Math.sin(ia) * 2);
      }
      targetCtx.closePath();
      targetCtx.fill();
      targetCtx.stroke();
      targetCtx.restore();
    }

    // 8. Halo
    const haloY = hasBun ? -81 : -76;
    const haloColor =
      look.halo === 'Starry Halo'
        ? '#38bdf8'
        : look.halo === 'Heart Halo'
        ? '#f472b6'
        : look.halo === 'Astral Prism'
        ? '#a855f7'
        : '#fbbf24';
    targetCtx.strokeStyle = haloColor;
    targetCtx.lineWidth = 2.5;
    targetCtx.beginPath();
    targetCtx.ellipse(0, haloY, 12, 3.8, 0, 0, Math.PI * 2);
    targetCtx.stroke();

    if (look.halo === 'Double Ring' || look.halo === 'Astral Prism') {
      targetCtx.lineWidth = 1.6;
      targetCtx.beginPath();
      targetCtx.ellipse(0, haloY - 4, 9, 2.8, 0, 0, Math.PI * 2);
      targetCtx.stroke();
    }
    if (look.halo === 'Starry Halo' || look.halo === 'Astral Prism') {
      targetCtx.fillStyle = '#fde047';
      targetCtx.beginPath();
      targetCtx.arc(-13, haloY, 2.2, 0, Math.PI * 2);
      targetCtx.arc(13, haloY, 2.2, 0, Math.PI * 2);
      targetCtx.fill();
    } else if (look.halo === 'Heart Halo') {
      targetCtx.fillStyle = '#ec4899';
      targetCtx.beginPath();
      targetCtx.arc(0, haloY - 3, 2.4, 0, Math.PI * 2);
      targetCtx.fill();
    }

    targetCtx.restore();
  }

  function createRenderer(canvas, deps) {
    const ctx = canvas.getContext('2d');
    const {
      DATA,
      COUNTER_SLOTS,
      DISHTUB_POS,
      TIER1_SEATS,
      TIER1_CUPS,
      TIER2_SEATS,
      TIER2_CUPS,
      TIER3_SEATS,
      TIER3_CUPS,
      QUEUE_FRONT_Y,
      QUEUE_PARTY_OFFSETS,
      loadedSprites,
      computePathPoints,
      fmt
    } = deps;

    // Offscreen static backdrop cache (regenerated only when venue changes)
    const backdropCanvas = document.createElement('canvas');
    backdropCanvas.width = canvas.width;
    backdropCanvas.height = canvas.height;
    const bCtx = backdropCanvas.getContext('2d');
    let cachedBackdropKey = '';
    const drawList = [];

    function rebuildBackdropCache(loc) {
      const W = backdropCanvas.width;
      const H = backdropCanvas.height;
      bCtx.clearRect(0, 0, W, H);

      if (loadedSprites[loc.spriteKey]) {
        bCtx.drawImage(loadedSprites[loc.spriteKey], 0, 0, W, H);
      } else {
        const skyGrad = bCtx.createLinearGradient(0, 0, 0, 165);
        skyGrad.addColorStop(0, loc.skyTop);
        skyGrad.addColorStop(1, loc.skyBot);

        bCtx.fillStyle = loc.wallColor;
        bCtx.fillRect(0, 0, W, 165);

        // Arched windows
        [330, 505, 680].forEach((wx) => {
          bCtx.save();
          bCtx.beginPath();
          bCtx.arc(wx, 68, 40, Math.PI, 0);
          bCtx.lineTo(wx + 40, 120);
          bCtx.lineTo(wx - 40, 120);
          bCtx.closePath();
          bCtx.fillStyle = skyGrad;
          bCtx.fill();
          bCtx.clip();

          if (loc.id === 'conservatory') {
            bCtx.strokeStyle = '#10b981';
            bCtx.lineWidth = 2;
            bCtx.beginPath();
            bCtx.moveTo(wx - 36, 40);
            bCtx.quadraticCurveTo(wx, 58, wx + 36, 42);
            bCtx.stroke();
            bCtx.fillStyle = '#fde047';
            bCtx.beginPath();
            bCtx.arc(wx, 62, 4, 0, Math.PI * 2);
            bCtx.fill();
          } else if (loc.id === 'palace') {
            bCtx.fillStyle = '#e0f2fe';
            bCtx.beginPath();
            bCtx.moveTo(wx, 34);
            bCtx.lineTo(wx - 10, 52);
            bCtx.lineTo(wx + 10, 52);
            bCtx.closePath();
            bCtx.fill();
          }
          bCtx.restore();

          bCtx.strokeStyle = loc.id === 'sanctuary' || loc.id === 'palace' ? '#fbbf24' : '#ffffff';
          bCtx.lineWidth = 3.5;
          bCtx.beginPath();
          bCtx.arc(wx, 68, 40, Math.PI, 0);
          bCtx.lineTo(wx + 40, 120);
          bCtx.lineTo(wx - 40, 120);
          bCtx.closePath();
          bCtx.stroke();
        });

        if (loc.id === 'sanctuary') {
          [252, 418, 592, 748].forEach((px) => {
            bCtx.fillStyle = '#fffbeb';
            bCtx.fillRect(px - 6, 12, 12, 110);
            bCtx.strokeStyle = '#f59e0b';
            bCtx.lineWidth = 1.5;
            bCtx.strokeRect(px - 6, 12, 12, 110);
          });
        }

        // Checkered 2.5D floor
        const tileW = 60;
        const tileH = 44;
        for (let row = 0; row < 9; row++) {
          for (let col = 0; col < 15; col++) {
            bCtx.fillStyle = (row + col) % 2 === 0 ? loc.floorA : loc.floorB;
            bCtx.fillRect(col * tileW, 165 + row * tileH, tileW, tileH);
          }
        }
      }

      // Backwall machine counter & coaster slots
      fillRoundRect(bCtx, 246, 112, 474, 56, 12, '#fffbeb', '#d97706', 3);
      COUNTER_SLOTS.forEach((slot) => fillEllipse(bCtx, slot.x, slot.y, 13, 5.5, '#fde68a'));

      // Crystal bussing station
      fillRoundRect(bCtx, DISHTUB_POS.x - 30, DISHTUB_POS.y - 22, 60, 44, 12, '#cffafe', '#06b6d4', 2.5);
      bCtx.font = '21px sans-serif';
      bCtx.textAlign = 'center';
      bCtx.fillText('🫧', DISHTUB_POS.x, DISHTUB_POS.y + 6);
      bCtx.fillStyle = '#0e7490';
      bCtx.font = 'bold 10px sans-serif';
      bCtx.fillText('Dish Tub', DISHTUB_POS.x, DISHTUB_POS.y + 32);

      // Left-side queue lane
      bCtx.fillStyle = '#fbcfe8';
      bCtx.fillRect(34, 224, 68, 286);
      bCtx.strokeStyle = '#f472b6';
      bCtx.lineWidth = 2;
      bCtx.strokeRect(34, 224, 68, 286);
      fillRoundRect(bCtx, 42, 494, 52, 14, 5, '#f43f5e');
      bCtx.fillStyle = '#ffffff';
      bCtx.font = 'bold 9px sans-serif';
      bCtx.fillText('ENTER ▲', 68, 504);

      cachedBackdropKey = loc.id + '|' + Boolean(loadedSprites[loc.spriteKey]);
    }

    function drawSkyEventOverlay(sim) {
      if (!sim.skyEvent) return;
      [330, 505, 680].forEach((wx, wIdx) => {
        ctx.save();
        ctx.beginPath();
        ctx.arc(wx, 68, 38, Math.PI, 0);
        ctx.lineTo(wx + 38, 118);
        ctx.lineTo(wx - 38, 118);
        ctx.closePath();
        ctx.clip();

        if (sim.skyEvent.id === 'shooting_stars') {
          const t = (Date.now() * 0.0015 + wIdx * 0.35) % 1;
          const sx = wx + 35 - t * 75;
          const sy = 34 + t * 65;
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + 16, sy - 12);
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (sim.skyEvent.id === 'rainbow_mist') {
          ['rgba(244,114,182,0.55)', 'rgba(250,204,21,0.55)', 'rgba(56,189,248,0.55)'].forEach((col, rIdx) => {
            ctx.strokeStyle = col;
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(wx, 118, 34 - rIdx * 5, Math.PI, 0);
            ctx.stroke();
          });
        } else if (sim.skyEvent.id === 'sunbeam') {
          ctx.fillStyle = 'rgba(254, 240, 138, 0.36)';
          ctx.beginPath();
          ctx.moveTo(wx - 15, 28);
          ctx.lineTo(wx + 25, 28);
          ctx.lineTo(wx + 42, 120);
          ctx.lineTo(wx - 35, 120);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      });
    }

    function drawMenuBoard(state) {
      const bx = 18;
      const by = 40;
      const bw = 208;
      const bh = 114;

      if (loadedSprites.menu_board) {
        ctx.drawImage(loadedSprites.menu_board, bx, by, bw, bh);
      } else {
        fillRoundRect(ctx, bx, by, bw, bh, 10, '#78350f', '#fbbf24', 2.5);
        fillRoundRect(ctx, bx + 5, by + 5, bw - 10, bh - 10, 7, '#2e243b');
      }

      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 9.5px Trebuchet MS, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('📋 BAKERY & VENUE MENU', bx + bw / 2, by + 16);

      const visibleDrinks = DATA.drinks.filter((d) => !d.venueId || d.venueId === state.locationId);
      visibleDrinks.forEach((d, idx) => {
        const rowY = by + 29 + idx * 12;
        const lvl = state.drinks[d.id] || 0;
        const isFeatured = state.featuredDrink === d.id;

        ctx.textAlign = 'left';
        if (lvl > 0) {
          ctx.fillStyle = isFeatured ? '#fde047' : d.venueId ? '#c4b5fd' : '#fdf4ff';
          ctx.font = isFeatured ? 'bold 9.5px Trebuchet MS, sans-serif' : '9.5px Trebuchet MS, sans-serif';
          ctx.fillText(`${d.icon} ${d.name}${isFeatured ? ' ★' : ''}`, bx + 10, rowY);
          ctx.textAlign = 'right';
          ctx.fillStyle = '#6ee7b7';
          ctx.font = 'bold 9px sans-serif';
          ctx.fillText(`${fmt(d.baseVal * lvl)}✨`, bx + bw - 10, rowY);
        } else {
          ctx.fillStyle = '#7c6f91';
          ctx.font = 'italic 9px Trebuchet MS, sans-serif';
          ctx.fillText(`🔒 ${d.venueId ? d.venueTag + ' Special' : '??? (Locked)'}`, bx + 12, rowY);
        }
      });
    }

    function drawBakeryAndPastryCase(state, bakeDur, pastryCap) {
      if (loadedSprites.bakery_counter) {
        ctx.drawImage(loadedSprites.bakery_counter, 20, 170, 98, 52);
      } else {
        fillRoundRect(ctx, 20, 182, 98, 36, [4, 0, 0, 10], '#d97706', '#92400e', 2);
        ctx.strokeStyle = '#b45309';
        ctx.lineWidth = 1.5;
        [42, 66, 90].forEach((sx) => {
          ctx.beginPath();
          ctx.moveTo(sx, 184);
          ctx.lineTo(sx, 216);
          ctx.stroke();
        });
        fillRoundRect(ctx, 18, 174, 100, 11, 5, '#fffbeb', '#f59e0b', 2);
        fillRoundRect(ctx, 36, 162, 22, 13, 4, '#f472b6');
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(82, 171, 5, Math.PI, 0);
        ctx.fill();
      }

      if (loadedSprites.pastry_case) {
        ctx.drawImage(loadedSprites.pastry_case, 118, 164, 110, 56);
      } else {
        fillRoundRect(ctx, 118, 198, 110, 20, [0, 4, 10, 0], '#f59e0b', '#92400e', 2);
        fillRoundRect(ctx, 194, 201, 28, 14, 3, state.ovenBatches > 0 ? '#fef08a' : '#451a03');
        if (state.ovenBatches > 0) {
          const pct = Math.min(1, state.ovenTimer / bakeDur);
          ctx.fillStyle = '#f97316';
          ctx.fillRect(195, 212, 26 * pct, 3);
        }

        fillRoundRect(ctx, 118, 164, 110, 35, [4, 12, 2, 2], 'rgba(232, 245, 255, 0.82)', '#38bdf8', 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(122, 182);
        ctx.lineTo(224, 182);
        ctx.stroke();

        ctx.font = '13px sans-serif';
        ctx.textAlign = 'center';
        const pastryIcons = ['🥐', '🧁', '🍩', '🍰', '🥧', '🍪'];
        const displayCount = Math.min(6, state.pastryStock);
        for (let i = 0; i < displayCount; i++) {
          ctx.fillText(pastryIcons[i], 138 + (i % 3) * 34, i < 3 ? 179 : 196);
        }

        ctx.fillStyle = state.pastryStock > 0 ? '#92400e' : '#be123c';
        ctx.font = 'bold 9px sans-serif';
        const ovenTag = state.ovenBatches > 0 ? ` 🔥+${state.ovenBatches}` : '';
        ctx.fillText(`🥐 ${state.pastryStock}/${pastryCap}${ovenTag}`, 173, 160);
      }
    }

    function drawDeliveredCups(b, cupPositions, drinksById) {
      if (!b.deliveredDrinks || b.deliveredDrinks.length === 0) return;
      if (b.status !== 'waitingDrink' && b.status !== 'sipping') return;
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      b.deliveredDrinks.forEach((dId, cIdx) => {
        const dObj = drinksById[dId] || DATA.drinks[0];
        const cp = cupPositions[cIdx] || { x: 0, y: 2 };
        ctx.fillText(dObj.icon, cp.x, cp.y);
      });
      if (b.pairedPastries > 0) {
        ctx.font = '11px sans-serif';
        ctx.fillText('🥐', 0, -5);
      }
    }

    function drawSingleBooth(b, level, bonusPct, drinksById) {
      ctx.save();
      ctx.translate(b.x, b.y);

      if (level <= 0) {
        ctx.setLineDash([5, 5]);
        fillRoundRect(ctx, -54, -36, 108, 72, 14, 'rgba(255, 255, 255, 0.52)', '#cbd5e1', 2);
        ctx.setLineDash([]);
        ctx.fillStyle = '#64748b';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`Spot #${b.num} (Locked)`, 0, 4);
        ctx.restore();
        return;
      }

      const seatedTotal = b.status === 'walkingToBooth' ? b.seatedCount || 0 : b.partySize || 0;
      const hasGuests = b.status === 'walkingToBooth' || b.status === 'waitingDrink' || b.status === 'sipping';

      if (level === 1) {
        fillEllipse(ctx, 0, 6, 52, 26, 'rgba(244, 114, 182, 0.14)');
        fillEllipse(ctx, -31, 8, 12, 8, '#f9a8d4', '#db2777', 1.8);
        fillEllipse(ctx, 31, 8, 12, 8, '#f9a8d4', '#db2777', 1.8);
        fillEllipse(ctx, 0, 2, 24, 17, '#ffffff', '#f59e0b', 2.5);
        ctx.fillStyle = '#92400e';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`#${b.num}`, 0, 6);
        drawDeliveredCups(b, TIER1_CUPS, drinksById);

        if (hasGuests) {
          for (let sIdx = 0; sIdx < Math.min(2, seatedTotal); sIdx++) {
            const member = b.members[sIdx];
            const seat = TIER1_SEATS[sIdx];
            if (member && seat) drawChibiCharacter(ctx, seat.x, seat.y, member, { scale: 0.68, spriteKey: member.spriteKey }, loadedSprites);
          }
        }
      } else if (level === 2) {
        fillEllipse(ctx, 0, 4, 55, 32, 'rgba(139, 92, 246, 0.14)');
        fillEllipse(ctx, -26, -14, 13, 9, '#c4b5fd', '#7c3aed', 1.8, -0.35);
        fillEllipse(ctx, 26, -14, 13, 9, '#c4b5fd', '#7c3aed', 1.8, 0.35);

        if (hasGuests) {
          for (let sIdx = 0; sIdx < Math.min(2, seatedTotal); sIdx++) {
            const member = b.members[sIdx];
            const seat = TIER2_SEATS[sIdx];
            if (member && seat) drawChibiCharacter(ctx, seat.x, seat.y, member, { scale: 0.68, spriteKey: member.spriteKey }, loadedSprites);
          }
        }

        ctx.fillStyle = '#fffbeb';
        ctx.strokeStyle = '#8b5cf6';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(-13, -4, 18, 0, Math.PI * 2);
        ctx.arc(13, -4, 18, 0, Math.PI * 2);
        ctx.arc(0, 10, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(-13, -4, 18, Math.PI * 0.62, Math.PI * 1.92);
        ctx.arc(13, -4, 18, Math.PI * 1.08, Math.PI * 0.38);
        ctx.arc(0, 10, 18, Math.PI * 0.08, Math.PI * 0.92);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#6d28d9';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`#${b.num}`, 0, 5);
        drawDeliveredCups(b, TIER2_CUPS, drinksById);
        fillEllipse(ctx, 0, 29, 14, 8, '#c4b5fd', '#7c3aed', 1.8);

        if (hasGuests && seatedTotal >= 3 && b.members[2]) {
          drawChibiCharacter(ctx, TIER2_SEATS[2].x, TIER2_SEATS[2].y, b.members[2], { scale: 0.68, spriteKey: b.members[2].spriteKey }, loadedSprites);
        }
      } else {
        const isGold = level >= 4;
        const sofaFill = isGold ? '#ec4899' : '#f472b6';
        const sofaStroke = isGold ? '#fbbf24' : null;

        fillRoundRect(ctx, -52, -32, 104, 22, 8, sofaFill, sofaStroke, 1.8);
        if (hasGuests) {
          for (let sIdx = 0; sIdx < Math.min(2, seatedTotal); sIdx++) {
            const member = b.members[sIdx];
            const seat = TIER3_SEATS[sIdx];
            if (member && seat) drawChibiCharacter(ctx, seat.x, seat.y, member, { scale: 0.68, spriteKey: member.spriteKey }, loadedSprites);
          }
        }

        fillRoundRect(ctx, -48, -14, 96, 30, 8, isGold ? '#fffbeb' : '#ffffff', isGold ? '#f59e0b' : '#e9d5ff', isGold ? 3 : 2.5);
        ctx.fillStyle = isGold ? '#b45309' : '#6d28d9';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(isGold ? `#${b.num} ★+${bonusPct}%` : `#${b.num}`, 0, 4);
        drawDeliveredCups(b, TIER3_CUPS, drinksById);

        fillRoundRect(ctx, -52, 12, 104, 22, 8, sofaFill, sofaStroke, 1.8);
        if (hasGuests) {
          for (let sIdx = 2; sIdx < Math.min(4, seatedTotal); sIdx++) {
            const member = b.members[sIdx];
            const seat = TIER3_SEATS[sIdx];
            if (member && seat) drawChibiCharacter(ctx, seat.x, seat.y, member, { scale: 0.68, spriteKey: member.spriteKey }, loadedSprites);
          }
        }
      }

      // Speech bubble above table/booth
      if (b.status === 'walkingToBooth') {
        const label = b.hasVip ? '⭐ VIP Seating' : b.partySize > 1 ? `👥${b.partySize} Seating` : 'Seating';
        drawSpeechPill(ctx, 0, -58, b.hasVip || b.partySize > 1 ? 74 : 54, 20, 9, b.hasVip ? '#fef3c7' : '#f3e8ff', null, label, b.hasVip ? '#92400e' : '#6d28d9', 'bold 10px sans-serif');
      } else if (b.status === 'waitingDrink') {
        const icons = b.remainingDrinks.map((id) => (drinksById[id] || DATA.drinks[0]).icon).join('');
        const bw = Math.max(48, 24 + (b.remainingDrinks.length + (b.hasVip ? 1 : 0)) * 14);
        drawSpeechPill(ctx, 0, -62, bw, 24, 10, b.hasVip ? '#fffbeb' : '#ffffff', b.hasVip ? '#f59e0b' : '#8b5cf6', (b.hasVip ? '⭐' : '') + icons, '#3b2d4a', '13px sans-serif');
      } else if (b.status === 'sipping') {
        const label = b.hasVip ? '⭐ VIP Yum!' : b.partySize > 1 ? `☕ Yum! ×${b.partySize}` : '☕ Yum!';
        drawSpeechPill(ctx, 0, -58, b.hasVip || b.partySize > 1 ? 70 : 50, 20, 9, '#ecfdf5', null, label, '#059669', 'bold 10.5px sans-serif');
      } else if (b.status === 'dirty') {
        drawSpeechPill(ctx, 0, -60, 62, 24, 10, '#ffe4e6', '#f43f5e', '🍽️✨ Bus', '#be123c', 'bold 11px sans-serif');
      }

      ctx.restore();
    }

    function renderScene(state, sim, helpers) {
      const loc = helpers.loc;
      const cacheKey = loc.id + '|' + Boolean(loadedSprites[loc.spriteKey]);
      if (cacheKey !== cachedBackdropKey) {
        rebuildBackdropCache(loc);
      }

      // 1. Blit cached static room backdrop in 1 draw call
      ctx.drawImage(backdropCanvas, 0, 0);

      // 2. Dynamic sky event weather inside windows
      drawSkyEventOverlay(sim);

      // 3. Signboard & menu board
      fillRoundRect(ctx, 355, 8, 290, 32, 10, '#78350f', '#fbbf24', 2.5);
      ctx.fillStyle = '#fef3c7';
      ctx.font = 'bold 14px Trebuchet MS, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`☕ ${state.managerLook.cafeName || 'Cloud Nine Café'} ☕`, 500, 29);

      drawMenuBoard(state);

      // 4. Coffee machines & counter drinks
      DATA.machines.forEach((m, idx) => {
        const mx = 285 + idx * 78;
        const my = 98;
        const lvl = state.machines[m.id] || 0;
        ctx.globalAlpha = lvl > 0 ? 1.0 : 0.35;
        if (loadedSprites[m.spriteKey]) {
          ctx.drawImage(loadedSprites[m.spriteKey], mx - 24, my - 24, 48, 48);
        } else {
          fillRoundRect(ctx, mx - 20, my - 18, 40, 35, 8, '#fde68a', '#b45309', 2);
          ctx.font = '19px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(m.icon, mx, my + 5);
        }
        if (lvl > 0) {
          ctx.fillStyle = '#6d28d9';
          ctx.font = 'bold 10px sans-serif';
          ctx.fillText(`Lv.${lvl}`, mx, my + 26);
        }
        ctx.globalAlpha = 1.0;
      });

      if (sim.brewSurgeTimer > 0) {
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 3;
        ctx.strokeRect(248, 76, 470, 46);
      }

      const drinksById = helpers.drinksById;
      sim.counterDrinks.forEach((cd) => {
        const d = drinksById[cd.drinkId] || DATA.drinks[0];
        ctx.font = '19px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(d.icon, cd.x, cd.y + 4);
        ctx.fillStyle = '#4c1d95';
        ctx.font = 'bold 9.5px sans-serif';
        ctx.fillText(`#${cd.boothId + 1}`, cd.x, cd.y - 12);
      });

      // 5. Manager queue path & numbered rings
      const mgr = sim.managerActor;
      if (mgr.queue.length > 0) {
        ctx.save();
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.moveTo(mgr.x, mgr.y);
        let lx = mgr.x;
        let ly = mgr.y;
        mgr.queue.forEach((q) => {
          const pts = computePathPoints(lx, ly, q.x, q.y);
          pts.forEach((pt) => ctx.lineTo(pt.x, pt.y));
          lx = q.x;
          ly = q.y;
        });
        ctx.stroke();
        ctx.setLineDash([]);

        mgr.queue.forEach((q, idx) => {
          ctx.fillStyle = '#fbbf24';
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(q.x, q.y, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#451a03';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(String(idx + 1), q.x, q.y + 4);
        });
        ctx.restore();
      }

      // 6. Y-Depth-Sorted Floor Objects (reusing drawList buffer)
      drawList.length = 0;
      drawList.push({ sortY: 196, kind: 'bakery' });

      sim.booths.forEach((b, idx) => drawList.push({ sortY: b.y + 8, kind: 'booth', b, idx }));

      sim.queueParties.forEach((p, idx) => {
        p.members.forEach((member, mIdx) => {
          const off = QUEUE_PARTY_OFFSETS[mIdx] || { dx: 0, dy: 0 };
          drawList.push({ sortY: p.y + off.dy, kind: 'qmember', mx: p.x + off.dx, my: p.y + off.dy, member, size: p.size });
        });
        drawList.push({ sortY: p.y + 26, kind: 'qbadge', p, idx });
      });

      sim.walkingGuests.forEach((wg) => {
        if (wg.delay <= 0) drawList.push({ sortY: wg.y, kind: 'wguest', wg });
      });

      DATA.staff.forEach((s) => {
        const actor = sim.staffActors[s.id];
        if (actor) drawList.push({ sortY: actor.y, kind: 'staff', s, actor });
      });

      drawList.push({ sortY: mgr.y, kind: 'manager' });
      drawList.sort((a, b) => a.sortY - b.sortY);

      const hopOffset = mgr.hopTimer > 0 ? Math.sin((mgr.hopTimer / 0.45) * Math.PI) * 14 : 0;

      for (let i = 0; i < drawList.length; i++) {
        const item = drawList[i];
        if (item.kind === 'bakery') {
          drawBakeryAndPastryCase(state, helpers.bakeDur, helpers.pastryCap);
        } else if (item.kind === 'booth') {
          const lvl = helpers.getBoothLevel(item.idx);
          drawSingleBooth(item.b, lvl, helpers.getBoothBonusPct(lvl), drinksById);
        } else if (item.kind === 'qmember') {
          drawChibiCharacter(ctx, item.mx, item.my, item.member, { scale: item.size > 1 ? 0.7 : 0.78, spriteKey: item.member.spriteKey }, loadedSprites);
        } else if (item.kind === 'qbadge') {
          const p = item.p;
          if (item.idx === 0 && Math.abs(p.y - QUEUE_FRONT_Y) < 16) {
            const icons = p.members.map((m) => (drinksById[m.drinkId] || DATA.drinks[0]).icon).join('');
            if (!p.orderReady) {
              const remSec = Math.max(1, Math.ceil((p.orderDelay || 1) - (p.orderTimer || 0)));
              const waitingStock = state.pastryStock < p.size;
              const waitLabel = waitingStock ? `⏳🥐 ${remSec}s` : `💭 ${icons}`;
              const w = waitingStock ? 62 : Math.max(50, 26 + p.size * 15);
              drawSpeechPill(ctx, p.x, p.y - 72, w, 21, 9, '#f3e8ff', '#a78bfa', waitLabel, '#5b21b6', 'bold 10px sans-serif');
            } else {
              const label = p.isVip ? `⭐VIP ${icons}` : p.size > 1 ? `❗👥${p.size} ${icons}` : `❗${icons}`;
              drawSpeechPill(ctx, p.x, p.y - 72, Math.max(54, 30 + p.size * 16), 22, 9, p.isVip ? '#fde68a' : '#fef08a', p.isVip ? '#b45309' : '#d97706', label, '#92400e', 'bold 10.5px sans-serif');
            }
          } else if (p.isVip || p.size > 1) {
            drawSpeechPill(ctx, p.x, p.y - 64, 48, 16, 8, p.isVip ? '#fef3c7' : 'rgba(255,255,255,0.92)', p.isVip ? '#f59e0b' : '#c4b5fd', p.isVip ? '⭐ VIP' : `👥 ×${p.size}`, p.isVip ? '#b45309' : '#6d28d9', 'bold 9.5px sans-serif');
          }
        } else if (item.kind === 'wguest') {
          drawChibiCharacter(ctx, item.wg.x, item.wg.y, item.wg.member, { scale: 0.74, spriteKey: item.wg.member.spriteKey }, loadedSprites);
        } else if (item.kind === 'staff') {
          const look = state.staffLook[item.s.id] || {};
          const a = item.actor;
          drawChibiCharacter(ctx, a.x, a.y, look, { scale: 0.85, spriteKey: item.s.spriteKey }, loadedSprites);
          drawSpeechPill(ctx, a.x, a.y + 6, 48, 14, 6, 'rgba(255,255,255,0.88)', null, look.name || item.s.defaultName, '#5b21b6', 'bold 9px sans-serif');
          a.hands.forEach((h, hIdx) => {
            ctx.font = '15px sans-serif';
            ctx.fillText(h.kind === 'dishes' ? '🍽️' : '☕', a.x + (hIdx === 0 ? -18 : 18), a.y - 24);
          });
        } else if (item.kind === 'manager') {
          drawChibiCharacter(ctx, mgr.x, mgr.y, state.managerLook, { scale: 0.96, hop: hopOffset, spriteKey: 'manager' }, loadedSprites);
          drawSpeechPill(ctx, mgr.x, mgr.y + 7, 64, 15, 7, '#fef08a', '#d97706', `👑 ${state.managerLook.name || 'Celeste'}`, '#78350f', 'bold 10px sans-serif');
          mgr.hands.forEach((h, hIdx) => {
            ctx.font = '16px sans-serif';
            ctx.fillText(h.kind === 'dishes' ? '🍽️' : '☕', mgr.x + (hIdx === 0 ? -22 : 22), mgr.y - 28 - hopOffset);
          });
        }
      }

      // 7. Golden feather wisps & floating feedback popups
      const bobY = Math.sin(Date.now() * 0.006) * 5;
      sim.wisps.forEach((w) => {
        ctx.save();
        ctx.translate(w.x, w.y + bobY);
        ctx.fillStyle = 'rgba(254, 240, 138, 0.65)';
        ctx.beginPath();
        ctx.arc(0, 0, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = '20px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🪶', 0, 7);
        ctx.restore();
      });

      sim.popups.forEach((p) => {
        ctx.save();
        ctx.globalAlpha = Math.min(1, p.life);
        ctx.font = 'bold 13px Trebuchet MS, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(p.text, p.x + 1, p.y + 1);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y);
        ctx.restore();
      });
    }

    return {
      drawChibiCharacter: (targetCtx, x, y, look, opts) =>
        drawChibiCharacter(targetCtx, x, y, look, opts, loadedSprites),
      renderScene
    };
  }

  window.CafeRenderer = { createRenderer };
  } catch (err) {
    console.error('CafeRenderer init error:', err);
    if (window.__showCafeBootError) window.__showCafeBootError(err, 'renderer.js');
  }
})();
