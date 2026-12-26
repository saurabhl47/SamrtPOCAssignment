sap.ui.define([
    "sap/ui/core/UIComponent",
    "sap/ui/Device",
    "sap/ui/model/json/JSONModel",
    "sap/ui/model/odata/v4/ODataModel"
], function (UIComponent, Device, JSONModel, ODataModel) {
    "use strict";

    return UIComponent.extend("smart.procurement.ui.Component", {

        metadata: {
            manifest: "json"
        },

        init: function () {
            UIComponent.prototype.init.apply(this, arguments);

            // ── Detect CAP service URL ────────────────────────────────────────
            // When running via ui5 serve (port 8080), proxy forwards /procurement
            // to localhost:4004/procurement via ui5.yaml middleware.
            // The manifest already sets up the OData model with uri: /procurement/
            // so no manual model setup needed — just ensure the AI model is set.

            // ── Device model ─────────────────────────────────────────────────
            var oDeviceModel = new JSONModel(Device);
            oDeviceModel.setDefaultBindingMode("OneWay");
            this.setModel(oDeviceModel, "device");

            // ── AI chat model ─────────────────────────────────────────────────
            var oAIModel = new JSONModel({
                messages:     [],
                cards:        [],
                isLoading:    false,
                inputText:    "",
                totalCards:   0,
                visibleCards: 3
            });
            this.setModel(oAIModel, "ai");

            this.getRouter().initialize();
        }
    });
});
