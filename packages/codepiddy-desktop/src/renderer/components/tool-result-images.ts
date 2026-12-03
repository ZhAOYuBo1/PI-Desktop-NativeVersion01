import { AGENT_IMAGE_MIME_TYPES, type AgentImageMimeType } from "@codepiddy/shared";

export interface ToolResultImage {
	id: string;
	name: string;
	mimeType: AgentImageMimeType;
	data: string;
	path?: string;
}

const SUPPORTED_IMAGE_MIME_TYPES = new Set<string>(AGENT_IMAGE_MIME_TYPES);
const IMAGE_SAVED_PATH = /^\s*\[Image saved to (.+?) \([^\r\n]+\)\]\s*$/;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function savedImagePath(text: string): string | null {
	const match = IMAGE_SAVED_PATH.exec(text);
	return match?.[1]?.trim() || null;
}

function imageName(value: Record<string, unknown>, index: number): string {
	for (const key of ["note", "name", "fileName"] as const) {
		const candidate = value[key];
		if (typeof candidate === "string" && candidate.trim()) return candidate.trim().slice(0, 120);
	}
	return `生成图片 ${index + 1}`;
}

export function extractToolResultImages(value: unknown): ToolResultImage[] {
	const images: ToolResultImage[] = [];
	const visit = (current: unknown, lastPath?: string): void => {
		if (Array.isArray(current)) {
			let path = lastPath;
			for (const item of current) {
				if (isRecord(item) && item.type === "text" && typeof item.text === "string") {
					path = savedImagePath(item.text) ?? path;
					continue;
				}
				visit(item, path);
			}
			return;
		}
		if (!isRecord(current)) return;
		if (
			current.type === "image" &&
			typeof current.data === "string" &&
			current.data.length > 0 &&
			typeof current.mimeType === "string" &&
			SUPPORTED_IMAGE_MIME_TYPES.has(current.mimeType)
		) {
			const data = current.data;
			const path =
				(typeof current.path === "string" && current.path) ||
				(typeof current.filePath === "string" && current.filePath) ||
				lastPath;
			images.push({
				id: `tool-image-${images.length}-${data.slice(0, 12)}`,
				name: imageName(current, images.length),
				mimeType: current.mimeType as AgentImageMimeType,
				data,
				...(path ? { path } : {}),
			});
			return;
		}
		if ("content" in current) visit(current.content, lastPath);
	};
	visit(value);
	return images;
}
