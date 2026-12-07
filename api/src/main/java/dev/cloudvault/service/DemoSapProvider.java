package dev.cloudvault.service;

import jakarta.enterprise.context.ApplicationScoped;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@ApplicationScoped
public class DemoSapProvider implements SapProvider {
    private final List<SapIntegrationConfig.BusinessRecord> records = List.of(
        record("PURCHASE_ORDERS", "4500008124", "Office equipment · Northwind Supplies", Map.of("PurchaseOrder", "4500008124", "Supplier", "1000456", "SupplierName", "Northwind Supplies", "CompanyCode", "1010", "PurchaseOrderDate", "2026-11-14", "DocumentCurrency", "EUR", "NetAmount", "4820.00", "LifecycleStatus", "Released")),
        record("PURCHASE_ORDERS", "4500008179", "Server components · Alpine Systems", Map.of("PurchaseOrder", "4500008179", "Supplier", "1000781", "SupplierName", "Alpine Systems", "CompanyCode", "1010", "PurchaseOrderDate", "2026-11-22", "DocumentCurrency", "EUR", "NetAmount", "12640.50", "LifecycleStatus", "In Process")),
        record("PURCHASE_ORDERS", "4500008231", "Facilities supplies · Greenfield GmbH", Map.of("PurchaseOrder", "4500008231", "Supplier", "1000910", "SupplierName", "Greenfield GmbH", "CompanyCode", "1020", "PurchaseOrderDate", "2026-12-01", "DocumentCurrency", "USD", "NetAmount", "930.00", "LifecycleStatus", "Released")),
        record("SUPPLIER_INVOICES", "5105600381|2026", "Northwind Supplies · EUR 4,820.00", Map.of("SupplierInvoice", "5105600381", "SupplierInvoiceIDByInvcgParty", "NW-2026-118", "InvoicingParty", "1000456", "FiscalYear", "2026", "CompanyCode", "1010", "DocumentDate", "2026-11-27", "PostingDate", "2026-11-28", "DocumentCurrency", "EUR", "InvoiceGrossAmount", "4820.00", "DocumentStatus", "Posted")),
        record("SUPPLIER_INVOICES", "5105600417|2026", "Alpine Systems · EUR 12,640.50", Map.of("SupplierInvoice", "5105600417", "SupplierInvoiceIDByInvcgParty", "AS-89421", "InvoicingParty", "1000781", "FiscalYear", "2026", "CompanyCode", "1010", "DocumentDate", "2026-12-02", "PostingDate", "2026-12-03", "DocumentCurrency", "EUR", "InvoiceGrossAmount", "12640.50", "DocumentStatus", "Parked")),
        record("SUPPLIER_INVOICES", "5105600442|2026", "Greenfield GmbH · USD 930.00", Map.of("SupplierInvoice", "5105600442", "SupplierInvoiceIDByInvcgParty", "GF-26-449", "InvoicingParty", "1000910", "FiscalYear", "2026", "CompanyCode", "1020", "DocumentDate", "2026-12-04", "PostingDate", "2026-12-04", "DocumentCurrency", "USD", "InvoiceGrossAmount", "930.00", "DocumentStatus", "Posted")),
        record("BUSINESS_PARTNERS", "1000456", "Northwind Supplies", Map.of("BusinessPartner", "1000456", "BusinessPartnerCategory", "2", "BusinessPartnerFullName", "Northwind Supplies", "BusinessPartnerGrouping", "SUPL", "OrganizationBPName1", "Northwind Supplies", "Country", "DE", "SearchTerm1", "NORTHWIND")),
        record("BUSINESS_PARTNERS", "1000781", "Alpine Systems", Map.of("BusinessPartner", "1000781", "BusinessPartnerCategory", "2", "BusinessPartnerFullName", "Alpine Systems", "BusinessPartnerGrouping", "SUPL", "OrganizationBPName1", "Alpine Systems", "Country", "AT", "SearchTerm1", "ALPINE")),
        record("BUSINESS_PARTNERS", "1000910", "Greenfield GmbH", Map.of("BusinessPartner", "1000910", "BusinessPartnerCategory", "2", "BusinessPartnerFullName", "Greenfield GmbH", "BusinessPartnerGrouping", "SUPL", "OrganizationBPName1", "Greenfield GmbH", "Country", "DE", "SearchTerm1", "GREENFIELD"))
    );

    @Override public boolean supports(String mode) { return SapIntegrationConfig.DEMO.equals(mode); }
    @Override public SapIntegrationConfig.ConnectionTest test(SapIntegrationConfig.Connection connection) {
        return new SapIntegrationConfig.ConnectionTest(true, "Demo adapter is ready. No SAP system was contacted.", connection.mode(), Instant.now());
    }
    @Override public SapIntegrationConfig.BusinessPage list(SapIntegrationConfig.Connection connection, String type,
                                                              String search, String cursor, int limit) {
        validateType(type);
        List<SapIntegrationConfig.BusinessRecord> filtered = records.stream().filter(item -> item.type().equals(type))
                .filter(item -> search == null || search.isBlank() || (item.displayName() + " " + item.externalId() + " " + item.fields()).toLowerCase(Locale.ROOT).contains(search.toLowerCase(Locale.ROOT))).toList();
        int offset = 0;
        try { if (cursor != null && !cursor.isBlank()) offset = Math.clamp(Integer.parseInt(cursor), 0, filtered.size()); }
        catch (NumberFormatException error) { throw new IllegalArgumentException("The SAP page cursor is invalid."); }
        int end = Math.min(filtered.size(), offset + limit);
        return new SapIntegrationConfig.BusinessPage(filtered.subList(offset, end), end < filtered.size() ? Integer.toString(end) : null, filtered.size());
    }
    @Override public SapIntegrationConfig.BusinessRecord get(SapIntegrationConfig.Connection connection, String type, String externalId) {
        validateType(type);
        return records.stream().filter(item -> item.type().equals(type) && item.externalId().equals(externalId)).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("The SAP business record was not found."));
    }
    public static void validateType(String type) {
        if (!List.of("PURCHASE_ORDERS", "SUPPLIER_INVOICES", "BUSINESS_PARTNERS").contains(type)) throw new IllegalArgumentException("This SAP document type is not supported.");
    }
    private static SapIntegrationConfig.BusinessRecord record(String type, String id, String name, Map<String, Object> fields) {
        return new SapIntegrationConfig.BusinessRecord(type, id, name, "2026-12-01T00:00:00Z", fields, false, null, null);
    }
}
