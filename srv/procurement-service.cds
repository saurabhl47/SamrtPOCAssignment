using { smart.procurement as db } from '../db/schema';

service ProcurementService {
    entity Suppliers as projection on db.Suppliers;
    entity PurchaseOrders as projection on db.PurchaseOrders;
    entity PurchaseOrderItems as projection on db.PurchaseOrderItems;
}