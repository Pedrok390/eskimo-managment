import { json, validId } from "./client.js"

import { factoryOrderPath } from "./paths.js"

export const orderMethods = {
    getFactoryOrders(
        storeId,
        supplierId,
        { status = "all", page = 1, limit = 25, signal } = {}
    ) {

        const query = new URLSearchParams({
            status,
            page: String(page),
            limit: String(limit)
        })

        return json(
            factoryOrderPath(storeId, supplierId) +
                "?" + query.toString(),

            { signal }
        )
    },

    getFactoryOrder(storeId, supplierId, orderId, signal) {

        return json(
            factoryOrderPath(storeId, supplierId) +
                "/" + validId(orderId),

            { signal }
        )
    },

    updateFactoryOrder(storeId, supplierId, orderId, data) {

        return json(
            factoryOrderPath(storeId, supplierId) +
                "/" + validId(orderId),

            {
                method: "PATCH",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify(data)
            }
        )
    },

    cancelFactoryOrder(
        storeId,
        supplierId,
        orderId,
        expectedRevision
    ) {

        return json(
            factoryOrderPath(storeId, supplierId) +
                "/" + validId(orderId) +
                "/cancel",

            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    expectedRevision
                })
            }
        )
    },

    previewFactoryOrder(storeId, supplierId, data) {
        return json(
            factoryOrderPath(storeId, supplierId) +
                "/preview",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(data)
            }
        )
    },

    createFactoryOrder(storeId, supplierId, data) {
        return json(
            factoryOrderPath(storeId, supplierId),
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(data)
            }
        )
    }
}
