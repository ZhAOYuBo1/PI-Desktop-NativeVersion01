import { type CSSProperties, useEffect, useId, useState } from "react";
import { PI_MARK_PATHS } from "./pi-mark.tsx";

const STRIPE_COUNT = 8;
const ORIGIN = 165.29;
const UNIT = 117.36;
const OPEN_DELAYS = [210, 140, 70, 0, 0, 70, 140, 210];
const STRIPES = Array.from({ length: STRIPE_COUNT }, (_, index) => ({ id: `stripe-${index}`, index }));

export function PiFlipLoader({ className = "" }: { className?: string }) {
	const [open, setOpen] = useState(false);
	const clipId = `pi-flip-loader-${useId().replaceAll(":", "")}`;

	useEffect(() => {
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			setOpen(true);
			return;
		}
		let stopped = false;
		let timer = 0;
		const cycle = (): void => {
			if (stopped) return;
			setOpen(true);
			timer = window.setTimeout(() => {
				if (stopped) return;
				setOpen(false);
				timer = window.setTimeout(cycle, 300);
			}, 900);
		};
		cycle();
		return () => {
			stopped = true;
			window.clearTimeout(timer);
		};
	}, []);

	const stripeWidth = (UNIT * 4) / STRIPE_COUNT;
	return (
		<svg
			className={`pi-flip-loader ${className}`.trim()}
			viewBox="100 100 600 600"
			aria-hidden="true"
			focusable="false"
			data-open={open ? "true" : "false"}
		>
			<defs>
				<clipPath id={clipId} clipPathUnits="userSpaceOnUse">
					{PI_MARK_PATHS.map((path) => (
						<path key={path} d={path} />
					))}
				</clipPath>
			</defs>
			<g clipPath={`url(#${clipId})`}>
				<rect className="pi-flip-loader-bed" x={ORIGIN} y={ORIGIN} width={UNIT * 4} height={UNIT * 4} />
				{STRIPES.map(({ id, index }) => (
					<rect
						key={id}
						className="pi-flip-loader-stripe"
						x={ORIGIN + index * stripeWidth}
						y={ORIGIN}
						width={stripeWidth}
						height={UNIT * 4}
						style={
							{
								"--pi-flip-delay": `${OPEN_DELAYS[index]}ms`,
							} as CSSProperties
						}
					/>
				))}
			</g>
		</svg>
	);
}
