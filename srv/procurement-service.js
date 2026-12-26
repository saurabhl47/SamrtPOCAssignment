/**
 * ProcurementService — CAP service handler
 *
 * Covers:
 *  1. CRUD on local entities (Suppliers, PurchaseOrders, PurchaseOrderItems)
 *  2. Read-only pass-through to S/4HANA OData V4
 *  3. syncFromS4    — pull PO headers + items from S/4HANA → upsert local
 *  4. approvePO     — approve a local PO
 *  5. rejectPO      — reject a local PO
 *  6. reviewPO      — mark a local PO under review
 *  7. getAIInsights — rule-based AI insight card (Joule stub)
 */

import cds from '@sap/cds';

const { uuid } = cds.utils;

// DB-namespace entities (actual SQLite/HANA tables)
const dbns = 'smart.procurement';

export default class ProcurementService extends cds.ApplicationService {

    async init() {

        this._s4 = null;

        // ── S/4 pass-through reads ────────────────────────────────────────────
        this.on('READ', 'S4PurchaseOrders',     req => this._s4Read(req));
        this.on('READ', 'S4PurchaseOrderItems', req => this._s4Read(req));

        // ── Validations ───────────────────────────────────────────────────────
        this.before(['CREATE', 'UPDATE'], 'PurchaseOrders',     this._validatePO.bind(this));
        this.before(['CREATE', 'UPDATE'], 'PurchaseOrderItems', this._validateItem.bind(this));

        // ── Actions ───────────────────────────────────────────────────────────
        this.on('syncFromS4',    this._syncFromS4.bind(this));
        this.on('approvePO',     this._approvePO.bind(this));
        this.on('rejectPO',      this._rejectPO.bind(this));
        this.on('reviewPO',      this._reviewPO.bind(this));
        this.on('getAIInsights', this._getAIInsights.bind(this));

        await super.init();
    }

    // ── Lazy S/4 service accessor ─────────────────────────────────────────────

    async _getS4() {
        if (!this._s4) this._s4 = await cds.connect.to('API_PURCHASE_ORDERS_2');
        return this._s4;
    }

    async _s4Read(req) {
        const s4 = await this._getS4();
        return s4.run(req.query);
    }

    // ── Validations ───────────────────────────────────────────────────────────

    _validatePO(req) {
        const { poNumber, currency, totalAmount } = req.data;
        if (!poNumber || !poNumber.trim())                    req.error(400, 'PO Number is mandatory.');
        if (currency && !/^[A-Z]{3}$/.test(currency))        req.error(400, 'Currency must be a 3-letter ISO code.');
        if (totalAmount !== undefined && totalAmount < 0)     req.error(400, 'Total amount cannot be negative.');
    }

    _validateItem(req) {
        const { quantity, netPrice } = req.data;
        if (quantity !== undefined && quantity <= 0)  req.error(400, 'Quantity must be greater than zero.');
        if (netPrice !== undefined && netPrice < 0)   req.error(400, 'Net price cannot be negative.');
    }

    // ── Helper: get db-level entities ─────────────────────────────────────────

    _dbEntities() {
        return cds.entities(dbns);
    }

    // ── approvePO ─────────────────────────────────────────────────────────────

    async _approvePO(req) {
        const { poID, comment } = req.data;
        const db = await cds.connect.to('db');
        const { PurchaseOrders } = this._dbEntities();

        const po = await db.run(SELECT.one.from(PurchaseOrders).where({ ID: poID }));
        if (!po) return req.error(404, `Purchase Order not found: ${poID}`);

        if (po.approvalStatus === 'Approved') {
            return { success: false, message: 'PO is already approved.', status: 'Approved' };
        }

        await db.run(
            UPDATE(PurchaseOrders)
                .set({ approvalStatus: 'Approved', status: 'Approved' })
                .where({ ID: poID })
        );

        return {
            success: true,
            message: `Purchase Order ${po.poNumber} approved successfully.${comment ? ' Comment: ' + comment : ''}`,
            status: 'Approved'
        };
    }

    // ── rejectPO ──────────────────────────────────────────────────────────────

    async _rejectPO(req) {
        const { poID, reason } = req.data;
        const db = await cds.connect.to('db');
        const { PurchaseOrders } = this._dbEntities();

        const po = await db.run(SELECT.one.from(PurchaseOrders).where({ ID: poID }));
        if (!po) return req.error(404, `Purchase Order not found: ${poID}`);

        await db.run(
            UPDATE(PurchaseOrders)
                .set({ approvalStatus: 'Rejected', status: 'Rejected' })
                .where({ ID: poID })
        );

        return {
            success: true,
            message: `Purchase Order ${po.poNumber} rejected.${reason ? ' Reason: ' + reason : ''}`,
            status: 'Rejected'
        };
    }

    // ── reviewPO ──────────────────────────────────────────────────────────────

    async _reviewPO(req) {
        const { poID, comment } = req.data;
        const db = await cds.connect.to('db');
        const { PurchaseOrders } = this._dbEntities();

        const po = await db.run(SELECT.one.from(PurchaseOrders).where({ ID: poID }));
        if (!po) return req.error(404, `Purchase Order not found: ${poID}`);

        await db.run(
            UPDATE(PurchaseOrders)
                .set({ approvalStatus: 'Under Review', status: 'In Review' })
                .where({ ID: poID })
        );

        return {
            success: true,
            message: `Purchase Order ${po.poNumber} marked for review.${comment ? ' Comment: ' + comment : ''}`,
            status: 'Under Review'
        };
    }

    // ── getAIInsights ─────────────────────────────────────────────────────────

    async _getAIInsights(req) {
        const { poID } = req.data;
        const db = await cds.connect.to('db');
        const { PurchaseOrders, PurchaseOrderItems } = this._dbEntities();

        const po = await db.run(SELECT.one.from(PurchaseOrders).where({ ID: poID }));
        if (!po) return req.error(404, `Purchase Order not found: ${poID}`);

        const items = await db.run(SELECT.from(PurchaseOrderItems).where({ purchaseOrder_ID: poID }));

        // Rule-based insight engine (replace with Joule / AI API call when available)
        let riskLevel       = 'Low';
        let recommendation  = 'Proceed with approval.';
        let suggestedAction = 'Approve';

        const today        = new Date();
        const delivery     = po.deliveryDate ? new Date(po.deliveryDate) : null;
        const daysToDeliv  = delivery ? Math.ceil((delivery - today) / 86400000) : null;

        if (po.totalAmount > 50000) {
            riskLevel = 'High';
            recommendation = 'Escalate to senior management for approval.';
            suggestedAction = 'Review';
        } else if (po.totalAmount > 20000) {
            riskLevel = 'Medium';
            recommendation = 'Verify supplier terms before approving.';
            suggestedAction = 'Review';
        }

        if (daysToDeliv !== null && daysToDeliv < 7) {
            riskLevel = riskLevel === 'Low' ? 'Medium' : 'High';
            recommendation = `Urgent: delivery in ${daysToDeliv} day(s). Expedite approval.`;
            suggestedAction = 'Approve';
        }

        if (po.approvalStatus === 'Rejected') {
            riskLevel = 'High';
            recommendation = 'PO has been rejected. Review rejection reason before resubmitting.';
            suggestedAction = 'Review';
        }

        const insights = [
            `PO ${po.poNumber} has ${items.length} line item(s).`,
            `Total value: ${po.currency} ${(po.totalAmount || 0).toLocaleString()}.`,
            daysToDeliv !== null
                ? `Delivery in ${daysToDeliv} day(s) (${po.deliveryDate}).`
                : 'No delivery date set.',
            `Current status: ${po.approvalStatus || 'Pending'}.`
        ].join(' ');

        return { riskLevel, recommendation, insights, suggestedAction };
    }

    // ── syncFromS4 ────────────────────────────────────────────────────────────

    async _syncFromS4(req) {
        const { companyCode, maxRecords = 100 } = req.data;
        const summary = { posSynced: 0, itemsSynced: 0, suppliersMapped: 0, errors: 0, message: '' };

        let s4;
        try {
            s4 = await this._getS4();
        } catch (err) {
            summary.errors  = 1;
            summary.message = `Cannot connect to S/4HANA: ${err.message}. Set APIKey in .cdsrc-private.json.`;
            return summary;
        }

        // Fetch PO headers
        const { PurchaseOrder: S4PO, PurchaseOrderItem: S4Item } = s4.entities;

        let poQuery = SELECT.from(S4PO)
            .columns('PurchaseOrder', 'CompanyCode', 'Supplier', 'PurchaseOrderDate',
                     'ValidityStartDate', 'ValidityEndDate', 'DocumentCurrency',
                     'PurchasingProcessingStatus', 'PurchaseOrderDeletionCode',
                     'ReleaseIsNotCompleted')
            .limit(maxRecords);

        if (companyCode) poQuery = poQuery.where({ CompanyCode: companyCode });

        let s4POs;
        try {
            s4POs = await s4.run(poQuery);
        } catch (err) {
            summary.errors  = 1;
            summary.message = `Failed to read from S/4HANA: ${err.message}`;
            return summary;
        }

        if (!s4POs?.length) {
            summary.message = 'No POs returned from S/4HANA for the given filters.';
            return summary;
        }

        // Fetch items
        const poNumbers = s4POs.map(p => p.PurchaseOrder);
        let s4Items = [];
        try {
            s4Items = await s4.run(
                SELECT.from(S4Item)
                    .columns('PurchaseOrder', 'PurchaseOrderItem', 'Material',
                             'PurchaseOrderItemText', 'OrderQuantity', 'PurchaseOrderQuantityUnit',
                             'NetPriceAmount', 'NetAmount', 'DocumentCurrency')
                    .where({ PurchaseOrder: { in: poNumbers } })
            );
        } catch (err) {
            req.warn(502, `Could not fetch PO items: ${err.message}`);
        }

        const db = await cds.connect.to('db');
        const { Suppliers, PurchaseOrders, PurchaseOrderItems } = this._dbEntities();

        // Resolve suppliers
        const supplierMap = {};
        const supplierCodes = [...new Set(s4POs.map(p => p.Supplier).filter(Boolean))];
        for (const code of supplierCodes) {
            const existing = await db.run(SELECT.one.from(Suppliers).where({ supplierCode: code }));
            if (existing) {
                supplierMap[code] = existing.ID;
            } else {
                const newID = uuid();
                await db.run(INSERT.into(Suppliers).entries({
                    ID: newID, supplierCode: code,
                    supplierName: `Supplier ${code}`, country: 'Unknown'
                }));
                supplierMap[code] = newID;
                summary.suppliersMapped++;
            }
        }

        // Build items map
        const itemsByPO = {};
        for (const item of s4Items) {
            if (!itemsByPO[item.PurchaseOrder]) itemsByPO[item.PurchaseOrder] = [];
            itemsByPO[item.PurchaseOrder].push(item);
        }

        // Upsert POs
        for (const s4po of s4POs) {
            try {
                const existing = await db.run(SELECT.one.from(PurchaseOrders).where({ poNumber: s4po.PurchaseOrder }));
                const poData = {
                    poNumber:       s4po.PurchaseOrder,
                    companyCode:    s4po.CompanyCode,
                    documentDate:   s4po.PurchaseOrderDate,
                    validityDate:   s4po.ValidityEndDate || s4po.ValidityStartDate,
                    currency:       s4po.DocumentCurrency,
                    status:         _mapPOStatus(s4po.PurchasingProcessingStatus, s4po.PurchaseOrderDeletionCode),
                    approvalStatus: _mapApprovalStatus(s4po.PurchasingProcessingStatus, s4po.ReleaseIsNotCompleted),
                    supplier_ID:    supplierMap[s4po.Supplier] || null
                };

                let poID;
                if (existing) {
                    poID = existing.ID;
                    await db.run(UPDATE(PurchaseOrders).set(poData).where({ ID: existing.ID }));
                } else {
                    poID = uuid();
                    await db.run(INSERT.into(PurchaseOrders).entries({ ID: poID, ...poData }));
                }
                summary.posSynced++;

                // Upsert items
                for (const item of (itemsByPO[s4po.PurchaseOrder] || [])) {
                    try {
                        const itemNum = parseInt(item.PurchaseOrderItem, 10);
                        const existingItem = await db.run(
                            SELECT.one.from(PurchaseOrderItems)
                                .where({ purchaseOrder_ID: poID, itemNumber: itemNum })
                        );
                        const itemData = {
                            purchaseOrder_ID: poID,
                            itemNumber:  itemNum,
                            material:    item.Material,
                            description: item.PurchaseOrderItemText,
                            quantity:    item.OrderQuantity,
                            unit:        item.PurchaseOrderQuantityUnit,
                            netPrice:    item.NetPriceAmount,
                            currency:    item.DocumentCurrency
                        };
                        if (existingItem) {
                            await db.run(UPDATE(PurchaseOrderItems).set(itemData).where({ ID: existingItem.ID }));
                        } else {
                            await db.run(INSERT.into(PurchaseOrderItems).entries({ ID: uuid(), ...itemData }));
                        }
                        summary.itemsSynced++;
                    } catch (err) {
                        summary.errors++;
                    }
                }
            } catch (err) {
                summary.errors++;
            }
        }

        summary.message = `Sync complete. POs: ${summary.posSynced}, Items: ${summary.itemsSynced}, New suppliers: ${summary.suppliersMapped}, Errors: ${summary.errors}.`;
        return summary;
    }
}

// ── Status mapping helpers ────────────────────────────────────────────────────

function _mapPOStatus(processingStatus, deletionCode) {
    if (deletionCode && deletionCode !== '') return 'Closed';
    // PurchasingProcessingStatus: '01'=Open, '02'=Released, '03'=Follow-on doc created, '04'=Closed
    return ({ '01': 'Open', '02': 'Open', '03': 'In Progress', '04': 'Closed' })[processingStatus] ?? 'Open';
}

function _mapApprovalStatus(processingStatus, releaseNotCompleted) {
    if (releaseNotCompleted === true) return 'Pending';
    return ({ '01': 'Pending', '02': 'Approved', '03': 'Approved', '04': 'Approved' })[processingStatus] ?? 'Pending';
}
