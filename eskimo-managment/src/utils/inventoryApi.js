import { API_BASE_URL } from "../config/environment.js";

const BASE_URL = (
    API_BASE_URL
).replace(/\/+$/, "")

const STATUSES = [
    "normal",
    "low_stock",
    "fully_reserved",
    "out_of_stock",
    "review"
]

function validQuantity(value) {
    return Number.isSafeInteger(value) &&
        value >= 0
}

function nullableQuantity(value) {
    return value === null ||
        validQuantity(value)
}

function validateInventory(data, storeId, role) {
    const summary = data?.summary
    const permissions = data?.permissions
    const includeCosts = role === "owner"

    if (
        String(data?.store?._id) !== String(storeId) ||
        data.valuationBasis !==
            "current_registered_unit_prices" ||
        !summary ||
        !permissions ||
        permissions.viewCosts !== includeCosts ||
        permissions.manualMovements !== includeCosts ||
        !Array.isArray(data.items) ||
        !Array.isArray(data.categories) ||
        data.categories.some(value =>
            typeof value !== "string"
        ) ||
        summary.totalProducts !== data.items.length ||
        !summary.statuses ||
        !Number.isFinite(Date.parse(data.calculatedAt))
    ) {
        return false
    }

    const ids = new Set()

    const counts = Object.fromEntries(
        STATUSES.map(status => [status, 0])
    )

    let stock = 0
    let reserved = 0
    let available = 0
    let invalid = 0
    let active = 0
    let online = 0

    for (const item of data.items) {
        if (
            !item ||
            !/^[a-f0-9]{24}$/i.test(
                item.storeProductId || ""
            ) ||
            ids.has(item.storeProductId) ||
            typeof item.name !== "string" ||
            typeof item.category !== "string" ||
            !STATUSES.includes(item.status) ||
            !Array.isArray(item.issues) ||
            typeof item.available !== "boolean" ||
            typeof item.availableOnline !== "boolean" ||
            !nullableQuantity(item.stock) ||
            !nullableQuantity(item.reservedStock) ||
            !nullableQuantity(item.availableStock) ||
            !nullableQuantity(item.minimumStock) ||
            !nullableQuantity(item.replenishmentQuantity) ||
            !nullableQuantity(item.retailValueInCents)
        ) {
            return false
        }

        ids.add(item.storeProductId)
        counts[item.status] += 1

        if (item.available) active += 1
        if (item.availableOnline) online += 1

        if (item.availableOnline && !item.available) {
            return false
        }

        if (
            item.stock === null ||
            item.reservedStock === null ||
            item.availableStock === null
        ) {
            if (item.status !== "review") {
                return false
            }

            invalid += 1
        } else {
            if (
                item.stock !==
                    item.reservedStock +
                    item.availableStock
            ) {
                return false
            }

            stock += item.stock
            reserved += item.reservedStock
            available += item.availableStock
        }

        if (includeCosts) {
            if (
                typeof item.costKnown !== "boolean" ||
                !nullableQuantity(item.unitCostInCents) ||
                !nullableQuantity(item.stockCostInCents) ||
                !nullableQuantity(item.availableCostInCents)
            ) {
                return false
            }
        } else if (
            Object.keys(item).some(key =>
                /cost/i.test(key)
            )
        ) {
            return false
        }
    }

    if (
        STATUSES.some(status =>
            summary.statuses[status] !== counts[status]
        ) ||
        ![stock, reserved, available].every(validQuantity) ||
        summary.knownTotalStock !== stock ||
        summary.knownTotalReservedStock !== reserved ||
        summary.knownTotalAvailableStock !== available ||
        summary.invalidStockProducts !== invalid ||
        summary.validStockProducts !== data.items.length - invalid ||
        summary.activeProducts !== active ||
        summary.inactiveProducts !== data.items.length - active ||
        summary.onlineProducts !== online ||
        summary.stockTotalsComplete !== (invalid === 0) ||
        summary.totalStock !== (invalid === 0 ? stock : null) ||
        summary.totalReservedStock !== (invalid === 0 ? reserved : null) ||
        summary.totalAvailableStock !== (invalid === 0 ? available : null) ||
        !nullableQuantity(summary.retailValueInCents)
    ) {
        return false
    }

    if (includeCosts) {
        return (
            nullableQuantity(summary.costValueInCents) &&
            validQuantity(summary.knownCostValueInCents) &&
            validQuantity(summary.productsWithUnknownCost) &&
            typeof summary.costValueComplete === "boolean"
        )
    }

    return !Object.keys(summary).some(key =>
        /cost/i.test(key)
    )
}

async function getInventory({
    storeId,
    role,
    signal
}) {
    if (!/^[a-f0-9]{24}$/i.test(storeId || "")) {
        throw new Error("Unidade inválida.")
    }

    const token = sessionStorage.getItem("jwt")

    if (!token) {
        throw new Error("Usuário não autenticado.")
    }

    const timeout = AbortSignal.timeout(20000)

    const requestSignal = signal
        ? AbortSignal.any([signal, timeout])
        : timeout

    const response = await fetch(
        `${BASE_URL}/store-products/store/${encodeURIComponent(storeId)}/inventory`,
        {
            cache: "no-store",
            signal: requestSignal,
            headers: {
                Authorization: `Bearer ${token}`
            }
        }
    )

    const data = await response.json()
        .catch(() => null)

    if (!response.ok) {
        const error = new Error(
            data?.message ||
            "Não foi possível consultar o estoque."
        )

        error.status = response.status
        throw error
    }

    if (!validateInventory(data, storeId, role)) {
        throw new Error(
            "Os dados de estoque retornados estão inconsistentes."
        )
    }

    return data
}

// =====================================
// MOVIMENTAÇÕES MANUAIS
// =====================================

function unknownMovementResult(message) {
    const error = new Error(message)
    error.outcomeUnknown = true
    return error
}

async function createMovement({
    storeId,
    storeProductId,
    type,
    direction,
    quantity,
    reason = ""
}) {
    const validId = value =>
        typeof value === "string" &&
        /^[a-f0-9]{24}$/i.test(value)

    if (
        !validId(storeId) ||
        !validId(storeProductId)
    ) {
        throw new Error("Produto ou unidade inválida.")
    }

    if (
        !["purchase", "loss", "adjustment"].includes(type) ||
        !["in", "out"].includes(direction) ||
        (type === "purchase" && direction !== "in") ||
        (type === "loss" && direction !== "out")
    ) {
        throw new Error("Movimentação inválida.")
    }

    if (
        !Number.isSafeInteger(quantity) ||
        quantity <= 0
    ) {
        throw new Error("Informe uma quantidade inteira positiva.")
    }

    if (
        typeof reason !== "string" ||
        reason.length > 500 ||
        (
            type !== "purchase" &&
            !reason.trim()
        )
    ) {
        throw new Error("Informe uma justificativa válida.")
    }

    const token = sessionStorage.getItem("jwt")

    if (!token) {
        throw new Error("Usuário não autenticado.")
    }

    let response

    try {
        response = await fetch(
            `${BASE_URL}/stock-movements`,
            {
                method: "POST",
                cache: "no-store",
                signal: AbortSignal.timeout(30000),

                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    storeId,
                    storeProductId,
                    type,
                    direction,
                    quantity,
                    reason: reason.trim()
                })
            }
        )
    } catch {
        throw unknownMovementResult(
            "Não foi possível confirmar o resultado. " +
            "Atualize o estoque e confira a movimentação " +
            "antes de realizar outra tentativa."
        )
    }

    const data = await response.json()
        .catch(() => null)

    if (!response.ok) {
        if (
            [400, 401, 403, 404, 409].includes(
                response.status
            )
        ) {
            throw new Error(
                data?.message ||
                "Movimentação não autorizada."
            )
        }

        throw unknownMovementResult(
            "O servidor não confirmou o resultado. " +
            "Não repita a movimentação sem conferir o estoque."
        )
    }

    const movement = data?.movement

    const expectedChange =
        direction === "in"
            ? quantity
            : -quantity

    if (
        !movement ||
        !validId(String(movement._id || "")) ||
        String(movement.store) !== storeId ||
        String(movement.storeProduct) !== storeProductId ||
        movement.type !== type ||
        movement.direction !== direction ||
        movement.quantity !== quantity ||
        !validQuantity(data.stockBefore) ||
        !validQuantity(data.stockAfter) ||
        movement.stockBefore !== data.stockBefore ||
        movement.stockAfter !== data.stockAfter ||
        data.stockAfter - data.stockBefore !== expectedChange
    ) {
        throw unknownMovementResult(
            "A resposta da movimentação não pôde ser validada. " +
            "Confira o estoque antes de tentar novamente."
        )
    }

    return data
}

// =====================================
// HISTÓRICO DE MOVIMENTAÇÕES
// =====================================

async function getMovements({
    storeId,
    page = 1,
    limit = 25,
    type = "",
    storeProductId = "",
    signal
}) {
    const validId = value =>
        typeof value === "string" &&
        /^[a-f0-9]{24}$/i.test(value)

    const types = [
        "purchase",
        "sale",
        "adjustment",
        "loss",
        "return"
    ]

    if (
        !validId(storeId) ||
        (
            storeProductId &&
            !validId(storeProductId)
        ) ||
        (
            type &&
            !types.includes(type)
        ) ||
        !Number.isSafeInteger(page) ||
        page < 1 ||
        page > 10000 ||
        !Number.isSafeInteger(limit) ||
        limit < 1 ||
        limit > 100
    ) {
        throw new Error(
            "Filtros de movimentação inválidos."
        )
    }

    const token = sessionStorage.getItem("jwt")

    if (!token) {
        throw new Error(
            "Usuário não autenticado."
        )
    }

    const params = new URLSearchParams({
        storeId,
        page: String(page),
        limit: String(limit)
    })

    if (type) {
        params.set("type", type)
    }

    if (storeProductId) {
        params.set(
            "storeProductId",
            storeProductId
        )
    }

    const timeout = AbortSignal.timeout(20000)

    const response = await fetch(
        `${BASE_URL}/stock-movements?${params}`,
        {
            cache: "no-store",

            signal: signal
                ? AbortSignal.any([signal, timeout])
                : timeout,

            headers: {
                Authorization: `Bearer ${token}`
            }
        }
    )

    const data = await response.json()
        .catch(() => null)

    if (!response.ok) {
        throw new Error(
            data?.message ||
            "Não foi possível consultar as movimentações."
        )
    }

    if (
        String(data?.storeId) !== storeId ||
        data.page !== page ||
        data.limit !== limit ||
        typeof data.hasMore !== "boolean" ||
        !Array.isArray(data.items) ||
        data.items.length > limit ||
        (
            data.hasMore &&
            data.items.length !== limit
        )
    ) {
        throw new Error(
            "Histórico de movimentações inválido."
        )
    }

    const ids = new Set()

    for (const item of data.items) {
        if (
            !item ||
            !validId(String(item._id || "")) ||
            ids.has(item._id) ||
            String(item.store) !== storeId ||
            !validId(String(item.storeProduct || "")) ||
            !types.includes(item.type) ||
            !["in", "out"].includes(item.direction) ||
            !Number.isFinite(item.quantity) ||
            item.quantity <= 0 ||
            !Number.isFinite(item.stockBefore) ||
            item.stockBefore < 0 ||
            !Number.isFinite(item.stockAfter) ||
            item.stockAfter < 0 ||
            !Number.isFinite(Date.parse(item.createdAt)) ||
            (type && item.type !== type) ||
            (
                storeProductId &&
                String(item.storeProduct) !== storeProductId
            )
        ) {
            throw new Error(
                "Movimentação inconsistente no histórico."
            )
        }

        ids.add(item._id)
    }

    return data
}

// =====================================
// CONFIRMAR INVENTÁRIO FÍSICO
// =====================================

async function applyInventoryCount({
    storeId,
    items,
    reason = ""
}) {
    const validId = value =>
        typeof value === "string" &&
        /^[a-f0-9]{24}$/i.test(value)

    if (
        !validId(storeId) ||
        !Array.isArray(items) ||
        items.length < 1 ||
        items.length > 100 ||
        typeof reason !== "string" ||
        reason.length > 300
    ) {
        throw new Error(
            "Dados da conferência inválidos."
        )
    }

    const ids = new Set()

    for (const item of items) {
        if (
            !item ||
            !validId(item.storeProductId) ||
            ids.has(item.storeProductId) ||
            !validQuantity(item.expectedStock) ||
            !validQuantity(item.expectedReservedStock) ||
            !validQuantity(item.countedStock) ||
            item.expectedReservedStock > item.expectedStock ||
            item.countedStock < item.expectedReservedStock ||
            typeof item.expectedUpdatedAt !== "string" ||
            !Number.isFinite(
                Date.parse(item.expectedUpdatedAt)
            ) ||
            new Date(item.expectedUpdatedAt).toISOString() !==
                item.expectedUpdatedAt
        ) {
            throw new Error(
                "Existem produtos inválidos na conferência."
            )
        }

        ids.add(item.storeProductId)
    }

    const token = sessionStorage.getItem("jwt")

    if (!token) {
        throw new Error(
            "Usuário não autenticado."
        )
    }

    let response

    try {
        response = await fetch(
            `${BASE_URL}/stock-movements/store/${encodeURIComponent(storeId)}/inventory-count`,
            {
                method: "POST",
                cache: "no-store",

                signal:
                    AbortSignal.timeout(90000),

                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    items,
                    reason: reason.trim()
                })
            }
        )
    } catch {
        throw unknownMovementResult(
            "Não foi possível confirmar o resultado " +
            "do inventário. Consulte o histórico antes " +
            "de realizar uma nova conferência."
        )
    }

    const data = await response.json()
        .catch(() => null)

    if (!response.ok) {
        if (
            [400, 401, 403, 404, 409].includes(
                response.status
            )
        ) {
            const error = new Error(
                data?.message ||
                "Não foi possível confirmar o inventário."
            )

            error.status = response.status

            error.conflict =
                response.status === 409

            error.storeProductId =
                data?.storeProductId || null

            throw error
        }

        throw unknownMovementResult(
            "O resultado da conferência não foi confirmado. " +
            "Não repita a operação sem verificar o histórico."
        )
    }

    // =====================================
    // CONCILIAR RESPOSTA DO BACKEND
    // =====================================

    function invalidResponse() {
        return unknownMovementResult(
            "O servidor respondeu, mas o resultado " +
            "não pôde ser conciliado. Confira o estoque " +
            "e o histórico antes de continuar."
        )
    }

    if (
        String(data?.storeId) !== storeId ||
        typeof data.batchId !== "string" ||
        !data.batchId ||
        !Number.isFinite(
            Date.parse(data.completedAt)
        ) ||
        !Array.isArray(data.items) ||
        data.items.length !== items.length ||
        !data.summary
    ) {
        throw invalidResponse()
    }

    const expected = new Map(
        items.map(item => [
            item.storeProductId,
            item
        ])
    )

    const returnedIds = new Set()
    const movementIds = new Set()

    let adjusted = 0
    let unchanged = 0
    let totalAdded = 0
    let totalRemoved = 0

    for (const item of data.items) {
        const original =
            expected.get(item?.storeProductId)

        if (
            !original ||
            returnedIds.has(item.storeProductId) ||
            item.stockBefore !== original.expectedStock ||
            item.stockAfter !== original.countedStock ||
            item.countedStock !== original.countedStock ||
            item.reservedStock !== original.expectedReservedStock
        ) {
            throw invalidResponse()
        }

        returnedIds.add(item.storeProductId)

        const difference =
            original.countedStock -
            original.expectedStock

        if (item.difference !== difference) {
            throw invalidResponse()
        }

        if (difference === 0) {
            if (
                item.status !== "unchanged" ||
                item.movementId !== null
            ) {
                throw invalidResponse()
            }

            unchanged += 1

        } else {
            if (
                item.status !== "adjusted" ||
                !validId(item.movementId) ||
                movementIds.has(item.movementId)
            ) {
                throw invalidResponse()
            }

            movementIds.add(item.movementId)

            adjusted += 1
            totalAdded += Math.max(difference, 0)
            totalRemoved += Math.max(-difference, 0)
        }
    }

    if (
        !validQuantity(totalAdded) ||
        !validQuantity(totalRemoved) ||
        data.summary.countedProducts !== items.length ||
        data.summary.adjustedProducts !== adjusted ||
        data.summary.unchangedProducts !== unchanged ||
        data.summary.totalAdded !== totalAdded ||
        data.summary.totalRemoved !== totalRemoved
    ) {
        throw invalidResponse()
    }

    return data
}

const inventoryApi = {
    getInventory,
    createMovement,
    getMovements,
    applyInventoryCount
}

export default inventoryApi
