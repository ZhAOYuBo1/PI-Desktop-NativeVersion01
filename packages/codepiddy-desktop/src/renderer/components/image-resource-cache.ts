interface CachedImageInput {
	data: string;
	mimeType: string;
}

const MAX_CACHED_IMAGES = 128;
const objectUrls = new Map<string, string>();

function imageCacheKey(image: CachedImageInput): string {
	return `${image.mimeType}:${image.data.length}:${image.data.slice(0, 48)}:${image.data.slice(-48)}`;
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
			objectUrls.delete(oldest[0]);
			URL.revokeObjectURL(oldest[1]);
		}
		return url;
	} catch {
		return `data:${image.mimeType};base64,${image.data}`;
	}
}
