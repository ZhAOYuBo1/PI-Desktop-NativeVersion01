import { type CSSProperties, useState } from "react";
import { AppIcon } from "./app-icon.tsx";
import { PiMark } from "./pi-mark.tsx";

const PI_BURST_PARTICLES = [
	{ angle: 6, distance: 54, size: 2, delay: 0, duration: 520, tone: "ink" },
	{ angle: 32, distance: 43, size: 1.5, delay: 18, duration: 460, tone: "muted" },
	{ angle: 58, distance: 61, size: 2.5, delay: 8, duration: 540, tone: "accent" },
	{ angle: 82, distance: 46, size: 2, delay: 28, duration: 480, tone: "ink" },
	{ angle: 108, distance: 58, size: 1.5, delay: 4, duration: 520, tone: "muted" },
	{ angle: 134, distance: 42, size: 2.5, delay: 22, duration: 450, tone: "ink" },
	{ angle: 158, distance: 63, size: 2, delay: 6, duration: 560, tone: "muted" },
	{ angle: 184, distance: 51, size: 1.5, delay: 30, duration: 470, tone: "accent" },
	{ angle: 210, distance: 44, size: 2.5, delay: 12, duration: 500, tone: "ink" },
	{ angle: 236, distance: 59, size: 2, delay: 0, duration: 540, tone: "muted" },
	{ angle: 260, distance: 40, size: 1.5, delay: 24, duration: 440, tone: "ink" },
	{ angle: 286, distance: 57, size: 2.5, delay: 10, duration: 530, tone: "muted" },
	{ angle: 312, distance: 47, size: 2, delay: 32, duration: 460, tone: "ink" },
	{ angle: 338, distance: 66, size: 1.5, delay: 2, duration: 570, tone: "muted" },
] as const;

export function PiReadyScreen({
	projectName,
	busy,
	restoring,
	onOpenProject,
	onCreateSession,
}: {
	projectName: string | null;
	busy: boolean;
	restoring: boolean;
	onOpenProject: () => void;
	onCreateSession: () => void;
}) {
	const [markCycle, setMarkCycle] = useState(0);
	const [burstCycle, setBurstCycle] = useState(0);

	function replayMark(): void {
		setMarkCycle((current) => current + 1);
		setBurstCycle((current) => current + 1);
	}

	return (
		<section className="pi-ready-screen" aria-labelledby="pi-ready-title" aria-busy={restoring}>
			<div className="pi-ready-mark-frame">
				<span className="pi-ready-mark-halo" aria-hidden="true" />
				<button
					className="pi-ready-mark-button"
					type="button"
					aria-label="播放 Pi 标识动效"
					title="Pi"
					onClick={replayMark}
				>
					<span className="pi-ready-mark-motion" key={`mark-${markCycle}`}>
						<PiMark className="pi-ready-mark" />
					</span>
					{burstCycle > 0 ? (
						<span className="pi-ready-burst" key={`burst-${burstCycle}`} aria-hidden="true">
							<span className="pi-ready-burst-ring" />
							{PI_BURST_PARTICLES.map((particle, index) => {
								const radians = (particle.angle * Math.PI) / 180;
								return (
									<span
										className={`pi-ready-burst-particle is-${particle.tone}`}
										key={`${particle.angle}-${index}`}
										style={
											{
												"--pi-burst-x": `${Math.cos(radians) * particle.distance}px`,
												"--pi-burst-y": `${Math.sin(radians) * particle.distance}px`,
												"--pi-burst-size": `${particle.size}px`,
												"--pi-burst-delay": `${particle.delay}ms`,
												"--pi-burst-duration": `${particle.duration}ms`,
											} as CSSProperties
										}
									/>
								);
							})}
						</span>
					) : null}
				</button>
			</div>
			<div className="pi-ready-copy">
				<h1 id="pi-ready-title">Pi Session</h1>
				<p>
					{restoring
						? "正在恢复最近项目。"
						: projectName
							? `${projectName} 已就绪。从左侧选择已有会话，或新建一个会话。`
							: "打开一个项目，然后开始新的 Pi Session。"}
				</p>
			</div>
			{restoring ? null : (
				<div className="pi-ready-actions">
					{projectName ? (
						<button className="primary-button" type="button" disabled={busy} onClick={onCreateSession}>
							<AppIcon name="plus" />
							新建会话
						</button>
					) : (
						<button className="primary-button" type="button" disabled={busy} onClick={onOpenProject}>
							<AppIcon name="folder" />
							打开项目
						</button>
					)}
					{projectName ? (
						<button className="secondary-button" type="button" disabled={busy} onClick={onOpenProject}>
							打开其他项目
						</button>
					) : null}
				</div>
			)}
		</section>
	);
}
