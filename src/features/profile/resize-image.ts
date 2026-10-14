function encodeWebp(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Encoding failed"))),
      "image/webp",
      0.85,
    ),
  );
}

function canvasOf(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is not available");
  return { canvas, context };
}

/**
 * Crops an image to a centered square and re-encodes it as WebP in the browser.
 * Re-encoding through a canvas also drops metadata such as EXIF GPS location.
 */
export async function toSquareWebp(file: Blob, size: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    const { canvas, context } = canvasOf(size, size);
    context.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      size,
      size,
    );
    return await encodeWebp(canvas);
  } finally {
    bitmap.close();
  }
}

/**
 * Scales an image down (never up) so its longest side is at most `maxSide`, keeping
 * the aspect ratio, and re-encodes it as WebP without metadata.
 */
export async function toMaxSideWebp(
  file: Blob,
  maxSide: number,
): Promise<Blob> {
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });
  try {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const { canvas, context } = canvasOf(width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    return await encodeWebp(canvas);
  } finally {
    bitmap.close();
  }
}
