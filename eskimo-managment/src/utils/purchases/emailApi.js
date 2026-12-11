import { request, factoryDispatchRequest } from "./client.js"

import { factoryOrderPath, factoryDispatchPath } from "./paths.js"

export async function getFactoryOrderEmailSettings(
    storeId,
    supplierId,
    signal
) {

    const response = await request(

        factoryOrderPath(
            storeId,
            supplierId
        ) + "/email/settings",

        {
            method: "GET",
            signal
        }
    )

    const data = await response.json()

    if (!response.ok) {

        const error = new Error(

            data.message ||
            "Não foi possível consultar a configuração."
        )

        error.status = response.status

        throw error
    }

    return data
}

export async function updateFactoryOrderEmailSettings(
    storeId,
    supplierId,
    input,
    signal
) {

    const response = await request(

        factoryOrderPath(
            storeId,
            supplierId
        ) + "/email/settings",

        {
            method: "PATCH",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify(input),

            signal
        }
    )

    const data = await response.json()

    if (!response.ok) {

        const error = new Error(

            data.message ||
            "Não foi possível salvar a configuração."
        )

        error.status = response.status

        throw error
    }

    return data
}

export async function getFactoryOrderEmailStatus(
    storeId,
    supplierId,
    orderId,
    signal
) {

    return factoryDispatchRequest(

        factoryDispatchPath(
            storeId,
            supplierId,
            orderId
        ) + "/status",

        {
            method: "GET",
            signal
        }
    )
}

export async function previewFactoryOrderEmail(
    storeId,
    supplierId,
    orderId,
    revision,
    signal
) {

    if (
        !Number.isSafeInteger(revision) ||
        revision < 1
    ) {

        throw new Error(
            "Revisão do pedido inválida."
        )
    }

    return factoryDispatchRequest(

        factoryDispatchPath(
            storeId,
            supplierId,
            orderId
        ) +

        "/preview?revision=" +

        encodeURIComponent(revision),

        {
            method: "GET",
            signal
        }
    )
}

export async function sendFactoryOrderEmail(
    storeId,
    supplierId,
    orderId,
    revision,
    previewToken,
    signal
) {

    if (

        !Number.isSafeInteger(revision) ||

        revision < 1 ||

        typeof previewToken !== "string" ||

        !/^[a-f0-9]{64}$/.test(previewToken)

    ) {

        throw new Error(
            "Identificação da prévia inválida."
        )
    }

    return factoryDispatchRequest(

        factoryDispatchPath(
            storeId,
            supplierId,
            orderId
        ) + "/send",

        {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({

                revision,

                previewToken,

                confirmed: true
            }),

            signal
        }
    )
}

export async function refreshFactoryOrderEmailDelivery(
    storeId,
    supplierId,
    orderId,
    signal
) {

    return factoryDispatchRequest(

        factoryDispatchPath(
            storeId,
            supplierId,
            orderId
        ) + "/delivery/refresh",

        {

            method: "POST",

            signal
        }
    )
}
