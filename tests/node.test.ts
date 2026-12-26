import type { IDataObject, IExecuteFunctions, INode } from 'n8n-workflow';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { EuVatImpressumKybApifyApi } from '../credentials/EuVatImpressumKybApifyApi.credentials';
import { EuVatImpressumKyb } from '../nodes/EuVatImpressumKyb/EuVatImpressumKyb.node';
import {
	buildActorInputPayload,
	buildApifySyncRunUrl,
	DEFAULT_ACTOR_ID,
	normalizeKybItem,
	splitList,
} from '../nodes/EuVatImpressumKyb/helpers';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function createCtx(options: {
	params?: Record<string, unknown>;
	continueOnFail?: boolean;
	httpResponse?: unknown;
	httpError?: Error;
	inputItems?: number;
}) {
	const params: Record<string, unknown> = {
		domains: 'apify.com, oeffentlichevergabe.de',
		vatIds: '',
		checkImpressum: true,
		checkDns: true,
		checkAgentReadiness: true,
		additionalOptions: {},
		...(options.params ?? {}),
	};
	const httpMock = vi.fn(async () => {
		if (options.httpError) throw options.httpError;
		return options.httpResponse ?? [];
	});
	const node: INode = {
		id: 'n',
		name: 'EU VAT & Impressum KYB',
		type: 'n8n-nodes-eu-vat-impressum-kyb.euVatImpressumKyb',
		typeVersion: 1,
		position: [0, 0],
		parameters: {},
	};
	const inputItems = Array.from({ length: options.inputItems ?? 1 }, () => ({ json: {} }));
	const ctx = {
		getInputData: () => inputItems,
		getNodeParameter: (name: string, _i: number, fallback?: unknown) =>
			name in params ? params[name] : fallback,
		getNode: () => node,
		continueOnFail: () => Boolean(options.continueOnFail),
		helpers: { httpRequestWithAuthentication: httpMock },
	} as unknown as IExecuteFunctions;
	return { ctx, httpMock };
}

const sampleRecord: IDataObject = {
	domain: 'apify.com',
	vatId: 'CZ25596641',
	status: 'verified',
	trustScore: 88,
	riskFlags: ['NO_DMARC'],
	vies: { status: 'valid', companyName: 'APIFY TECHNOLOGIES S.R.O.' },
	impressum: {
		status: 'found',
		impressumScore: 85,
		missingSignals: ['representative'],
		signals: { hasTradeRegister: true, hasVatId: true },
	},
	dnsTrust: { dnsTrustScore: 100, hasSpf: true, hasDmarc: true, dmarcPolicy: 'reject' },
	agentReadiness: { llmsTxt: true, agentCardJson: false, score: 50 },
	checkedAt: '2026-12-25T22:00:00.000Z',
};

describe('Credential', () => {
	it('uses Bearer header and /v2/users/me test', () => {
		const cred = new EuVatImpressumKybApifyApi();
		expect(cred.name).toBe('euVatImpressumKybApifyApi');
		expect(cred.authenticate.properties.headers?.Authorization).toBe(
			'=Bearer {{$credentials.apiToken}}',
		);
		expect(cred.test.request.url).toBe('/v2/users/me');
	});
});

describe('helpers', () => {
	it('splits and dedupes lists', () => {
		expect(splitList('a.de, b.de\nA.de; c.de')).toEqual(['a.de', 'b.de', 'c.de']);
		expect(splitList(['x.de y.de'])).toEqual(['x.de', 'y.de']);
		expect(splitList(undefined)).toEqual([]);
	});

	it('builds actor payload mapped to actor input schema', () => {
		const payload = buildActorInputPayload({
			domains: 'apify.com',
			vatIds: 'DE123456789',
			checkDns: false,
		});
		expect(payload).toMatchObject({
			domains: ['apify.com'],
			vatIds: ['DE123456789'],
			checkVies: true,
			checkImpressum: true,
			checkDnsTrust: false,
			checkAgentReadiness: true,
		});
	});

	it('builds the sync run URL with ~ separator and clamps params', () => {
		const url = buildApifySyncRunUrl({ timeoutSecs: 9999, memoryMbytes: 999 });
		expect(url).toContain(
			`/acts/${encodeURIComponent(DEFAULT_ACTOR_ID)}/run-sync-get-dataset-items`,
		);
		expect(url).toContain('timeout=300');
		expect(url).toContain('memory=256');
		expect(buildApifySyncRunUrl({ actorId: 'user/actor' })).toContain('/acts/user~actor/');
	});

	it('flattens KYB items without personal data fields', () => {
		const flat = normalizeKybItem(sampleRecord, true);
		expect(flat).toMatchObject({
			domain: 'apify.com',
			trustScore: 88,
			riskFlags: 'NO_DMARC',
			viesStatus: 'valid',
			impressumScore: 85,
			dnsTrustScore: 100,
			llmsTxt: true,
		});
		expect(normalizeKybItem(sampleRecord, false)).toBe(sampleRecord);
	});
});

describe('EuVatImpressumKyb node', () => {
	it('declares tool usability and credentials', () => {
		const node = new EuVatImpressumKyb();
		expect(node.description.usableAsTool).toBe(true);
		expect(node.description.credentials?.[0]?.name).toBe('euVatImpressumKybApifyApi');
	});

	it('POSTs to run-sync endpoint and returns paired flattened items', async () => {
		const { ctx, httpMock } = createCtx({ httpResponse: [sampleRecord] });
		const out = await new EuVatImpressumKyb().execute.call(ctx);
		expect(httpMock).toHaveBeenCalledTimes(1);
		const call = (httpMock.mock.calls[0] as unknown) as [string, Record<string, unknown>];
		expect(call[0]).toBe('euVatImpressumKybApifyApi');
		expect(call[1].method).toBe('POST');
		expect(call[1].body).toMatchObject({ domains: ['apify.com', 'oeffentlichevergabe.de'] });
		expect(out[0]).toHaveLength(1);
		expect(out[0]?.[0]?.json.trustScore).toBe(88);
		expect(out[0]?.[0]?.pairedItem).toEqual({ item: 0 });
	});

	it('throws when neither domain nor VAT ID is given', async () => {
		const { ctx } = createCtx({ params: { domains: '', vatIds: '' } });
		await expect(new EuVatImpressumKyb().execute.call(ctx)).rejects.toThrow(/at least one/);
	});

	it('continues on fail with error item', async () => {
		const { ctx } = createCtx({ httpError: new Error('boom'), continueOnFail: true });
		const out = await new EuVatImpressumKyb().execute.call(ctx);
		expect(out[0]?.[0]?.json.error).toBe('boom');
	});
});

describe('package manifest & templates', () => {
	it('has valid n8n package.json', () => {
		const pkg = JSON.parse(readFileSync(resolve(rootDir, 'package.json'), 'utf8')) as {
			name: string;
			license: string;
			keywords: string[];
			n8n: { n8nNodesApiVersion: number; credentials: string[]; nodes: string[] };
			dependencies?: unknown;
		};
		expect(pkg.name).toBe('n8n-nodes-eu-vat-impressum-kyb');
		expect(pkg.license).toBe('MIT');
		expect(pkg.keywords).toContain('n8n-community-node-package');
		expect(pkg.n8n.n8nNodesApiVersion).toBe(1);
		expect(pkg.n8n.nodes).toEqual(['dist/nodes/EuVatImpressumKyb/EuVatImpressumKyb.node.js']);
		expect(pkg.dependencies).toBeUndefined();
	});

	for (const filename of ['01-webhook-lead-kyb-check.json', '02-bulk-vendors-kyb-sheets.json']) {
		it(`template ${filename} is consistent`, () => {
			const raw = readFileSync(resolve(rootDir, 'templates', filename), 'utf8');
			const wf = JSON.parse(raw) as {
				active: boolean;
				nodes: Array<{ name: string; type: string }>;
				connections: Record<string, { main?: Array<Array<{ node: string }>> }>;
			};
			expect(wf.active).toBe(false);
			expect(wf.nodes.some((n) => n.type === 'n8n-nodes-eu-vat-impressum-kyb.euVatImpressumKyb')).toBe(
				true,
			);
			const names = new Set(wf.nodes.map((n) => n.name));
			for (const [src, conn] of Object.entries(wf.connections)) {
				expect(names.has(src)).toBe(true);
				for (const branch of conn.main ?? []) {
					for (const edge of branch) expect(names.has(edge.node)).toBe(true);
				}
			}
			expect(raw).not.toMatch(new RegExp(['apify', 'api', '[A-Za-z0-9]{8,}'].join('_')));
		});
	}
});
