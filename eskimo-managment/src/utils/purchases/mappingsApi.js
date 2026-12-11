import { json } from "./client.js"

import { mappingPath } from "./paths.js"

export const mappingMethods = {
    getMappings(storeId, supplierId, signal) {
        return json(
            mappingPath(storeId, supplierId),
            { signal }
        )
    },

    saveMapping(storeId, supplierId, factoryCode, data) {

        const code = String(factoryCode || "")

        if (!/^\d{1,20}$/.test(code)) {
            throw new Error("Código de fábrica inválido.")
        }

        return json(
            mappingPath(storeId, supplierId) +
                "/" + encodeURIComponent(code),

            {
                method: "PUT",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify(data)
            }
        )
    }
}
