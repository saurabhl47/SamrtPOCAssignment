sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/m/MessageToast",
    "sap/m/MessageBox",
    "sap/m/VBox",
    "sap/m/HBox",
    "sap/m/FlexItem",
    "sap/m/Text",
    "sap/m/Label",
    "sap/m/Button",
    "sap/m/ObjectStatus",
    "sap/m/ObjectNumber",
    "sap/m/Title",
    "sap/m/Menu",
    "sap/m/MenuItem",
    "sap/m/MenuButton",
    "sap/m/Toolbar",
    "sap/m/ToolbarSpacer"
], function (Controller, Filter, FilterOperator, MessageToast, MessageBox,
             VBox, HBox, FlexItem, Text, Label, Button, ObjectStatus,
             ObjectNumber, Title, Menu, MenuItem, MenuButton, Toolbar, ToolbarSpacer) {
    "use strict";

    // Base URL of the CAP service — proxy forwards /procurement to port 4004
    var sServiceBase = "/procurement";

    return Controller.extend("smart.procurement.ui.controller.Overview", {

        onInit: function () {
            this._currentPoID = null;
            this._insightData = null;
            this._allAICards  = [];
            this._allPOs      = [];

            this._addAIMessage("ai", "👋 Hi! I'm your AI procurement assistant. Ask me about purchase orders, or use the quick prompts below.");
            this._loadPOCards();
        },

        // ── Fetch POs from CAP service directly ───────────────────────────────

        _fetchPOs: function (sFilter) {
            var sUrl = sServiceBase + "/PurchaseOrders?$expand=supplier&$top=100";
            if (sFilter) sUrl += "&$filter=" + encodeURIComponent(sFilter);
            return fetch(sUrl).then(function (r) { return r.json(); });
        },

        _loadPOCards: function (sFilter) {
            var that    = this;
            var oFlexBox = this.byId("poCardGrid");
            if (!oFlexBox) return;
            oFlexBox.removeAllItems();

            this._fetchPOs(sFilter).then(function (oData) {
                var aItems = (oData && oData.value) ? oData.value : [];
                that._allPOs = aItems;
                if (!aItems.length) {
                    oFlexBox.addItem(new FlexItem({
                        content: new Text({ text: "No Purchase Orders found. Click Sync to load from S/4HANA." })
                            .addStyleClass("sapUiMediumMargin")
                    }));
                    return;
                }
                aItems.forEach(function (o) {
                    oFlexBox.addItem(that._createPOCard(o));
                });
                // Also update table binding
                var oTable = that.byId("poTable");
                if (oTable && oTable.getBinding("items")) {
                    oTable.getBinding("items").refresh();
                }
            }).catch(function (err) {
                MessageToast.show("Could not load POs: " + err.message);
            });
        },

        // ── Build a PO card ───────────────────────────────────────────────────

        _createPOCard: function (o) {
            var that      = this;
            var sSupplier = (o.supplier && o.supplier.supplierName) ? o.supplier.supplierName : ("Supplier " + (o.supplier_ID || "").substring(0,8));
            var sState    = o.approvalStatus === "Approved" ? "Success" :
                            o.approvalStatus === "Rejected" ? "Error"   :
                            o.approvalStatus === "Under Review" ? "Warning" : "None";
            var sAmtState = (o.totalAmount > 50000) ? "Error" : (o.totalAmount > 20000) ? "Warning" : "Success";

            var oMenu = new Menu({
                itemSelected: function (oEvt) {
                    var sKey = oEvt.getParameter("item").data("action");
                    that._currentPoID = o.ID;
                    if      (sKey === "approve")  that._openApproveDialog();
                    else if (sKey === "reject")   that._openRejectDialog();
                    else if (sKey === "review")   that._doReview();
                    else if (sKey === "detail")   that._navToDetail(o.ID);
                    else if (sKey === "insights") that._loadInsights(o.ID);
                }
            });
            [
                { icon: "sap-icon://accept",      text: "Approve",         key: "approve"   },
                { icon: "sap-icon://decline",     text: "Reject",          key: "reject"    },
                { icon: "sap-icon://pending",     text: "Send for Review", key: "review"    },
                { icon: "sap-icon://detail-view", text: "View Details",    key: "detail"    },
                { icon: "sap-icon://lightbulb",   text: "AI Insights",     key: "insights"  }
            ].forEach(function (cfg) {
                var oItem = new MenuItem({ icon: cfg.icon, text: cfg.text });
                oItem.data("action", cfg.key);
                oMenu.addItem(oItem);
            });

            return new FlexItem({
                content: new VBox({
                    width: "21rem",
                    items: [
                        // Header
                        new HBox({ justifyContent: "SpaceBetween", alignItems: "Center",
                            items: [
                                new VBox({ items: [
                                    new Title({ text: o.poNumber || "—", level: "H5" }),
                                    new Text({ text: sSupplier }).addStyleClass("sapUiTinyMarginTop")
                                ]}),
                                new HBox({ alignItems: "Center", items: [
                                    new ObjectStatus({ text: o.approvalStatus || "Pending", state: sState }),
                                    new MenuButton({ icon: "sap-icon://overflow", type: "Transparent", tooltip: "Actions", menu: oMenu })
                                ]})
                            ]
                        }).addStyleClass("sapUiSmallMarginBottom"),

                        // Fields
                        new HBox({ justifyContent: "SpaceBetween",
                            items: [new Label({ text: "Company" }), new Text({ text: o.companyCode || "—" })]
                        }).addStyleClass("sapUiTinyMarginBottom"),
                        new HBox({ justifyContent: "SpaceBetween",
                            items: [new Label({ text: "Amount" }),
                                    new ObjectNumber({ number: o.totalAmount || 0, unit: o.currency || "USD", state: sAmtState })]
                        }).addStyleClass("sapUiTinyMarginBottom"),
                        new HBox({ justifyContent: "SpaceBetween",
                            items: [new Label({ text: "Delivery" }), new Text({ text: o.deliveryDate || "—" })]
                        }).addStyleClass("sapUiSmallMarginBottom"),

                        // CTA Buttons
                        new HBox({ justifyContent: "End", items: [
                            new Button({ text: "Approve", type: "Accept", icon: "sap-icon://accept",
                                visible: o.approvalStatus !== "Approved",
                                press: function () { that._currentPoID = o.ID; that._openApproveDialog(); }
                            }).addStyleClass("sapUiTinyMarginEnd"),
                            new Button({ text: "Reject", type: "Reject", icon: "sap-icon://decline",
                                visible: o.approvalStatus !== "Rejected",
                                press: function () { that._currentPoID = o.ID; that._openRejectDialog(); }
                            }).addStyleClass("sapUiTinyMarginEnd"),
                            new Button({ icon: "sap-icon://detail-view", tooltip: "Details",
                                press: function () { that._navToDetail(o.ID); }
                            })
                        ]})
                    ]
                }).addStyleClass("sapUiSmallMargin poCard")
            });
        },

        // ── Sync ──────────────────────────────────────────────────────────────

        onSyncFromS4: function () {
            var that = this;
            MessageBox.confirm("Sync Purchase Orders from S/4HANA?", {
                onClose: function (sAction) {
                    if (sAction !== MessageBox.Action.OK) return;
                    MessageToast.show("Syncing...");
                    fetch(sServiceBase + "/syncFromS4", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ companyCode: "1710", maxRecords: 100 })
                    }).then(function (r) { return r.json(); })
                    .then(function (o) {
                        MessageBox.success(o.message || "Sync complete.");
                        that._loadPOCards();
                    }).catch(function (e) {
                        MessageBox.error("Sync failed: " + e.message);
                    });
                }
            });
        },

        onCreatePO: function () {
            this.getOwnerComponent().getRouter().navTo("detail", { poID: "new" });
        },

        // ── View toggle ───────────────────────────────────────────────────────

        onViewToggle: function (oEvent) {
            var sKey = oEvent.getParameter("item").getKey();
            this.byId("poCardGrid").setVisible(sKey === "card");
            this.byId("poTable").setVisible(sKey === "table");
        },

        // ── Filters ───────────────────────────────────────────────────────────

        onSearch: function ()      { this._applyFilters(); },
        onStatusFilter: function () { this._applyFilters(); },
        onClearFilters: function () {
            this.byId("searchField").setValue("");
            this.byId("statusFilter").setSelectedKey("");
            this._applyFilters();
        },

        _applyFilters: function () {
            var sSearch = this.byId("searchField").getValue().toLowerCase();
            var sStatus = this.byId("statusFilter").getSelectedKey();
            var aPOs    = this._allPOs;

            var aFiltered = aPOs.filter(function (o) {
                var bSearch = !sSearch ||
                    (o.poNumber && o.poNumber.toLowerCase().includes(sSearch)) ||
                    (o.supplier && o.supplier.supplierName && o.supplier.supplierName.toLowerCase().includes(sSearch)) ||
                    (o.companyCode && o.companyCode.toLowerCase().includes(sSearch));
                var bStatus = !sStatus || o.approvalStatus === sStatus;
                return bSearch && bStatus;
            });

            var oFlexBox = this.byId("poCardGrid");
            oFlexBox.removeAllItems();
            aFiltered.forEach(function (o) { oFlexBox.addItem(this._createPOCard(o)); }.bind(this));
        },

        // ── Approve / Reject / Review ─────────────────────────────────────────

        onApproveDirect: function (oEvent) {
            this._currentPoID = oEvent.getSource().data("poID");
            this._openApproveDialog();
        },
        onRejectDirect: function (oEvent) {
            this._currentPoID = oEvent.getSource().data("poID");
            this._openRejectDialog();
        },
        onViewDetails: function (oEvent) {
            this._navToDetail(oEvent.getSource().data("poID"));
        },
        onTableRowPress: function (oEvent) {
            this._navToDetail(oEvent.getSource().getBindingContext().getProperty("ID"));
        },

        _openApproveDialog: function () {
            this.byId("approveComment").setValue("");
            this.byId("approveDialog").open();
        },
        onConfirmApprove: function () {
            var sComment = this.byId("approveComment").getValue();
            this.byId("approveDialog").close();
            this._callAction("approvePO", { poID: this._currentPoID, comment: sComment });
        },
        _openRejectDialog: function () {
            this.byId("rejectReason").setValue("");
            this.byId("rejectDialog").open();
        },
        onConfirmReject: function () {
            var sReason = this.byId("rejectReason").getValue();
            if (!sReason.trim()) { MessageToast.show("Please enter a reason."); return; }
            this.byId("rejectDialog").close();
            this._callAction("rejectPO", { poID: this._currentPoID, reason: sReason });
        },
        _doReview: function () {
            this._callAction("reviewPO", { poID: this._currentPoID, comment: "Sent for review" });
        },
        onDialogClose: function (oEvent) { oEvent.getSource().getParent().close(); },

        _callAction: function (sAction, oParams) {
            var that = this;
            fetch(sServiceBase + "/" + sAction, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(oParams)
            }).then(function (r) { return r.json(); })
            .then(function (o) {
                if (o.success) {
                    MessageToast.show(o.message);
                    that._addAIMessage("ai", "✅ " + o.message);
                    that._loadPOCards();
                } else {
                    MessageBox.warning(o.message || "Action could not be completed.");
                }
            }).catch(function (e) {
                MessageBox.error("Action failed: " + e.message);
            });
        },

        // ── AI Insights ───────────────────────────────────────────────────────

        _loadInsights: function (sPoID) {
            var that = this;
            fetch(sServiceBase + "/getAIInsights", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ poID: sPoID })
            }).then(function (r) { return r.json(); })
            .then(function (o) {
                that._insightData = { poID: sPoID, suggestedAction: o.suggestedAction };
                that.byId("insightRiskStatus").setText(o.riskLevel);
                that.byId("insightRiskStatus").setState(o.riskLevel === "High" ? "Error" : o.riskLevel === "Medium" ? "Warning" : "Success");
                that.byId("insightText").setText(o.insights);
                that.byId("insightRecommendation").setText(o.recommendation);
                that.byId("insightSuggestedAction").setText(o.suggestedAction);
                that.byId("insightActionBtn").setText(o.suggestedAction);
                that.byId("insightDialog").open();
                that._addAIMessage("ai", "🔍 " + o.insights + " Risk: " + o.riskLevel + ". " + o.recommendation);
            }).catch(function (e) {
                MessageBox.error("Could not load AI insights: " + e.message);
            });
        },

        onInsightAction: function () {
            this.byId("insightDialog").close();
            if (!this._insightData) return;
            this._currentPoID = this._insightData.poID;
            var sAct = this._insightData.suggestedAction;
            if      (sAct === "Approve") this._openApproveDialog();
            else if (sAct === "Reject")  this._openRejectDialog();
            else                         this._doReview();
        },

        // ── Navigation ────────────────────────────────────────────────────────

        _navToDetail: function (sPoID) {
            this.getOwnerComponent().getRouter().navTo("detail", { poID: sPoID });
        },

        // ── AI Chat ───────────────────────────────────────────────────────────

        onAISubmit: function () {
            var oInput = this.byId("aiInput");
            var sText  = oInput.getValue().trim();
            if (!sText) return;
            oInput.setValue("");
            this._addAIMessage("user", sText);
            this._processAIQuery(sText);
        },

        onQuickPrompt: function (oEvent) {
            var sPrompt = oEvent.getSource().data("prompt");
            this._addAIMessage("user", sPrompt);
            this._processAIQuery(sPrompt);
        },

        onClearChat: function () {
            var oAI = this.getOwnerComponent().getModel("ai");
            oAI.setProperty("/messages", []);
            this.byId("aiCardGrid").removeAllItems();
            oAI.setProperty("/totalCards", 0);
            oAI.setProperty("/visibleCards", 0);
            this._allAICards = [];
            this._addAIMessage("ai", "Chat cleared. How can I help you with purchase orders?");
        },

        onViewMore: function () {
            var oAI      = this.getOwnerComponent().getModel("ai");
            var iCurrent = oAI.getProperty("/visibleCards");
            var iNext    = Math.min(iCurrent + 3, this._allAICards.length);
            var oFlexBox = this.byId("aiCardGrid");
            this._allAICards.slice(iCurrent, iNext).forEach(function (o) {
                oFlexBox.addItem(this._createAICard(o));
            }.bind(this));
            oAI.setProperty("/visibleCards", iNext);
        },

        _processAIQuery: function (sQuery) {
            var that = this;
            var oAI  = this.getOwnerComponent().getModel("ai");
            this._addAIMessage("ai", "🔄 Analyzing your request...");

            // Filter locally from already-loaded POs
            var intent   = this._parseIntent(sQuery);
            var aFiltered = this._allPOs.filter(function (o) {
                if (intent.pending  && !intent.approved && o.approvalStatus !== "Pending")     return false;
                if (intent.approved && !intent.pending  && o.approvalStatus !== "Approved")    return false;
                if (intent.rejected &&                     o.approvalStatus !== "Rejected")    return false;
                if (intent.review   &&                     o.approvalStatus !== "Under Review") return false;
                if (intent.highValue && (o.totalAmount || 0) <= 20000)                         return false;
                if (intent.urgent) {
                    var days = that._daysToDelivery(o.deliveryDate);
                    if (days === null || days > 7) return false;
                }
                return true;
            });

            // If no intent filters matched, show all POs
            var aCards = aFiltered.length ? aFiltered : this._allPOs.slice(0, 10);

            this._allAICards = aCards;
            var iShow = Math.min(3, aCards.length);
            var oFlexBox = this.byId("aiCardGrid");
            oFlexBox.removeAllItems();
            aCards.slice(0, iShow).forEach(function (o) {
                oFlexBox.addItem(that._createAICard(o));
            });
            oAI.setProperty("/totalCards", aCards.length);
            oAI.setProperty("/visibleCards", iShow);

            var sReply = this._buildAIReply(intent, aCards, aFiltered.length === 0);
            this._replaceLastAIMessage(sReply);
        },

        _createAICard: function (o) {
            var that      = this;
            var sSupplier = (o.supplier && o.supplier.supplierName) ? o.supplier.supplierName : "No Supplier";
            var insight   = this._quickInsight(o);

            return new FlexItem({
                content: new VBox({
                    width: "21rem",
                    items: [
                        new HBox({ justifyContent: "SpaceBetween", alignItems: "Center",
                            items: [
                                new VBox({ items: [
                                    new Title({ text: o.poNumber || "—", level: "H5" }),
                                    new Text({ text: sSupplier })
                                ]}),
                                new ObjectStatus({ text: o.approvalStatus || "Pending",
                                    state: o.approvalStatus === "Approved" ? "Success" : o.approvalStatus === "Rejected" ? "Error" : "None"
                                })
                            ]
                        }).addStyleClass("sapUiSmallMarginBottom"),

                        new HBox({ justifyContent: "SpaceBetween",
                            items: [new Label({ text: "Amount" }),
                                    new ObjectNumber({ number: o.totalAmount || 0, unit: o.currency || "USD", state: insight.amountState })]
                        }).addStyleClass("sapUiTinyMarginBottom"),
                        new HBox({ justifyContent: "SpaceBetween",
                            items: [new Label({ text: "Risk" }),
                                    new ObjectStatus({ text: insight.riskLevel,
                                        state: insight.riskLevel === "High" ? "Error" : insight.riskLevel === "Medium" ? "Warning" : "Success"
                                    })]
                        }).addStyleClass("sapUiTinyMarginBottom"),
                        new Text({ text: "💡 " + insight.recommendation, wrapping: true }).addStyleClass("sapUiTinyMarginBottom"),

                        new HBox({ justifyContent: "End", items: [
                            new Button({ text: "Approve", type: "Accept", icon: "sap-icon://accept",
                                visible: o.approvalStatus !== "Approved",
                                press: function () { that._currentPoID = o.ID; that._openApproveDialog(); }
                            }).addStyleClass("sapUiTinyMarginEnd"),
                            new Button({ text: "Reject", type: "Reject", icon: "sap-icon://decline",
                                visible: o.approvalStatus !== "Rejected",
                                press: function () { that._currentPoID = o.ID; that._openRejectDialog(); }
                            }).addStyleClass("sapUiTinyMarginEnd"),
                            new Button({ icon: "sap-icon://detail-view", tooltip: "Details",
                                press: function () { that._navToDetail(o.ID); }
                            })
                        ]})
                    ]
                }).addStyleClass("sapUiSmallMargin aiPoCard")
            });
        },

        _parseIntent: function (q) {
            return {
                urgent:    /urgent|expir|overdue|near|7 day|week/i.test(q),
                pending:   /pending|not.?approv|waiting/i.test(q),
                approved:  /approv/i.test(q) && !/not.?approv/i.test(q),
                rejected:  /reject/i.test(q),
                review:    /review/i.test(q),
                highValue: /high.?value|expensive|above|20000|50000/i.test(q)
            };
        },

        _quickInsight: function (o) {
            var days  = this._daysToDelivery(o.deliveryDate);
            var risk  = "Low"; var rec = "Proceed with approval."; var amt = "Success";
            if ((o.totalAmount || 0) > 50000)      { risk = "High";   rec = "Escalate for senior approval."; amt = "Error"; }
            else if ((o.totalAmount || 0) > 20000) { risk = "Medium"; rec = "Verify supplier terms."; amt = "Warning"; }
            if (days !== null && days < 7)          { risk = risk === "Low" ? "Medium" : "High"; rec = "Urgent: delivery in " + days + " day(s)!"; }
            return { riskLevel: risk, recommendation: rec, amountState: amt };
        },

        _daysToDelivery: function (sDate) {
            if (!sDate) return null;
            return Math.ceil((new Date(sDate) - new Date()) / 86400000);
        },

        _buildAIReply: function (intent, aCards, bFallback) {
            var high = aCards.filter(function (o) { return this._quickInsight(o).riskLevel === "High"; }.bind(this)).length;
            var msg  = bFallback
                ? "No exact matches found — showing " + aCards.length + " recent PO(s) instead."
                : "Found " + aCards.length + " purchase order(s) matching your query.";
            if (high) msg += " ⚠️ " + high + " high-risk PO(s) need attention.";
            if (aCards.length > 3) msg += " Showing first 3 — click View More for the rest.";
            return msg;
        },

        _addAIMessage: function (sRole, sText) {
            var oAI = this.getOwnerComponent().getModel("ai");
            var aM  = oAI.getProperty("/messages");
            aM.push({ role: sRole, text: sText, time: this._now() });
            oAI.setProperty("/messages", aM.slice());
        },

        _replaceLastAIMessage: function (sText) {
            var oAI = this.getOwnerComponent().getModel("ai");
            var aM  = oAI.getProperty("/messages");
            if (aM.length) { aM[aM.length - 1] = { role: "ai", text: sText, time: this._now() }; oAI.setProperty("/messages", aM.slice()); }
        },

        _now: function () {
            return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        }
    });
});
