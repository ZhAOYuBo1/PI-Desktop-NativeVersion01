/**
 * No workspace directory is hidden from the file tree. App-internal
 * directories (.codepiddy project data, .codepiddy-trash deleted files) are
 * user-visible project content and must stay browsable and recoverable.
 */
const HIDDEN_WORKSPACE_DIRECTORY_NAMES = new Set<string>();

function normalizeRelativePath(value: string): string {
	return value.replace(/\\/g, "/");
}

export function isHiddenWorkspacePath(value: string): boolean {
	return normalizeRelativePath(value)
		.split("/")
		.filter((segment) => segment && segment !== ".")
		.some((segment) => HIDDEN_WORKSPACE_DIRECTORY_NAMES.has(segment.toLowerCase()));
}
