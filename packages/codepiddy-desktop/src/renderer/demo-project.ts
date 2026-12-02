import type { ProjectSummary } from "@codepiddy/shared";

export const demoProject: ProjectSummary = {
	id: "demo-project",
	name: "CodePIddy",
	rootPath: "C:\\Projects\\CodePIddy",
	codepiddyPath: "C:\\Projects\\CodePIddy",
	lanes: [
		{
			kind: "requirements",
			displayName: "Sessions",
			workItems: [
				{
					id: "pi-session",
					lane: "requirements",
					title: "Pi Session",
					description: "",
					status: "active",
					createdAt: "2026-09-16T02:00:00.000Z",
					directoryPath: "C:\\Projects\\CodePIddy",
					agentSlots: [
						{ role: "coding", displayName: "Coding Agent", status: "running", currentInstanceId: "CODE-001" },
					],
				},
			],
		},
		{
			kind: "bugs",
			displayName: "Bugs",
			workItems: [],
		},
	],
};
