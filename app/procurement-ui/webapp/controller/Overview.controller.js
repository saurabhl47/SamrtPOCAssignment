sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/m/MessageToast",
    "sap/m/MessageBox"
], function (Controller, Filter, FilterOperator, MessageToast, MessageBox) {
    "use strict";

    return Controller.extend("smart.procurement.ui.controller.Overview", {

        // ── Lifecycle ─────────────────────────────────────────────────────────

        onInit: function () {
            this._currentPoID = null;
            this._insightData = null;
            this._aiVisibleCount = 3;

            // Greet the user
            var oAI = this.getOwnerComponent().getModel("ai");
            this._addAIMessage("ai", "👋 Hi! I'm your AI procurement assistant. Ask me about purchase orders, or use the quick prompts below.");
        },

        // ── Sync from S/4HANA ─────────────────────────────────────────────────

        onSyncFromS4: function () {
            var oModel = this.getView().getModel();
            MessageBox.confirm("Sync Purchase Orders from S/4HANA?", {
                onClose: function (sAction) {
                    if (sAction !== MessageBox.Action.OK) return;

                    MessageToast.show("Syncing from S/4HANA...");
                    oModel.bindContext("/syncFromS4(...)").invoke()
                        .then(function (oCtx) {
                            var oResult = oCtx.getBoundContext().getObject();
                            MessageBox.success(oResult.message || "Sync complete.");
                            oModel.refresh();
                        })
                        .catch(function (oErr) {
                            MessageBox.error("Sync failed: " + (oErr.message || "Unknown error.") +
                                "\n\nMake sure your S/4HANA credentials are configured in .env or package.json.");
                        });
                }
            });
        },

        // ── Create PO ─────────────────────────────────────────────────────────

        onCreatePO: function () {
            this.getOwnerComponent().getRouter().navTo("detail", { poID: "new" });
        },

        // ── View toggle (cards / table) ───────────────────────────────────────

        onViewToggle: function (oEvent) {
            var sKey = oEvent.getParameter("item").getKey();
            this.byId("poCardGrid").setVisible(sKey === "card");
            this.byId("poTable").setVisible(sKey === "table");
        },

        // ── Search & Filter ───────────────────────────────────────────────────

        onSearch: function (oEvent) {
            this._applyFilters();
        },

        onStatusFilter: function () {
            this._applyFilters();
        },

        onClearFilters: function () {
            this.byId("searchField").setValue("");
            this.byId("statusFilter").setSelectedKey("");
            this._applyFilters();
        },

        _applyFilters: function () {
            var sSearch = this.byId("searchField").getValue();
            var sStatus = this.byId("statusFilter").getSelectedKey();
            var aFilters = [];

            if (sSearch) {
                aFilters.push(new Filter({
                    filters: [
                        new Filter("poNumber", FilterOperator.Contains, sSearch),
                        new Filter("supplier/supplierName", FilterOperator.Contains, sSearch),
                        new Filter("companyCode", FilterOperator.Contains, sSearch)
                    ],
                    and: false
                }));
            }

            if (sStatus) {
                aFilters.push(new Filter("approvalStatus", FilterOperator.EQ, sStatus));
            }

            var oFinalFilter = aFilters.length ? new Filter({ filters: aFilters, and: true }) : null;

            var oGrid = this.byId("poCardGrid");
            var oTable = this.byId("poTable");
            if (oGrid.getBinding("items")) oGrid.getBinding("items").filter(oFinalFilter ? [oFinalFilter] : []);
            if (oTable.getBinding("items")) oTable.getBinding("items").filter(oFinalFilter ? [oFinalFilter] : []);
        },

        // ── 3-dot menu ────────────────────────────────────────────────────────

        onMenuAction: function (oEvent) {
            var oItem = oEvent.getParameter("item");
            var sKey = oItem.getKey();
            var sPoID = oItem.data("key");

            if (!sPoID) {
                // Try from the item's parent binding context
                var oCtx = oEvent.getSource().getBindingContext();
                sPoID = oCtx ? oCtx.getProperty("ID") : null;
            }

            this._currentPoID = sPoID;

            switch (sKey) {
                case "approve":  this._openApproveDialog(); break;
                case "reject":   this._openRejectDialog();  break;
                case "review":   this._doReview();          break;
                case "detail":   this._navToDetail(sPoID);  break;
                case "insights": this._loadInsights(sPoID); break;
            }
        },

        // ── Direct CTA buttons ────────────────────────────────────────────────

        onApproveDirect: function (oEvent) {
            this._currentPoID = oEvent.getSource().data("poID");
            this._openApproveDialog();
        },

        onRejectDirect: function (oEvent) {
            this._currentPoID = oEvent.getSource().data("poID");
            this._openRejectDialog();
        },

        onViewDetails: function (oEvent) {
            var sPoID = oEvent.getSource().data("poID");
            this._navToDetail(sPoID);
        },

        onTableRowPress: function (oEvent) {
            var oCtx = oEvent.getSource().getBindingContext();
            this._navToDetail(oCtx.getProperty("ID"));
        },

        // ── Approve flow ──────────────────────────────────────────────────────

        _openApproveDialog: function () {
            this.byId("approveComment").setValue("");
            this.byId("approveDialog").open();
        },

        onConfirmApprove: function () {
            var sComment = this.byId("approveComment").getValue();
            this.byId("approveDialog").close();
            this._callAction("approvePO", { poID: this._currentPoID, comment: sComment }, "Approved");
        },

        // ── Reject flow ───────────────────────────────────────────────────────

        _openRejectDialog: function () {
            this.byId("rejectReason").setValue("");
            this.byId("rejectDialog").open();
        },

        onConfirmReject: function () {
            var sReason = this.byId("rejectReason").getValue();
            if (!sReason.trim()) {
                MessageToast.show("Please enter a rejection reason.");
                return;
            }
            this.byId("rejectDialog").close();
            this._callAction("rejectPO", { poID: this._currentPoID, reason: sReason }, "Rejected");
        },

        // ── Review flow ───────────────────────────────────────────────────────

        _doReview: function () {
            this._callAction("reviewPO", { poID: this._currentPoID, comment: "Sent for review" }, "Under Review");
        },

        // ── Shared action caller ──────────────────────────────────────────────

        _callAction: function (sAction, oParams, sExpectedStatus) {
            var oModel = this.getView().getModel();
            var that   = this;

            var oContext = oModel.bindContext("/" + sAction + "(...)");
            Object.keys(oParams).forEach(function (k) {
                oContext.setParameter(k, oParams[k]);
            });

            oContext.invoke()
                .then(function () {
                    var oResult = oContext.getBoundContext().getObject();
                    if (oResult.success) {
                        MessageToast.show(oResult.message);
                        oModel.refresh();
                        that._addAIMessage("ai", "✅ " + oResult.message);
                        // Refresh AI cards if any
                        that._refreshAICards(sExpectedStatus);
                    } else {
                        MessageBox.warning(oResult.message);
                    }
                })
                .catch(function (oErr) {
                    MessageBox.error("Action failed: " + (oErr.message || "Unknown error."));
                });
        },

        // ── AI Insight Dialog ─────────────────────────────────────────────────

        _loadInsights: function (sPoID) {
            var oModel = this.getView().getModel();
            var that   = this;

            var oCtx = oModel.bindContext("/getAIInsights(...)");
            oCtx.setParameter("poID", sPoID);

            oCtx.invoke()
                .then(function () {
                    var oResult = oCtx.getBoundContext().getObject();
                    that._insightData = { poID: sPoID, suggestedAction: oResult.suggestedAction };

                    that.byId("insightRiskStatus").setText(oResult.riskLevel);
                    that.byId("insightRiskStatus").setState(
                        oResult.riskLevel === "High"   ? "Error"   :
                        oResult.riskLevel === "Medium" ? "Warning" : "Success"
                    );
                    that.byId("insightText").setText(oResult.insights);
                    that.byId("insightRecommendation").setText(oResult.recommendation);
                    that.byId("insightSuggestedAction").setText(oResult.suggestedAction);
                    that.byId("insightSuggestedAction").setState(
                        oResult.suggestedAction === "Approve" ? "Success" :
                        oResult.suggestedAction === "Review"  ? "Warning" : "Error"
                    );
                    that.byId("insightActionBtn").setText(oResult.suggestedAction);
                    that.byId("insightDialog").open();

                    that._addAIMessage("ai",
                        `🔍 Insights for PO: ${oResult.insights} Risk: ${oResult.riskLevel}. ${oResult.recommendation}`
                    );
                })
                .catch(function (oErr) {
                    MessageBox.error("Could not load AI insights: " + (oErr.message || "Unknown error."));
                });
        },

        onInsightAction: function () {
            this.byId("insightDialog").close();
            if (!this._insightData) return;
            this._currentPoID = this._insightData.poID;

            var sAction = this._insightData.suggestedAction;
            if (sAction === "Approve") this._openApproveDialog();
            else if (sAction === "Reject") this._openRejectDialog();
            else this._doReview();
        },

        onDialogClose: function (oEvent) {
            oEvent.getSource().getParent().close();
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
            this.getOwnerComponent().getModel("ai").setProperty("/messages", []);
            this.getOwnerComponent().getModel("ai").setProperty("/cards", []);
            this._addAIMessage("ai", "Chat cleared. How can I help you with purchase orders?");
        },

        onViewMore: function () {
            var oAI = this.getOwnerComponent().getModel("ai");
            var iCurrent  = oAI.getProperty("/visibleCards");
            var iTotal    = oAI.getProperty("/totalCards");
            var iNext     = Math.min(iCurrent + 3, iTotal);
            var aAllCards = this._allAICards || [];

            oAI.setProperty("/cards", aAllCards.slice(0, iNext));
            oAI.setProperty("/visibleCards", iNext);
        },

        onAICardApprove: function (oEvent) {
            this._currentPoID = oEvent.getSource().data("poID");
            this._openApproveDialog();
        },

        onAICardReject: function (oEvent) {
            this._currentPoID = oEvent.getSource().data("poID");
            this._openRejectDialog();
        },

        onAICardDetails: function (oEvent) {
            this._navToDetail(oEvent.getSource().data("poID"));
        },

        // ── AI query processor ────────────────────────────────────────────────

        _processAIQuery: function (sQuery) {
            var that   = this;
            var oModel = this.getView().getModel();
            var oAI    = this.getOwnerComponent().getModel("ai");

            oAI.setProperty("/isLoading", true);
            this._addAIMessage("ai", "🔄 Analyzing your request...");

            // Parse intent from the query string
            var intent = this._parseIntent(sQuery);

            // Build OData filter
            var aFilters = this._buildFiltersFromIntent(intent);

            var oBinding = oModel.bindList("/PurchaseOrders", null, [], aFilters, {
                $expand: "supplier",
                $top: 20
            });

            oBinding.requestContexts(0, 20).then(function (aContexts) {
                oAI.setProperty("/isLoading", false);

                if (!aContexts.length) {
                    that._addAIMessage("ai", "🔍 No purchase orders found matching your query. Try different criteria.");
                    oAI.setProperty("/cards", []);
                    oAI.setProperty("/totalCards", 0);
                    return;
                }

                // Enrich cards with AI insight data (rule-based)
                var aCards = aContexts.map(function (oCtx) {
                    var o = oCtx.getObject({ $expand: "supplier" });
                    var insight = that._quickInsight(o);
                    return {
                        ID:            o.ID,
                        poNumber:      o.poNumber,
                        supplierName:  o.supplier ? o.supplier.supplierName : "—",
                        companyCode:   o.companyCode,
                        totalAmount:   o.totalAmount,
                        currency:      o.currency,
                        deliveryDate:  o.deliveryDate,
                        approvalStatus: o.approvalStatus,
                        status:        o.status,
                        statusState:   insight.statusState,
                        riskLevel:     insight.riskLevel,
                        riskIcon:      insight.riskIcon,
                        amountState:   insight.amountState,
                        recommendation: insight.recommendation
                    };
                });

                that._allAICards = aCards;
                that._aiVisibleCount = 3;
                oAI.setProperty("/cards", aCards.slice(0, 3));
                oAI.setProperty("/totalCards", aCards.length);
                oAI.setProperty("/visibleCards", 3);

                var sReply = that._buildAIReply(intent, aCards);
                // Replace the "Analyzing..." message
                var aMessages = oAI.getProperty("/messages");
                aMessages[aMessages.length - 1] = { role: "ai", text: sReply, time: that._now() };
                oAI.setProperty("/messages", aMessages.slice());

            }).catch(function (oErr) {
                oAI.setProperty("/isLoading", false);
                that._addAIMessage("ai", "⚠️ Could not retrieve POs: " + (oErr.message || "Unknown error."));
            });
        },

        _parseIntent: function (sQuery) {
            var q = sQuery.toLowerCase();
            return {
                urgent:    /urgent|expir|overdue|near|7 day|week/i.test(q),
                pending:   /pending|not.?approv|waiting|open/i.test(q),
                approved:  /approv/i.test(q) && !/not.?approv/i.test(q),
                rejected:  /reject/i.test(q),
                review:    /review/i.test(q),
                highValue: /high.?value|expensive|above|>|greater|20000|50000/i.test(q),
                raw:       sQuery
            };
        },

        _buildFiltersFromIntent: function (intent) {
            var aFilters = [];

            if (intent.pending && !intent.approved && !intent.rejected) {
                aFilters.push(new Filter("approvalStatus", FilterOperator.EQ, "Pending"));
            }
            if (intent.approved && !intent.pending) {
                aFilters.push(new Filter("approvalStatus", FilterOperator.EQ, "Approved"));
            }
            if (intent.rejected) {
                aFilters.push(new Filter("approvalStatus", FilterOperator.EQ, "Rejected"));
            }
            if (intent.review) {
                aFilters.push(new Filter("approvalStatus", FilterOperator.EQ, "Under Review"));
            }
            if (intent.highValue) {
                aFilters.push(new Filter("totalAmount", FilterOperator.GT, 20000));
            }
            // "urgent" = filter client-side after fetch since it involves date math
            return aFilters;
        },

        _quickInsight: function (o) {
            var today = new Date();
            var delivery = o.deliveryDate ? new Date(o.deliveryDate) : null;
            var days = delivery ? Math.ceil((delivery - today) / 86400000) : null;

            var riskLevel    = "Low";
            var recommendation = "Proceed with approval.";
            var riskIcon     = "sap-icon://status-positive";
            var amountState  = "Success";

            if (o.totalAmount > 50000) { riskLevel = "High"; riskIcon = "sap-icon://status-critical"; amountState = "Error"; recommendation = "Escalate for senior approval."; }
            else if (o.totalAmount > 20000) { riskLevel = "Medium"; riskIcon = "sap-icon://status-in-process"; amountState = "Warning"; recommendation = "Verify supplier terms."; }

            if (days !== null && days < 7) {
                riskLevel = riskLevel === "Low" ? "Medium" : "High";
                riskIcon = "sap-icon://status-critical";
                recommendation = "Urgent: delivery in " + days + " day(s). Expedite approval.";
            }

            var statusState = o.approvalStatus === "Approved" ? "Success" :
                              o.approvalStatus === "Rejected" ? "Error"   :
                              o.approvalStatus === "Under Review" ? "Warning" : "None";

            return { riskLevel, riskIcon, amountState, recommendation, statusState };
        },

        _buildAIReply: function (intent, aCards) {
            var iCount = aCards.length;
            var high   = aCards.filter(function (c) { return c.riskLevel === "High"; }).length;
            var medium = aCards.filter(function (c) { return c.riskLevel === "Medium"; }).length;

            var sBase = "Found **" + iCount + "** purchase order(s) matching your query.";
            if (high) sBase += " ⚠️ " + high + " high-risk PO(s) need immediate attention.";
            if (medium) sBase += " " + medium + " medium-risk PO(s) require review.";

            if (intent.urgent) sBase += " Delivery dates are critical — please action these promptly.";
            if (intent.highValue) sBase += " These are high-value orders; escalation may be required.";

            return sBase + (iCount > 3 ? " Showing first 3 — click **View More** to see the rest." : "");
        },

        _refreshAICards: function (sNewStatus) {
            if (!this._allAICards) return;
            var oAI = this.getOwnerComponent().getModel("ai");
            // Update status in cached cards
            this._allAICards.forEach(function (c) {
                if (c.ID === this._currentPoID) {
                    c.approvalStatus = sNewStatus;
                    c.statusState = sNewStatus === "Approved" ? "Success" : sNewStatus === "Rejected" ? "Error" : "Warning";
                }
            }.bind(this));
            oAI.setProperty("/cards", this._allAICards.slice(0, oAI.getProperty("/visibleCards")));
        },

        // ── Helpers ───────────────────────────────────────────────────────────

        _addAIMessage: function (sRole, sText) {
            var oAI = this.getOwnerComponent().getModel("ai");
            var aMessages = oAI.getProperty("/messages");
            aMessages.push({ role: sRole, text: sText, time: this._now() });
            oAI.setProperty("/messages", aMessages.slice());
        },

        _now: function () {
            return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        }
    });
});
