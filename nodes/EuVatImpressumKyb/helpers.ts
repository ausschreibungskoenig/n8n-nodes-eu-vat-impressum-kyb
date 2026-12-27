import type { IDataObject } from 'n8n-workflow';

export const DEFAULT_ACTOR_ID = 'ausschreibungskoenig~eu-vat-impressum-kyb-verifier';
export const APIFY_API_BASE_URL = 'https://api.apify.com/v2';

/**
 * Splits comma-, semicolon-, whitespace- or newline-separated lists (or arrays) into a unique, trimmed list.
 */
export function splitList(raw: unknown): string[] {
	let parts: string[] = [];
	if (Array.isArray(raw)) {
		parts = raw.flatMap((entry) => (typeof entry === 'string' ? entry.split(/[\s,;]+/) : []));
	} else if (typeof raw === 'string') {
		parts = raw.split(/[\s,;]+/);
	}
	const seen = new Set<string>();
	const result: string[] = [];
	for (const part of parts) {
		const value = part.trim();
		if (value && !seen.has(value.toLowerCase())) {
			seen.add(value.toLowerCase());
			result.push(value);
		}
	}
	return result;
}

export interface KybPayloadOptions {
	domains?: unknown;
	vatIds?: unknown;
	checkImpressum?: boolean;
	checkDns?: boolean;
	checkAgentReadiness?: boolean;
	checkVies?: boolean;
	maxItems?: number;
}

export function buildActorInputPayload(options: KybPayloadOptions): IDataObject {
	return {
		domains: splitList(options.domains),
		vatIds: splitList(options.vatIds),
		checkVies: options.checkVies ?? true,
		checkImpressum: options.checkImpressum ?? true,
		checkDnsTrust: options.checkDns ?? true,
		checkAgentReadiness: options.checkAgentReadiness ?? true,
		maxItems: Math.min(1000, Math.max(1, Math.floor(options.maxItems ?? 100))),
	};
}

export function normalizeActorIdForUrl(rawActorId?: string): string {
	const trimmed = rawActorId?.trim();
	if (!trimmed) return DEFAULT_ACTOR_ID;
	// Apify API v2 expects "~" instead of "/" between username and actor name
	return trimmed.replace('/', '~');
}

export function buildApifySyncRunUrl(options: {
	actorId?: string;
	timeoutSecs?: number;
	memoryMbytes?: number;
}): string {
	const normalizedActorId = normalizeActorIdForUrl(options.actorId);
	const timeoutSecs = Math.min(300, Math.max(15, Math.floor(options.timeoutSecs ?? 180)));
	const memoryMbytes = [128, 256, 512, 1024].includes(options.memoryMbytes ?? 256)
		? (options.memoryMbytes ?? 256)
		: 256;

	const params = new URLSearchParams({
		format: 'json',
		clean: 'true',
		timeout: String(timeoutSecs),
		memory: String(memoryMbytes),
	});

	return `${APIFY_API_BASE_URL}/acts/${encodeURIComponent(normalizedActorId)}/run-sync-get-dataset-items?${params.toString()}`;
}

function asObject(value: unknown): IDataObject {
	return value && typeof value === 'object' && !Array.isArray(value) ? (value as IDataObject) : {};
}

/**
 * Flattens the nested KYB record into a table-friendly flat object (no personal data – only structural flags & scores).
 */
export function normalizeKybItem(raw: IDataObject, flatten: boolean): IDataObject {
	if (!flatten) return raw;

	const vies = asObject(raw.vies);
	const impressum = asObject(raw.impressum);
	const dns = asObject(raw.dnsTrust);
	const agent = asObject(raw.agentReadiness);
	const signals = asObject(impressum.signals);
	const riskFlags = Array.isArray(raw.riskFlags) ? (raw.riskFlags as string[]) : [];
	const missing = Array.isArray(impressum.missingSignals)
		? (impressum.missingSignals as string[])
		: [];

	return {
		domain: (raw.domain as string | null) ?? null,
		vatId: (raw.vatId as string | null) ?? null,
		label: (raw.label as string | null) ?? null,
		status: raw.status ?? null,
		trustScore: raw.trustScore ?? null,
		riskFlags: riskFlags.join(', '),
		viesStatus: vies.status ?? null,
		viesCompanyName: vies.companyName ?? null,
		impressumStatus: impressum.status ?? null,
		impressumScore: impressum.impressumScore ?? null,
		impressumMissingSignals: missing.join(', '),
		impressumHasTradeRegister: signals.hasTradeRegister ?? null,
		impressumHasVatId: signals.hasVatId ?? null,
		dnsTrustScore: dns.dnsTrustScore ?? null,
		hasHttps: dns.hasHttps ?? null,
		hasMx: dns.hasMx ?? null,
		hasSpf: dns.hasSpf ?? null,
		hasDmarc: dns.hasDmarc ?? null,
		dmarcPolicy: dns.dmarcPolicy ?? null,
		llmsTxt: agent.llmsTxt ?? null,
		agentCardJson: agent.agentCardJson ?? null,
		agentReadinessScore: agent.score ?? null,
		checkedAt: raw.checkedAt ?? null,
	};
}
