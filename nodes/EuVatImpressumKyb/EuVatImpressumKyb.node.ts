import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import {
	buildActorInputPayload,
	buildApifySyncRunUrl,
	DEFAULT_ACTOR_ID,
	normalizeKybItem,
	splitList,
} from './helpers';

export class EuVatImpressumKyb implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'EU VAT & Impressum KYB',
		name: 'euVatImpressumKyb',
		icon: 'file:euVatImpressumKyb.svg',
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] === "verifyCompanies" ? "Verify companies (KYB)" : ""}}',
		description:
			'Verify EU VAT IDs (VIES), audit German § 5 DDG Impressum, score DNS/email trust (SPF/DMARC) and AI agent readiness (llms.txt) via Apify',
		defaults: {
			name: 'EU VAT & Impressum KYB',
		},
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [
			{
				name: 'euVatImpressumKybApifyApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Verify Companies (KYB Trust Report)',
						value: 'verifyCompanies',
						description:
							'Validate EU VAT IDs via VIES, audit the German Impressum and compute DNS/email trust scores',
						action: 'Verify companies KYB trust report',
					},
				],
				default: 'verifyCompanies',
			},
			{
				displayName: 'Domains',
				name: 'domains',
				type: 'string',
				default: '',
				placeholder: 'e.g. apify.com, oeffentlichevergabe.de',
				description:
					'Company domains or URLs. Separate with commas or new lines, or use a single expression such as {{ $json.domain }}',
			},
			{
				displayName: 'EU VAT IDs (USt-IdNr.)',
				name: 'vatIds',
				type: 'string',
				default: '',
				placeholder: 'e.g. DE123456789, CZ25596641',
				description:
					'Optional EU VAT IDs validated against the official EU VIES API. Separate with commas or new lines.',
			},
			{
				displayName: 'Check German Impressum (§ 5 DDG)',
				name: 'checkImpressum',
				type: 'boolean',
				default: true,
				description:
					'Whether to audit the Impressum page (structural flags and score only, no personal data)',
			},
			{
				displayName: 'Check DNS & Email Trust (MX/SPF/DMARC/TLS)',
				name: 'checkDns',
				type: 'boolean',
				default: true,
				description: 'Whether to check MX, SPF, DMARC and HTTPS/TLS',
			},
			{
				displayName: 'Check AI Agent Readiness (llms.txt)',
				name: 'checkAgentReadiness',
				type: 'boolean',
				default: true,
				description: 'Whether to check /llms.txt and /.well-known/agent-card.json',
			},
			{
				displayName: 'Additional Options',
				name: 'additionalOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				options: [
					{
						displayName: 'Custom Actor ID',
						name: 'customActorId',
						type: 'string',
						default: DEFAULT_ACTOR_ID,
						description: 'Override the Apify Actor (user~actor-name), e.g. for a private fork',
					},
					{
						displayName: 'Flatten for Tables',
						name: 'flattenForTables',
						type: 'boolean',
						default: true,
						description:
							'Whether to return flat fields (Google Sheets, Airtable, CRM) instead of the nested JSON',
					},
					{
						displayName: 'Memory (MB)',
						name: 'memoryMbytes',
						type: 'options',
						options: [
							{ name: '128', value: 128 },
							{ name: '256', value: 256 },
							{ name: '512', value: 512 },
							{ name: '1024', value: 1024 },
						],
						default: 256,
						description: 'Apify run memory',
					},
					{
						displayName: 'Skip VIES Validation',
						name: 'skipVies',
						type: 'boolean',
						default: false,
						description: 'Whether to skip the EU VIES lookup even if a VAT ID is available',
					},
					{
						displayName: 'Timeout (Seconds)',
						name: 'timeoutSecs',
						type: 'number',
						typeOptions: { minValue: 15, maxValue: 300 },
						default: 180,
						description: 'Maximum wait time for the synchronous Apify run',
					},
				],
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let itemIndex = 0; itemIndex < items.length; itemIndex += 1) {
			try {
				const domains = this.getNodeParameter('domains', itemIndex, '') as string;
				const vatIds = this.getNodeParameter('vatIds', itemIndex, '') as string;
				const checkImpressum = this.getNodeParameter('checkImpressum', itemIndex, true) as boolean;
				const checkDns = this.getNodeParameter('checkDns', itemIndex, true) as boolean;
				const checkAgentReadiness = this.getNodeParameter(
					'checkAgentReadiness',
					itemIndex,
					true,
				) as boolean;
				const additionalOptions = this.getNodeParameter(
					'additionalOptions',
					itemIndex,
					{},
				) as IDataObject;

				if (splitList(domains).length === 0 && splitList(vatIds).length === 0) {
					throw new NodeOperationError(
						this.getNode(),
						'Provide at least one domain or EU VAT ID.',
						{ itemIndex },
					);
				}

				const actorInput = buildActorInputPayload({
					domains,
					vatIds,
					checkImpressum,
					checkDns,
					checkAgentReadiness,
					checkVies: additionalOptions.skipVies === true ? false : true,
				});

				const timeoutSecs =
					typeof additionalOptions.timeoutSecs === 'number' ? additionalOptions.timeoutSecs : 180;
				const memoryMbytes =
					typeof additionalOptions.memoryMbytes === 'number' ? additionalOptions.memoryMbytes : 256;
				const customActorId =
					typeof additionalOptions.customActorId === 'string' && additionalOptions.customActorId
						? additionalOptions.customActorId
						: DEFAULT_ACTOR_ID;
				const flattenForTables =
					typeof additionalOptions.flattenForTables === 'boolean'
						? additionalOptions.flattenForTables
						: true;

				const requestOptions: IHttpRequestOptions = {
					method: 'POST',
					url: buildApifySyncRunUrl({ actorId: customActorId, timeoutSecs, memoryMbytes }),
					body: actorInput,
					json: true,
					timeout: (timeoutSecs + 15) * 1000,
				};

				const response = await this.helpers.httpRequestWithAuthentication.call(
					this,
					'euVatImpressumKybApifyApi',
					requestOptions,
				);

				if (!Array.isArray(response)) {
					throw new NodeOperationError(
						this.getNode(),
						'Unexpected response from Apify Actor (expected a JSON array of KYB records).',
						{ itemIndex },
					);
				}

				for (const rawItem of response) {
					if (rawItem && typeof rawItem === 'object' && !Array.isArray(rawItem)) {
						returnData.push({
							json: normalizeKybItem(rawItem as IDataObject, flattenForTables),
							pairedItem: { item: itemIndex },
						});
					}
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: {
							error: error instanceof Error ? error.message : String(error),
						},
						pairedItem: { item: itemIndex },
					});
					continue;
				}

				if (error instanceof NodeOperationError || error instanceof NodeApiError) {
					throw error;
				}

				throw new NodeApiError(this.getNode(), error as JsonObject, {
					itemIndex,
					message:
						error instanceof Error
							? `Apify KYB request failed: ${error.message}`
							: 'Apify KYB request failed',
				});
			}
		}

		return [returnData];
	}
}
