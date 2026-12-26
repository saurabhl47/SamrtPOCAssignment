/**
 * External OData V4 service definition for SAP S/4HANA
 * API_PURCHASEORDER_2 (Purchase Orders A2X)
 *
 * Field names verified against live sandbox response on 2026-12-26.
 * Sandbox URL: /sap/opu/odata4/sap/api_purchaseorder_2/srvd_a2x/sap/purchaseorder/0001
 */

@cds.external: true
service API_PURCHASE_ORDERS_2 {

    @cds.persistence.skip
    entity PurchaseOrder {
        key PurchaseOrder                 : String(10);
            PurchaseOrderType             : String(4);
            CompanyCode                   : String(4);
            PurchasingOrganization        : String(4);
            PurchasingGroup               : String(3);
            Supplier                      : String(10);
            CreationDate                  : Date;
            PurchaseOrderDate             : Date;
            ValidityStartDate             : Date;
            ValidityEndDate               : Date;
            DocumentCurrency              : String(5);
            PaymentTerms                  : String(4);
            PurchasingProcessingStatus    : String(2);  // '01'=Open,'02'=Released
            PurchaseOrderDeletionCode     : String(1);
            ReleaseIsNotCompleted         : Boolean;
            Language                      : String(2);
            ExchangeRate                  : Decimal(9,5);
    }

    @cds.persistence.skip
    entity PurchaseOrderItem {
        key PurchaseOrder                 : String(10);
        key PurchaseOrderItem             : String(5);
            Material                      : String(40);
            PurchaseOrderItemText         : String(40);
            CompanyCode                   : String(4);
            Plant                         : String(4);
            StorageLocation               : String(4);
            PurchaseOrderQuantityUnit     : String(3);
            OrderQuantity                 : Decimal(13,3);
            NetPriceAmount                : Decimal(16,3);
            NetPriceQuantity              : Decimal(13,3);
            NetAmount                     : Decimal(16,2);
            GrossAmount                   : Decimal(16,2);
            DocumentCurrency              : String(5);
            MaterialGroup                 : String(9);
            PurchaseOrderItemCategory     : String(1);
            AccountAssignmentCategory     : String(1);
            IsCompletelyDelivered         : Boolean;
            IsFinallyInvoiced             : Boolean;
            TaxCode                       : String(2);
            PlannedDeliveryDurationInDays : Integer;
    }

}
