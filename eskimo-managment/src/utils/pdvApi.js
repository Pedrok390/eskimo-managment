import { API_BASE_URL, PDV_TEST_ENABLED as CONFIG_PDV_TEST_ENABLED } from "../config/environment.js";


const BASE_URL = (
    API_BASE_URL
).replace(/\/+$/, "")

const SALE_TIMEOUT = 30000
const RECEIPT_TIMEOUT = 15000

export const PDV_TEST_ENABLED =
    CONFIG_PDV_TEST_ENABLED

// =====================================
// REQUISIÇÕES AUTENTICADAS
// =====================================

async function request(path, {
    method = "GET",
    body,
    signal
} = {}) {
    const token = sessionStorage.getItem("jwt")

    if (!token) {
        throw new Error("Usuário não autenticado")
    }

    const response = await fetch(
        `${BASE_URL}${path}`,
        {
            method,
            signal,
            cache: "no-store",

            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`
            },

            body: body === undefined
                ? undefined
                : JSON.stringify(body)
        }
    )

    const data = await response.json()
        .catch(() => null)

    if (!response.ok) {
        const error = new Error(
            data?.message ||
            "Não foi possível concluir a operação"
        )

        error.status = response.status
        error.data = data

        throw error
    }

    return data
}

// =====================================
// CALCULAR CARRINHO
// =====================================

async function calculateCart({
    storeId,
    cashRegisterId,
    cashSessionId,
    items,
    manualDiscountCents = 0,
    manualSurchargeCents = 0,
    signal
}) {
    const data = await request(
        "/cart/pdv/calculate",
        {
            method: "POST",
            signal,

            body: {
                storeId,
                cashRegisterId,
                cashSessionId,
                items,
                manualDiscountCents,
                manualSurchargeCents
            }
        }
    )

    if (
        !Array.isArray(data?.items) ||
        !Number.isFinite(data.total) ||
        data.total < 0
    ) {
        throw new Error(
            "Resposta do carrinho inválida"
        )
    }

    return data
}

// =====================================
// VALIDAR VENDA
// =====================================

function validateSaleResponse(data, payload) {
    const sale = data?.sale

    if (
        !sale?._id ||
        !sale.orderId ||
        sale.requestId !== payload.requestId ||
        String(sale.storeId) !==
            String(payload.storeId) ||
        String(sale.cashRegisterId) !==
            String(payload.cashRegisterId) ||
        String(sale.cashSessionId) !==
            String(payload.cashSessionId) ||
        sale.saleType !== payload.saleType ||
        sale.totalInCents !==
            payload.expectedTotalInCents ||
        sale.environment !== "test" ||
        sale.status !== "completed"
    ) {
        throw new Error(
            "O resultado da venda não pôde ser validado."
        )
    }

    return sale
}

// =====================================
// REGISTRAR VENDA
// =====================================

async function createSale(payload) {
    if (!PDV_TEST_ENABLED) {
        throw new Error(
            "Registro de vendas de teste desabilitado."
        )
    }

    const data = await request(
        "/pdv/sales",
        {
            method: "POST",
            body: payload,

            signal: AbortSignal.timeout(
                payload.saleType === "fiscal"
                    ? 90000
                    : SALE_TIMEOUT
            )
        }
    )

    return validateSaleResponse(
        data,
        payload
    )
}

// =====================================
// RECUPERAR VENDA
// =====================================

async function getSaleByRequestId(payload) {
    const storeId = encodeURIComponent(
        payload.storeId
    )

    const requestId = encodeURIComponent(
        payload.requestId
    )

    const data = await request(
        `/pdv/sales/store/${storeId}/${requestId}`,
        {
            signal: AbortSignal.timeout(
                SALE_TIMEOUT
            )
        }
    )

    return validateSaleResponse(
        data,
        payload
    )
}

// =====================================
// CONSULTAR ÚLTIMA COMPRA
// =====================================

async function getLastReceipt({
    storeId,
    cashRegisterId,
    cashSessionId,
    signal
}) {
    if (
        !storeId ||
        !cashRegisterId ||
        !cashSessionId
    ) {
        throw new Error(
            "Sessão de caixa não identificada."
        )
    }

    const path =
        `/pdv/sales/store/${encodeURIComponent(storeId)}` +
        `/register/${encodeURIComponent(cashRegisterId)}` +
        `/session/${encodeURIComponent(cashSessionId)}/last`

    const timeoutSignal =
        AbortSignal.timeout(RECEIPT_TIMEOUT)

    const requestSignal = signal
        ? AbortSignal.any([
            signal,
            timeoutSignal
        ])
        : timeoutSignal

    const data = await request(path, {
        signal: requestSignal
    })

    const receipt = data?.receipt

    if (
        !receipt?.saleId ||
        !receipt.orderId ||
        receipt.environment !== "test" ||
        receipt.documentType !== "non_fiscal_receipt" ||
        String(receipt.store?._id) !==
            String(storeId) ||
        String(receipt.cashRegister?._id) !==
            String(cashRegisterId) ||
        String(receipt.cashSessionId) !==
            String(cashSessionId) ||
        !Array.isArray(receipt.items) ||
        !receipt.items.length ||
        !Array.isArray(receipt.payments) ||
        !receipt.payments.length ||
        !Number.isSafeInteger(
            receipt.totals?.totalInCents
        ) ||
        receipt.totals.totalInCents <= 0 ||
        !Number.isFinite(
            new Date(receipt.createdAt).getTime()
        )
    ) {
        throw new Error(
            "Comprovante inválido ou incompatível com o caixa."
        )
    }

    return receipt
}

// =====================================
// IDENTIFICAR AMBIENTE
// =====================================

function getEnvironmentKey() {
    return BASE_URL
}

async function recoverFiscalPreview(payload) {

    if (!PDV_TEST_ENABLED) {

        throw new Error(
            "Registro de vendas de teste desabilitado."
        )
    }

    const storeId = encodeURIComponent(
        payload.storeId
    )

    const requestId = encodeURIComponent(
        payload.requestId
    )

    const path =
        "/pdv/sales/store/" + storeId +
        "/" + requestId + "/fiscal-preview"

    const data = await request(path, {

        method: "POST",

        signal: AbortSignal.timeout(90000)
    })

    const sale = validateSaleResponse(
        data,
        payload
    )

    const preview = sale.fiscalPreview

    if (

        !preview ||

        !["pending", "signed_offline"].includes(
            preview.status
        ) ||

        preview.experimental !== true ||

        preview.authorized !== false ||

        preview.transmitted !== false

    ) {

        throw new Error(
            "Resultado fiscal experimental inválido."
        )
    }

    return sale
}

const pdvApi = {

    recoverFiscalPreview,
    calculateCart,
    createSale,
    getSaleByRequestId,
    getLastReceipt,
    getEnvironmentKey
}

export default pdvApi
