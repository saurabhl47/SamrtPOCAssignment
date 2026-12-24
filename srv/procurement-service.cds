using { smart.procurement as db } from '../db/schema';
using { API_PURCHASE_ORDERS_2 as S4 } from './external/API_PURCHASE_ORDERS_2';

service ProcurementService @(path: '/procurement') {

    // ── Local HANA entities — full CRUD ──────────────────────────────────────

    entity Suppliers        as projection on db.Suppliers;

    entity PurchaseOrders   as projection on db.PurchaseOrders;

    entity PurchaseOrderItems as projection on db.PurchaseOrderItems;


    // ── Remote S/4HANA pass-through (read-only) ───────────────────────────────

    @readonly
    entity S4PurchaseOrders as projection on S4.PurchaseOrder {
        PurchaseOrder,
        CompanyCode,
        PurchaseOrderType,
        Supplier,
        PurchaseOrderDate,
        ValidityStartDate,
        ValidityEndDate,
        DocumentCurrency,
        PurchaseOrderStatus,
        OverallSDProcessStatus
    };

    @readonly
    entity S4PurchaseOrderItems as projection on S4.PurchaseOrderItem {
        PurchaseOrder,
        PurchaseOrderItem,
        Material,
        PurchaseOrderItemText,
        OrderQuantity,
        OrderQuantityUnit,
        NetPriceAmount,
        NetPriceCurrency
    };


    // ── Sync action ───────────────────────────────────────────────────────────

    action syncFromS4(
        companyCode : String(4),
        maxRecords  : Integer default 100
    ) returns {
        posSynced       : Integer;
        itemsSynced     : Integer;
        suppliersMapped : Integer;
        errors          : Integer;
        message         : String;
    };


    // ── Approval / Rejection actions ─────────────────────────────────────────

    action approvePO(
        poID    : UUID,
        comment : String(500)
    ) returns {
        success : Boolean;
        message : String;
        status  : String;
    };

    action rejectPO(
        poID    : UUID,
        reason  : String(500)
    ) returns {
        success : Boolean;
        message : String;
        status  : String;
    };

    action reviewPO(
        poID    : UUID,
        comment : String(500)
    ) returns {
        success : Boolean;
        message : String;
        status  : String;
    };


    // ── AI insight action ─────────────────────────────────────────────────────

    action getAIInsights(
        poID : UUID
    ) returns {
        riskLevel       : String;
        recommendation  : String;
        insights        : String;
        suggestedAction : String;
    };
}
