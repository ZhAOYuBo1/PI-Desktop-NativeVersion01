import { WORKSPACE_TRASH_DIR_NAME } from "@codepiddy/shared";

const HIDDEN_WORKSPACE_DIRECTORY_NAMES = new Set([".codepiddy", WORKSPACE_TRASH_DIR_NAME]);

function normalizeRelativePath(value: string): string {
	return value.replace(/\\/g, "/");
}

export function isHiddenWorkspacePath(value: string): boolean {
	return normalizeRelativePath(value)
		.split("/")
		.filter((segment) => segment && segment !== ".")
		.some((segment) => HIDDEN_WORKSPACE_DIRECTORY_NAMES.has(segment.toLowerCase()));
}
