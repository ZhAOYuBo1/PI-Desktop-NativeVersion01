/**
 * 模型选择器模糊搜索：移植 Pi TUI 的 fuzzyMatch/fuzzyFilter 与 model-search 打分。
 * 低分 = 更好匹配；rank 惩罚 = rank × 5（getModelSearchPenalty），与 Pi 原生一致。
 */

export interface ModelSearchable {
	id: string;
	provider: string;
	name?: string;
	label?: string;
	rank?: number;
}

function scorePositions(textLower: string, positions: number[]): number {
	let score = 0;
	let lastMatchIndex = -1;
	let consecutiveMatches = 0;
	for (const i of positions) {
		if (lastMatchIndex === i - 1) {
			consecutiveMatches++;
			score -= consecutiveMatches * 5;
		} else {
			consecutiveMatches = 0;
			if (lastMatchIndex >= 0) {
				score += (i - lastMatchIndex - 1) * 2;
			}
		}
		if (i === 0 || /[\s\-_./:]/.test(textLower[i - 1]!)) {
			score -= 10;
		}
		score += i * 0.1;
		lastMatchIndex = i;
	}
	return score;
}

function matchQuery(normalizedQuery: string, textLower: string): { matches: boolean; score: number } {
	if (normalizedQuery.length === 0) {
		return { matches: true, score: 0 };
	}
	if (normalizedQuery.length > textLower.length) {
		return { matches: false, score: 0 };
	}
	const positions: number[] = [];
	let lastMatchIndex = -1;
	for (let queryIndex = 0; queryIndex < normalizedQuery.length; queryIndex++) {
		const i = textLower.indexOf(normalizedQuery[queryIndex]!, lastMatchIndex + 1);
		if (i === -1) {
			return { matches: false, score: 0 };
		}
		positions.push(i);
		lastMatchIndex = i;
	}
	let score = scorePositions(textLower, positions);
	for (
		let start = textLower.indexOf(normalizedQuery);
		start !== -1;
		start = textLower.indexOf(normalizedQuery, start + 1)
	) {
		for (let k = 0; k < positions.length; k++) {
			positions[k] = start + k;
		}
		score = Math.min(score, scorePositions(textLower, positions));
	}
	if (normalizedQuery === textLower) {
		score -= 100;
	}
	return { matches: true, score };
}

export function fuzzyMatch(query: string, text: string): { matches: boolean; score: number } {
	const queryLower = query.toLowerCase();
	const textLower = text.toLowerCase();
	const primaryMatch = matchQuery(queryLower, textLower);
	if (primaryMatch.matches) {
		return primaryMatch;
	}
	const alphaNumericMatch = queryLower.match(/^(?<letters>[a-z]+)(?<digits>[0-9]+)$/);
	const numericAlphaMatch = queryLower.match(/^(?<digits>[0-9]+)(?<letters>[a-z]+)$/);
	const swappedQuery = alphaNumericMatch
		? `${alphaNumericMatch.groups?.digits ?? ""}${alphaNumericMatch.groups?.letters ?? ""}`
		: numericAlphaMatch
			? `${numericAlphaMatch.groups?.letters ?? ""}${numericAlphaMatch.groups?.digits ?? ""}`
			: "";
	if (!swappedQuery) {
		return primaryMatch;
	}
	const swappedMatch = matchQuery(swappedQuery, textLower);
	if (!swappedMatch.matches) {
		return primaryMatch;
	}
	return { matches: true, score: swappedMatch.score + 5 };
}

export function fuzzyFilter<T>(
	items: T[],
	query: string,
	getText: (item: T) => string,
	getPenalty?: (item: T) => number,
): T[] {
	if (!query.trim()) {
		return items;
	}
	const tokens = query
		.trim()
		.split(/[\s/]+/)
		.filter((t) => t.length > 0);
	if (tokens.length === 0) {
		return items;
	}
	const results: Array<{ item: T; totalScore: number }> = [];
	for (const item of items) {
		const text = getText(item);
		let totalScore = 0;
		let allMatch = true;
		for (const token of tokens) {
			const match = fuzzyMatch(token, text);
			if (match.matches) {
				totalScore += match.score;
			} else {
				allMatch = false;
				break;
			}
		}
		if (allMatch) {
			if (getPenalty) totalScore += getPenalty(item);
			results.push({ item, totalScore });
		}
	}
	results.sort((a, b) => a.totalScore - b.totalScore);
	return results.map((r) => r.item);
}

/** 与 Pi getModelSelectorSearchText 一致：provider 前置，避免代理 provider 的 id 抢先匹配。 */
export function getModelSelectorSearchText(item: ModelSearchable): string {
	const name = item.name ? ` ${item.name}` : "";
	const label = item.label ? ` ${item.label}` : "";
	return `${item.provider} ${item.provider}/${item.id} ${item.provider} ${item.id}${name}${label}`;
}

/** 与 Pi getModelSearchPenalty 一致：rank × 5。 */
export function getModelSearchPenalty(model: ModelSearchable): number {
	return (model.rank ?? 0) * 5;
}

/** 按 Pi 原生规则过滤并排序模型；查询为空时原样返回（调用方再按既有规则分组排序）。 */
export function filterModelsBySearch<T extends ModelSearchable>(models: T[], query: string): T[] {
	if (!query.trim()) return models;
	return fuzzyFilter(models, query, getModelSelectorSearchText, getModelSearchPenalty);
}
