# SAP integration interview guide

## 60-second explanation

“CloudVault’s SAP connector is a backend adapter that reads selected SAP S/4HANA OData APIs and archives their records in our existing document-management pipeline. A provider interface keeps the SAP API implementation separate from the simulated demo adapter. The Quarkus service owns credentials, tenant authorization, endpoint validation, pagination, idempotency, S3 writes, PostgreSQL metadata and audit history. The browser sees connection state and record metadata, never SAP secrets. In the demo, the connection is explicitly simulated; connecting a real SAP tenant requires an approved endpoint, credentials and API scopes.”

## Architecture walk-through

- **Frontend:** Admins configure the connection; Admins and Managers can test, browse, import and inspect sync history. Existing CloudVault routes and design tokens are reused.
- **Backend:** `SapIntegrationResource` enforces roles, `SapIntegrationService` coordinates workflow, `SapProvider` abstracts the source, and `ODataSapProvider` handles S/4HANA OData V2/V4 calls.
- **Authentication:** API key for the Business Accelerator Hub sandbox, Basic for compatible S/4HANA systems, or OAuth client credentials for S/4HANA. Secrets are AES-GCM encrypted with a server key and never returned in API responses.
- **Tenant isolation:** All SAP connection, import and sync queries include the current organization ID. Imported content goes through CloudVault’s standard document service and private object storage.
- **Idempotency:** PostgreSQL unique key `(organization_id, document_type, external_id)` plus a row lock prevents duplicate imports. Supplier-invoice identity includes fiscal year, matching SAP’s documented entity key.
- **Auditability:** Connection changes/tests, import success, duplicate skips and failures are recorded in the existing audit service. `sap_sync_runs` preserves operational history.

## Example end-to-end flow

1. An Admin chooses a connection mode and saves an endpoint plus credentials. Live credentials require server-side `SAP_CREDENTIAL_KEY` and exact `SAP_ALLOWED_HOSTS` values.
2. An Admin or Manager tests connectivity. The backend sends a short-lived HTTPS request with bounded timeouts and sanitized errors.
3. The user selects Purchase Orders, Supplier Invoices or Business Partners. OData pages are normalized into CloudVault record rows.
4. Import reserves the external key, retrieves the record from SAP, stores a JSON snapshot as a private S3 object, and persists a regular CloudVault document/version plus import and sync history in PostgreSQL.
5. A retry of an already imported source key returns the existing document instead of creating another one.

## Design decisions and trade-offs

- **Adapter boundary:** Keeps demo and live systems interchangeable and testable, while avoiding SAP-specific conditionals in document-management business logic.
- **Metadata snapshot instead of fabricated files:** SAP header APIs do not guarantee access to original attachments. JSON is a truthful, searchable archive representation. A real attachment endpoint can be added when a customer tenant exposes and authorizes it.
- **Exact allowlist instead of user-entered arbitrary URLs:** Makes SSRF prevention an operational configuration task. Private network access is opt-in because some enterprise SAP installations are private.
- **No background polling:** The first module is user-triggered, which avoids duplicate scheduled work and reduces operational complexity until a real synchronization cadence is agreed.
- **Demo labeling:** A reproducible local adapter supports interview demonstrations without pretending that a live SAP tenant or paid service is connected.

## Likely interviewer questions

**How do you prevent duplicate imports?**
Use the stable SAP key plus source type and organization as a unique database key. Reserve it transactionally with a row lock; retries return the existing CloudVault document. Supplier invoices use invoice number plus fiscal year.

**How are credentials protected?**
They are submitted only to the authenticated backend, encrypted with AES-256-GCM under a deployment-managed key, and never returned or logged. Production deployment should use a managed secret store and a documented key-rotation procedure.

**How do you prevent SSRF?**
Require HTTPS, reject IP literals and local names, bind Hub mode to the official Hub hostname, require exact host allowlisting for S/4HANA, disable redirects, check DNS results for private addresses by default, and accept OAuth token URLs only on an allowlisted host.

**What would production rollout require?**
An SAP tenant and API scope review, service-user or OAuth setup, API version confirmation, endpoint and network allowlisting, key management/rotation, customer data retention and residency review, attachment API discovery, observability/alerting, and tenant-specific integration tests before enabling production traffic.

**What does the demo show?**
It uses a clearly marked local sample adapter; no live SAP request is made. Real SAP sandbox calls need a SAP login/API key and may be limited by the chosen API or trial environment. See [SAP sandbox instructions](https://help.sap.com/docs/business-accelerator-hub/sap-business-accelerator-hub/trying-out-apis-in-sandbox-environment).
