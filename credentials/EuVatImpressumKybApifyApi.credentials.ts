import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	Icon,
	INodeProperties,
} from 'n8n-workflow';

export class EuVatImpressumKybApifyApi implements ICredentialType {
	name = 'euVatImpressumKybApifyApi';

	displayName = 'EU VAT & Impressum KYB Apify API';

	icon: Icon = 'file:../nodes/EuVatImpressumKyb/euVatImpressumKyb.svg';

	documentationUrl = 'https://console.apify.com/settings/integrations';

	properties: INodeProperties[] = [
		{
			displayName: 'Apify Personal API Token',
			name: 'apiToken',
			type: 'string',
			typeOptions: {
				password: true,
			},
			default: '',
			required: true,
			placeholder: 'Enter your Apify Personal API Token',
			description:
				'Your Apify Personal API Token. Get it in 10 seconds at <a href="https://console.apify.com/settings/integrations" target="_blank">Apify Console → Settings → API &amp; Integrations</a>. New Apify accounts include free monthly platform credits.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiToken}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://api.apify.com',
			url: '/v2/users/me',
			method: 'GET',
		},
	};
}
