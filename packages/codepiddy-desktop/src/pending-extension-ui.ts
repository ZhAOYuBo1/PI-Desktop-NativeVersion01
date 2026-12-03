export interface PendingExtensionRequest {
	requestId: string;
}

export function appendPendingExtensionRequest<T extends PendingExtensionRequest>(
	current: readonly T[] | undefined,
	request: T,
): T[] {
	const existing = current ?? [];
	const index = existing.findIndex((entry) => entry.requestId === request.requestId);
	if (index < 0) return [...existing, request];
	const next = [...existing];
	next[index] = request;
	return next;
}

export function removePendingExtensionRequest<T extends PendingExtensionRequest>(
	current: readonly T[] | undefined,
	requestId: string,
): T[] {
	return (current ?? []).filter((entry) => entry.requestId !== requestId);
}

export function firstPendingExtensionRequest<T>(current: readonly T[] | undefined): T | null {
	return current?.[0] ?? null;
}
