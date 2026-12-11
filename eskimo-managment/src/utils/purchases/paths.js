import { validId } from "./client.js"

export function supplierPath(storeId) {
    return "/suppliers/store/" + validId(storeId)
}

export function templatePath(storeId, supplierId) {
    return "/factory-templates/store/" +
        validId(storeId) +
        "/supplier/" +
        validId(supplierId)
}

export function mappingPath(storeId, supplierId) {
    return "/factory-product-mappings/store/" +
        validId(storeId) +
        "/supplier/" +
        validId(supplierId)
}

export function factoryOrderPath(storeId, supplierId) {
    return "/factory-orders/store/" +
        validId(storeId) +
        "/supplier/" +
        validId(supplierId)
}

export function factoryDispatchPath(
    storeId,
    supplierId,
    orderId
) {

    if (
        !/^[a-f0-9]{24}$/i.test(
            String(orderId || "")
        )
    ) {

        throw new Error(
            "Identificador do pedido inválido."
        )
    }

    return (

        factoryOrderPath(storeId, supplierId) +

        "/" +

        encodeURIComponent(orderId) +

        "/email"
    )
}

export function factoryReceivingPath(
    storeId,
    supplierId,
    orderId
) {

    if (
        !/^[a-f0-9]{24}$/i.test(
            String(orderId || "")
        )
    ) {

        throw new Error("Pedido inválido.")
    }

    return factoryOrderPath(
        storeId,
        supplierId
    ) + "/" +
        encodeURIComponent(orderId) +
        "/receiving/records"
}
