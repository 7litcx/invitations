/**
 * ticket.js - منطق تذكرة الدعوة الإلكترونية المخصصة بالباركود الملكي
 */

document.addEventListener('DOMContentLoaded', async () => {
  initStore();
  
  const urlParams = new URLSearchParams(window.location.search);
  const ticketId = urlParams.get('id');

  if (!ticketId) {
    showErrorState('لم يتم العثور على كود الدعوة في الرابط.');
    return;
  }

  // جلب الدعوة من الذاكرة المحلية أو من Supabase مباشرة
  const invitation = await fetchInvitationById(ticketId);
  if (!invitation) {
    showErrorState('عذراً، هذه الدعوة غير موجودة في النظام أو تم إلغاؤها.');
    return;
  }

  renderTicket(invitation);
  generateTicketQR(invitation);
  setupTicketActions(invitation);
});

function formatPeopleCountLabel(count) {
  const num = Math.max(1, parseInt(count, 10) || 1);
  if (num === 1) return '1 شخص';
  if (num === 2) return '2 شخصان';
  if (num >= 3 && num <= 10) return `${num} أشخاص`;
  return `${num} شخص`;
}

function renderTicket(invitation) {
  document.getElementById('ticket-loading').classList.add('hidden');
  document.getElementById('ticket-content').classList.remove('hidden');

  const peopleCount = Math.max(1, parseInt(invitation.peopleCount, 10) || 1);
  const isVip = invitation.type === 'VIP';

  // تعبئة اسم المدعو في القالب المعتمد
  const guestEl = document.getElementById('ticket-guest-name');
  if (guestEl) {
    guestEl.textContent = invitation.guestName || '';
    if ((invitation.guestName || '').length > 26) {
      guestEl.style.fontSize = 'clamp(0.72rem, 2.8vw, 0.95rem)';
    } else {
      guestEl.style.fontSize = '';
    }
  }

  // تعبئة عدد الأشخاص في شارة القالب وكرت التفاصيل
  const peopleBadgeEl = document.getElementById('ticket-people-count-badge');
  if (peopleBadgeEl) peopleBadgeEl.textContent = peopleCount;

  const peopleDetailEl = document.getElementById('ticket-people-count-detail');
  if (peopleDetailEl) peopleDetailEl.textContent = formatPeopleCountLabel(peopleCount);

  const codeEl = document.getElementById('ticket-code');
  if (codeEl) codeEl.textContent = invitation.id;

  const hostLabel = document.getElementById('ticket-host-label');
  if (hostLabel) hostLabel.textContent = 'الداعي:';

  const gradNameEl = document.getElementById('ticket-grad-name');
  if (gradNameEl) gradNameEl.textContent = invitation.graduateName || 'أم أصيل عادل عبدالرحمن باراس';

  const catBadge = document.getElementById('ticket-category-badge');
  if (catBadge) {
    catBadge.innerHTML = `<span class="badge-event-wedding"><i class="fa-solid fa-ring"></i> حفل زفاف</span>`;
  }

  const eventNameEl = document.getElementById('ticket-event-name');
  if (eventNameEl) eventNameEl.textContent = invitation.event || 'أفراح آل باراس';

  const venueTime = document.getElementById('ticket-venue-time');
  if (venueTime) venueTime.textContent = 'قاعة مكة • الجمعة ١ / ١ / ٢٠٢٧ م';

  // شارة نوع الدعوة
  const typeContainer = document.getElementById('ticket-type-badge-container');
  if (typeContainer) {
    if (isVip) {
      typeContainer.innerHTML = `
        <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-gradient-to-r from-amber-500 to-amber-700 text-white shadow-sm border border-amber-400/50">
          <i class="fa-solid fa-crown text-[11px]"></i> دعوة VIP خاصة
        </span>
      `;
    } else {
      typeContainer.innerHTML = `
        <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-700 text-amber-200 border border-amber-500/30">
          <i class="fa-solid fa-ring text-xs"></i> دعوة رسمية (${formatPeopleCountLabel(peopleCount)})
        </span>
      `;
    }
  }

  // شارة حالة التذكرة
  const statusEl = document.getElementById('ticket-status-badge');
  if (statusEl) {
    if (invitation.status === 'صالحة') {
      statusEl.className = 'px-3 py-1 rounded-full text-xs font-bold bg-emerald-950/80 text-emerald-400 border border-emerald-600/50';
      statusEl.textContent = 'تذكرة صالحة للدخول';
    } else {
      statusEl.className = 'px-3 py-1 rounded-full text-xs font-bold bg-rose-950/80 text-rose-400 border border-rose-600/50';
      statusEl.textContent = 'تم استخدام التذكرة مسبقاً';
    }
  }
}

let _lastCrispQRCanvas = null;

/**
 * بناء Canvas باركود نقي بمربعات صحيحة وهامش أبيض قياسي (4 مربعات) لضمان القراءة الفورية من كاميرا الجوال
 */
function buildCrispQRCanvas(qrPayload, modulePx = 10, quietModules = 4) {
  if (typeof QRCode === 'undefined') return null;

  const tempDiv = document.createElement('div');
  const qr = new QRCode(tempDiv, {
    text: qrPayload,
    width: 256,
    height: 256,
    colorDark: '#000000',
    colorLight: '#ffffff',
    correctLevel: QRCode.CorrectLevel.L
  });

  const model = qr && qr._oQRCode;
  if (!model || typeof model.getModuleCount !== 'function') {
    return null;
  }

  const count = model.getModuleCount();
  const totalModules = count + quietModules * 2;
  const size = totalModules * modulePx;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  // خلفية بيضاء نقية تضمن منطقة الهدوء (Quiet Zone) حول الباركود بالكامل
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#000000';
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (model.isDark(row, col)) {
        ctx.fillRect(
          (col + quietModules) * modulePx,
          (row + quietModules) * modulePx,
          modulePx,
          modulePx
        );
      }
    }
  }

  return canvas;
}

/**
 * توليد الباركود QR بدقة وموثوقية عالية داخل المربع المخصص بالقالب
 * يضمّن الرابط الكامل للتذكرة بحيث يفتح الدعوة مباشرة عند مسحه بكاميرا الجوال أو الماسح
 */
function generateTicketQR(invitation) {
  const container = document.getElementById('ticket-qrcode-container');
  if (!container) return;
  container.innerHTML = '';

  const dirPath = window.location.pathname.replace(/[^/]*$/, '');
  const baseTicketUrl = window.location.protocol.startsWith('http')
    ? `${window.location.origin}${dirPath}`
    : 'https://invitations.soulmediaa.com/';
  const qrPayload = `${baseTicketUrl}?id=${encodeURIComponent(invitation.id)}`;

  try {
    const crispCanvas = buildCrispQRCanvas(qrPayload, 12, 3);
    if (crispCanvas) {
      _lastCrispQRCanvas = crispCanvas;
      const qrImg = document.createElement('img');
      qrImg.src = crispCanvas.toDataURL('image/png');
      qrImg.alt = `QR-${invitation.id}`;
      qrImg.className = 'w-full h-full object-contain block';
      container.appendChild(qrImg);
      return;
    }
  } catch (e) {
    console.warn('Crisp QR canvas error, falling back:', e);
  }

  // احتياطي دائم بصورة QR عالية التباين مع هامش أبيض قياسي
  const qrImg = document.createElement('img');
  qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=360x360&margin=16&color=000000&bgcolor=ffffff&ecc=L&data=${encodeURIComponent(qrPayload)}`;
  qrImg.alt = `QR-${invitation.id}`;
  qrImg.className = 'w-full h-full object-contain block';
  container.appendChild(qrImg);
}

function setupTicketActions(invitation) {
  const peopleCount = Math.max(1, parseInt(invitation.peopleCount, 10) || 1);

  // زر واتساب المحدث للقالب المعتمد
  document.getElementById('btn-ticket-whatsapp')?.addEventListener('click', () => {
    const text = `💍 *دعوة حفل زفاف | أفراح آل باراس*\n\nتتشرف أسرة أم أصيل عادل عبدالرحمن باراس بدعوة:\nالمكرم / *${invitation.guestName}*\nعدد الأشخاص: *${formatPeopleCountLabel(peopleCount)}*\n\nلحضور حفل زواج ابنتهم يوم الجمعة ١ / ١ / ٢٠٢٧ م في قاعة مكة.\nيرجى فتح الرابط لإبراز بطاقة الدعوة والباركود عند الدخول:\n${window.location.href}`;
    const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
  });

  // زر نسخ الرابط
  document.getElementById('btn-ticket-copy')?.addEventListener('click', () => {
    navigator.clipboard.writeText(window.location.href).then(() => {
      showToast.success('تم نسخ رابط بطاقة الدعوة إلى الحافظة بنجاح!', 'تم النسخ');
    });
  });

  // زر حفظ الدعوة كصورة
  document.getElementById('btn-ticket-save-image')?.addEventListener('click', () => {
    saveTicketAsImage(invitation);
  });

  // تكبير الباركود عند الضغط عليه لتسهيل المسح
  const zoomBtn = document.getElementById('btn-zoom-qr');
  const zoomModal = document.getElementById('qr-zoom-modal');
  const closeZoomBtn = document.getElementById('close-qr-zoom-modal');
  const zoomContainer = document.getElementById('qr-zoom-container');
  const zoomCode = document.getElementById('qr-zoom-code');

  if (zoomBtn && zoomModal) {
    zoomBtn.addEventListener('click', () => {
      if (zoomContainer) {
        zoomContainer.innerHTML = '';
        const srcImg = document.querySelector('#ticket-qrcode-container img');
        if (srcImg) {
          const cloned = document.createElement('img');
          cloned.src = srcImg.src;
          cloned.alt = srcImg.alt;
          zoomContainer.appendChild(cloned);
        }
      }
      if (zoomCode) zoomCode.textContent = invitation.id;
      zoomModal.classList.remove('hidden');
    });

    closeZoomBtn?.addEventListener('click', () => zoomModal.classList.add('hidden'));
    zoomModal.addEventListener('click', (e) => {
      if (e.target === zoomModal) zoomModal.classList.add('hidden');
    });
  }
}

/**
 * حفظ بطاقة الدعوة كصورة عالية الدقة PNG
 */
async function saveTicketAsImage(invitation) {
  const saveBtn = document.getElementById('btn-ticket-save-image');
  const originalHtml = saveBtn ? saveBtn.innerHTML : '';

  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> <span>جاري التجهيز...</span>';
  }

  try {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    const visualCard = document.getElementById('ticket-visual-card');
    if (!visualCard) throw new Error('تعذر العثور على بطاقة الدعوة');

    let canvas = null;

    // المحاولة 1: رسم مباشر بدقة فائقة (1152x2048) لضمان توسيط الخط العربي ونقاء الباركود
    try {
      canvas = await renderNativeCanvasTicket(invitation);
    } catch (e) {
      console.warn('Native canvas error, falling back to html2canvas:', e);
    }

    // المحاولة 2 (احتياطي): عبر مكتبة html2canvas
    if (!canvas && typeof html2canvas !== 'undefined') {
      try {
        canvas = await html2canvas(visualCard, {
          scale: 3,
          useCORS: true,
          allowTaint: true,
          backgroundColor: null,
          logging: false,
          onclone: (clonedDoc) => {
            const card = clonedDoc.getElementById('ticket-visual-card');
            if (card) {
              card.style.boxShadow = 'none';
              card.style.margin = '0';
              card.style.border = 'none';
            }
          }
        });
      } catch (e) {
        console.warn('html2canvas fallback error:', e);
      }
    }

    if (!canvas) {
      throw new Error('تعذر إنشاء صورة التذكرة');
    }

    const cleanName = (invitation.guestName || 'الضيف')
      .trim()
      .replace(/[/\\?%*:|"<>]+/g, '')
      .replace(/\s+/g, '_');
    const fileName = `دعوة_${cleanName}_${invitation.id}.png`;

    if (canvas.toBlob) {
      canvas.toBlob((blob) => {
        if (!blob) {
          downloadViaDataUrl(canvas, fileName);
          return;
        }
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.download = fileName;
        link.href = blobUrl;
        document.body.appendChild(link);
        link.click();
        setTimeout(() => {
          link.remove();
          URL.revokeObjectURL(blobUrl);
        }, 2000);
        showToast.success('تم حفظ بطاقة الدعوة كصورة بجودة فائقة بنجاح!', 'تم الحفظ');
      }, 'image/png', 1.0);
    } else {
      downloadViaDataUrl(canvas, fileName);
    }

  } catch (err) {
    console.error('Error saving ticket image:', err);
    showToast.error('حدث خطأ أثناء حفظ الصورة، يرجى إعادة المحاولة.', 'خطأ في الحفظ');
  } finally {
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.innerHTML = originalHtml || '<i class="fa-solid fa-image"></i> <span>حفظ كصورة</span>';
    }
  }
}

function downloadViaDataUrl(canvas, fileName) {
  try {
    const dataUrl = canvas.toDataURL('image/png', 1.0);
    const link = document.createElement('a');
    link.download = fileName;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => link.remove(), 1000);
    showToast.success('تم حفظ بطاقة الدعوة كصورة بنجاح!', 'تم الحفظ');
  } catch (e) {
    console.error('downloadViaDataUrl error:', e);
    showToast.error('تعذر تصدير ملف الصورة.', 'تنبيه');
  }
}

async function renderNativeCanvasTicket(invitation) {
  const canvas = document.createElement('canvas');
  const W = 1152;
  const H = 2048;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  function drawRoundedRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  const bgImg = await new Promise((resolve, reject) => {
    const img = new Image();
    if (window.location.protocol.startsWith('http')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('تعذر تحميل قالب الخلفية'));
    img.src = 'assets/images/invitation_template.jpg';
  });

  ctx.save();
  drawRoundedRect(0, 0, W, H, 48);
  ctx.clip();
  ctx.drawImage(bgImg, 0, 0, W, H);
  ctx.restore();

  // اسم المدعو داخل المستطيل المخصص - توسيط عمودي دقيق
  ctx.save();
  const guestText = invitation.guestName || '';
  const fontSize = guestText.length > 26 ? 34 : 42;
  ctx.font = `800 ${fontSize}px "Cairo", sans-serif`;
  ctx.fillStyle = '#7e444b';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(guestText, W / 2, H * 0.356, W * 0.64);
  ctx.restore();

  // الباركود في المربع السفلي المخصص مع هامش أبيض قياسي وحواف حادة
  const qrContainer = document.getElementById('ticket-qrcode-container');
  const qrImg = qrContainer?.querySelector('img');

  const qrBoxSize = 258;
  const qrBoxX = (W - qrBoxSize) / 2;
  const qrBoxY = (H * 0.868) - (qrBoxSize / 2);

  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(126, 68, 75, 0.16)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 4;
  drawRoundedRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 20);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = 'rgba(142, 84, 91, 0.35)';
  ctx.lineWidth = 3;
  drawRoundedRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 20);
  ctx.stroke();
  ctx.restore();

  const pad = 6;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (_lastCrispQRCanvas) {
    ctx.drawImage(_lastCrispQRCanvas, qrBoxX + pad, qrBoxY + pad, qrBoxSize - (pad * 2), qrBoxSize - (pad * 2));
  } else if (qrImg && qrImg.complete && qrImg.naturalWidth > 0) {
    ctx.drawImage(qrImg, qrBoxX + pad, qrBoxY + pad, qrBoxSize - (pad * 2), qrBoxSize - (pad * 2));
  }
  ctx.restore();

  // شارة عدد الأشخاص أسفل الزخرفة بتوسيط متوازن بعيد عن الزهور
  const peopleCount = Math.max(1, parseInt(invitation.peopleCount, 10) || 1);
  const peopleText = `عدد الأشخاص: ${peopleCount}`;
  ctx.save();
  ctx.font = '800 22px "Cairo", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const textMetrics = ctx.measureText(peopleText);
  const pillW = Math.min(230, textMetrics.width + 36);
  const pillH = 38;
  const pillX = (W - pillW) / 2;
  const pillY = (H * 0.962) - (pillH / 2);

  ctx.fillStyle = 'rgba(255, 250, 246, 0.96)';
  drawRoundedRect(pillX, pillY, pillW, pillH, 19);
  ctx.fill();

  ctx.strokeStyle = 'rgba(142, 84, 91, 0.35)';
  ctx.lineWidth = 2;
  drawRoundedRect(pillX, pillY, pillW, pillH, 19);
  ctx.stroke();

  ctx.fillStyle = '#7e444b';
  ctx.fillText(peopleText, W / 2, H * 0.962);
  ctx.restore();

  return canvas;
}

function showErrorState(msg) {
  document.getElementById('ticket-loading')?.classList.add('hidden');
  const err = document.getElementById('ticket-error');
  if (err) {
    err.classList.remove('hidden');
    document.getElementById('error-text').textContent = msg;
  }
}

