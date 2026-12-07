package dev.cloudvault.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.util.Map;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

class ODataSapProviderTest {
    private final JsonMapper mapper = JsonMapper.builder().build();

    @Test
    void onlyWhitelistedBusinessPartnerMetadataIsExposed() throws Exception {
        var fields = ODataSapProvider.allowlistedFields("BUSINESS_PARTNERS", mapper.readTree("""
                {"BusinessPartner":"1000456","BusinessPartnerFullName":"Northwind Supplies","Country":"DE","TaxNumber":"sensitive"}
                """));

        assertEquals(Map.of("BusinessPartner", "1000456", "BusinessPartnerFullName", "Northwind Supplies", "Country", "DE"), fields);
        assertFalse(fields.containsKey("TaxNumber"));
    }

    @Test
    void supplierInvoiceIdentifierIncludesFiscalYear() throws Exception {
        ODataSapProvider provider = new ODataSapProvider();
        provider.mapper = mapper;
        var page = provider.parseRecords(mapper.readTree("""
                {"d":{"results":[{"SupplierInvoice":"5105600381","FiscalYear":"2026","InvoiceGrossAmount":"4820.00","CompanyCode":"1010","TaxNumber":"sensitive"}]}}
                """), "SUPPLIER_INVOICES");

        assertEquals("5105600381|2026", page.getFirst().externalId());
        assertEquals("4820.00", page.getFirst().fields().get("InvoiceGrossAmount"));
        assertFalse(page.getFirst().fields().containsKey("TaxNumber"));
    }
}
