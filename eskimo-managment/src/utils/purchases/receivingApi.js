import { factoryDispatchRequest } from "./client.js"

import { factoryReceivingPath } from "./paths.js"

export function getFactoryReceivingRecords(
    storeId,
    supplierId,
    orderId,
    signal
) {

    return factoryDispatchRequest(

        factoryReceivingPath(
            storeId,
            supplierId,
            orderId
        ),

        {
            method: "GET",
            signal
        }
    )
}

export function createFactoryReceivingRecord(
    storeId,
    supplierId,
    orderId,
    input,
    signal
) {

    return factoryDispatchRequest(

        factoryReceivingPath(
            storeId,
            supplierId,
            orderId
        ),

        {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify(input),

            signal
        }
    )
}

export function reviewFactoryReceivingRecord(

    storeId,

    supplierId,

    orderId,

    recordId,

    input,

    signal

) {

    if (

        !/^[a-f0-9]{24}$/i.test(
            String(recordId || "")
        )

    ) {

        throw new Error(
            "Identificador da conferência inválido."
        )
    }

    return factoryDispatchRequest(

        factoryReceivingPath(

            storeId,

            supplierId,

            orderId

        ) +

        "/" +

        encodeURIComponent(recordId) +

        "/review",

        {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify(input),

            signal
        }
    )
}
