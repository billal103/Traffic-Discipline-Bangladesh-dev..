// Client-side: shrink a photo before OCR / upload. Phone photos are often
// 4-12 MB; both Tesseract and Gemini do fine at ~1600px and it keeps the
// request well under the API body limit.
export async function prepareImage(file: File, maxSide = 1600): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available in this browser.");
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not process the image."))), "image/jpeg", 0.88)
  );
}

// The plate alone, cut from the full-resolution photo and enlarged, so small
// plates are not lost to downscaling. box is [ymin, xmin, ymax, xmax], 0-1000.
export async function cropPlate(file: File, box: number[]): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const [y0, x0, y1, x1] = box.map((n) => n / 1000);
  // Generous padding: the model's box is often a little tight.
  const padX = (x1 - x0) * 0.25;
  const padY = (y1 - y0) * 0.35;
  const sx = Math.max(0, x0 - padX) * bitmap.width;
  const sy = Math.max(0, y0 - padY) * bitmap.height;
  const sw = Math.min(1, x1 + padX) * bitmap.width - sx;
  const sh = Math.min(1, y1 + padY) * bitmap.height - sy;
  const scale = Math.min(6, 900 / sw);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available in this browser.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not process the image."))), "image/jpeg", 0.92)
  );
}
