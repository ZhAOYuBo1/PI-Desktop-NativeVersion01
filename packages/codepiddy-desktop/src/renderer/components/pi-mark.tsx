import { useId } from "react";

export const PI_MARK_PATHS = [
	"M165.29 165.29H517.36V400H400V282.65H165.29Z",
	"M165.29 282.65H282.65V400H400V517.36H282.65V634.72H165.29Z",
	"M517.36 400H634.72V634.72H517.36Z",
] as const;

export function PiMark({ className = "" }: { className?: string }) {
	const clipId = `pi-mark-${useId().replaceAll(":", "")}`;
	return (
		<svg
			className={`pi-mark ${className}`.trim()}
			viewBox="100 100 600 600"
			shapeRendering="geometricPrecision"
			aria-hidden="true"
			focusable="false"
		>
			<defs>
				<clipPath id={clipId} clipPathUnits="userSpaceOnUse">
					{PI_MARK_PATHS.map((path) => (
						<path key={path} d={path} />
					))}
				</clipPath>
			</defs>
			<rect x="165.29" y="165.29" width="469.44" height="469.44" fill="currentColor" clipPath={`url(#${clipId})`} />
		</svg>
	);
}
