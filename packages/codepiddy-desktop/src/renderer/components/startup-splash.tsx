import { PiMark } from "./pi-mark.tsx";

export function StartupSplash({ leaving }: { leaving: boolean }) {
	return (
		<div className={`startup-splash${leaving ? " is-leaving" : ""}`} aria-hidden="true">
			<PiMark className="startup-splash-mark" />
		</div>
	);
}
