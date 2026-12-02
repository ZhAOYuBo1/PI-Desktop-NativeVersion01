import type { ExtensionAPI } from "@codepiddy/pi-runtime-sdk";
import { installGatewayRetry } from "./src/gateway-retry.ts";
import { readRetryPolicy } from "./src/retry-policy.ts";

export default function gatewayRetryExtension(pi: ExtensionAPI): void {
	installGatewayRetry(pi, readRetryPolicy());
}
