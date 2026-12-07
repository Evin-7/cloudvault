package dev.cloudvault.service;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import dev.cloudvault.exception.ApiException;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.core.Response;
import java.io.IOException;
import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.Flow;

@ApplicationScoped
public class ODataSapProvider implements SapProvider {
    private static final int MAX_RESPONSE_BYTES = 2_000_000;
    private static final HttpClient CLIENT = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8))
            .followRedirects(HttpClient.Redirect.NEVER).build();
    @Inject ObjectMapper mapper;
    @Inject SapEndpointPolicy endpointPolicy;

    @Override public boolean supports(String mode) { return SapIntegrationConfig.HUB.equals(mode) || SapIntegrationConfig.S4HANA.equals(mode); }

    @Override public SapIntegrationConfig.ConnectionTest test(SapIntegrationConfig.Connection connection) {
        ensureCredentials(connection);
        String path = path("PURCHASE_ORDERS");
        request(connection, appendQuery(connection.endpoint(), path, "$top=1&$select=PurchaseOrder"), "GET", null);
        return new SapIntegrationConfig.ConnectionTest(true, "SAP OData endpoint responded successfully.", connection.mode(), java.time.Instant.now());
    }

    @Override public SapIntegrationConfig.BusinessPage list(SapIntegrationConfig.Connection connection, String type,
                                                               String search, String cursor, int limit) {
        DemoSapProvider.validateType(type); ensureCredentials(connection);
        String url;
        int offset = 0;
        try { if (cursor != null && !cursor.isBlank()) offset = Math.clamp(Integer.parseInt(cursor), 0, 1_000_000); }
        catch (NumberFormatException error) { throw new IllegalArgumentException("The SAP page cursor is invalid."); }
        boolean v4 = "PURCHASE_ORDERS".equals(type);
        StringBuilder query = new StringBuilder("$top=").append(limit).append("&$skip=").append(offset)
                .append("&$select=").append(String.join(",", selectedFields(type)))
                .append(v4 ? "&$count=true" : "&$inlinecount=allpages");
        if (search != null && !search.isBlank()) query.append("&$filter=").append(encode(searchFilter(type, search.strip())));
        url = appendQuery(connection.endpoint(), path(type), query.toString());
        JsonNode root = request(connection, url, "GET", null);
        List<SapIntegrationConfig.BusinessRecord> items = parseRecords(root, type);
        long total = root.path("@odata.count").asLong(items.size());
        if (root.has("d") && root.path("d").has("__count")) try { total = Long.parseLong(root.path("d").path("__count").asText()); } catch (NumberFormatException ignored) { }
        String nextCursor = items.size() == limit ? Integer.toString(offset + items.size()) : null;
        return new SapIntegrationConfig.BusinessPage(items, nextCursor, total);
    }

    @Override public SapIntegrationConfig.BusinessRecord get(SapIntegrationConfig.Connection connection, String type, String externalId) {
        DemoSapProvider.validateType(type); ensureCredentials(connection);
        if (externalId == null || externalId.isBlank() || externalId.length() > 160 || externalId.chars().anyMatch(Character::isISOControl)) throw new IllegalArgumentException("The SAP document identifier is invalid.");
        if ("SUPPLIER_INVOICES".equals(type)) {
            String[] key = externalId.split("\\|", -1);
            if (key.length != 2 || key[0].isBlank() || key[1].isBlank()) throw new IllegalArgumentException("A supplier invoice requires its invoice number and fiscal year.");
            String predicate = "(SupplierInvoice='" + escapeODataKey(key[0]) + "',FiscalYear='" + escapeODataKey(key[1]) + "')";
            JsonNode root = request(connection, appendQuery(connection.endpoint(), path(type) + predicate,
                    "$format=json&$select=" + String.join(",", selectedFields(type))), "GET", null);
            return parseRecords(root, type).stream().filter(record -> externalId.equals(record.externalId())).findFirst()
                    .orElseThrow(() -> new IllegalArgumentException("The SAP business record was not found."));
        }
        String filter = "$filter=" + encode(idField(type) + " eq '" + externalId.replace("'", "''") + "'")
                + "&$top=2&$select=" + String.join(",", selectedFields(type));
        JsonNode root = request(connection, appendQuery(connection.endpoint(), path(type), filter), "GET", null);
        return parseRecords(root, type).stream().filter(record -> externalId.equals(record.externalId())).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("The SAP business record was not found."));
    }

    private JsonNode request(SapIntegrationConfig.Connection connection, String url, String method, String body) {
        try {
            URI uri = url.startsWith("https://") ? endpointPolicy.validateContinuation(connection.mode(), connection.endpoint(), url)
                    : endpointPolicy.validateContinuation(connection.mode(), connection.endpoint(), connection.endpoint().replaceAll("/$", "") + url);
            HttpRequest.Builder builder = HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(15)).header("Accept", "application/json");
            applyAuthentication(connection, builder);
            if ("POST".equals(method)) builder.header("Content-Type", "application/x-www-form-urlencoded").POST(HttpRequest.BodyPublishers.ofString(body));
            else builder.GET();
            HttpResponse<byte[]> response = CLIENT.send(builder.build(), boundedBodyHandler(MAX_RESPONSE_BYTES));
            if (response.statusCode() < 200 || response.statusCode() >= 300) throw safeHttpError(response.statusCode());
            return mapper.readTree(response.body());
        } catch (ApiException error) { throw error; }
        catch (InterruptedException error) { Thread.currentThread().interrupt(); throw new ApiException(Response.Status.GATEWAY_TIMEOUT, "The SAP request was interrupted. Please retry."); }
        catch (java.net.http.HttpTimeoutException error) { throw new ApiException(Response.Status.GATEWAY_TIMEOUT, "SAP did not respond before the request timed out."); }
        catch (IOException | RuntimeException error) {
            if (causedByOversize(error)) throw new ApiException(Response.Status.BAD_GATEWAY, "SAP returned a response that is too large.");
            throw new ApiException(Response.Status.BAD_GATEWAY, "Could not reach SAP. Check the endpoint and connection settings.");
        }
    }

    private void applyAuthentication(SapIntegrationConfig.Connection connection, HttpRequest.Builder builder) throws IOException, InterruptedException {
        var credentials = connection.credentials();
        switch (connection.authType()) {
            case "API_KEY" -> builder.header("APIKey", credentials.apiKey());
            case "BASIC" -> builder.header("Authorization", "Basic " + Base64.getEncoder().encodeToString((credentials.username() + ":" + credentials.password()).getBytes(StandardCharsets.UTF_8)));
            case "OAUTH_CLIENT_CREDENTIALS" -> builder.header("Authorization", "Bearer " + oauthToken(connection));
            default -> throw new ApiException(Response.Status.BAD_REQUEST, "Choose a supported SAP authentication method.");
        }
    }

    private String oauthToken(SapIntegrationConfig.Connection connection) throws IOException, InterruptedException {
        var credentials = connection.credentials();
        URI tokenUri = endpointPolicy.validateAuthenticationEndpoint(connection.mode(), credentials.tokenUrl());
        String form = "grant_type=client_credentials&client_id=" + encode(credentials.clientId()) + "&client_secret=" + encode(credentials.clientSecret());
        HttpRequest request = HttpRequest.newBuilder(tokenUri).timeout(Duration.ofSeconds(15)).header("Accept", "application/json")
                .header("Content-Type", "application/x-www-form-urlencoded").POST(HttpRequest.BodyPublishers.ofString(form)).build();
        HttpResponse<byte[]> response;
        try { response = CLIENT.send(request, boundedBodyHandler(32_000)); }
        catch (IOException error) { throw new ApiException(Response.Status.BAD_GATEWAY, "SAP authentication failed. Check the client credentials."); }
        if (response.statusCode() < 200 || response.statusCode() >= 300) throw new ApiException(Response.Status.BAD_GATEWAY, "SAP authentication failed. Check the client credentials.");
        String token = mapper.readTree(response.body()).path("access_token").asText("");
        if (token.isBlank() || token.length() > 16_000) throw new ApiException(Response.Status.BAD_GATEWAY, "SAP did not return an access token.");
        return token;
    }

    private static void ensureCredentials(SapIntegrationConfig.Connection connection) {
        if (connection.credentials() == null || !connection.credentials().configuredFor(connection.authType())) throw new ApiException(Response.Status.BAD_REQUEST, "SAP authentication credentials are incomplete.");
    }
    private static String searchFilter(String type, String term) {
        String[] fields = switch (type) {
            case "PURCHASE_ORDERS" -> new String[] {"PurchaseOrder", "Supplier", "CompanyCode", "PurchaseOrderType"};
            case "SUPPLIER_INVOICES" -> new String[] {"SupplierInvoice", "InvoicingParty", "CompanyCode", "SupplierInvoiceIDByInvcgParty"};
            case "BUSINESS_PARTNERS" -> new String[] {"BusinessPartner", "BusinessPartnerFullName", "OrganizationBPName1", "Country"};
            default -> throw new IllegalArgumentException("This SAP document type is not supported.");
        };
        boolean v4 = "PURCHASE_ORDERS".equals(type);
        String escaped = term.replace("'", "''");
        return java.util.Arrays.stream(fields).map(field -> v4 ? "contains(" + field + ",'" + escaped + "')" : "substringof('" + escaped + "'," + field + ")")
                .collect(java.util.stream.Collectors.joining(" or ", "(", ")"));
    }
    private static String path(String type) {
        return switch (type) {
            case "PURCHASE_ORDERS" -> "/sap/opu/odata4/sap/api_purchaseorder_2/srvd_a2x/sap/purchaseorder/0001/PurchaseOrder";
            case "SUPPLIER_INVOICES" -> "/sap/opu/odata/sap/API_SUPPLIERINVOICE_PROCESS_SRV/A_SupplierInvoice";
            case "BUSINESS_PARTNERS" -> "/sap/opu/odata/sap/API_BUSINESS_PARTNER/A_BusinessPartner";
            default -> throw new IllegalArgumentException("This SAP document type is not supported.");
        };
    }
    private static String idField(String type) { return switch (type) { case "PURCHASE_ORDERS" -> "PurchaseOrder"; case "SUPPLIER_INVOICES" -> "SupplierInvoice"; case "BUSINESS_PARTNERS" -> "BusinessPartner"; default -> throw new IllegalArgumentException("Unsupported SAP document type."); }; }
    private static List<String> selectedFields(String type) {
        return switch (type) {
            case "PURCHASE_ORDERS" -> List.of("PurchaseOrder", "PurchaseOrderType", "Supplier", "CompanyCode", "PurchaseOrderDate", "DocumentCurrency", "PurchasingOrganization", "CreationDate");
            case "SUPPLIER_INVOICES" -> List.of("SupplierInvoice", "FiscalYear", "SupplierInvoiceIDByInvcgParty", "InvoicingParty", "CompanyCode", "DocumentDate", "PostingDate", "DocumentCurrency", "InvoiceGrossAmount", "CreationDate");
            case "BUSINESS_PARTNERS" -> List.of("BusinessPartner", "BusinessPartnerCategory", "BusinessPartnerFullName", "OrganizationBPName1", "Country", "CreationDate");
            default -> throw new IllegalArgumentException("This SAP document type is not supported.");
        };
    }
    private static String appendQuery(String endpoint, String path, String query) { return endpoint.replaceAll("/$", "") + path + "?" + query; }
    private static String encode(String value) { return URLEncoder.encode(value, StandardCharsets.UTF_8).replace("+", "%20"); }
    private static ApiException safeHttpError(int status) {
        if (status == 401) return new ApiException(Response.Status.UNAUTHORIZED, "SAP rejected the configured credentials.");
        if (status == 403) return new ApiException(Response.Status.FORBIDDEN, "SAP denied access to this OData resource.");
        if (status == 404) return new ApiException(Response.Status.BAD_GATEWAY, "The SAP OData resource was not found for this endpoint.");
        if (status == 429 || status >= 500) return new ApiException(Response.Status.BAD_GATEWAY, "SAP is temporarily unavailable. Please retry.");
        return new ApiException(Response.Status.BAD_GATEWAY, "SAP returned an unsuccessful OData response.");
    }

    List<SapIntegrationConfig.BusinessRecord> parseRecords(JsonNode root, String type) {
        JsonNode values = root.path("value");
        if (!values.isArray()) values = root.path("d").path("results");
        if (!values.isArray()) {
            JsonNode single = root.path("d");
            if (single.isObject() && !single.has("results") && single.has(idField(type))) values = mapper.createArrayNode().add(single);
        }
        if (!values.isArray()) return List.of();
        List<SapIntegrationConfig.BusinessRecord> records = new ArrayList<>();
        for (JsonNode value : values) {
            String id = value.path(idField(type)).asText("");
            if ("SUPPLIER_INVOICES".equals(type)) {
                String fiscalYear = value.path("FiscalYear").asText("");
                if (id.isBlank() || fiscalYear.isBlank()) continue;
                id = id + "|" + fiscalYear;
            }
            if (id.isBlank()) continue;
            String display = switch (type) {
                case "PURCHASE_ORDERS" -> first(value, "PurchaseOrderType", "Supplier", "CompanyCode");
                case "SUPPLIER_INVOICES" -> first(value, "SupplierInvoiceIDByInvcgParty", "InvoicingParty", "FiscalYear");
                case "BUSINESS_PARTNERS" -> first(value, "BusinessPartnerFullName", "OrganizationBPName1", "BusinessPartnerCategory");
                default -> id;
            };
            LinkedHashMap<String, Object> fields = allowlistedFields(type, value);
            records.add(new SapIntegrationConfig.BusinessRecord(type, id, display.isBlank() ? id : display,
                    first(value, "CreationDate", "DocumentDate", "PurchaseOrderDate", "LastChangeDate"), fields, false, null, null));
        }
        return records;
    }
    static LinkedHashMap<String, Object> allowlistedFields(String type, JsonNode value) {
        LinkedHashMap<String, Object> fields = new LinkedHashMap<>();
        for (String name : selectedFields(type)) {
            JsonNode field = value.get(name);
            if (field != null && !field.isNull() && !field.isObject() && !field.isArray()) {
                Object fieldValue = field.isTextual() ? field.asText() : field.numberType() != null ? field.numberValue() : field.asBoolean();
                fields.put(name, fieldValue);
            }
        }
        return fields;
    }
    private static String escapeODataKey(String value) {
        if (value.length() > 80 || value.chars().anyMatch(Character::isISOControl)) throw new IllegalArgumentException("The SAP business document identifier is invalid.");
        return value.replace("'", "''");
    }
    private static HttpResponse.BodyHandler<byte[]> boundedBodyHandler(int maxBytes) {
        return ignored -> new HttpResponse.BodySubscriber<>() {
            private final ByteArrayOutputStream output = new ByteArrayOutputStream(Math.min(maxBytes, 8192));
            private final CompletableFuture<byte[]> body = new CompletableFuture<>();
            private Flow.Subscription subscription;
            @Override public CompletionStage<byte[]> getBody() { return body; }
            @Override public void onSubscribe(Flow.Subscription value) { subscription = value; subscription.request(1); }
            @Override public void onNext(List<ByteBuffer> buffers) {
                for (ByteBuffer buffer : buffers) {
                    if ((long) output.size() + buffer.remaining() > maxBytes) {
                        subscription.cancel(); body.completeExceptionally(new ResponseTooLargeException()); return;
                    }
                    byte[] chunk = new byte[buffer.remaining()]; buffer.get(chunk); output.write(chunk, 0, chunk.length);
                }
                subscription.request(1);
            }
            @Override public void onError(Throwable error) { body.completeExceptionally(error); }
            @Override public void onComplete() { body.complete(output.toByteArray()); }
        };
    }
    private static boolean causedByOversize(Throwable error) {
        for (Throwable current = error; current != null; current = current.getCause()) if (current instanceof ResponseTooLargeException) return true;
        return false;
    }
    private static final class ResponseTooLargeException extends IOException {
        private static final long serialVersionUID = 1L;
    }
    private static String first(JsonNode node, String... names) { for (String name : names) { String value = node.path(name).asText(""); if (!value.isBlank()) return value; } return ""; }
}
