sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/m/MessageToast",
    "sap/m/MessageBox",
    "sap/m/VBox",
    "sap/m/HBox",
    "sap/m/Text",
    "sap/m/Label",
    "sap/m/Button",
    "sap/m/ObjectStatus",
    "sap/m/ObjectNumber",
    "sap/m/Title",
    "sap/m/Menu",
    "sap/m/MenuItem",
    "sap/m/MenuButton"
], function (Controller, Filter, FilterOperator, MessageToast, MessageBox,
             VBox, HBox, Text, Label, Button, ObjectStatus,
             ObjectNumber, Title, Menu, MenuItem, MenuButton) {
    "use strict";

    var sBase = "/procurement";

    return Controller.extend("smart.procurement.ui.controller.Overview", {

        onInit: function () {
            this._currentPoID = null;
            this._insightData = null;
            this._allAICards  = [];
            this._allPOs      = [];
            this._addAIMessage("ai", "👋 Hi! I'm your AI procurement assistant. Ask me about purchase orders, or use the quick prompts below.");
            this._loadPOCards();
        },

        // ── Fetch ──────────────────────────────────────────────────────────────

        _fetchPOs: function (sFilter) {
            var sUrl = sBase + "/PurchaseOrders?$expand=supplier&$top=100";
            if (sFilter) sUrl += "&$filter=" + encodeURIComponent(sFilter);
            return fetch(sUrl).then(function (r) { return r.json(); });
        },

        _loadPOCards: function (sODataFilter) {
            var that     = this;
            var oFlexBox = this.byId("poCardGrid");
            if (!oFlexBox) return;
            oFlexBox.removeAllItems();

            this._fetchPOs(sODataFilter).then(function (oData) {
                var aItems = (oData && oData.value) ? oData.value : [];
                that._allPOs = aItems;
                if (!aItems.length) {
                    oFlexBox.addItem(new Text({ text: "No Purchase Orders found." }).addStyleClass("sapUiMediumMargin"));
                    return;
                }
                aItems.forEach(function (o) { oFlexBox.addItem(that._createPOCard(o)); });
            }).catch(function (e) { MessageToast.show("Load error: " + e.message); });
        },

        // ── Card factory ──────────────────────────────────────────────────────

        _createPOCard: function (o) {
            var that      = this;
            var sSupplier = (o.supplier && o.supplier.supplierName) ? o.supplier.supplierName : "No Supplier";
            var sState    = o.approvalStatus === "Approved" ? "Success" : o.approvalStatus === "Rejected" ? "Error" : o.approvalStatus === "Under Review" ? "Warning" : "None";
            var sAmtState = (o.totalAmount > 50000) ? "Error" : (o.totalAmount > 20000) ? "Warning" : "Success";

            var oMenu = new Menu({ itemSelected: function (ev) {
                var sKey = ev.getParameter("item").data("action");
                that._currentPoID = o.ID;
                if      (sKey === "approve")  that._openApproveDialog();
                else if (sKey === "reject")   that._openRejectDialog();
                else if (sKey === "review")   that._doReview();
                else if (sKey === "detail")   that._navToDetail(o.ID);
                else if (sKey === "insights") that._loadInsights(o.ID);
            }});
            [
                { icon: "sap-icon://accept",      text: "Approve",         key: "approve"   },
                { icon: "sap-icon://decline",     text: "Reject",          key: "reject"    },
                { icon: "sap-icon://pending",     text: "Send for Review", key: "review"    },
                { icon: "sap-icon://detail-view", text: "View Details",    key: "detail"    },
                { icon: "sap-icon://lightbulb",   text: "AI Insights",     key: "insights"  }
            ].forEach(function (c) { var i = new MenuItem({ icon: c.icon, text: c.text }); i.data("action", c.key); oMenu.addItem(i); });

            return new VBox({ width: "21rem", items: [
                new HBox({ justifyContent: "SpaceBetween", alignItems: "Center", items: [
                    new VBox({ items: [
                        new Title({ text: o.poNumber || "—", level: "H5" }),
                        new Text({ text: sSupplier }).addStyleClass("sapUiTinyMarginTop")
                    ]}),
                    new HBox({ alignItems: "Center", items: [
                        new ObjectStatus({ text: o.approvalStatus || "Pending", state: sState }),
                        new MenuButton({ icon: "sap-icon://overflow", type: "Transparent", tooltip: "Actions", menu: oMenu })
                    ]})
                ]}).addStyleClass("sapUiSmallMarginBottom"),
                new HBox({ justifyContent: "SpaceBetween", items: [new Label({ text: "Company" }), new Text({ text: o.companyCode || "—" })] }).addStyleClass("sapUiTinyMarginBottom"),
                new HBox({ justifyContent: "SpaceBetween", items: [new Label({ text: "Amount"  }), new ObjectNumber({ number: o.totalAmount || 0, unit: o.currency || "USD", state: sAmtState })] }).addStyleClass("sapUiTinyMarginBottom"),
                new HBox({ justifyContent: "SpaceBetween", items: [new Label({ text: "Delivery"}), new Text({ text: o.deliveryDate || "—" })] }).addStyleClass("sapUiSmallMarginBottom"),
                new HBox({ justifyContent: "End", items: [
                    new Button({ text: "Approve", type: "Accept",  icon: "sap-icon://accept",      visible: o.approvalStatus !== "Approved", press: function () { that._currentPoID = o.ID; that._openApproveDialog(); } }).addStyleClass("sapUiTinyMarginEnd"),
                    new Button({ text: "Reject",  type: "Reject",  icon: "sap-icon://decline",     visible: o.approvalStatus !== "Rejected", press: function () { that._currentPoID = o.ID; that._openRejectDialog();  } }).addStyleClass("sapUiTinyMarginEnd"),
                    new Button({ icon: "sap-icon://detail-view",   tooltip: "Details",              press: function () { that._navToDetail(o.ID); } })
                ]})
            ]}).addStyleClass("sapUiSmallMargin poCard");
        },

        _createAICard: function (o) {
            var that      = this;
            var sSupplier = (o.supplier && o.supplier.supplierName) ? o.supplier.supplierName : "No Supplier";
            var ins       = this._quickInsight(o);

            return new VBox({ width: "21rem", items: [
                new HBox({ justifyContent: "SpaceBetween", alignItems: "Center", items: [
                    new VBox({ items: [ new Title({ text: o.poNumber || "—", level: "H5" }), new Text({ text: sSupplier }) ]}),
                    new ObjectStatus({ text: o.approvalStatus || "Pending", state: o.approvalStatus === "Approved" ? "Success" : o.approvalStatus === "Rejected" ? "Error" : "None" })
                ]}).addStyleClass("sapUiSmallMarginBottom"),
                new HBox({ justifyContent: "SpaceBetween", items: [new Label({ text: "Amount"  }), new ObjectNumber({ number: o.totalAmount || 0, unit: o.currency || "USD", state: ins.amountState })] }).addStyleClass("sapUiTinyMarginBottom"),
                new HBox({ justifyContent: "SpaceBetween", items: [new Label({ text: "Risk"    }), new ObjectStatus({ text: ins.riskLevel, state: ins.riskLevel === "High" ? "Error" : ins.riskLevel === "Medium" ? "Warning" : "Success" })] }).addStyleClass("sapUiTinyMarginBottom"),
                new Text({ text: "💡 " + ins.recommendation, wrapping: true }).addStyleClass("sapUiTinyMarginBottom"),
                new HBox({ justifyContent: "End", items: [
                    new Button({ text: "Approve", type: "Accept", icon: "sap-icon://accept", visible: o.approvalStatus !== "Approved", press: function () { that._currentPoID = o.ID; that._openApproveDialog(); } }).addStyleClass("sapUiTinyMarginEnd"),
                    new Button({ text: "Reject",  type: "Reject", icon: "sap-icon://decline", visible: o.approvalStatus !== "Rejected", press: function () { that._currentPoID = o.ID; that._openRejectDialog();  } }).addStyleClass("sapUiTinyMarginEnd"),
                    new Button({ icon: "sap-icon://detail-view",  tooltip: "Details", press: function () { that._navToDetail(o.ID); } })
                ]})
            ]}).addStyleClass("sapUiSmallMargin aiPoCard");
        },

        // ── Sync ──────────────────────────────────────────────────────────────

        onSyncFromS4: function () {
            var that = this;
            MessageBox.confirm("Sync Purchase Orders from S/4HANA?", { onClose: function (a) {
                if (a !== MessageBox.Action.OK) return;
                MessageToast.show("Syncing...");
                fetch(sBase + "/syncFromS4", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ companyCode: "1710", maxRecords: 100 }) })
                    .then(function (r) { return r.json(); })
                    .then(function (o) { MessageBox.success(o.message || "Sync complete."); that._loadPOCards(); })
                    .catch(function (e) { MessageBox.error("Sync failed: " + e.message); });
            }});
        },

        onCreatePO: function () { this.getOwnerComponent().getRouter().navTo("detail", { poID: "new" }); },

        // ── View toggle ───────────────────────────────────────────────────────

        onViewToggle: function (oEvent) {
            var sKey = oEvent.getParameter("item").getKey();
            this.byId("poCardGrid").setVisible(sKey === "card");
            this.byId("poTable").setVisible(sKey === "table");
        },

        // ── Filters ───────────────────────────────────────────────────────────

        onSearch: function ()       { this._applyFilters(); },
        onStatusFilter: function () { this._applyFilters(); },
        onClearFilters: function () { this.byId("searchField").setValue(""); this.byId("statusFilter").setSelectedKey(""); this._applyFilters(); },

        _applyFilters: function () {
            var sSearch   = (this.byId("searchField").getValue() || "").toLowerCase();
            var sStatus   = this.byId("statusFilter").getSelectedKey();
            var aFiltered = this._allPOs.filter(function (o) {
                var bS = !sSearch || (o.poNumber && o.poNumber.toLowerCase().includes(sSearch)) || (o.companyCode && o.companyCode.toLowerCase().includes(sSearch));
                var bT = !sStatus || o.approvalStatus === sStatus;
                return bS && bT;
            });
            var oFlex = this.byId("poCardGrid");
            oFlex.removeAllItems();
            if (!aFiltered.length) { oFlex.addItem(new Text({ text: "No matching POs." }).addStyleClass("sapUiMediumMargin")); return; }
            aFiltered.forEach(function (o) { oFlex.addItem(this._createPOCard(o)); }.bind(this));
        },

        // ── CTA buttons on table ──────────────────────────────────────────────

        onApproveDirect:  function (oE) { this._currentPoID = oE.getSource().data("poID"); this._openApproveDialog(); },
        onRejectDirect:   function (oE) { this._currentPoID = oE.getSource().data("poID"); this._openRejectDialog();  },
        onViewDetails:    function (oE) { this._navToDetail(oE.getSource().data("poID")); },
        onTableRowPress:  function (oE) { this._navToDetail(oE.getSource().getBindingContext().getProperty("ID")); },

        // ── Actions ───────────────────────────────────────────────────────────

        _openApproveDialog: function () { this.byId("approveComment").setValue(""); this.byId("approveDialog").open(); },
        onConfirmApprove:   function () { var c = this.byId("approveComment").getValue(); this.byId("approveDialog").close(); this._callAction("approvePO", { poID: this._currentPoID, comment: c }); },
        _openRejectDialog:  function () { this.byId("rejectReason").setValue(""); this.byId("rejectDialog").open(); },
        onConfirmReject:    function () {
            var r = this.byId("rejectReason").getValue();
            if (!r.trim()) { MessageToast.show("Please enter a reason."); return; }
            this.byId("rejectDialog").close();
            this._callAction("rejectPO", { poID: this._currentPoID, reason: r });
        },
        _doReview: function () { this._callAction("reviewPO", { poID: this._currentPoID, comment: "Sent for review" }); },
        onDialogClose: function (oE) { oE.getSource().getParent().close(); },

        _callAction: function (sAction, oParams) {
            var that = this;
            fetch(sBase + "/" + sAction, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(oParams) })
                .then(function (r) { return r.json(); })
                .then(function (o) {
                    if (o.success) { MessageToast.show(o.message); that._addAIMessage("ai", "✅ " + o.message); that._loadPOCards(); }
                    else MessageBox.warning(o.message || "Action could not be completed.");
                })
                .catch(function (e) { MessageBox.error("Action failed: " + e.message); });
        },

        // ── AI Insights ───────────────────────────────────────────────────────

        _loadInsights: function (sPoID) {
            var that = this;
            fetch(sBase + "/getAIInsights", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ poID: sPoID }) })
                .then(function (r) { return r.json(); })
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
                })
                .catch(function (e) { MessageBox.error("Could not load AI insights: " + e.message); });
        },

        onInsightAction: function () {
            this.byId("insightDialog").close();
            if (!this._insightData) return;
            this._currentPoID = this._insightData.poID;
            var a = this._insightData.suggestedAction;
            if (a === "Approve") this._openApproveDialog();
            else if (a === "Reject") this._openRejectDialog();
            else this._doReview();
        },

        // ── Navigation ────────────────────────────────────────────────────────

        _navToDetail: function (sID) { this.getOwnerComponent().getRouter().navTo("detail", { poID: sID }); },

        // ── AI Chat ───────────────────────────────────────────────────────────

        onAISubmit: function () {
            var oI = this.byId("aiInput"); var s = oI.getValue().trim();
            if (!s) return; oI.setValue("");
            this._addAIMessage("user", s); this._processAIQuery(s);
        },
        onQuickPrompt: function (oE) { var s = oE.getSource().data("prompt"); this._addAIMessage("user", s); this._processAIQuery(s); },
        onClearChat: function () {
            var oAI = this.getOwnerComponent().getModel("ai");
            oAI.setProperty("/messages", []); oAI.setProperty("/totalCards", 0); oAI.setProperty("/visibleCards", 0);
            this.byId("aiCardGrid").removeAllItems(); this._allAICards = [];
            this._addAIMessage("ai", "Chat cleared. How can I help?");
        },
        onViewMore: function () {
            var oAI = this.getOwnerComponent().getModel("ai");
            var iC  = oAI.getProperty("/visibleCards");
            var iN  = Math.min(iC + 3, this._allAICards.length);
            var oFB = this.byId("aiCardGrid");
            this._allAICards.slice(iC, iN).forEach(function (o) { oFB.addItem(this._createAICard(o)); }.bind(this));
            oAI.setProperty("/visibleCards", iN);
        },

        _processAIQuery: function (sQ) {
            var that = this; var oAI = this.getOwnerComponent().getModel("ai");
            this._addAIMessage("ai", "🔄 Analyzing your request...");
            var intent = this._parseIntent(sQ);
            var aF = this._allPOs.filter(function (o) {
                if (intent.pending  && !intent.approved && o.approvalStatus !== "Pending")     return false;
                if (intent.approved && !intent.pending  && o.approvalStatus !== "Approved")    return false;
                if (intent.rejected &&                     o.approvalStatus !== "Rejected")    return false;
                if (intent.review   &&                     o.approvalStatus !== "Under Review") return false;
                if (intent.highValue && (o.totalAmount || 0) <= 20000)                         return false;
                if (intent.urgent) { var d = that._daysTo(o.deliveryDate); if (d === null || d > 7) return false; }
                return true;
            });
            var aCards = aF.length ? aF : this._allPOs.slice(0, 10);
            this._allAICards = aCards;
            var iShow = Math.min(3, aCards.length);
            var oFB = this.byId("aiCardGrid"); oFB.removeAllItems();
            aCards.slice(0, iShow).forEach(function (o) { oFB.addItem(that._createAICard(o)); });
            oAI.setProperty("/totalCards", aCards.length); oAI.setProperty("/visibleCards", iShow);
            var high = aCards.filter(function (o) { return that._quickInsight(o).riskLevel === "High"; }).length;
            var msg  = (aF.length ? "Found " + aCards.length : "Showing " + aCards.length + " recent") + " purchase order(s).";
            if (high) msg += " ⚠️ " + high + " high-risk PO(s) need attention.";
            if (aCards.length > 3) msg += " Showing first 3 — click View More for the rest.";
            this._replaceLastAIMessage(msg);
        },

        _parseIntent: function (q) {
            return {
                urgent:    /urgent|expir|overdue|near|7 day/i.test(q),
                pending:   /pending|not.?approv|waiting/i.test(q),
                approved:  /approv/i.test(q) && !/not.?approv/i.test(q),
                rejected:  /reject/i.test(q),
                review:    /review/i.test(q),
                highValue: /high.?value|expensive|above|20000|50000/i.test(q)
            };
        },

        _quickInsight: function (o) {
            var d = this._daysTo(o.deliveryDate);
            var r = "Low"; var rec = "Proceed with approval."; var a = "Success";
            if ((o.totalAmount || 0) > 50000)      { r = "High";   rec = "Escalate for senior approval."; a = "Error"; }
            else if ((o.totalAmount || 0) > 20000) { r = "Medium"; rec = "Verify supplier terms."; a = "Warning"; }
            if (d !== null && d < 7)               { r = r === "Low" ? "Medium" : "High"; rec = "Urgent: delivery in " + d + " day(s)!"; }
            return { riskLevel: r, recommendation: rec, amountState: a };
        },

        _daysTo: function (s) { return s ? Math.ceil((new Date(s) - new Date()) / 86400000) : null; },

        _addAIMessage: function (role, text) {
            var oAI = this.getOwnerComponent().getModel("ai");
            var aM  = oAI.getProperty("/messages");
            aM.push({ role: role, text: text, time: this._now() });
            oAI.setProperty("/messages", aM.slice());
        },
        _replaceLastAIMessage: function (text) {
            var oAI = this.getOwnerComponent().getModel("ai");
            var aM  = oAI.getProperty("/messages");
            if (aM.length) { aM[aM.length - 1] = { role: "ai", text: text, time: this._now() }; oAI.setProperty("/messages", aM.slice()); }
        },
        _now: function () { return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); }
    });
});
