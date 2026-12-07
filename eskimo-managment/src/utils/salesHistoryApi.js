
const BASE_URL = (
    import.meta.env.VITE_API_URL ||
    "http://localhost:3000"
).replace(/\/+$/, "")

// =====================================
// REQUISIÇÕES AUTENTICADAS
// =====================================

async function request(
    path,
    {
        method = "GET",
        body,
        signal,
        timeoutMs = 15000
    } = {}
) {
    const token = localStorage.getItem("jwt")

    if (!token) {
        throw new Error("Usuário não autenticado.")
    }

    const timeout = AbortSignal.timeout(timeoutMs)

    const requestSignal = signal
        ? AbortSignal.any([signal, timeout])
        : timeout

    const headers = {
        Authorization: `Bearer ${token}`
    }

    if (body !== undefined) {
        headers["Content-Type"] = "application/json"
    }

    const response = await fetch(
        `${BASE_URL}${path}`,
        {
            method,

            cache: "no-store",

            signal: requestSignal,

            headers,

            ...(body !== undefined
                ? { body: JSON.stringify(body) }
                : {})
        }
    )

    const data = await response.json()
        .catch(() => null)

    if (!response.ok) {
        const error = new Error(
            data?.message ||
            "Não foi possível realizar a operação."
        )

        error.status = response.status
        error.data = data

        throw error
    }

    if (!data) {
        throw new Error("Resposta do servidor inválida.")
    }

    return data
}

// =====================================
// HISTÓRICO DE VENDAS
// =====================================

async function getHistory({
    storeId,
    date,
    channel = "all",
    page = 1,
    limit = 50,
    signal
}) {
    const params = new URLSearchParams({
        date,
        channel,
        page: String(page),
        limit: String(limit)
    })

    const data = await request(
        `/pdv/sales/store/${encodeURIComponent(storeId)}/history?${params}`,
        { signal }
    )

    if (
        !Array.isArray(data.sales) ||
        !data.pagination ||
        data.date !== date ||
        String(data.store?._id) !== String(storeId)
    ) {
        throw new Error("Histórico de vendas inválido.")
    }

    return data
}

// =====================================
// DETALHES DE UMA VENDA
// =====================================

async function getSaleDetails({
    storeId,
    orderId,
    signal
}) {
    const data = await request(
        `/pdv/sales/store/${encodeURIComponent(storeId)}/history/${encodeURIComponent(orderId)}`,
        { signal }
    )

    const sale = data.sale

    if (
        !sale ||
        sale.orderId !== orderId ||
        !Array.isArray(sale.items) ||
        !Array.isArray(sale.payments) ||
        !sale.totals
    ) {
        throw new Error("Detalhes da venda inválidos.")
    }

    return sale
}

// =====================================
// CANCELAR VENDA
// =====================================

async function cancelSale({
    storeId,
    orderId,
    reason,
    refundConfirmed,
    stockReturnConfirmed
}) {
    const normalizedReason =
        typeof reason === "string"
            ? reason.trim()
            : ""

    if (
        normalizedReason.length < 3 ||
        normalizedReason.length > 500
    ) {
        throw new Error(
            "Informe um motivo entre 3 e 500 caracteres."
        )
    }

    if (
        refundConfirmed !== true ||
        stockReturnConfirmed !== true
    ) {
        throw new Error(
            "Confirme a devolução do dinheiro e dos produtos."
        )
    }

    const data = await request(
        `/pdv/sales/store/${encodeURIComponent(storeId)}/history/${encodeURIComponent(orderId)}/cancel`,
        {
            method: "POST",

            timeoutMs: 30000,

            body: {
                reason: normalizedReason,
                refundConfirmed,
                stockReturnConfirmed
            }
        }
    )

    if (
        data.cancellation?.orderId !== orderId ||
        data.cancellation?.status !== "cancelled" ||
        !data.cancellation?.cancellationId ||
        data.cancellation?.environment !== "test" ||
        !Number.isSafeInteger(
            data.cancellation?.refundInCents
        )
    ) {
        throw new Error(
            "Não foi possível confirmar a resposta do cancelamento."
        )
    }

    return data
}

// =====================================
// EXPORTAR API
// =====================================

const salesHistoryApi = {
    getHistory,
    getSaleDetails,
    cancelSale
}

export default salesHistoryApi
