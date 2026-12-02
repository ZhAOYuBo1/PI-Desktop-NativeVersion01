import type { ReactNode } from "react";

export function PageFade({
	transitionKey,
	animate,
	children,
}: {
	transitionKey: string;
	animate: boolean;
	children: ReactNode;
}) {
	return (
		<div className="app-page-stage">
			<div className={`app-page-fade${animate ? " is-animated" : ""}`} key={transitionKey}>
				{children}
			</div>
		</div>
	);
}
