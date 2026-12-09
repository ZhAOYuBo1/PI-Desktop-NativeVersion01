function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function entrySignaturePart(value: unknown): string {
	if (!isRecord(value)) return "?";
	if (typeof value.id === "string" && value.id) return value.id;
	if (typeof value.timestamp === "string" && value.timestamp) return value.timestamp;
	if (typeof value.type === "string" && value.type) return value.type;
	if (typeof value.role === "string" && value.role) return value.role;
	return "?";
}

/**
 * Cheap fingerprint of a full-history payload (length + first/middle/last entry
 * identities). Session entries are append-only, so an unchanged fingerprint
 * means re-applying the payload would rebuild the identical transcript.
 */
export function transcriptHistorySignature(entries: readonly unknown[]): string {
	if (entries.length === 0) return "0";
	const middle = Math.floor(entries.length / 2);
	return [entries.length, 0, middle, entries.length - 1]
		.map((index) => `${index}:${entrySignaturePart(entries[index])}`)
		.join(":");
}
