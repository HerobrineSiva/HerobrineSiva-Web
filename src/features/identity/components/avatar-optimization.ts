import { AVATAR_MAX_FILE_SIZE } from "@/features/identity/constants";

export async function optimizeAvatarFile(
  file: File,
  focalX: number,
  focalY: number,
  zoom: number,
): Promise<File> {
  if (typeof document === "undefined" || typeof createImageBitmap !== "function") {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file);
    const targetSize = Math.min(1024, Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return file;
    }

    const baseScale = Math.max(targetSize / bitmap.width, targetSize / bitmap.height);
    const drawScale = baseScale * Math.max(1, zoom);
    const drawWidth = bitmap.width * drawScale;
    const drawHeight = bitmap.height * drawScale;
    const overflowX = Math.max(0, drawWidth - targetSize);
    const overflowY = Math.max(0, drawHeight - targetSize);
    const offsetX = -overflowX * (focalX / 100);
    const offsetY = -overflowY * (focalY / 100);

    ctx.drawImage(bitmap, offsetX, offsetY, drawWidth, drawHeight);
    bitmap.close();

    const preferredType =
      file.type === "image/png" ? "image/png" : "image/webp";
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, preferredType, 0.9),
    );
    if (!blob || blob.size === 0 || blob.size > AVATAR_MAX_FILE_SIZE) {
      return file;
    }

    const ext = preferredType === "image/png" ? ".png" : ".webp";
    const baseName = file.name.replace(/\.[^.]+$/, "") || "avatar";
    return new File([blob], `${baseName}${ext}`, { type: preferredType });
  } catch {
    return file;
  }
}
