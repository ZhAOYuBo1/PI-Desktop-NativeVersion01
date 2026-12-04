export type WindowMaterial = "acrylic" | "none";

interface WindowMaterialOptions {
	platform: string;
	systemVersion: string;
	prefersReducedTransparency: boolean;
}

export function resolveWindowMaterial(options: WindowMaterialOptions): WindowMaterial {
	if (options.platform !== "win32" || options.prefersReducedTransparency) return "none";
	const build = Number(options.systemVersion.split(".")[2] ?? "0");
	return Number.isFinite(build) && build >= 22621 ? "acrylic" : "none";
}
