
import {
    useEffect,
    useRef,
    useState
} from "react"

import pdvApi from "./pdvApi"

// =====================================
// CONFIGURAÇÕES
// =====================================

const CALCULATION_DELAY = 1000
const REQUEST_TIMEOUT = 10000

// Reutilizar uma conferência recente ao
// abrir o formulário de pagamentos.

const CONFIRMATION_MAX_AGE = 5000

// =====================================
// VALORES MONETÁRIOS
// =====================================

export function toCents(value) {
    if (
        typeof value !== "number" ||
        !Number.isFinite(value)
    ) {
        return null
    }

    const cents = Math.round(value * 100)

    return Number.isSafeInteger(cents) &&
        cents >= 0 &&
        Math.abs(value * 100 - cents) < 0.000001
            ? cents
            : null
}

// =====================================
// CALCULAR PRÉVIA LOCAL
// =====================================

export function buildCartPreview(cart, productMap) {
    let originalSubtotal = 0

    const items = []

    for (const item of cart) {
        const record = productMap.get(item.productId)

        if (
            !record ||
            !Number.isSafeInteger(item.quantity) ||
            item.quantity < 1
        ) {
            return null
        }

        const unitPriceInCents = toCents(record.price)

        if (unitPriceInCents === null) {
            return null
        }

        const subtotalInCents =
            unitPriceInCents * item.quantity

        if (!Number.isSafeInteger(subtotalInCents)) {
            return null
        }

        originalSubtotal += subtotalInCents

        if (!Number.isSafeInteger(originalSubtotal)) {
            return null
        }

        items.push({
            product: item.productId,

            name: record.product?.name ||
                "Produto indisponível",

            quantity: item.quantity,

            unitPrice: unitPriceInCents / 100,

            subtotal: subtotalInCents / 100
        })
    }

    // A prévia não calcula promoções.
    // O desconto será confirmado pelo servidor.

    return {
        items,
        originalSubtotal: originalSubtotal / 100,

        promotionDiscount: null,

        total: originalSubtotal / 100,

        estimated: true
    }
}

// =====================================
// VALIDAR RESPOSTA DO BACKEND
// =====================================

function validateCalculation(response) {
    if (
        !response ||
        !Array.isArray(response.items) ||
        toCents(response.total) === null ||
        toCents(response.originalSubtotal) === null ||
        toCents(response.promotionDiscount) === null
    ) {
        throw new Error(
            "O servidor retornou um cálculo inválido."
        )
    }

    return response
}

function abortError() {
    return new DOMException(
        "O carrinho foi atualizado.",
        "AbortError"
    )
}

// =====================================
// HOOK DE CÁLCULO DO CARRINHO
// =====================================

export default function useCartCalculation({
    storeId,
    cashRegisterId,
    cashSessionId,
    cartKey,
    catalog,
    enabled,
    revision = 0,
    manualDiscountCents = 0,
    manualSurchargeCents = 0
}) {
    const key = JSON.stringify([
        storeId,
        cashRegisterId,
        cashSessionId,
        revision,
        cartKey,
        manualDiscountCents,
        manualSurchargeCents
    ])

    const scopeRef = useRef(null)

    const [state, setState] = useState(null)

    const hasItems = cartKey !== "[]"

    // =====================================
    // CICLO DE VIDA DO CÁLCULO
    // =====================================

    useEffect(() => {
        if (!enabled || !hasItems) {
            scopeRef.current = null

            return
        }

        const controller = new AbortController()

        const scope = {
            key,
            catalog,
            controller,

            timer: null,

            pending: null,

            result: null,

            checkedAt: 0,

            request: null
        }

        scopeRef.current = scope

        function isCurrent() {
            return (
                scopeRef.current === scope &&
                !controller.signal.aborted
            )
        }

        function publish(status, data, error = "") {
            if (!isCurrent()) return

            setState({
                scope,
                key,
                catalog,
                status,
                data,
                error
            })
        }

        publish("pending", null)

        // =====================================
        // EXECUTAR CONSULTA
        // =====================================

        function request(allowRecent = false) {
            window.clearTimeout(scope.timer)

            if (!isCurrent()) {
                return Promise.reject(abortError())
            }

            // Compartilhar uma consulta em andamento.

            if (scope.pending) {
                return scope.pending
            }

            // Se o operador acabou de conferir
            // o valor, não consultar novamente.

            if (
                allowRecent &&
                scope.result &&
                Date.now() - scope.checkedAt <=
                    CONFIRMATION_MAX_AGE
            ) {
                return Promise.resolve(scope.result)
            }

            scope.result = null
            scope.checkedAt = 0

            publish("pending", null)

            const timeoutSignal =
                AbortSignal.timeout(REQUEST_TIMEOUT)

            const signal = AbortSignal.any([
                controller.signal,
                timeoutSignal
            ])

            const task = Promise.resolve()

                .then(() => {

                    if (!isCurrent()) {
                        throw abortError()
                    }

                    return pdvApi.calculateCart({
                        storeId,
                        cashRegisterId,
                        cashSessionId,

                        items: JSON.parse(cartKey),

                        manualDiscountCents,

                        manualSurchargeCents,

                        signal
                    })
                })

                .then(response => {

                    if (!isCurrent()) {
                        throw abortError()
                    }

                    if (timeoutSignal.aborted) {
                        throw new Error(
                            "Tempo limite do cálculo excedido."
                        )
                    }

                    const calculation =
                        validateCalculation(response)

                    if (
                        toCents(
                            calculation.manualDiscount
                        ) !== manualDiscountCents ||

                        toCents(
                            calculation.manualSurcharge
                        ) !== manualSurchargeCents ||

                        toCents(calculation.subtotal) -
                            manualDiscountCents +
                            manualSurchargeCents !==
                                toCents(calculation.total)
                    ) {
                        throw new Error(
                            "Os ajustes da venda não foram confirmados."
                        )
                    }

                    scope.result = calculation
                    scope.checkedAt = Date.now()

                    publish(
                        "ready",
                        calculation
                    )

                    return calculation
                })

                .catch(error => {

                    if (!isCurrent()) {
                        throw abortError()
                    }

                    const message = timeoutSignal.aborted
                        ? "Tempo limite do cálculo excedido."
                        : error.message ||
                            "Não foi possível calcular a venda."

                    publish(
                        "error",
                        null,
                        message
                    )

                    throw new Error(message)
                })

                .finally(() => {

                    if (scope.pending === task) {
                        scope.pending = null
                    }
                })

            scope.pending = task

            return task
        }

        scope.request = request

        // =====================================
        // AGRUPAR ALTERAÇÕES DO CARRINHO
        // =====================================

        scope.timer = window.setTimeout(() => {

            request().catch(() => {
                // Os erros são disponibilizados
                // no estado do hook.
            })

        }, CALCULATION_DELAY)

        return () => {

            window.clearTimeout(scope.timer)

            controller.abort()

            if (scopeRef.current === scope) {
                scopeRef.current = null
            }
        }

    }, [
        key,
        catalog,
        enabled,
        hasItems,
        storeId,
        cashRegisterId,
        cashSessionId,
        cartKey,
        manualDiscountCents,
        manualSurchargeCents
    ])

    // =====================================
    // CONFERIR ANTES DOS PAGAMENTOS
    // =====================================

    async function confirm() {
        const scope = scopeRef.current

        if (
            !enabled ||
            !hasItems ||
            !scope ||
            scope.key !== key ||
            scope.catalog !== catalog ||
            scope.controller.signal.aborted
        ) {
            throw new Error(
                "Aguarde a atualização do carrinho."
            )
        }

        // Antecipar a consulta agendada,
        // compartilhar uma consulta em andamento
        // ou reutilizar uma conferência recente.

        const calculation = await scope.request(true)

        if (
            scopeRef.current !== scope ||
            scope.controller.signal.aborted
        ) {
            throw abortError()
        }

        return calculation
    }

    // =====================================
    // EXPOR SOMENTE O RESULTADO ATUAL
    // =====================================

    const current =
        enabled &&
        hasItems &&
        state?.key === key &&
        state?.catalog === catalog &&
        state?.scope === scopeRef.current

    return {
        key,

        calculation:
            current && state.status === "ready"
                ? state.data
                : null,

        loading:
            enabled &&
            hasItems &&
            (
                !current ||
                state.status === "pending"
            ),

        error:
            current && state.status === "error"
                ? state.error
                : "",

        confirm
    }
}
