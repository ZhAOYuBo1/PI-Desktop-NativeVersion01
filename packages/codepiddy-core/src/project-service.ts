import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type {
	ArchiveWorkItemInput,
	CreateWorkItemInput,
	LaneKind,
	LaneSummary,
	ProjectSummary,
	RenameWorkItemInput,
	WorkItemStatus,
	WorkItemSummary,
} from "@codepiddy/shared";

const CODEPIDDY_DIRECTORY_NAME = ".codepiddy";
const PROJECT_MANIFEST_NAME = "manifest.json";
const WORK_ITEM_MANIFEST_NAME = "work-item.json";
const WORK_ITEM_DOCUMENT_NAME = "work-item.md";

interface ProjectManifest {
	schemaVersion: 1;
	projectId: string;
	name: string;
	createdAt: string;
}

interface WorkItemManifest {
	schemaVersion: 1;
	id: string;
	lane: LaneKind;
	title: string;
	description: string;
	status: WorkItemStatus;
	createdAt: string;
	archivedAt?: string;
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireString(value: unknown, field: string): string {
	if (typeof value !== "string") throw new Error(`Invalid ${field}`);
	return value;
}

function parseProjectManifest(value: unknown): ProjectManifest {
	if (!isObject(value) || value.schemaVersion !== 1) throw new Error("Invalid CodePIddy project manifest");
	return {
		schemaVersion: 1,
		projectId: requireString(value.projectId, "projectId"),
		name: requireString(value.name, "name"),
		createdAt: requireString(value.createdAt, "createdAt"),
	};
}

function parseLane(value: unknown): LaneKind {
	if (value === "requirements" || value === "bugs") return value;
	throw new Error("Invalid work item lane");
}

function parseStatus(value: unknown): WorkItemStatus {
	if (value === "active" || value === "archived") return value;
	throw new Error("Invalid work item status");
}

function parseWorkItemManifest(value: unknown): WorkItemManifest {
	if (!isObject(value) || value.schemaVersion !== 1) throw new Error("Invalid CodePIddy work item manifest");
	const archivedAt = value.archivedAt;
	if (archivedAt !== undefined && typeof archivedAt !== "string") throw new Error("Invalid archivedAt");
	return {
		schemaVersion: 1,
		id: requireString(value.id, "id"),
		lane: parseLane(value.lane),
		title: requireString(value.title, "title"),
		description: requireString(value.description, "description"),
		status: parseStatus(value.status),
		createdAt: requireString(value.createdAt, "createdAt"),
		...(archivedAt === undefined ? {} : { archivedAt }),
	};
}

async function readJson(filePath: string): Promise<unknown> {
	return JSON.parse(await readFile(filePath, "utf8")) as unknown;
}

async function writeJsonAtomic(filePath: string, value: unknown): Promise<void> {
	const temporaryPath = `${filePath}.${randomUUID()}.tmp`;
	await writeFile(temporaryPath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
	await rename(temporaryPath, filePath);
}

function codepiddyPath(projectRoot: string): string {
	return path.join(path.resolve(projectRoot), CODEPIDDY_DIRECTORY_NAME);
}

function lanePath(projectRoot: string, lane: LaneKind): string {
	return path.join(codepiddyPath(projectRoot), lane);
}

async function ensureProjectManifest(projectRoot: string): Promise<ProjectManifest> {
	const rootPath = path.resolve(projectRoot);
	const dataPath = codepiddyPath(rootPath);
	const manifestPath = path.join(dataPath, PROJECT_MANIFEST_NAME);
	await mkdir(path.join(dataPath, "requirements"), { recursive: true });
	await mkdir(path.join(dataPath, "bugs"), { recursive: true });
	await mkdir(path.join(dataPath, "agents"), { recursive: true });
	await mkdir(path.join(dataPath, ".pi", "skills"), { recursive: true });
	try {
		return parseProjectManifest(await readJson(manifestPath));
	} catch (error) {
		if (!(error instanceof Error) || !error.message.includes("ENOENT")) {
			try {
				await readFile(manifestPath, "utf8");
			} catch (readError) {
				if (!(readError instanceof Error) || !readError.message.includes("ENOENT")) throw error;
			}
		}
		const manifest: ProjectManifest = {
			schemaVersion: 1,
			projectId: randomUUID(),
			name: path.basename(rootPath),
			createdAt: new Date().toISOString(),
		};
		await writeJsonAtomic(manifestPath, manifest);
		return manifest;
	}
}

function laneSummary(kind: LaneKind, workItems: WorkItemSummary[]): LaneSummary {
	return {
		kind,
		displayName: kind === "requirements" ? "新需求" : "修漏洞",
		workItems,
	};
}

export async function openProject(projectRoot: string): Promise<ProjectSummary> {
	const rootPath = path.resolve(projectRoot);
	const projectId = createHash("sha256").update(rootPath.toLowerCase()).digest("hex").slice(0, 32);
	const createdAt = new Date(0).toISOString();
	return {
		id: projectId,
		name: path.basename(rootPath),
		rootPath,
		codepiddyPath: codepiddyPath(rootPath),
		lanes: [
			laneSummary("requirements", [
				{
					id: "pi-session",
					lane: "requirements",
					title: "Pi Session",
					description: "",
					status: "active",
					createdAt,
					directoryPath: rootPath,
					agentSlots: [{ role: "coding", displayName: "Coding Agent", status: "not-created" }],
				},
			]),
			laneSummary("bugs", []),
		],
	};
}

function workItemMarkdown(manifest: WorkItemManifest): string {
	return `---\nid: ${manifest.id}\ntype: ${manifest.lane === "requirements" ? "feature" : "bugfix"}\ntitle: ${manifest.title}\nstatus: ${manifest.status}\ncreatedAt: ${manifest.createdAt}\n${manifest.archivedAt ? `archivedAt: ${manifest.archivedAt}\n` : ""}---\n\n${manifest.description}\n`;
}

export async function createWorkItem(input: CreateWorkItemInput): Promise<ProjectSummary> {
	const projectRoot = path.resolve(input.projectRoot);
	await ensureProjectManifest(projectRoot);
	const title = input.title.trim();
	if (!title) throw new Error("Work item title is required");
	const id = `work-item-${randomUUID()}`;
	const directory = path.join(lanePath(projectRoot, input.lane), id);
	await mkdir(directory, { recursive: false });
	const manifest: WorkItemManifest = {
		schemaVersion: 1,
		id,
		lane: input.lane,
		title,
		description: input.description.trim(),
		status: "active",
		createdAt: new Date().toISOString(),
	};
	await writeJsonAtomic(path.join(directory, WORK_ITEM_MANIFEST_NAME), manifest);
	await writeFile(path.join(directory, WORK_ITEM_DOCUMENT_NAME), workItemMarkdown(manifest), "utf8");
	return openProject(projectRoot);
}

async function setArchived(input: ArchiveWorkItemInput, archived: boolean): Promise<ProjectSummary> {
	const projectRoot = path.resolve(input.projectRoot);
	const directory = path.join(lanePath(projectRoot, input.lane), input.workItemId);
	const manifestPath = path.join(directory, WORK_ITEM_MANIFEST_NAME);
	const manifest = parseWorkItemManifest(await readJson(manifestPath));
	if (manifest.id !== input.workItemId || manifest.lane !== input.lane) throw new Error("Work item identity mismatch");
	const next: WorkItemManifest = {
		...manifest,
		status: archived ? "archived" : "active",
		...(archived ? { archivedAt: new Date().toISOString() } : {}),
	};
	if (!archived) delete next.archivedAt;
	await writeJsonAtomic(manifestPath, next);
	await writeFile(path.join(directory, WORK_ITEM_DOCUMENT_NAME), workItemMarkdown(next), "utf8");
	return openProject(projectRoot);
}

export async function archiveWorkItem(input: ArchiveWorkItemInput): Promise<ProjectSummary> {
	return setArchived(input, true);
}

export async function restoreWorkItem(input: ArchiveWorkItemInput): Promise<ProjectSummary> {
	return setArchived(input, false);
}

export async function renameWorkItem(input: RenameWorkItemInput): Promise<ProjectSummary> {
	const title = input.title.trim();
	if (!title) throw new Error("Work item title is required");
	const projectRoot = path.resolve(input.projectRoot);
	const directory = path.join(lanePath(projectRoot, input.lane), input.workItemId);
	const manifestPath = path.join(directory, WORK_ITEM_MANIFEST_NAME);
	const manifest = parseWorkItemManifest(await readJson(manifestPath));
	if (manifest.id !== input.workItemId || manifest.lane !== input.lane) throw new Error("Work item identity mismatch");
	const next = { ...manifest, title };
	await writeJsonAtomic(manifestPath, next);
	await writeFile(path.join(directory, WORK_ITEM_DOCUMENT_NAME), workItemMarkdown(next), "utf8");
	return openProject(projectRoot);
}

export async function deleteWorkItem(input: ArchiveWorkItemInput): Promise<ProjectSummary> {
	const projectRoot = path.resolve(input.projectRoot);
	const directory = path.join(lanePath(projectRoot, input.lane), input.workItemId);
	const manifest = parseWorkItemManifest(await readJson(path.join(directory, WORK_ITEM_MANIFEST_NAME)));
	if (manifest.id !== input.workItemId || manifest.lane !== input.lane) throw new Error("Work item identity mismatch");
	await rm(directory, { recursive: true, force: false });
	return openProject(projectRoot);
}
