import { Component, type ErrorInfo, type ReactNode } from "react";
import { StateBlock } from "./state-block.tsx";

interface RenderErrorBoundaryState {
	error: Error | null;
}

export class RenderErrorBoundary extends Component<{ children: ReactNode }, RenderErrorBoundaryState> {
	state: RenderErrorBoundaryState = { error: null };

	static getDerivedStateFromError(error: Error): RenderErrorBoundaryState {
		return { error };
	}

	componentDidCatch(error: Error, info: ErrorInfo): void {
		console.error("CodePIddy renderer crashed", error, info.componentStack);
	}

	private reload = (): void => {
		window.location.reload();
	};

	private copyDetails = (): void => {
		if (!this.state.error) return;
		void navigator.clipboard.writeText(this.state.error.stack ?? this.state.error.message).catch(() => undefined);
	};

	render(): ReactNode {
		const { error } = this.state;
		if (!error) return this.props.children;
		return (
			<div className="render-error-screen">
				<StateBlock
					tone="error"
					title="界面渲染失败"
					actions={
						<>
							<button type="button" className="secondary-button" onClick={this.copyDetails}>
								复制错误信息
							</button>
							<button type="button" className="primary-button" onClick={this.reload}>
								重新加载
							</button>
						</>
					}
				>
					<p>当前会话状态没有被清空。可以先复制错误信息，再重新加载界面。</p>
					<pre className="render-error-details">{error.stack ?? error.message}</pre>
				</StateBlock>
			</div>
		);
	}
}
