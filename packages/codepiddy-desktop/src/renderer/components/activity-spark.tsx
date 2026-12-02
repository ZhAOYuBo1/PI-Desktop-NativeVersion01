import { useEffect, useRef } from "react";

interface FireworkParticle {
	x: number;
	y: number;
	previousX: number;
	previousY: number;
	velocityX: number;
	velocityY: number;
	life: number;
	maximumLife: number;
	size: number;
	tone: "strong" | "soft";
}

const CANVAS_SIZE = 32;
const PARTICLE_COUNT = 20;
const CORE_X = CANVAS_SIZE / 2;
const CORE_Y = CANVAS_SIZE / 2;

function randomBetween(minimum: number, maximum: number): number {
	return minimum + Math.random() * (maximum - minimum);
}

function createBurst(): FireworkParticle[] {
	return Array.from({ length: PARTICLE_COUNT }, (_, index) => {
		const angle = (index / PARTICLE_COUNT) * Math.PI * 2 + randomBetween(-0.18, 0.18);
		const speed = randomBetween(20, 42);
		const life = randomBetween(0.8, 1.1);
		return {
			x: CORE_X,
			y: CORE_Y,
			previousX: CORE_X,
			previousY: CORE_Y,
			velocityX: Math.cos(angle) * speed,
			velocityY: Math.sin(angle) * speed,
			life,
			maximumLife: life,
			size: randomBetween(1, 2.2),
			tone: index % 4 === 0 ? "soft" : "strong",
		};
	});
}

function drawStaticSpark(context: CanvasRenderingContext2D, color: string): void {
	context.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
	context.fillStyle = color;
	context.globalAlpha = 1;
	context.beginPath();
	context.arc(CORE_X, CORE_Y, 2, 0, Math.PI * 2);
	context.fill();
	for (let index = 0; index < 12; index += 1) {
		const angle = (index / 12) * Math.PI * 2;
		const distance = index % 3 === 0 ? 10 : 7;
		context.globalAlpha = index % 2 === 0 ? 0.8 : 0.5;
		context.fillRect(CORE_X + Math.cos(angle) * distance - 0.8, CORE_Y + Math.sin(angle) * distance - 0.8, 1.6, 1.6);
	}
	context.globalAlpha = 1;
}

/**
 * A randomized blue firework for agent activity. Each burst gets new angles,
 * speeds and lifetimes so it does not read as a looping static glyph.
 */
export function ActivitySpark({ className = "" }: { className?: string }) {
	const canvasRef = useRef<HTMLCanvasElement | null>(null);

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas) return;
		const context = canvas.getContext("2d");
		if (!context) return;
		const deviceScale = Math.min(2, window.devicePixelRatio || 1);
		canvas.width = Math.round(CANVAS_SIZE * deviceScale);
		canvas.height = Math.round(CANVAS_SIZE * deviceScale);
		context.setTransform(deviceScale, 0, 0, deviceScale, 0, 0);
		const color = getComputedStyle(canvas).color || "#2563eb";
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			drawStaticSpark(context, color);
			return;
		}

		let particles: FireworkParticle[] = [];
		let lastBurstAt = Number.NEGATIVE_INFINITY;
		let nextBurstDelay = 0;
		let previousFrameAt = performance.now();
		let frame = 0;

		const burst = (now: number): void => {
			lastBurstAt = now;
			nextBurstDelay = randomBetween(380, 620);
			particles = createBurst();
		};

		const tick = (now: number): void => {
			const deltaSeconds = Math.min(0.04, Math.max(0, (now - previousFrameAt) / 1000));
			previousFrameAt = now;
			if (now - lastBurstAt >= nextBurstDelay) burst(now);

			context.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
			for (const particle of particles) {
				particle.life -= deltaSeconds;
				if (particle.life <= 0) continue;
				particle.previousX = particle.x;
				particle.previousY = particle.y;
				particle.velocityY += 16 * deltaSeconds;
				particle.x += particle.velocityX * deltaSeconds;
				particle.y += particle.velocityY * deltaSeconds;
				const lifeRatio = Math.max(0, particle.life / particle.maximumLife);
				context.globalAlpha = lifeRatio * (particle.tone === "soft" ? 0.58 : 1);
				context.strokeStyle = color;
				context.fillStyle = color;
				context.lineWidth = particle.size;
				context.beginPath();
				context.moveTo(particle.previousX, particle.previousY);
				context.lineTo(particle.x, particle.y);
				context.stroke();
				context.fillRect(
					particle.x - particle.size / 2,
					particle.y - particle.size / 2,
					particle.size,
					particle.size,
				);
			}
			const pulse = 0.72 + Math.sin(now / 130) * 0.16;
			context.globalAlpha = pulse;
			context.fillStyle = color;
			context.beginPath();
			context.arc(CORE_X, CORE_Y, 2.2, 0, Math.PI * 2);
			context.fill();
			context.globalAlpha = 1;
			frame = requestAnimationFrame(tick);
		};

		frame = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(frame);
	}, []);

	return (
		<span className={`activity-spark ${className}`.trim()} aria-hidden="true">
			<canvas ref={canvasRef} className="activity-spark-canvas" />
		</span>
	);
}
