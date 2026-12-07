# SAP integration architecture

CloudVault’s SAP Integration module is a server-side connector. The browser calls the authenticated `/api/v1/integrations/sap` endpoints; it never calls SAP directly and never receives SAP credentials.

## Adapters and connection modes

`SapProvider` separates the UI-facing orchestration from the upstream source. `DemoSapProvider` supplies clearly simulated purchase orders, supplier invoices and business partners. `ODataSapProvider` calls configured SAP OData services for either the SAP Business Accelerator Hub sandbox or an allowlisted SAP S/4HANA host. Demo mode is the safe initial mode because no SAP account, sandbox API key or live SAP tenant was supplied.

The implementation uses these read APIs:

| Record type | SAP service | OData entity and version | Stable external key |
| --- | --- | --- | --- |
| Purchase order | `API_PURCHASEORDER_2` | `PurchaseOrder`, V4 | `PurchaseOrder` |
| Supplier invoice | `API_SUPPLIERINVOICE_PROCESS_SRV` | `A_SupplierInvoice`, V2 | `SupplierInvoice` + `FiscalYear` |
| Business partner | `API_BUSINESS_PARTNER` | `A_BusinessPartner`, V2 | `BusinessPartner` |

SAP documents the supplier-invoice read key as both `SupplierInvoice` and `FiscalYear`; CloudVault stores that pair as `invoice-number|fiscal-year` to avoid collisions across fiscal years. See SAP’s [purchase order API](https://help.sap.com/docs/SAP_S4HANA_CLOUD/0e602d466b99490187fcbb30d1dc897c/c89eec80ec2043d980cb7b8c89e0a00a.html), [supplier invoice API](https://help.sap.com/docs/SAP_S4HANA_CLOUD/bb9f1469daf04bd894ab2167f8132a1a/7bc52558ef790a02e10000000a44147b.html), and [business partner API](https://help.sap.com/docs/SAP_S4HANA_CLOUD/3c916ef10fc240c9afc594b346ffaf77/85043858ea0f9244e10000000a4450e5.html).

## Request and import flow

1. An Admin stores connection settings; an Admin or Manager can test the connection, browse records, and import records.
2. Quarkus loads the organization-scoped connection. Secrets are decrypted only in the backend process.
3. `ODataSapProvider` sends an HTTPS request with an 8-second connection timeout and a 15-second request timeout. Requests do not follow redirects; responses are capped at 2 MB (32 KB for OAuth token responses).
4. OData v4 `value` and v2 `d.results` payloads are normalized to a small, allowlisted business-record view. The request asks SAP for only those fields. Pagination uses a bounded numeric `$skip` cursor and `$top`; the backend does not follow arbitrary SAP-supplied URLs.
5. Import reserves `(organization_id, document_type, external_id)` in `sap_imports`. The unique constraint and row lock prevent concurrent duplicate imports. A repeat import returns `SKIPPED` with the existing CloudVault document.
6. The upstream business record is serialized as a JSON metadata snapshot, SHA-256 hashed, and written through the existing private `ObjectStorage` interface. The normal document service then writes the document and version metadata, checks workspace storage capacity, associates the import and sync run, records the audit events, and issues the existing notification.
7. If database persistence fails after object storage succeeds, the service attempts to delete the orphaned object. Errors and successful attempts appear in sync history and the audit log.

## Persistence and mapping

- `sap_connections` stores one configuration per organization. Credentials are encrypted with AES-256-GCM using a server-side 32-byte key; API responses only include a boolean indicating whether credentials are configured.
- `sap_imports` stores the stable source key, organization, import state, document reference, timestamps, and a sanitized error.
- `sap_sync_runs` records each import attempt, actor, source key, result, linked CloudVault document, and timestamps.
- Imported snapshots become ordinary CloudVault documents in `General`, tagged `sap` and the source type. CloudVault’s existing document authorization, retention, legal-hold and S3 privacy rules remain in force.
- SAP OData commonly exposes business metadata, not a file attachment. The module therefore archives a JSON metadata snapshot. It does not fabricate an original invoice or purchase-order PDF. A customer-specific attachment API can be added as a separate adapter capability when an SAP tenant exposes one.

## Credentials and endpoint safety

Configure these backend-only environment variables before enabling live credentials:

- `SAP_CREDENTIAL_KEY`: Base64 encoding of a randomly generated 32-byte key. Keep the same value across restarts and backups; rotating it requires a credential re-encryption migration.
- `SAP_ALLOWED_HOSTS`: comma-separated exact DNS hostnames approved for an S/4HANA endpoint and OAuth token endpoint. Wildcards and arbitrary client-provided hosts are not accepted.
- `SAP_ALLOW_PRIVATE_HOSTS`: defaults to `false`; set to `true` only for an intentionally allowlisted private SAP network reachable by the backend.

Endpoints must use HTTPS, cannot contain userinfo, query strings or fragments, and cannot use IP literals, localhost or `.local` names. The Hub host is fixed to `sandbox.api.sap.com` and its `/s4hanacloud` base path. The HTTP client rejects redirects. Credentials are never written to application logs or returned to clients. OAuth token URLs may use a path but must share an allowlisted host.

Authentication options are API key (Hub), Basic, or OAuth client credentials (S/4HANA). Basic credentials, OAuth client secrets, and API keys are encrypted at rest in the new table. The default key is deliberately disabled, so live credentials cannot be saved until an operator configures it. Demo mode and the rest of the backend remain usable without this optional key.

## Sandbox and limitations

SAP Business Accelerator Hub provides API sandbox experiences for selected APIs. SAP’s [sandbox guidance](https://help.sap.com/docs/business-accelerator-hub/sap-business-accelerator-hub/trying-out-apis-in-sandbox-environment) explains that users sign in and obtain the API key required by an API. SAP’s [S/4HANA Cloud trial](https://www.sap.com/products/erp/s4hana/trial.html) is not a substitute for a tenant that permits external API integration. No SAP account or API key was present for this implementation, so `DEMO` is simulated and must never be described as a live connection.

This module reads the documented header APIs and imports metadata snapshots. It does not create or change SAP business records, subscribe to SAP events, synchronize binary attachments, or run background polling. Those capabilities require tenant-specific scopes, configuration and integration requirements.
