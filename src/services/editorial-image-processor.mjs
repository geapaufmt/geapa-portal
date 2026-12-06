export const EDITORIAL_MEDIA_DEFAULTS = Object.freeze({
  maxFileBytes: 1536 * 1024,
  maxResolutionPx: 1600,
  webpQuality: 82,
  libraryPageSize: 8,
  hardMaxFileBytes: 3 * 1024 * 1024,
  hardMaxResolutionPx: 2560,
  hardMaxPixels: 6_000_000,
  hardMaxThumbBytes: 262_144,
  hardMaxRawBytes: 15 * 1024 * 1024,
  thumbMaxResolutionPx: 480
});

export const EDITORIAL_CROP_RATIOS = Object.freeze({
  original: null,
  '16:9': 16 / 9,
  '4:3': 4 / 3,
  '1:1': 1
});

const SUPPORTED_IMAGE_MIMES = Object.freeze(['image/jpeg', 'image/png', 'image/webp']);
const JPEG_MAGIC = [0xff, 0xd8, 0xff];
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function fail(code, message) {
  throw Object.assign(new Error(message || code), { code });
}

function matchesPrefix(bytes, prefix) {
  if (!bytes || bytes.length < prefix.length) return false;
  for (let i = 0; i < prefix.length; i++) {
    if (bytes[i] !== prefix[i]) return false;
  }
  return true;
}

/**
 * Inspects real magic bytes of an image buffer to reject spoofed extensions,
 * SVG/HTML payloads, and unsupported containers before browser decoding.
 */
export function sniffImageMime(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 12) return '';
  if (matchesPrefix(bytes, PNG_MAGIC)) return 'image/png';
  if (matchesPrefix(bytes, JPEG_MAGIC)) return 'image/jpeg';
  const ascii = (start, len) => String.fromCharCode(...bytes.subarray(start, start + len));
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return 'image/webp';
  return '';
}

/**
 * Checks raw header text for active SVG/script markup so disguised SVG uploads
 * are blocked before reaching Image/canvas decoding.
 */
export function hasSuspiciousMarkupPrefix(bytes) {
  if (!(bytes instanceof Uint8Array) || !bytes.length) return true;
  const head = String.fromCharCode(...bytes.subarray(0, Math.min(bytes.length, 512))).toLowerCase();
  return head.includes('<svg') || head.includes('<script') || head.includes('<!doctype html') || head.includes('<html');
}

export function sanitizeImageFileName(name, fallback = 'imagem-editorial.webp') {
  const clean = String(name || '')
    .replace(/[\x00-\x1f\\/:"*?<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return fallback;
  const base = clean.replace(/\.(jpe?g|png|webp|gif|bmp|svg)$/i, '').trim() || 'imagem-editorial';
  return `${base.slice(0, 150)}.webp`;
}

export function formatBytesPtBr(bytes) {
  const n = Number(bytes || 0);
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1).replace('.', ',')} KB`;
  return `${(n / (1024 * 1024)).toFixed(2).replace('.', ',')} MB`;
}

export function bytesToBase64(bytes) {
  if (!(bytes instanceof Uint8Array) || !bytes.length) return '';
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, Math.min(i + step, bytes.length)));
  }
  return btoa(binary);
}

export function base64ToBytes(b64) {
  if (typeof b64 !== 'string' || !b64.length) return new Uint8Array(0);
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(b64, 'base64'));
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

/**
 * Computes centered crop rectangle within natural source dimensions according
 * to selected editorial framing mode.
 */
export function computeCropRect(srcWidth, srcHeight, cropMode = 'original') {
  if (!Number.isFinite(srcWidth) || !Number.isFinite(srcHeight) || srcWidth < 16 || srcHeight < 16) {
    fail('MEDIA_DIMENSIONS_INVALID', 'A imagem precisa ter pelo menos 16x16 pixels.');
  }
  const ratio = Object.hasOwn(EDITORIAL_CROP_RATIOS, cropMode) ? EDITORIAL_CROP_RATIOS[cropMode] : null;
  if (!ratio) return { sx: 0, sy: 0, sw: Math.round(srcWidth), sh: Math.round(srcHeight), cropMode: 'original' };

  const currentRatio = srcWidth / srcHeight;
  let sw = srcWidth;
  let sh = srcHeight;
  if (currentRatio > ratio) {
    sw = Math.max(16, Math.round(srcHeight * ratio));
  } else if (currentRatio < ratio) {
    sh = Math.max(16, Math.round(srcWidth / ratio));
  }
  const sx = Math.max(0, Math.floor((srcWidth - sw) / 2));
  const sy = Math.max(0, Math.floor((srcHeight - sh) / 2));
  return { sx, sy, sw, sh, cropMode };
}

/**
 * Computes output dimensions capped by maxResolutionPx and hardMaxPixels while
 * preserving aspect ratio and avoiding unnecessary upscaling.
 */
export function computeTargetSize(srcWidth, srcHeight, maxResolutionPx = EDITORIAL_MEDIA_DEFAULTS.maxResolutionPx, hardMaxPixels = EDITORIAL_MEDIA_DEFAULTS.hardMaxPixels) {
  const longest = Math.max(srcWidth, srcHeight);
  let scale = longest > maxResolutionPx ? maxResolutionPx / longest : 1;
  let width = Math.max(16, Math.round(srcWidth * scale));
  let height = Math.max(16, Math.round(srcHeight * scale));
  if (width * height > hardMaxPixels) {
    const pixelScale = Math.sqrt(hardMaxPixels / (width * height));
    width = Math.max(16, Math.round(width * pixelScale));
    height = Math.max(16, Math.round(height * pixelScale));
  }
  return { width, height };
}

export function resolveMediaLimits(mediaConfig = {}) {
  const rawMaxFile = Number(mediaConfig?.maxFileBytes || EDITORIAL_MEDIA_DEFAULTS.maxFileBytes);
  const rawMaxRes = Number(mediaConfig?.maxResolutionPx || EDITORIAL_MEDIA_DEFAULTS.maxResolutionPx);
  const rawQuality = Number(mediaConfig?.webpQuality || EDITORIAL_MEDIA_DEFAULTS.webpQuality);
  return {
    maxFileBytes: Math.min(EDITORIAL_MEDIA_DEFAULTS.hardMaxFileBytes, Math.max(128 * 1024, Math.trunc(rawMaxFile))),
    maxResolutionPx: Math.min(EDITORIAL_MEDIA_DEFAULTS.hardMaxResolutionPx, Math.max(640, Math.trunc(rawMaxRes))),
    webpQuality: Math.min(92, Math.max(50, Math.trunc(rawQuality))) / 100,
    hardMaxPixels: EDITORIAL_MEDIA_DEFAULTS.hardMaxPixels,
    hardMaxThumbBytes: EDITORIAL_MEDIA_DEFAULTS.hardMaxThumbBytes,
    hardMaxRawBytes: Number(mediaConfig?.hardMaxRawBytes || EDITORIAL_MEDIA_DEFAULTS.hardMaxRawBytes),
    thumbMaxResolutionPx: EDITORIAL_MEDIA_DEFAULTS.thumbMaxResolutionPx
  };
}

async function defaultDecodeImage(blob) {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      close: () => { try { bitmap.close?.(); } catch {} }
    };
  }
  if (typeof Image === 'function' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('IMAGE_DECODE_FAILED'));
        el.src = url;
      });
      return {
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        close: () => {}
      };
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  fail('BROWSER_MEDIA_UNSUPPORTED', 'Seu navegador não suporta processamento local de imagens.');
}

function defaultCreateCanvas(width, height) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    fail('BROWSER_MEDIA_UNSUPPORTED', 'Canvas indisponível neste ambiente.');
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

async function encodeCanvasWebp(canvas, quality) {
  if (typeof canvas.convertToBlob === 'function') {
    const blob = await canvas.convertToBlob({ type: 'image/webp', quality });
    return new Uint8Array(await blob.arrayBuffer());
  }
  if (typeof canvas.toBlob === 'function') {
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob(result => result ? resolve(result) : reject(new Error('WEBP_ENCODE_FAILED')), 'image/webp', quality);
    });
    return new Uint8Array(await blob.arrayBuffer());
  }
  fail('WEBP_ENCODE_UNSUPPORTED', 'Não foi possível codificar a imagem para WebP neste navegador.');
}

async function renderCroppedWebp(decoded, crop, outW, outH, quality, createCanvasFn) {
  const canvas = createCanvasFn(outW, outH);
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) fail('BROWSER_MEDIA_UNSUPPORTED', 'Contexto gráfico 2D indisponível.');
  ctx.clearRect(0, 0, outW, outH);
  ctx.drawImage(decoded.source, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, outW, outH);
  const bytes = await encodeCanvasWebp(canvas, quality);
  if (sniffImageMime(bytes) !== 'image/webp') {
    fail('WEBP_ENCODE_UNSUPPORTED', 'Este navegador não gerou saída WebP válida. Utilize um navegador moderno atualizado.');
  }
  return bytes;
}

async function sha256Hex(bytes, digestFn) {
  const hashBuffer = await (digestFn ? digestFn(bytes) : crypto.subtle.digest('SHA-256', bytes));
  return [...new Uint8Array(hashBuffer)].map(x => x.toString(16).padStart(2, '0')).join('');
}

/**
 * Validates, EXIF-orients, crops, resizes, strips metadata via Canvas re-encode,
 * compresses to WebP under institutional ceilings, and generates a matching
 * thumbnail + SHA-256 digest ready for Core admission and chunked upload.
 */
export async function processEditorialImage(file, options = {}) {
  const t0 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
  if (!file || typeof file.arrayBuffer !== 'function') {
    fail('MEDIA_FILE_REQUIRED', 'Selecione um arquivo de imagem válido.');
  }
  const limits = resolveMediaLimits(options.mediaConfig);
  const rawSize = Number(file.size || 0);
  if (rawSize < 12) fail('MEDIA_FILE_EMPTY', 'O arquivo selecionado está vazio ou corrompido.');
  if (rawSize > limits.hardMaxRawBytes) {
    fail('MEDIA_RAW_LIMIT', `O arquivo original (${formatBytesPtBr(rawSize)}) excede o máximo aceito antes da compressão (${formatBytesPtBr(limits.hardMaxRawBytes)}).`);
  }

  const rawBytes = new Uint8Array(await file.arrayBuffer());
  if (hasSuspiciousMarkupPrefix(rawBytes)) {
    fail('MEDIA_FORMAT_UNSUPPORTED', 'Formato SVG/HTML ou código embutido não é permitido em imagens editoriais.');
  }
  const detectedMime = sniffImageMime(rawBytes);
  if (!SUPPORTED_IMAGE_MIMES.includes(detectedMime)) {
    fail('MEDIA_FORMAT_UNSUPPORTED', 'Formato inválido. Utilize apenas arquivos JPG, PNG ou WebP verdadeiros.');
  }
  const rawType = String(file.type || '').toLowerCase();
  const normalizedFileMime = rawType === 'image/jpg' || rawType === 'image/pjpeg' ? 'image/jpeg' : rawType;
  if (normalizedFileMime && !SUPPORTED_IMAGE_MIMES.includes(normalizedFileMime)) {
    fail('MEDIA_FORMAT_UNSUPPORTED', 'O tipo MIME informado pelo navegador não corresponde a JPG, PNG ou WebP.');
  }

  const decodeFn = options.decodeImage || defaultDecodeImage;
  const createCanvasFn = options.createCanvas || defaultCreateCanvas;
  const digestFn = options.digestSha256;
  const blob = typeof Blob === 'function' ? new Blob([rawBytes], { type: detectedMime }) : file;

  const decoded = await decodeFn(blob);
  try {
    const cropMode = Object.hasOwn(EDITORIAL_CROP_RATIOS, options.cropMode) ? options.cropMode : 'original';
    const crop = computeCropRect(decoded.width, decoded.height, cropMode);
    let target = computeTargetSize(crop.sw, crop.sh, limits.maxResolutionPx, limits.hardMaxPixels);

    const attempts = [
      { width: target.width, height: target.height, quality: limits.webpQuality },
      { width: target.width, height: target.height, quality: Math.max(0.55, Number((limits.webpQuality * 0.85).toFixed(2))) },
      { width: target.width, height: target.height, quality: Math.max(0.48, Number((limits.webpQuality * 0.72).toFixed(2))) },
      {
        width: Math.max(16, Math.round(target.width * 0.85)),
        height: Math.max(16, Math.round(target.height * 0.85)),
        quality: Math.max(0.48, Number((limits.webpQuality * 0.72).toFixed(2)))
      }
    ];

    let masterBytes = null;
    let finalWidth = target.width;
    let finalHeight = target.height;
    let usedQuality = limits.webpQuality;

    for (const attempt of attempts) {
      const candidate = await renderCroppedWebp(decoded, crop, attempt.width, attempt.height, attempt.quality, createCanvasFn);
      masterBytes = candidate;
      finalWidth = attempt.width;
      finalHeight = attempt.height;
      usedQuality = attempt.quality;
      if (candidate.length <= limits.maxFileBytes) break;
    }

    if (!masterBytes || masterBytes.length > limits.maxFileBytes) {
      fail('MEDIA_SIZE_LIMIT', `Mesmo após otimização (${formatBytesPtBr(masterBytes?.length || 0)}), a imagem excede o teto institucional de ${formatBytesPtBr(limits.maxFileBytes)}. Escolha outra imagem ou recorte em enquadramento menor.`);
    }

    const thumbTarget = computeTargetSize(crop.sw, crop.sh, limits.thumbMaxResolutionPx, limits.hardMaxPixels);
    let thumbBytes = await renderCroppedWebp(decoded, crop, thumbTarget.width, thumbTarget.height, 0.76, createCanvasFn);
    if (thumbBytes.length > limits.hardMaxThumbBytes) {
      thumbBytes = await renderCroppedWebp(decoded, crop, thumbTarget.width, thumbTarget.height, 0.56, createCanvasFn);
    }
    if (thumbBytes.length > limits.hardMaxThumbBytes) {
      fail('MEDIA_THUMB_LIMIT', 'Não foi possível gerar a miniatura dentro do limite técnico permitido.');
    }

    const [sha256, thumbSha256] = await Promise.all([
      sha256Hex(masterBytes, digestFn),
      sha256Hex(thumbBytes, digestFn)
    ]);

    const t1 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    const savingsPercent = rawBytes.length > 0
      ? Math.max(0, Math.round(((rawBytes.length - masterBytes.length) / rawBytes.length) * 100))
      : 0;

    return {
      name: sanitizeImageFileName(file.name),
      originalMime: detectedMime,
      mime: 'image/webp',
      thumbMime: 'image/webp',
      originalBytes: rawBytes.length,
      compressedBytes: masterBytes.length,
      thumbSize: thumbBytes.length,
      width: finalWidth,
      height: finalHeight,
      thumbWidth: thumbTarget.width,
      thumbHeight: thumbTarget.height,
      sha256,
      thumbSha256,
      masterBytes,
      thumbBytes,
      thumbBase64: bytesToBase64(thumbBytes),
      cropMode,
      qualityUsed: Math.round(usedQuality * 100),
      savingsPercent,
      processingMs: Math.round(t1 - t0)
    };
  } finally {
    decoded.close?.();
  }
}
