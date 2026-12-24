sap.ui.define([
    "sap/ui/core/UIComponent",
    "sap/ui/Device",
    "sap/ui/model/json/JSONModel"
], function (UIComponent, Device, JSONModel) {
    "use strict";

    return UIComponent.extend("smart.procurement.ui.Component", {

        metadata: {
            manifest: "json"
        },

        init: function () {
            UIComponent.prototype.init.apply(this, arguments);

            // Device model
            var oDeviceModel = new JSONModel(Device);
            oDeviceModel.setDefaultBindingMode("OneWay");
            this.setModel(oDeviceModel, "device");

            // AI chat model (local state for the AI card panel)
            var oAIModel = new JSONModel({
                messages: [],
                cards: [],
                isLoading: false,
                inputText: "",
                totalCards: 0,
                visibleCards: 3
            });
            this.setModel(oAIModel, "ai");

            this.getRouter().initialize();
        }
    });
});
