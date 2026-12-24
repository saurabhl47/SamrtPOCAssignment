sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageToast",
    "sap/m/MessageBox"
], function (Controller, MessageToast, MessageBox) {
    "use strict";

    return Controller.extend("smart.procurement.ui.controller.Detail", {

        onInit: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.getRoute("detail").attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function (oEvent) {
            var sPoID = oEvent.getParameter("arguments").poID;
            this._poID = sPoID;

            if (sPoID === "new") {
                this._setupNewPO();
                return;
            }

            var oView = this.getView();
            oView.bindElement({
                path: "/PurchaseOrders(" + sPoID + ")",
                parameters: {
                    $expand: "supplier,items"
                },
                events: {
                    dataReceived: function (oEvt) {
                        if (!oEvt.getParameter("data")) {
                            MessageBox.error("Purchase Order not found.");
                        }
                    }
                }
            });

            // Hide AI section until user requests it
            this.byId("aiSection").setVisible(false);
        },

        _setupNewPO: function () {
            MessageToast.show("New PO creation — connect to a draft-enabled service or extend handler.");
        },

        // ── Actions ───────────────────────────────────────────────────────────

        onApprove: function () {
            this.byId("approveComment").setValue("");
            this.byId("approveDialog").open();
        },

        onConfirmApprove: function () {
            var sComment = this.byId("approveComment").getValue();
            this.byId("approveDialog").close();
            this._callAction("approvePO", { poID: this._poID, comment: sComment });
        },

        onReject: function () {
            this.byId("rejectReason").setValue("");
            this.byId("rejectDialog").open();
        },

        onConfirmReject: function () {
            var sReason = this.byId("rejectReason").getValue();
            if (!sReason.trim()) { MessageToast.show("Please enter a reason."); return; }
            this.byId("rejectDialog").close();
            this._callAction("rejectPO", { poID: this._poID, reason: sReason });
        },

        onReview: function () {
            this._callAction("reviewPO", { poID: this._poID, comment: "Sent for review from Detail page." });
        },

        onDialogClose: function (oEvent) {
            oEvent.getSource().getParent().close();
        },

        // ── AI Insights ───────────────────────────────────────────────────────

        onGetInsights: function () {
            var oModel = this.getView().getModel();
            var that   = this;

            var oCtx = oModel.bindContext("/getAIInsights(...)");
            oCtx.setParameter("poID", this._poID);

            oCtx.invoke()
                .then(function () {
                    var o = oCtx.getBoundContext().getObject();
                    that._insightAction = o.suggestedAction;

                    that.byId("detailRiskStatus").setText(o.riskLevel);
                    that.byId("detailRiskStatus").setState(
                        o.riskLevel === "High" ? "Error" : o.riskLevel === "Medium" ? "Warning" : "Success"
                    );
                    that.byId("detailInsightText").setText(o.insights);
                    that.byId("detailRecommendation").setText(o.recommendation);
                    that.byId("detailInsightActionBtn").setText(o.suggestedAction);
                    that.byId("detailInsightActionBtn").setType(
                        o.suggestedAction === "Approve" ? "Accept" :
                        o.suggestedAction === "Reject"  ? "Reject" : "Emphasized"
                    );

                    that.byId("aiSection").setVisible(true);
                    // Scroll to AI section
                    that.byId("detailPage").scrollToSection(that.byId("aiSection").getId());
                })
                .catch(function (oErr) {
                    MessageBox.error("Could not load AI insights: " + (oErr.message || "Unknown."));
                });
        },

        onInsightAction: function () {
            if (this._insightAction === "Approve") this.onApprove();
            else if (this._insightAction === "Reject") this.onReject();
            else this.onReview();
        },

        // ── Shared action caller ──────────────────────────────────────────────

        _callAction: function (sAction, oParams) {
            var oModel = this.getView().getModel();
            var that   = this;

            var oCtx = oModel.bindContext("/" + sAction + "(...)");
            Object.keys(oParams).forEach(function (k) { oCtx.setParameter(k, oParams[k]); });

            oCtx.invoke()
                .then(function () {
                    var oResult = oCtx.getBoundContext().getObject();
                    if (oResult.success) {
                        MessageToast.show(oResult.message);
                        that.getView().getElementBinding().refresh();
                    } else {
                        MessageBox.warning(oResult.message);
                    }
                })
                .catch(function (oErr) {
                    MessageBox.error("Action failed: " + (oErr.message || "Unknown error."));
                });
        },

        // ── Navigation ────────────────────────────────────────────────────────

        onNavBack: function () {
            this.getOwnerComponent().getRouter().navTo("overview");
        }
    });
});
