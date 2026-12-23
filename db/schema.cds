
namespace smart.procurement;

using { cuid, managed } from '@sap/cds/common';

entity Suppliers : cuid, managed {
    supplierCode : String(20);
    supplierName : String(100);
    email        : String(100);
    phone        : String(30);
    country      : String(50);

    purchaseOrders : Association to many PurchaseOrders
        on purchaseOrders.supplier = $self;
}

entity PurchaseOrders : cuid, managed {
    poNumber       : String(20) @mandatory;
    supplier       : Association to Suppliers;
    companyCode    : String(10);
    documentDate   : Date;
    deliveryDate   : Date;
    validityDate   : Date;
    currency       : String(3);
    totalAmount    : Decimal(15,2);
    status         : String(30);
    approvalStatus : String(30);
    items          : Composition of many PurchaseOrderItems
        on items.purchaseOrder = $self;
}

entity PurchaseOrderItems : cuid {
    purchaseOrder : Association to PurchaseOrders;
    itemNumber    : Integer;
    material      : String(40);
    description   : String(255);
    quantity      : Decimal(13,3);
    unit          : String(10);
    netPrice      : Decimal(15,2);
    currency      : String(3);
}
