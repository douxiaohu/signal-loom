import { translate, type Locale } from "../i18n";
import { messageUrl, type SiteSettings } from "../site";
import type { MediaItem, Message } from "../types";
import { cleanMessageContent, formatDate, sourceHue } from "../utils";

const FONT =
  '"Geist Variable", system-ui, -apple-system, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", sans-serif';
const NON_IMAGES = new Set([
  "video",
  "animation",
  "document",
  "file",
  "audio",
  "voice",
  "sticker",
]);
const WIDTH = 1080;
const PAGE_HEIGHT = 2600;
const SCALE = 1.5;
const OUTER = 36;
const PAD = 84;
const CONTENT_WIDTH = WIDTH - PAD * 2;
const FOOTER = 168;
const BOTTOM = PAGE_HEIGHT - PAD - FOOTER;
const BODY_FONT = `400 32px ${FONT}`;
const BODY_LINE = 52;

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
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

export type ShareCardPage = {
  blob: Blob;
  url: string;
  width: number;
  height: number;
};
export type ShareCardResult = {
  pages: ShareCardPage[];
  imageCount: number;
  failedImages: number;
};

/** Every still photo, in attachment order. Originals take priority over thumbnails. */
function imageItems(message: Message): MediaItem[] {
  const items = message.media_items?.length
    ? message.media_items
    : (message.media_urls || []).map((url) => ({
        url,
        kind: message.media_type || "image",
        role: "media",
      }));
  return items.filter((item) => {
    const kind = (item.kind || "").toLowerCase();
    return (
      ["image", "photo"].includes(kind) ||
      (!NON_IMAGES.has(kind) &&
        ["image", "photo"].includes(message.media_type || ""))
    );
  });
}

function abortIfNeeded(signal?: AbortSignal) {
  if (signal?.aborted)
    throw new DOMException("Share rendering cancelled", "AbortError");
}

function loadImage(
  src: string,
  signal?: AbortSignal,
): Promise<HTMLImageElement | null> {
  abortIfNeeded(signal);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    let settled = false;
    const finish = (value: HTMLImageElement | null, cancelled = false) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      signal?.removeEventListener("abort", cancel);
      img.onload = img.onerror = null;
      if (!value) img.src = "";
      if (cancelled)
        reject(new DOMException("Share rendering cancelled", "AbortError"));
      else resolve(value);
    };
    const cancel = () => finish(null, true);
    const timeout = window.setTimeout(() => finish(null), 5000);
    img.onload = () =>
      finish(img.naturalWidth && img.naturalHeight ? img : null);
    img.onerror = () => finish(null);
    signal?.addEventListener("abort", cancel, { once: true });
    img.src = src;
  });
}

async function loadAttachment(item: MediaItem, signal?: AbortSignal) {
  for (const src of [
    ...new Set(
      [item.original_url, item.url].filter((value): value is string =>
        Boolean(value),
      ),
    ),
  ]) {
    const image = await loadImage(src, signal);
    if (image) return image;
  }
  return null;
}

/** Real fonts determine every line; no body/title line budget and no ellipsized post. */
function wrap(
  ctx: CanvasRenderingContext2D,
  text: string,
  font: string,
  width: number,
): string[] {
  ctx.font = font;
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const char of Array.from(paragraph)) {
      if (line && ctx.measureText(line + char).width > width) {
        lines.push(line);
        line = char;
      } else line += char;
    }
    lines.push(line);
  }
  return lines;
}

/** Renders bounded PNG pages. Paragraphs flow across pages and every photo is contained. */
export async function renderShareCard(
  message: Message,
  {
    signal,
    site = { name: "拾讯", description: "", base_url: "" },
    locale = "zh-CN",
  }: { signal?: AbortSignal; site?: SiteSettings; locale?: Locale } = {},
): Promise<ShareCardResult> {
  const t = (text: string, values?: Record<string, string | number>) =>
    translate(text, values, locale);
  const url = messageUrl(site, message.id);
  const { toCanvas } = await import("qrcode/lib/browser");
  const isDark =
    document.documentElement.dataset.theme &&
    document.documentElement.dataset.theme !== "paper";
  const qr = document.createElement("canvas");
  await toCanvas(qr, url, {
    width: 144,
    margin: 3,
    errorCorrectionLevel: "M",
    color: { dark: "#0a0a0a", light: "#ffffff" },
  });
  await document.fonts?.ready;
  abortIfNeeded(signal);
  const palette = isDark
    ? {
        backdrop: "#09090b",
        card: "#111114",
        ink: "#e4e4e7",
        title: "#ffffff",
        soft: "#a1a1aa",
        rule: "rgba(255,255,255,0.09)",
        rim: "rgba(255,255,255,0.16)",
        specular: "rgba(255,255,255,0.28)",
        wash: "rgba(255,255,255,0.06)",
        accent: "#ffffff",
        shadow: "rgba(0,0,0,0.5)",
      }
    : {
        backdrop: "#f5f6f8",
        card: "#ffffff",
        ink: "#171717",
        title: "#0a0a0a",
        soft: "#71717a",
        rule: "rgba(0,0,0,0.07)",
        rim: "rgba(0,0,0,0.08)",
        specular: "rgba(255,255,255,0.96)",
        wash: "#f4f4f5",
        accent: "#0a0a0a",
        shadow: "rgba(15,23,42,0.08)",
      };
  const source = message.chat_title || t("未知来源");
  const attachments = imageItems(message);
  const hue = sourceHue(String(message.chat_id));
  const measure = document.createElement("canvas").getContext("2d");
  if (!measure) throw new Error("Canvas unavailable");
  const nameFont = `600 34px ${FONT}`;
  const sourceLines = wrap(measure, source, nameFont, CONTENT_WIDTH - 96);
  const headerLines = sourceLines.slice(0, 2);
  if (sourceLines.length > 2)
    headerLines[1] = headerLines[1].slice(0, -1) + "…";
  const headerBottom = PAD + Math.max(72, headerLines.length * 44 + 32) + 26;
  const contentTop = headerBottom + 36;
  const pages: ShareCardPage[] = [];
  let failedImages = 0;
  let y = contentTop;

  function newPage() {
    const canvas = document.createElement("canvas");
    canvas.width = WIDTH * SCALE;
    canvas.height = PAGE_HEIGHT * SCALE;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.scale(SCALE, SCALE);
    ctx.fillStyle = palette.card;
    ctx.fillRect(0, 0, WIDTH, PAGE_HEIGHT);
    // Subtle top specular refraction sheen inside the card
    const sheen = ctx.createLinearGradient(0, 0, WIDTH, 260);
    sheen.addColorStop(
      0,
      isDark ? "rgba(255,255,255,0.045)" : "rgba(255,255,255,0.8)",
    );
    sheen.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, WIDTH, 260);

    // Squircle liquid-glass avatar
    const avX = PAD;
    const avY = PAD + 2;
    const avS = 70;
    const avGrad = ctx.createLinearGradient(avX, avY, avX + avS, avY + avS);
    avGrad.addColorStop(0, `hsl(${hue} 58% 48%)`);
    avGrad.addColorStop(1, `hsl(${(hue + 38) % 360} 54% 34%)`);
    roundRectPath(ctx, avX, avY, avS, avS, 20);
    ctx.fillStyle = avGrad;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.38)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = `600 31px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(Array.from(source)[0], avX + avS / 2, avY + avS / 2 + 1);
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = palette.title;
    ctx.font = nameFont;
    headerLines.forEach((line, index) =>
      ctx.fillText(line, PAD + 94, PAD + index * 44),
    );
    ctx.fillStyle = palette.soft;
    ctx.font = `400 23px ${FONT}`;
    ctx.fillText(
      t("Telegram 公开频道") + " · " + formatDate(message.message_time),
      PAD + 94,
      PAD + headerLines.length * 44 + 6,
    );
    ctx.fillStyle = palette.rule;
    ctx.fillRect(PAD, headerBottom, CONTENT_WIDTH, 1);
    return { canvas, ctx };
  }

  let page = newPage();
  async function flush() {
    abortIfNeeded(signal);
    const height = Math.min(PAGE_HEIGHT, Math.ceil(y + FOOTER + PAD));
    const fy = height - PAD - 118;
    const ctx = page.ctx;
    ctx.fillStyle = palette.rule;
    ctx.fillRect(PAD, fy - 24, CONTENT_WIDTH, 1);

    ctx.fillStyle = palette.title;
    ctx.font = `600 28px ${FONT}`;
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    ctx.fillText(site.name, PAD, fy, CONTENT_WIDTH - 156);
    ctx.fillStyle = palette.soft;
    ctx.font = `400 21px ${FONT}`;
    ctx.fillText(url, PAD, fy + 40, CONTENT_WIDTH - 156);

    // Frosted pill badge for page/image count
    const badgeText = t("第 {n} 页 · {images} 张图片", {
      n: pages.length + 1,
      images: attachments.length,
    });
    ctx.font = `500 20px ${FONT}`;
    const bw = Math.min(CONTENT_WIDTH - 160, ctx.measureText(badgeText).width + 28);
    roundRectPath(ctx, PAD, fy + 76, bw, 36, 18);
    ctx.fillStyle = palette.wash;
    ctx.fill();
    ctx.strokeStyle = palette.rule;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = palette.soft;
    ctx.fillText(badgeText, PAD + 14, fy + 84, bw - 28);

    // Framed rounded QR tile
    const qrX = WIDTH - PAD - 120;
    const qrY = fy - 4;
    roundRectPath(ctx, qrX, qrY, 120, 120, 18);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.strokeStyle = palette.rim;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.save();
    roundRectPath(ctx, qrX + 4, qrY + 4, 112, 112, 14);
    ctx.clip();
    ctx.drawImage(qr, qrX + 4, qrY + 4, 112, 112);
    ctx.restore();

    // Compose onto pure outer frame with soft Liquid Glass card elevation & rim
    const output = document.createElement("canvas");
    output.width = page.canvas.width;
    output.height = Math.ceil(height * SCALE);
    const out = output.getContext("2d");
    if (!out) throw new Error("Canvas unavailable");
    out.scale(SCALE, SCALE);
    out.fillStyle = palette.backdrop;
    out.fillRect(0, 0, WIDTH, height);

    const cardW = WIDTH - OUTER * 2;
    const cardH = height - OUTER * 2;
    out.save();
    out.shadowColor = palette.shadow;
    out.shadowBlur = 32;
    out.shadowOffsetY = 10;
    roundRectPath(out, OUTER, OUTER, cardW, cardH, 32);
    out.fillStyle = palette.card;
    out.fill();
    out.restore();

    out.save();
    roundRectPath(out, OUTER, OUTER, cardW, cardH, 32);
    out.clip();
    out.drawImage(
      page.canvas,
      0,
      0,
      WIDTH * SCALE,
      height * SCALE,
      0,
      0,
      WIDTH,
      height,
    );
    out.restore();

    // Crisp outer glass rim + top specular highlight
    roundRectPath(out, OUTER + 0.75, OUTER + 0.75, cardW - 1.5, cardH - 1.5, 31.25);
    out.strokeStyle = palette.rim;
    out.lineWidth = 1.5;
    out.stroke();

    out.beginPath();
    out.moveTo(OUTER + 32, OUTER + 1.5);
    out.lineTo(OUTER + cardW - 32, OUTER + 1.5);
    out.strokeStyle = palette.specular;
    out.lineWidth = 1.5;
    out.stroke();

    page.canvas.width = page.canvas.height = 0;
    const blob = await new Promise<Blob | null>((resolve) =>
      output.toBlob(resolve, "image/png"),
    );
    output.width = output.height = 0;
    abortIfNeeded(signal);
    if (!blob) throw new Error("PNG generation failed");
    pages.push({ blob, url: URL.createObjectURL(blob), width: WIDTH, height });
  }
  async function ensureRoom(height: number) {
    if (y + height <= BOTTOM) return;
    await flush();
    page = newPage();
    y = contentTop;
  }
  async function paragraph(text: string, heading = false) {
    const quote =
      !heading && (/^[“"「『【]/.test(text) || text.includes("转发自"));
    const font = heading ? `600 48px ${FONT}` : BODY_FONT;
    const lineHeight = heading ? 68 : BODY_LINE;
    const inset = quote ? 26 : 0;
    const lines = wrap(measure!, text, font, CONTENT_WIDTH - inset * 2);
    for (const line of lines) {
      await ensureRoom(lineHeight + 10);
      const ctx = page.ctx;
      if (quote) {
        ctx.fillStyle = palette.wash;
        ctx.fillRect(PAD, y - 5, CONTENT_WIDTH, lineHeight + 10);
        ctx.fillStyle = palette.accent;
        ctx.fillRect(PAD, y - 5, 4, lineHeight + 10);
      }
      ctx.font = font;
      ctx.fillStyle = heading ? palette.title : palette.ink;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(line, PAD + inset, y);
      y += lineHeight;
    }
    y += heading ? 24 : 20;
  }

  try {
    if (sourceLines.length > 2)
      await paragraph(t("来源：{source}", { source }));
    const blocks = cleanMessageContent(message.content)
      .replace(/\r\n/g, "\n")
      .split(/\n\s*\n/)
      .map((block) => block.trim())
      .filter(Boolean);
    for (const [index, text] of blocks.entries()) {
      const heading =
        index === 0 &&
        blocks.length > 1 &&
        text.length <= 180 &&
        !/^[“"「『【]|https?:\/\//.test(text);
      await paragraph(text, heading);
    }
    if (!blocks.length && !attachments.length)
      await paragraph(t("仅包含媒体内容，请查看原文。"));
    // Load and draw one source at a time: a large album does not retain every decoded photo.
    for (const [index, item] of attachments.entries()) {
      abortIfNeeded(signal);
      const image = await loadAttachment(item, signal);
      try {
        const limit = BOTTOM - contentTop - 58;
        const idealHeight = image
          ? Math.min(
              (image.naturalHeight * CONTENT_WIDTH) / image.naturalWidth,
              limit,
            )
          : 150;
        if (BOTTOM - y - 58 < Math.min(600, idealHeight * 0.7))
          await ensureRoom(idealHeight + 58);
        const available = Math.floor(Math.min(limit, BOTTOM - y - 58));
        const factor = image
          ? Math.min(
              CONTENT_WIDTH / image.naturalWidth,
              available / image.naturalHeight,
            )
          : 1;
        const width = image ? image.naturalWidth * factor : CONTENT_WIDTH;
        const height = image ? image.naturalHeight * factor : 150;
        await ensureRoom(height + 58);
        page.ctx.font = `400 22px ${FONT}`;
        page.ctx.fillStyle = palette.soft;
        page.ctx.textAlign = "left";
        page.ctx.textBaseline = "top";
        page.ctx.fillText(
          t("图片 {i} / {n}", { i: index + 1, n: attachments.length }),
          PAD,
          y,
        );
        y += 36;
        if (image) {
          const imgX = PAD + (CONTENT_WIDTH - width) / 2;
          page.ctx.save();
          roundRectPath(page.ctx, imgX, y, width, height, 20);
          page.ctx.clip();
          // Five-argument drawImage scales the complete image; there is no source crop.
          page.ctx.drawImage(image, imgX, y, width, height);
          page.ctx.restore();
          roundRectPath(page.ctx, imgX + 0.5, y + 0.5, width - 1, height - 1, 20);
          page.ctx.strokeStyle = palette.rule;
          page.ctx.lineWidth = 1;
          page.ctx.stroke();
        } else {
          failedImages++;
          roundRectPath(page.ctx, PAD, y, CONTENT_WIDTH, height, 18);
          page.ctx.fillStyle = palette.wash;
          page.ctx.fill();
          page.ctx.fillStyle = palette.soft;
          page.ctx.font = BODY_FONT;
          page.ctx.fillText(
            t("图片 {n} 暂未加载，请查看原文", { n: index + 1 }),
            PAD + 24,
            y + 50,
          );
        }
        y += height + 22;
      } finally {
        if (image) image.src = "";
      }
    }
    await flush();
    return { pages, imageCount: attachments.length, failedImages };
  } catch (error) {
    page.canvas.width = page.canvas.height = 0;
    pages.forEach(({ url }) => URL.revokeObjectURL(url));
    throw error;
  }
}

/** Uncompressed ZIP keeps all PNG pages in one browser download, without dependencies. */
export async function packageSharePages(pages: ShareCardPage[]): Promise<Blob> {
  const chunks: BlobPart[] = [];
  const directory: BlobPart[] = [];
  let offset = 0;
  let directorySize = 0;
  for (const [index, page] of pages.entries()) {
    const bytes = new Uint8Array(await page.blob.arrayBuffer());
    let crc = 0xffffffff;
    for (const byte of bytes) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++)
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    crc = (crc ^ 0xffffffff) >>> 0;
    const name = new TextEncoder().encode(
      `card-${String(index + 1).padStart(2, "0")}.png`,
    );
    const local = new ArrayBuffer(30);
    const view = new DataView(local);
    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, 20, true);
    view.setUint32(14, crc, true);
    view.setUint32(18, bytes.length, true);
    view.setUint32(22, bytes.length, true);
    view.setUint16(26, name.length, true);
    chunks.push(local, name, page.blob);
    const central = new ArrayBuffer(46);
    const cv = new DataView(central);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, bytes.length, true);
    cv.setUint32(24, bytes.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    directory.push(central, name);
    directorySize += 46 + name.length;
    offset += 30 + name.length + bytes.length;
  }
  const end = new ArrayBuffer(22);
  const ev = new DataView(end);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, pages.length, true);
  ev.setUint16(10, pages.length, true);
  ev.setUint32(12, directorySize, true);
  ev.setUint32(16, offset, true);
  return new Blob([...chunks, ...directory, end], { type: "application/zip" });
}
