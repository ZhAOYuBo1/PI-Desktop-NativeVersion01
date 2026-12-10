/**
 * The `codemode` tool: the model writes JavaScript that calls other tools. Scripts use `tools`,
 * `ALL_TOOLS`, `text()`, `image()`, `exit()`, `store()`/`load()`, `console.*`, and `return <value>`,
 * may start with a `// @options:` line, and reach the model catalog, classifiers, and image models
 * through `models.*`. Results start with a "Script completed" or "Script failed" header.
 *
 * Scripts can call the agent loop's nested tools: active `direct` tools and every `codemode` or
 * `deferred` tool. Nested calls run through the agent loop's tool pipeline (`ctx.executeTool`), so
 * validation, `tool_call`/`tool_result` hooks, and permission checks apply exactly as for direct
 * calls. Only the script's output reaches the model; nested results do not.
 *
 * Nested results are handed to the script as follows:
 * - A tool that declares `outputSchema` resolves to its `structuredContent`, also for error
 *   results that carry one.
 * - Any other tool resolves to its text content as one string.
 * - A failed, blocked, or invalid call rejects with an Error carrying the tool's error text.
 *
 * A script that fails returns a normal error result that keeps its partial output, followed by
 * "Script error:" and the error. `store(key, value)` and `load(key)` keep JSON values across
 * calls; successful scripts append their writes to the session as `codemode-store` custom entries,
 * so each branch sees the values written on its own path.
 */
import { join } from "node:path";
import { describeToolOutput, toCodemodeIdentifier } from "@earendil-works/pi-codemode/declarations";
import { CODEMODE_DESCRIPTION, codemodeSection } from "@earendil-works/pi-codemode/discovery";
import { CODEMODE_SOURCE_GRAMMAR } from "@earendil-works/pi-codemode/source";
import { Type } from "typebox";
import { getDocsPath } from "../../config.js";
import { SETTINGS_DEFAULTS } from "../../core/settings-defaults.js";
import { wrapToolDefinition } from "../../core/tools/tool-definition-wrapper.js";
import { loadCodemodeExecutor } from "./execute.lazy.js";
import { codemodeRenderers } from "./renderer.js";
export const CODEMODE_TOOL_NAME = "codemode";
/** Custom entry type holding one script's `store()` writes: {@link CodemodeStoreEntryData}. */
export const CODEMODE_STORE_ENTRY_TYPE = "codemode-store";
const TEXT_OUTPUT_SCHEMA = { type: "string" };
export const codemodeSchema = Type.Object({
    code: Type.String({
        description: "Raw JavaScript source.",
    }),
});
export const codemodeToolSystemPromptContribution = {
    snippet: "Run JavaScript that calls other tools",
    guidelines: [
        "Use codemode to batch independent tool calls (Promise.allSettled), chain them, or filter large output, instead of many separate calls.",
    ],
};
/** The reference for scripts: globals, tool results, `store()`, the `models` API, and limits. */
export const CODEMODE_DOCS_PATH = join(getDocsPath(), "codemode.md");
/** The fixed part of the description; the details live in {@link CODEMODE_DOCS_PATH}. */
function describeScripts(models) {
    const reference = `When a script does not work as described: ${CODEMODE_DOCS_PATH}.`;
    return models
        ? `${CODEMODE_DESCRIPTION}\n\`models\`: classifiers and image generation, described in the same file. ${reference}`
        : `${CODEMODE_DESCRIPTION}\n${reference}`;
}
/**
 * What a script sees of a tool: its description followed by its prompt guidelines, which the system
 * prompt only has for declared tools. Tools without an output schema resolve to their text output.
 */
export function toCodemodeDeclaration(tool, guidelines = []) {
    const bullets = guidelines.flatMap((guideline) => (guideline.trim() ? [`- ${guideline.trim()}`] : []));
    return {
        name: tool.name,
        description: bullets.length > 0 ? `${tool.description.trim()}\n\n${bullets.join("\n")}` : tool.description,
        inputSchema: tool.parameters,
        outputSchema: tool.outputSchema ?? TEXT_OUTPUT_SCHEMA,
    };
}
/** Tools a script may call: every given tool except the codemode tool itself. */
export function getCodemodeCallableTools(tools) {
    return tools.filter((tool) => tool.name !== CODEMODE_TOOL_NAME);
}
/**
 * The `codemode` prompt section: the namespaces of the tools scripts can call, one line each, and the names of the
 * other tools, with declarations within `budget` (estimated tokens). It lists the tools without `direct` exposure;
 * with mode `only` also the active `direct` tools, with their declarations whatever the budget, since requests leave
 * those out. Deferred tools are not named, but their namespaces are listed. Listed tools carry their prompt
 * guidelines, which the system prompt only has for declared tools. Listing by exposure, not by the active set, keeps
 * the section unchanged when `tool_search` loads a tool.
 */
export function createCodemodeSection(tools, active, mode, budget) {
    const hidden = (tool) => mode === "only" && tool.exposure === "direct" && active.has(tool.name);
    const listed = tools.filter((tool) => tool.exposure === "codemode" || tool.exposure === "deferred" || hidden(tool));
    const namespaces = new Map(listed.flatMap((tool) => (tool.namespace ? [[tool.namespace.name, tool.namespace]] : [])));
    return codemodeSection({
        tools: listed
            .filter((tool) => tool.exposure !== "deferred")
            .map((tool) => ({
            ...toCodemodeDeclaration(tool, tool.promptGuidelines),
            namespace: tool.namespace?.name,
        })),
        namespaces: [...namespaces.values()],
    }, budget, new Set(listed.filter(hidden).map((tool) => tool.name)));
}
/**
 * A declared tool's description followed by how scripts call it and what the call resolves to, or undefined for a tool
 * that resolves to its text, which the codemode tool's description says is the default. The arguments are the tool's
 * declared parameters, so they are not repeated.
 */
function describeScriptCall(tool) {
    const output = describeToolOutput(tool.name, toCodemodeDeclaration(tool).outputSchema);
    if (output === undefined)
        return undefined;
    return `${tool.description.trim()}\n\nCodemode: \`tools.${toCodemodeIdentifier(tool.name)}(args)\` resolves to ${output}.`;
}
/**
 * How the codemode tool presents tools that are both declared and callable from scripts:
 * - `on`: the descriptions of those that do not resolve to their text say how scripts call them and what the call
 *   resolves to; the `codemode` section lists only tools without `direct` exposure.
 * - `only`: requests leave out the declarations of active `direct` tools; the `codemode` section lists them.
 */
function prepareCodemodeLoadout(loadout, options) {
    const mode = options.getMode?.() ?? SETTINGS_DEFAULTS.codemode.mode;
    const callable = new Set(getCodemodeCallableTools(loadout.callable).map((tool) => tool.name));
    const declared = loadout.declared.filter((tool) => callable.has(tool.name));
    if (mode === "only") {
        const listed = options.getListedTools?.();
        return {
            hiddenDeclarations: declared
                .filter((tool) => loadout.getExposure(tool.name) === "direct" && (listed?.has(tool.name) ?? true))
                .map((tool) => tool.name),
        };
    }
    return {
        descriptions: Object.fromEntries(declared.flatMap((tool) => {
            const description = describeScriptCall(tool);
            return description === undefined ? [] : [[tool.name, description]];
        })),
    };
}
/** Script globals that list or look up tools and namespaces, which the script may then call by any name. */
const DISCOVERY_GLOBALS = /\b(api\s*\(|(searchTools|describeNamespace|describeTool|ALL_TOOLS)\b)/;
/**
 * The tools a script may call (`ToolDefinition.reachesTools`): every tool when it uses a discovery
 * global, else the words of its source with dotted chains joined by `__`, as the sandbox resolves
 * them, so `tools.mcp__docs__search`, `tools.mcp.docs.search` and `tools["mcp__docs__" + name]`
 * all name the `mcp__docs` namespace.
 */
function getScriptReach(code) {
    if (typeof code !== "string")
        return [];
    if (DISCOVERY_GLOBALS.test(code))
        return "all";
    return (code.match(/\w+(?:\s*\.\s*\w+)*/g) ?? []).map((chain) => chain.replace(/\s*\.\s*/g, "__"));
}
export function createCodemodeToolDefinition(options = {}) {
    return {
        name: CODEMODE_TOOL_NAME,
        label: CODEMODE_TOOL_NAME,
        description: describeScripts(options.models === true),
        promptSnippet: codemodeToolSystemPromptContribution.snippet,
        promptGuidelines: [...codemodeToolSystemPromptContribution.guidelines],
        parameters: codemodeSchema,
        // Scripts must not start other scripts.
        exposure: "model-only",
        prepareLoadout: (loadout) => prepareCodemodeLoadout(loadout, options),
        reachesTools: (input) => getScriptReach(input.code),
        // Capable models write the script as raw text instead of a JSON-escaped string.
        constrainedSampling: { type: "grammar", variants: { openai_lark: CODEMODE_SOURCE_GRAMMAR } },
        // The sandbox (worker, QuickJS wasm) loads on the first call, not at startup.
        execute: async (toolCallId, params, signal, onUpdate, ctx) => (await loadCodemodeExecutor()).executeCodemode(toolCallId, params, signal, onUpdate, ctx, options),
        ...codemodeRenderers,
    };
}
/** Create the codemode tool as an AgentTool. The script can call whatever tools the agent loop provides. */
export function createCodemodeTool(options = {}) {
    const definition = createCodemodeToolDefinition(options);
    const tool = wrapToolDefinition(definition);
    Object.assign(tool, { promptSnippet: definition.promptSnippet, promptGuidelines: definition.promptGuidelines });
    return tool;
}
//# sourceMappingURL=tool.js.map