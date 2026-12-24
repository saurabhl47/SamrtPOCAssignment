/**
 * External OData V4 service definition for SAP S/4HANA
 * API_PURCHASE_ORDERS_2 (Purchase Orders API - SRVD_A2X)
 *
 * Source: SAP API Business Hub
 * URL   : /sap/opu/odata4/sap/api_purchase_orders_2/srvd_a2x/sap/api_purchase_orders_2/0001
 *
 * Only the entity sets and properties consumed by this application are
 * modelled here.  Unmapped S/4 properties are intentionally omitted.
 */

@cds.external: true
@m.IsDefaultEntityContainer: true
service API_PURCHASE_ORDERS_2 {

    // ── PO Header ────────────────────────────────────────────────────────────
    @cds.persistence.skip
    entity PurchaseOrder {
        key PurchaseOrder           : String(10);           // e.g. "4500000001"
            CompanyCode             : String(4);
            PurchaseOrderType       : String(4);            // NB, ZNB …
            Supplier                : String(10);           // Vendor account
            CreationDate            : Date;
            PurchaseOrderDate       : Date;
            ValidityStartDate       : Date;
            ValidityEndDate         : Date;
            DocumentCurrency        : String(5);            // ISO currency
            NetPaymentDays          : Integer;
            PurchasingOrganization  : String(4);
            PurchasingGroup         : String(3);
            Language                : String(2);
            PurchaseOrderStatus     : String(1);            // Active = 'A'
            OverallSDProcessStatus  : String(1);
            GoodsReceiptStatus      : String(1);
            InvoiceStatus           : String(1);
            IsEndOfPurposeBlocked   : String(1);
            // Navigation property to items
            to_PurchaseOrderItem    : Composition of many PurchaseOrderItem
                                        on to_PurchaseOrderItem.PurchaseOrder = PurchaseOrder;
    }

    // ── PO Item ───────────────────────────────────────────────────────────────
    @cds.persistence.skip
    entity PurchaseOrderItem {
        key PurchaseOrder           : String(10);
        key PurchaseOrderItem       : String(5);            // e.g. "00010"
            Plant                   : String(4);
            StorageLocation         : String(4);
            Material                : String(40);
            PurchaseOrderItemText   : String(40);
            OrderQuantity           : Decimal(13,3);
            OrderQuantityUnit       : String(3);
            NetPriceAmount          : Decimal(16,3);
            NetPriceCurrency        : String(5);
            GrossAmount             : Decimal(16,2);
            NetAmount               : Decimal(16,2);
            TaxCode                 : String(2);
            ScheduleLine            : String(4);
            DeliveryAddressName     : String(40);
            AccountAssignmentCategory: String(1);
    }

}
