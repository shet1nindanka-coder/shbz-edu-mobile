// Web: the picture of a framed board area on a 2D canvas (docs/spec/95-sync-whiteboard.md A1.5); the native twin draws it with
// Skia. Formulas inside a card are written as their LaTeX source, as there.
import { REGION_CARD_EDGE, REGION_GRID_LINE, REGION_SHEET, gridLines, textBlocks, textMetrics, wrapLines, type BoardRegionRequest } from './region-layout';

const FONT = '-apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

function readImage(uri: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new window.Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = uri;
  });
}

function drawText(context: CanvasRenderingContext2D, text: BoardRegionRequest['texts'][number]): void {
  const metrics = textMetrics(text);
  const { lineHeight } = metrics;
  context.font = `${metrics.card ? 400 : 500} ${metrics.fontSize}px ${FONT}`;
  context.textBaseline = 'middle';
  const blocks = textBlocks(text).map(({ text: block, gap }) => ({ gap, lines: wrapLines(block, metrics.contentWidth, (part) => context.measureText(part).width) }));
  if (metrics.card) {
    const height = blocks.reduce((sum, { gap, lines }) => sum + gap + lines.length * lineHeight, metrics.padding * 2);
    context.beginPath();
    context.roundRect(text.x, text.y, metrics.width, height, metrics.radius);
    context.fillStyle = REGION_SHEET;
    context.fill();
    context.strokeStyle = REGION_CARD_EDGE;
    context.lineWidth = 1;
    context.stroke();
  }
  context.fillStyle = metrics.color;
  let top = text.y + metrics.padding;
  for (const { gap, lines } of blocks) {
    top += gap;
    for (const line of lines) {
      context.fillText(line, text.x + metrics.padding, top + lineHeight / 2);
      top += lineHeight;
    }
  }
}

/** Draws the area into a PNG behind a `blob:` URL; null when the browser cannot. */
export async function renderBoardRegion(request: BoardRegionRequest): Promise<{ uri: string; size: number } | null> {
  const images = await Promise.all(request.images.map(async (image) => ({ ...image, picture: await readImage(image.uri) })));
  const canvas = document.createElement('canvas');
  canvas.width = request.width;
  canvas.height = request.height;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.fillStyle = REGION_SHEET;
  context.fillRect(0, 0, request.width, request.height);

  // The world of the board: the layers of the sheet, in its order.
  context.save();
  context.scale(request.scale, request.scale);
  context.translate(-request.box.minX, -request.box.minY);
  context.fillStyle = REGION_GRID_LINE;
  const { box } = request;
  const lines = gridLines(request);
  for (const x of lines.x) context.fillRect(x - 0.5, box.minY, 1, box.maxY - box.minY);
  for (const y of lines.y) context.fillRect(box.minX, y - 0.5, box.maxX - box.minX, 1);
  for (const { picture, x, y, w, h } of images) if (picture) context.drawImage(picture, x, y, w, h);
  for (const text of request.texts) drawText(context, text);
  context.lineCap = 'round';
  context.lineJoin = 'round';
  for (const stroke of request.strokes) {
    context.strokeStyle = stroke.color;
    context.lineWidth = stroke.width;
    context.globalAlpha = stroke.opacity;
    context.stroke(new Path2D(stroke.d));
  }
  context.restore();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  return blob ? { uri: URL.createObjectURL(blob), size: blob.size } : null;
}
