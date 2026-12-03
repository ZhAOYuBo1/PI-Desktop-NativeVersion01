import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const desktopRoot = path.resolve(scriptDirectory, "..");
const repositoryRoot = path.resolve(desktopRoot, "..", "..");
const imagesDirectory = path.join(repositoryRoot, "docs", "images");
const port = 5183;
const url = `http://127.0.0.1:${port}/?demo=1`;

async function waitForServer(): Promise<void> {
	for (let attempt = 0; attempt < 80; attempt += 1) {
		try {
			const response = await fetch(url);
			if (response.ok) return;
		} catch {}
		await new Promise((resolve) => setTimeout(resolve, 250));
	}
	throw new Error(`Vite dev server did not start at ${url}`);
}

const vite = spawn(
	process.execPath,
	[path.join(repositoryRoot, "node_modules", "vite", "bin", "vite.js"), "--host", "127.0.0.1", "--port", String(port)],
	{ cwd: desktopRoot, stdio: "ignore" },
);

let browser: Awaited<ReturnType<typeof chromium.launch>> | null = null;
try {
	await waitForServer();
	browser = await chromium.launch();
	const context = await browser.newContext({ viewport: { width: 1600, height: 960 }, colorScheme: "light" });
	await context.addInitScript(() => localStorage.clear());
	const page = await context.newPage();
	await page.goto(url, { waitUntil: "networkidle" });
	await page.waitForTimeout(900);
	const trustLater = page.locator(".project-trust-modal").getByRole("button", { name: "稍后" });
	if (await trustLater.count()) await trustLater.click();
	await page.locator(".pi-ready-screen").waitFor({ state: "visible", timeout: 6000 });
	await page.screenshot({ path: path.join(imagesDirectory, "codepiddy-ready.png") });

	const session = page.locator(".session-explorer-row-main").filter({ hasText: "登录实现" }).first();
	await session.click();
	await page.locator(".transcript-entry.entry-user").first().waitFor({ state: "visible", timeout: 6000 });
	await page.waitForTimeout(350);
	await page.screenshot({ path: path.join(imagesDirectory, "codepiddy-overview.png") });

	await page.locator(".sidebar-footer button").click();
	await page.locator(".settings-page").waitFor({ state: "visible", timeout: 6000 });
	await page.locator(".settings-nav-item", { hasText: "Pi Packages" }).click();
	const packages = page.locator(".pi-package-settings-card");
	await packages.waitFor({ state: "visible", timeout: 6000 });
	await packages.getByRole("button", { name: "更新", exact: true }).click();
	await packages.locator(".pi-package-update-report").waitFor({ state: "visible", timeout: 6000 });
	await page.screenshot({ path: path.join(imagesDirectory, "codepiddy-settings.png") });
	console.log(`Captured README screenshots in ${imagesDirectory}`);
} finally {
	await browser?.close();
	vite.kill();
}
