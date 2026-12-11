import { json, allPages, validId } from "./client.js"

import { supplierPath } from "./paths.js"

export const supplierMethods = {
    getSuppliers(storeId, signal) {
        return allPages(
            supplierPath(storeId),
            signal
        )
    },

    saveSupplier(storeId, supplierId, data) {
        return json(
            supplierPath(storeId) +
                (supplierId ? "/" + validId(supplierId) : ""),
            {
                method: supplierId ? "PATCH" : "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(data)
            }
        )
    }
}
