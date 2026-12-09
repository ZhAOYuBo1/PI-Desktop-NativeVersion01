import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { WORKSPACE_TRASH_DIR_NAME } from "@codepiddy/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { searchProjectFiles } from "../../codepiddy-core/src/file-search.ts";
import {
	copyWorkspaceEntry,
	createWorkspaceEntry,
	deleteWorkspaceEntry,
	listWorkspaceDir,
	readWorkspaceFile,
	renameWorkspaceEntry,
	statWorkspaceFile,
	workspaceFileExists,
	writeWorkspaceFile,
} from "../../codepiddy-core/src/workspace-fs.ts";

describe("workspace file operations", () => {
	let projectRoot: string;

	beforeEach(async () => {
		projectRoot = await mkdtemp(path.join(tmpdir(), "codepiddy-workspace-"));
	});

	afterEach(async () => {
		await rm(projectRoot, { recursive: true, force: true });
	});

	it("creates, writes, renames and deletes entries", async () => {
		await createWorkspaceEntry(projectRoot, "notes.txt", "file");
		await writeWorkspaceFile(projectRoot, "notes.txt", "hello");
		expect((await readWorkspaceFile(projectRoot, "notes.txt")).content).toBe("hello");

		await renameWorkspaceEntry(projectRoot, "notes.txt", "renamed.txt");
		expect((await listWorkspaceDir(projectRoot, "")).map((entry) => entry.name)).toEqual(["renamed.txt"]);

		await deleteWorkspaceEntry(projectRoot, "renamed.txt");
		await expect(statWorkspaceFile(projectRoot, "renamed.txt")).rejects.toThrow();
	});

	it("copies files and reports a destination collision", async () => {
		await writeFile(path.join(projectRoot, "source.txt"), "source", "utf8");
		await writeFile(path.join(projectRoot, "target.txt"), "target", "utf8");

		const collision = await copyWorkspaceEntry(projectRoot, "source.txt", "target.txt", false);
		expect(collision.exists).toBe(true);
		expect(await readFile(path.join(projectRoot, "target.txt"), "utf8")).toBe("target");

		const copied = await copyWorkspaceEntry(projectRoot, "source.txt", "copy.txt", false);
		expect(copied.relativePath).toBe("copy.txt");
		expect(await readFile(path.join(projectRoot, "copy.txt"), "utf8")).toBe("source");
	});

	it("rejects path traversal", async () => {
		await expect(writeWorkspaceFile(projectRoot, "../escape.txt", "nope")).rejects.toThrow("路径超出项目范围");
	});

	it("returns file metadata", async () => {
		await writeFile(path.join(projectRoot, "meta.txt"), "meta", "utf8");
		const metadata = await statWorkspaceFile(projectRoot, "meta.txt");
		const fileStat = await stat(path.join(projectRoot, "meta.txt"));
		expect(metadata.size).toBe(fileStat.size);
		expect(metadata.mtimeMs).toBe(fileStat.mtimeMs);
	});

	it("checks file existence without throwing for missing files", async () => {
		await writeFile(path.join(projectRoot, "present.txt"), "present", "utf8");
		expect(await workspaceFileExists(projectRoot, "present.txt")).toBe(true);
		expect(await workspaceFileExists(projectRoot, "missing.txt")).toBe(false);
		expect(await workspaceFileExists(projectRoot, ".../missing.txt")).toBe(false);
	});

	it("classifies pdf and OOXML documents for inline preview", async () => {
		await writeFile(path.join(projectRoot, "spec.pdf"), Buffer.from("%PDF-1.4 minimal", "utf8"));
		await writeFile(path.join(projectRoot, "report.docx"), Buffer.from("docx-placeholder", "utf8"));
		await writeFile(path.join(projectRoot, "sheet.xls"), Buffer.from("xls-placeholder", "utf8"));
		await writeFile(path.join(projectRoot, "deck.pptx"), Buffer.from("pptx-placeholder", "utf8"));
		await writeFile(path.join(projectRoot, "legacy.doc"), Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0x00, 0x00]));

		const pdf = await readWorkspaceFile(projectRoot, "spec.pdf");
		expect(pdf.kind).toBe("pdf");
		expect(pdf.mime).toBe("application/pdf");
		expect(Buffer.from(pdf.data ?? "", "base64").toString("utf8")).toBe("%PDF-1.4 minimal");

		expect(await readWorkspaceFile(projectRoot, "report.docx")).toMatchObject({ kind: "document", format: "docx" });
		expect(await readWorkspaceFile(projectRoot, "sheet.xls")).toMatchObject({ kind: "document", format: "xlsx" });
		expect(await readWorkspaceFile(projectRoot, "deck.pptx")).toMatchObject({ kind: "document", format: "pptx" });
		// 老的二进制 Office 格式没有可用的前端渲染器，仍按二进制处理。
		expect(await readWorkspaceFile(projectRoot, "legacy.doc")).toMatchObject({ kind: "binary" });
	});

	it("shows the workspace trash directory in listings and search", async () => {
		await createWorkspaceEntry(projectRoot, WORKSPACE_TRASH_DIR_NAME, "dir");
		await writeFile(path.join(projectRoot, WORKSPACE_TRASH_DIR_NAME, "deleted.txt"), "hidden", "utf8");
		await writeFile(path.join(projectRoot, "visible.txt"), "visible", "utf8");

		expect((await listWorkspaceDir(projectRoot, "")).map((entry) => entry.name)).toEqual([
			WORKSPACE_TRASH_DIR_NAME,
			"visible.txt",
		]);
		expect(await searchProjectFiles(projectRoot, "deleted")).toEqual([`${WORKSPACE_TRASH_DIR_NAME}/deleted.txt`]);
		expect(await searchProjectFiles(projectRoot, "visible")).toEqual(["visible.txt"]);
	});

	it("shows .codepiddy in listings and allows reading its files", async () => {
		await mkdir(path.join(projectRoot, ".codepiddy"), { recursive: true });
		await writeFile(path.join(projectRoot, ".codepiddy", "work-item.md"), "legacy", "utf8");
		await expect(readWorkspaceFile(projectRoot, ".codepiddy/work-item.md")).resolves.toMatchObject({
			kind: "text",
			content: "legacy",
		});
		expect((await statWorkspaceFile(projectRoot, ".codepiddy/work-item.md")).size).toBe(6);
		expect((await listWorkspaceDir(projectRoot, ".codepiddy")).map((entry) => entry.name)).toEqual(["work-item.md"]);
		expect((await listWorkspaceDir(projectRoot, "")).map((entry) => entry.name)).toContain(".codepiddy");
		expect(await searchProjectFiles(projectRoot, "work-item")).toEqual([".codepiddy/work-item.md"]);
	});
});
