package dev.cloudvault.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;

class DemoSapProviderTest {
    private final DemoSapProvider provider = new DemoSapProvider();
    private final SapIntegrationConfig.Connection connection = new SapIntegrationConfig.Connection(
            SapIntegrationConfig.DEMO, null, "NONE", new SapIntegrationConfig.Credentials("", "", "", "", "", ""));

    @Test
    void listsThreeClearlyTypedRecordKindsAndUsesStableCompositeInvoiceKeys() {
        assertEquals(3, provider.list(connection, "PURCHASE_ORDERS", null, null, 20).total());
        assertEquals(3, provider.list(connection, "SUPPLIER_INVOICES", null, null, 20).total());
        assertEquals(3, provider.list(connection, "BUSINESS_PARTNERS", null, null, 20).total());
        assertNotNull(provider.get(connection, "SUPPLIER_INVOICES", "5105600381|2026"));
    }

    @Test
    void filtersAndPaginatesWithoutRepeatingRecords() {
        var first = provider.list(connection, "PURCHASE_ORDERS", "Northwind", null, 1);
        assertEquals(1, first.items().size());
        assertEquals("4500008124", first.items().getFirst().externalId());
        assertEquals(1, first.total());

        var pageOne = provider.list(connection, "BUSINESS_PARTNERS", null, null, 2);
        var pageTwo = provider.list(connection, "BUSINESS_PARTNERS", null, pageOne.nextCursor(), 2);
        assertEquals(2, pageOne.items().size());
        assertEquals(1, pageTwo.items().size());
        assertNotNull(pageOne.nextCursor());
        assertEquals(null, pageTwo.nextCursor());
    }

    @Test
    void rejectsUnsupportedTypesAndMalformedCursors() {
        assertThrows(IllegalArgumentException.class, () -> provider.list(connection, "PAYMENTS", null, null, 20));
        assertThrows(IllegalArgumentException.class, () -> provider.list(connection, "PURCHASE_ORDERS", null, "next=https://evil", 20));
    }
}
