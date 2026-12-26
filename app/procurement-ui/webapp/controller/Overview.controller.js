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
    "sap/m/MenuButton",
    "sap/ui/core/CustomData"
], function (Controller, Filter, FilterOperator, MessageToast, MessageBox,
             VBox, HBox, Text, Label, Button, ObjectStatus, ObjectNumber,
             Title, Menu, MenuItem, MenuButton, CustomData) {
    "use strict";

    return Controller.extend("smart.procurement.ui.controller.Overview", {

        onInit: function () {
            this._currentPoID = null;
            this._insightData = null;
            this._allAICards  = [];

            // Load PO cards after view is rendered
            this.getView().attachAfterRendering(function () {
                this._loadPOCards();
            }.bind(this));

            // Welcome message
            this._addAIMessage("ai", "👋 Hi! I'm your AI procurement assistant. Ask me about purchase orders, or use the quick prompts below.");
        },

        // ── Load PO cards into FlexBox ────────────────────────────────────────

        _loadPOCards: function (aFilters) {
            var oModel = this.getView().getModel();
            var oFlexBox = this.byId("poCardGrid");
            if (!oFlexBox) return;

            var oBinding = oModel.bindList("/PurchaseOrders", null, [], aFilters || [], {
                $expand: "supplier",
                $top: 50
            });

            oBinding.requestContexts(0, 50).then(function (aContexts) {
                oFlexBox.removeAllItems();
                aContexts.forEach(function (oCtx) {
                    var o = oCtx.getObject({ $expand: "supplier" });
                    oFlexBox.addItem(this._createPOCard(o));
                }.bind(this));
            }.bind(this)).catch(function (err) {
                MessageToast.show("Could not load POs: " + err.message);
            });
        },

        _createPOCard: function (o) {
            var that      = this;
            var sSupplier = o.supplier ? o.supplier.supplierName : "No Supplier";
            var sState    = o.approvalStatus === "Approved" ? "Success" :
                            o.approvalStatus === "Rejected" ? "Error"   :
                            o.approvalStatus === "Under Review" ? "Warning" : "None";
            var sAmtState = (o.totalAmount > 50000) ? "Error" :
                            (o.totalAmount > 20000) ? "Warning" : "Success";

            // ── Menu ──────────────────────────────────────────────────────────
            var oMenu = new Menu({
                itemSelected: function (oEvt) {
                    var sKey = oEvt.getParameter("item").data("key");
                    that._currentPoID = o.ID;
                    if      (sKey === "approve")  { that._openApproveDialog(); }
                    else if (sKey === "reject")   { that._openRejectDialog();  }
                    else if (sKey === "review")   { that._doReview();          }
                    else if (sKey === "detail")   { that._navToDetail(o.ID);   }
                    else if (sKey === "insights") { that._loadInsights(o.ID);  }
                },
                items: [
                    new MenuItem({ icon: "sap-icon://accept",      text: "Approve",         key: "approve"   }).data("key","approve"),
                    new MenuItem({ icon: "sap-icon://decline",     text: "Reject",          key: "reject"    }).data("key","reject"),
                    new MenuItem({ icon: "sap-icon://pending",     text: "Send for Review", key: "review"    }).data("key","review"),
                    new MenuItem({ icon: "sap-icon://detail-view", text: "View Details",    key: "detail"    }).data("key","detail"),
                    new MenuItem({ icon: "sap-icon://lightbulb",   text: "AI Insights",     key: "insights"  }).data("key","insights")
                ]
            });

            var oMenuBtn = new MenuButton({
                icon: "sap-icon://overflow",
                type: "Transparent",
                tooltip: "More Actions",
                menu: oMenu
            });

            // ── Card content ──────────────────────────────────────────────────
            var oCard = new VBox({
                width: "22rem",
                items: [
                    // Header row
                    new HBox({ justifyContent: "SpaceBetween", alignItems: "Center",
                        items: [
                            new VBox({ items: [
                                new Title({ text: o.poNumber, level: "H5" }),
                                new Text({ text: sSupplier })
                            ]}),
                            new HBox({ items: [
                                new ObjectStatus({ text: o.approvalStatus, state: sState }),
                                oMenuBtn
                            ]})
                        ]
                    }).addStyleClass("sapUiSmallMarginBottom"),

                    // Fields
                    new HBox({ justifyContent: "SpaceBetween",
                        items: [ new Label({ text: "Company Code", design: "Bold" }), new Text({ text: o.companyCode || "—" }) ]
                    }).addStyleClass("sapUiTinyMarginBottom"),

                    new HBox({ justifyContent: "SpaceBetween",
                        items: [ new Label({ text: "Total Amount", design: "Bold" }),
                                 new ObjectNumber({ number: o.totalAmount || 0, unit: o.currency, state: sAmtState }) ]
                    }).addStyleClass("sapUiTinyMarginBottom"),

                    new HBox({ justifyContent: "SpaceBetween",
                        items: [ new Label({ text: "Delivery Date", design: "Bold" }), new Text({ text: o.deliveryDate || "—" }) ]
                    }).addStyleClass("sapUiTinyMarginBottom"),

                    new HBox({ justifyContent: "SpaceBetween",
                        items: [ new Label({ text: "Status", design: "Bold" }),
                                 new ObjectStatus({ text: o.status || "—",
                                     state: o.status === "Open" ? "Information" : o.status === "Approved" ? "Success" : o.status === "Rejected" ? "Error" : "None"
                                 })]
                    }).addStyleClass("sapUiSmallMarginBottom"),

                    // CTA Buttons
                    new HBox({ justifyContent: "End",
                        items: [
                            new Button({ text: "Approve", type: "Accept", icon: "sap-icon://accept",
                                visible: o.approvalStatus !== "Approved",
                                press: function () { that._currentPoID = o.ID; that._openApproveDialog(); }
                            }).addStyleClass("sapUiTinyMarginEnd"),
                            new Button({ text: "Reject", type: "Reject", icon: "sap-icon://decline",
                                visible: o.approvalStatus !== "Rejected",
                                press: function () { that._currentPoID = o.ID; that._openRejectDialog(); }
                            }).addStyleClass("sapUiTinyMarginEnd"),
                            new Button({ text: "Details", icon: "sap-icon://detail-view",
                                press: function () { that._navToDetail(o.ID); }
                            })
                        ]
                    })
                ]
            }).addStyleClass("sapUiSmallMargin poCard");

            return new sap.m.FlexItem({ content: oCard });
        },

        // ── Sync from S/4HANA ─────────────────────────────────────────────────

        onSyncFromS4: function () {
            var oModel = this.getView().getModel();
            var that   = this;
            MessageBox.confirm("Sync Purchase Orders from S/4HANA?", {
                onClose: function (sAction) {
                    if (sAction !== MessageBox.Action.OK) return;
                    MessageToast.show("Syncing from S/4HANA...");
                    var oCtx = oModel.bindContext("/syncFromS4(...)");
                    oCtx.invoke().then(function () {
                        var oResult = oCtx.getBoundContext().getObject();
                        MessageBox.success(oResult.message || "Sync complete.");
                        that._loadPOCards();
                    }).catch(function (oErr) {
                        MessageBox.error("Sync failed: " + (oErr.message || "Unknown error."));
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

        // ── Search & Filter ───────────────────────────────────────────────────

        onSearch: function () { this._applyFilters(); },
        onStatusFilter: function () { this._applyFilters(); },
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
                        new Filter("companyCode", FilterOperator.Contains, sSearch)
                    ],
                    and: false
                }));
            }
            if (sStatus) {
                aFilters.push(new Filter("approvalStatus", FilterOperator.EQ, sStatus));
            }

            var oFinal = aFilters.length ? new Filter({ filters: aFilters, and: true }) : null;
            this._loadPOCards(oFinal ? [oFinal] : []);

            // Also filter table
            var oTable = this.byId("poTable");
            if (oTable.getBinding("items")) {
                oTable.getBinding("items").filter(oFinal ? [oFinal] : []);
            }
        },

        // ── CTA direct buttons ────────────────────────────────────────────────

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

        // ── Approve / Reject / Review ─────────────────────────────────────────

        _openApproveDialog: function () {
            this.byId("approveComment").setValue("");
            this.byId("approveDialog").open();
        },
        onConfirmApprove: function () {
            var sComment = this.byId("approveComment").getValue();
            this.byId("approveDialog").close();
            this._callAction("approvePO", { poID: this._currentPoID, comment: sComment }, "Approved");
        },
        _openRejectDialog: function () {
            this.byId("rejectReason").setValue("");
            this.byId("rejectDialog").open();
        },
        onConfirmReject: function () {
            var sReason = this.byId("rejectReason").getValue();
            if (!sReason.trim()) { MessageToast.show("Please enter a reason."); return; }
            this.byId("rejectDialog").close();
            this._callAction("rejectPO", { poID: this._currentPoID, reason: sReason }, "Rejected");
        },
        _doReview: function () {
            this._callAction("reviewPO", { poID: this._currentPoID, comment: "Sent for review" }, "Under Review");
        },

        _callAction: function (sAction, oParams, sStatus) {
            var oModel = this.getView().getModel();
            var that   = this;
            var oCtx   = oModel.bindContext("/" + sAction + "(...)");
            Object.keys(oParams).forEach(function (k) { oCtx.setParameter(k, oParams[k]); });
            oCtx.invoke().then(function () {
                var oResult = oCtx.getBoundContext().getObject();
                if (oResult.success) {
                    MessageToast.show(oResult.message);
                    that._addAIMessage("ai", "✅ " + oResult.message);
                    that._loadPOCards();
                } else {
                    MessageBox.warning(oResult.message);
                }
            }).catch(function (oErr) {
                MessageBox.error("Action failed: " + (oErr.message || "Unknown error."));
            });
        },

        onDialogClose: function (oEvent) { oEvent.getSource().getParent().close(); },

        // ── AI Insights ───────────────────────────────────────────────────────

        _loadInsights: function (sPoID) {
            var oModel = this.getView().getModel();
            var that   = this;
            var oCtx   = oModel.bindContext("/getAIInsights(...)");
            oCtx.setParameter("poID", sPoID);
            oCtx.invoke().then(function () {
                var o = oCtx.getBoundContext().getObject();
                that._insightData = { poID: sPoID, suggestedAction: o.suggestedAction };
                that.byId("insightRiskStatus").setText(o.riskLevel);
                that.byId("insightRiskStatus").setState(o.riskLevel === "High" ? "Error" : o.riskLevel === "Medium" ? "Warning" : "Success");
                that.byId("insightText").setText(o.insights);
                that.byId("insightRecommendation").setText(o.recommendation);
                that.byId("insightSuggestedAction").setText(o.suggestedAction);
                that.byId("insightActionBtn").setText(o.suggestedAction);
                that.byId("insightDialog").open();
                that._addAIMessage("ai", "🔍 " + o.insights + " Risk: " + o.riskLevel + ". " + o.recommendation);
            }).catch(function (oErr) {
                MessageBox.error("Could not load AI insights: " + (oErr.message || "Unknown."));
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
            this.byId("aiCardGrid").removeAllItems();
            this._addAIMessage("ai", "Chat cleared. How can I help you with purchase orders?");
        },

        onViewMore: function () {
            var oAI      = this.getOwnerComponent().getModel("ai");
            var iCurrent = oAI.getProperty("/visibleCards");
            var iNext    = Math.min(iCurrent + 3, this._allAICards.length);
            var aMore    = this._allAICards.slice(iCurrent, iNext);
            var oFlexBox = this.byId("aiCardGrid");
            aMore.forEach(function (o) { oFlexBox.addItem(this._createAICard(o)); }.bind(this));
            oAI.setProperty("/visibleCards", iNext);
        },

        _processAIQuery: function (sQuery) {
            var that   = this;
            var oModel = this.getView().getModel();
            var oAI    = this.getOwnerComponent().getModel("ai");

            this._addAIMessage("ai", "🔄 Analyzing your request...");

            var intent   = this._parseIntent(sQuery);
            var aFilters = this._buildFiltersFromIntent(intent);

            oModel.bindList("/PurchaseOrders", null, [], aFilters, {
                $expand: "supplier", $top: 20
            }).requestContexts(0, 20).then(function (aContexts) {
                var oFlexBox = that.byId("aiCardGrid");
                oFlexBox.removeAllItems();

                if (!aContexts.length) {
                    that._replaceLastAIMessage("🔍 No purchase orders found matching your query.");
                    oAI.setProperty("/totalCards", 0);
                    oAI.setProperty("/visibleCards", 0);
                    return;
                }

                var aCards = aContexts.map(function (oCtx) {
                    return oCtx.getObject({ $expand: "supplier" });
                });

                that._allAICards = aCards;
                var iShow = Math.min(3, aCards.length);
                aCards.slice(0, iShow).forEach(function (o) {
                    oFlexBox.addItem(that._createAICard(o));
                });
                oAI.setProperty("/totalCards", aCards.length);
                oAI.setProperty("/visibleCards", iShow);

                var sReply = that._buildAIReply(intent, aCards);
                that._replaceLastAIMessage(sReply);

            }).catch(function (oErr) {
                that._replaceLastAIMessage("⚠️ Could not retrieve POs: " + (oErr.message || "Unknown error."));
            });
        },

        _createAICard: function (o) {
            var that      = this;
            var sSupplier = o.supplier ? o.supplier.supplierName : "No Supplier";
            var insight   = this._quickInsight(o);

            var oCard = new VBox({
                width: "22rem",
                items: [
                    new HBox({ justifyContent: "SpaceBetween", alignItems: "Center",
                        items: [
                            new VBox({ items: [
                                new Title({ text: o.poNumber, level: "H5" }),
                                new Text({ text: sSupplier })
                            ]}),
                            new ObjectStatus({ text: o.approvalStatus,
                                state: o.approvalStatus === "Approved" ? "Success" : o.approvalStatus === "Rejected" ? "Error" : "None"
                            })
                        ]
                    }).addStyleClass("sapUiSmallMarginBottom"),

                    new HBox({ justifyContent: "SpaceBetween",
                        items: [ new Label({ text: "Amount", design: "Bold" }),
                                 new ObjectNumber({ number: o.totalAmount || 0, unit: o.currency, state: insight.amountState }) ]
                    }).addStyleClass("sapUiTinyMarginBottom"),

                    new HBox({ justifyContent: "SpaceBetween",
                        items: [ new Label({ text: "Delivery", design: "Bold" }), new Text({ text: o.deliveryDate || "—" }) ]
                    }).addStyleClass("sapUiTinyMarginBottom"),

                    new HBox({ justifyContent: "SpaceBetween",
                        items: [ new Label({ text: "Risk", design: "Bold" }),
                                 new ObjectStatus({ text: insight.riskLevel,
                                     state: insight.riskLevel === "High" ? "Error" : insight.riskLevel === "Medium" ? "Warning" : "Success"
                                 })]
                    }).addStyleClass("sapUiTinyMarginBottom"),

                    new Text({ text: "💡 " + insight.recommendation, wrapping: true }).addStyleClass("sapUiTinyMarginBottom"),

                    new HBox({ justifyContent: "End",
                        items: [
                            new Button({ text: "Approve", type: "Accept", icon: "sap-icon://accept",
                                visible: o.approvalStatus !== "Approved",
                                press: function () { that._currentPoID = o.ID; that._openApproveDialog(); }
                            }).addStyleClass("sapUiTinyMarginEnd"),
                            new Button({ text: "Reject", type: "Reject", icon: "sap-icon://decline",
                                visible: o.approvalStatus !== "Rejected",
                                press: function () { that._currentPoID = o.ID; that._openRejectDialog(); }
                            }).addStyleClass("sapUiTinyMarginEnd"),
                            new Button({ text: "Details", icon: "sap-icon://detail-view",
                                press: function () { that._navToDetail(o.ID); }
                            })
                        ]
                    })
                ]
            }).addStyleClass("sapUiSmallMargin aiPoCard");

            return new sap.m.FlexItem({ content: oCard });
        },

        _parseIntent: function (q) {
            return {
                urgent:    /urgent|expir|overdue|near|7 day|week/i.test(q),
                pending:   /pending|not.?approv|waiting|open/i.test(q),
                approved:  /approv/i.test(q) && !/not.?approv/i.test(q),
                rejected:  /reject/i.test(q),
                review:    /review/i.test(q),
                highValue: /high.?value|expensive|above|20000|50000/i.test(q)
            };
        },

        _buildFiltersFromIntent: function (intent) {
            var aF = [];
            if (intent.pending && !intent.approved && !intent.rejected)
                aF.push(new Filter("approvalStatus", FilterOperator.EQ, "Pending"));
            if (intent.approved && !intent.pending)
                aF.push(new Filter("approvalStatus", FilterOperator.EQ, "Approved"));
            if (intent.rejected)
                aF.push(new Filter("approvalStatus", FilterOperator.EQ, "Rejected"));
            if (intent.review)
                aF.push(new Filter("approvalStatus", FilterOperator.EQ, "Under Review"));
            if (intent.highValue)
                aF.push(new Filter("totalAmount", FilterOperator.GT, 20000));
            return aF;
        },

        _quickInsight: function (o) {
            var today  = new Date();
            var deliv  = o.deliveryDate ? new Date(o.deliveryDate) : null;
            var days   = deliv ? Math.ceil((deliv - today) / 86400000) : null;
            var risk   = "Low"; var rec = "Proceed with approval."; var amt = "Success";

            if (o.totalAmount > 50000)      { risk = "High";   rec = "Escalate for senior approval."; amt = "Error"; }
            else if (o.totalAmount > 20000) { risk = "Medium"; rec = "Verify supplier terms."; amt = "Warning"; }

            if (days !== null && days < 7)  { risk = risk === "Low" ? "Medium" : "High"; rec = "Urgent: delivery in " + days + " day(s)."; }

            return { riskLevel: risk, recommendation: rec, amountState: amt };
        },

        _buildAIReply: function (intent, aCards) {
            var high   = aCards.filter(function (c) { return this._quickInsight(c).riskLevel === "High"; }.bind(this)).length;
            var msg    = "Found " + aCards.length + " purchase order(s).";
            if (high)  msg += " ⚠️ " + high + " high-risk PO(s) need immediate attention.";
            if (aCards.length > 3) msg += " Showing first 3 — click View More to see the rest.";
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
            if (aM.length) { aM[aM.length - 1].text = sText; oAI.setProperty("/messages", aM.slice()); }
        },

        _now: function () {
            return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        }
    });
});
