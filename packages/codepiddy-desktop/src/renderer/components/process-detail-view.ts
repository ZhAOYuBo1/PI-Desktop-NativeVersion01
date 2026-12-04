import { createContext } from "react";

export interface ProcessDetailView {
	reportExpanded(key: string, expanded: boolean, persistParentOpen?: boolean): void;
}

export const ProcessDetailViewContext = createContext<ProcessDetailView | null>(null);
