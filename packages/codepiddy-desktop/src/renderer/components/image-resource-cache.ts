interface CachedImageInput {
	data: string;
	mimeType: string;
}

const MAX_CACHED_IMAGES = 128;
const objectUrls = new Map<string, string>();

function imageCacheKey(image: CachedImageInput): string {
	const data = image.data;
	const mid = Math.floor(data.length / 2);
	return [
		image.mimeType,
		data.length,
		data.slice(0, 48),
		data.slice(Math.max(0, mid - 24), mid + 24),
		data.slice(-48),
	].join(":");
}

/**
 * Revoke blob URLs for images that are leaving the renderer (transcript evicted).
 * Safe to call repeatedly; the data-URL fallback in <img onError> covers any
 * other element still referencing the same image.
 */
export function releaseCachedImageUrls(images: Iterable<CachedImageInput>): void {
	for (const image of images) {
		const key = imageCacheKey(image);
		const url = objectUrls.get(key);
		if (!url) continue;
		objectUrls.delete(key);
		URL.revokeObjectURL(url);
	}
}

/** Number of blob URLs currently tracked by the cache (diagnostics). */
export function cachedImageCount(): number {
	return objectUrls.size;
}

/** Original data URL, only as a fallback when a blob URL is no longer usable. */
export function imageDataUrl(image: CachedImageInput): string {
	return `data:${image.mimeType};base64,${image.data}`;
}

function decodeBase64(value: string): ArrayBuffer {
	const binary = atob(value);
	const bytes = new Uint8Array(binary.length);
	for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
	return bytes.buffer as ArrayBuffer;
}

/**
 * Reuse blob URLs for identical images across transcript reloads. Recreating a
 * full data URL for every Session switch makes Chromium retain another decoded
 * copy of high-resolution screenshots in the renderer process.
 */
export function cachedImageUrl(image: CachedImageInput): string {
	const key = imageCacheKey(image);
	const existing = objectUrls.get(key);
	if (existing) {
		objectUrls.delete(key);
		objectUrls.set(key, existing);
		return existing;
	}
	try {
		const url = URL.createObjectURL(new Blob([decodeBase64(image.data)], { type: image.mimeType }));
		objectUrls.set(key, url);
		while (objectUrls.size > MAX_CACHED_IMAGES) {
			const oldest = objectUrls.entries().next().value as [string, string] | undefined;
			if (!oldest) break;
			// Only drop the cache entry; do not revoke. Rendered <img> elements may
			// still reference this URL, and revoking it breaks on-screen images.
			// The browser reclaims blobs on page unload.
			objectUrls.delete(oldest[0]);
		}
		return url;
	} catch {
		return `data:${image.mimeType};base64,${image.data}`;
	}
}
