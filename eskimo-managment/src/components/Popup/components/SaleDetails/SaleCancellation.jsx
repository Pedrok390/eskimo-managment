
import { useRef, useState } from "react"

import salesHistoryApi from "../../../../utils/salesHistoryApi"

// =====================================
// FORMATAÇÃO
// =====================================

function money(cents) {
    if (!Number.isSafeInteger(cents)) {
        return "—"
    }

    return (cents / 100).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    })
}

// =====================================
// RESTRIÇÕES DE CANCELAMENTO
// =====================================

export function getCancellationRestriction(
    sale,
    currentUser
) {
    if (currentUser?.role !== "owner") {
        return "Somente proprietários podem cancelar vendas."
    }

    if (!sale) {
        return "Venda não localizada."
    }

    if (sale.environment !== "test") {
        return "Cancelamento disponível apenas em testes."
    }

    if (
        sale.channel !== "store" ||
        !sale.pdvSaleId ||
        sale.legacy
    ) {
        return "Venda incompatível com o cancelamento atual."
    }

    if (
        sale.status !== "completed" ||
        sale.paymentStatus !== "paid"
    ) {
        return "A venda não está em situação válida para cancelamento."
    }

    if (
        sale.fiscal?.issued !== false ||
        sale.fiscal?.number
    ) {
        return "Vendas com nota emitida exigem tratamento fiscal."
    }

    if (
        !Array.isArray(sale.payments) ||
        !sale.payments.length ||
        sale.payments.some(payment =>
            payment.method !== "cash" ||
            payment.status !== "approved" ||
            payment.processingMode !== "manual" ||
            payment.refundedInCents !== 0
        )
    ) {
        return "Nesta etapa, somente pagamentos manuais em dinheiro são aceitos."
    }

    const totalPaid = sale.payments.reduce(
        (total, payment) =>
            total + payment.amountInCents,
        0
    )

    if (
        !Number.isSafeInteger(sale.totalInCents) ||
        sale.totalInCents <= 0 ||
        totalPaid !== sale.totalInCents
    ) {
        return "Os valores da venda precisam ser conferidos."
    }

    return ""
}

// =====================================
// FORMULÁRIO
// =====================================

export default function SaleCancellation({
    sale,
    storeId,
    currentUser,
    onBack,
    onBusyChange,
    onSaleChanged
}) {
    const [reason, setReason] = useState("")

    const [refundConfirmed, setRefundConfirmed] =
        useState(false)

    const [stockReturnConfirmed, setStockReturnConfirmed] =
        useState(false)

    const [busy, setBusy] = useState(false)

    const [error, setError] = useState("")

    const [result, setResult] = useState(null)

    const [uncertain, setUncertain] = useState(false)

    const [checked, setChecked] = useState(false)

    const lockRef = useRef(false)

    const restriction = getCancellationRestriction(
        sale,
        currentUser
    )

    const canSubmit =
        !busy &&
        !result &&
        !uncertain &&
        !restriction &&
        reason.trim().length >= 3 &&
        reason.trim().length <= 500 &&
        refundConfirmed &&
        stockReturnConfirmed

    // =====================================
    // CONTROLAR OPERAÇÃO
    // =====================================

    function startOperation() {
        if (lockRef.current) return false

        lockRef.current = true

        setBusy(true)

        onBusyChange?.(true)

        return true
    }

    function finishOperation() {
        lockRef.current = false

        setBusy(false)

        onBusyChange?.(false)
    }

    // =====================================
    // REGISTRAR CANCELAMENTO
    // =====================================

    async function handleSubmit(event) {
        event.preventDefault()

        if (!canSubmit || !startOperation()) {
            return
        }

        setError("")
        setChecked(false)

        try {
            // Consultar novamente antes de cancelar,
            // evitando usar uma situação antiga.

            const latestSale =
                await salesHistoryApi.getSaleDetails({
                    storeId,
                    orderId: sale.orderId
                })

            if (
                latestSale.status === "cancelled"
            ) {
                setResult({
                    recovered: true
                })

                onSaleChanged?.(latestSale)

                return
            }

            const latestRestriction =
                getCancellationRestriction(
                    latestSale,
                    currentUser
                )

            if (
                latestRestriction ||
                latestSale.totalInCents !==
                    sale.totalInCents
            ) {
                setError(
                    latestRestriction ||
                    "Os dados da venda foram alterados."
                )

                setUncertain(true)

                onSaleChanged?.(latestSale)

                return
            }

            // O backend protege contra cancelamento
            // duplicado e verifica a sessão de caixa.

            const response =
                await salesHistoryApi.cancelSale({
                    storeId,
                    orderId: sale.orderId,
                    reason,
                    refundConfirmed,
                    stockReturnConfirmed
                })

            setResult(response)

            setUncertain(false)

            // Atualizar o histórico imediatamente.
            // A venda original continua registrada.

            onSaleChanged?.()

        } catch (error) {

            setUncertain(true)

            setError(
                error.name === "TimeoutError" ||
                error.name === "AbortError"
                    ? "O resultado da operação não foi confirmado. Consulte a situação da venda."
                    : error.message ||
                        "Não foi possível confirmar o cancelamento."
            )

        } finally {

            finishOperation()

        }
    }

    // =====================================
    // CONFERIR RESULTADO INDETERMINADO
    // =====================================

    async function checkStatus() {
        if (!startOperation()) return

        setError("")
        setChecked(false)

        try {
            const latestSale =
                await salesHistoryApi.getSaleDetails({
                    storeId,
                    orderId: sale.orderId
                })

            setChecked(true)

            if (
                latestSale.status === "cancelled" &&
                latestSale.paymentStatus === "refunded"
            ) {
                setResult({
                    recovered: true
                })

                setUncertain(false)

                onSaleChanged?.(latestSale)

                return
            }

            onSaleChanged?.(latestSale)

            setError(
                "A consulta ainda não confirmou o cancelamento. " +
                "Não repita nenhuma devolução de dinheiro ou produtos."
            )

        } catch (error) {

            setError(
                error.message ||
                "Não foi possível consultar a situação."
            )

        } finally {

            finishOperation()

        }
    }

    // =====================================
    // RESULTADO CONFIRMADO
    // =====================================

    if (result) {
        return (
            <section className="sale-cancellation">

                <div
                    className="sale-cancellation__success"
                    role="status"
                >

                    <h3>Venda cancelada</h3>

                    <p>
                        {result.alreadyCancelled ||
                            result.recovered
                            ? "O cancelamento já está registrado no sistema."
                            : "Cancelamento registrado com sucesso."}
                    </p>

                    {result.cancellation && (

                        <>

                            <strong>
                                {money(
                                    result.cancellation.refundInCents
                                )}
                            </strong>

                            <p>
                                Devolução simulada em dinheiro.
                            </p>

                            <p>
                                Motivo: {
                                    result.cancellation.reason
                                }
                            </p>

                            <p>
                                Produtos devolvidos: {
                                    result.cancellation.returnedItems
                                        ?.reduce(
                                            (total, item) =>
                                                total + item.quantity,
                                            0
                                        ) ?? "—"
                                } unidade(s).
                            </p>

                        </>

                    )}

                    <p>
                        A venda continuará disponível
                        no histórico.
                    </p>

                </div>

                <div className="sale-details__actions">

                    <button
                        type="button"
                        className="sales-history__button sales-history__button--primary"
                        onClick={onBack}
                    >
                        Voltar aos detalhes
                    </button>

                </div>

            </section>
        )
    }

    // =====================================
    // INTERFACE DE CANCELAMENTO
    // =====================================

    return (

        <form
            className="sale-cancellation"
            onSubmit={handleSubmit}
        >

            <section className="sale-details__section">

                <h3>
                    Venda #{sale.orderId.slice(-8).toUpperCase()}
                </h3>

                <span>Valor a devolver</span>

                <strong className="sale-cancellation__amount">

                    {money(sale.totalInCents)}

                </strong>

                <p>Forma de pagamento: Dinheiro</p>

                <p className="sale-details__notice">
                    Ambiente de testes. Nenhum pagamento
                    real será estornado por esta operação.
                </p>

            </section>

            {/* PRODUTOS */}

            <section className="sale-details__section">

                <h3>Produtos a devolver</h3>

                {sale.items.map((item, index) => (

                    <div
                        key={`${item.productId}-${index}`}
                        className="sale-details__total-line"
                    >

                        <span>{item.name}</span>

                        <strong>
                            {item.quantity} un.
                        </strong>

                    </div>

                ))}

            </section>

            {/* JUSTIFICATIVA */}

            <section className="sale-details__section">

                <label
                    className="sale-cancellation__label"
                    htmlFor="sale-cancellation-reason"
                >
                    Motivo do cancelamento *
                </label>

                <textarea
                    id="sale-cancellation-reason"
                    className="sale-cancellation__reason"
                    value={reason}
                    onChange={event =>
                        setReason(event.target.value)
                    }
                    disabled={busy || uncertain}
                    minLength={3}
                    maxLength={500}
                    rows={4}
                    placeholder="Informe o motivo do cancelamento..."
                    required
                />

                <small className="sale-cancellation__counter">
                    {reason.length}/500
                </small>

                <label className="sale-cancellation__check">

                    <input
                        type="checkbox"
                        checked={refundConfirmed}
                        disabled={busy || uncertain}
                        onChange={event =>
                            setRefundConfirmed(
                                event.target.checked
                            )
                        }
                        required
                    />

                    <span>
                        Confirmo a devolução simulada
                        do dinheiro ao cliente.
                    </span>

                </label>

                <label className="sale-cancellation__check">

                    <input
                        type="checkbox"
                        checked={stockReturnConfirmed}
                        disabled={busy || uncertain}
                        onChange={event =>
                            setStockReturnConfirmed(
                                event.target.checked
                            )
                        }
                        required
                    />

                    <span>
                        Confirmo que todos os produtos
                        estão em condições de retornar
                        ao estoque.
                    </span>

                </label>

            </section>

            <p className="sale-cancellation__warning">
                O cancelamento é definitivo.
                A sessão original do caixa deverá
                estar aberta e será validada pelo servidor.
            </p>

            {restriction && (

                <p className="sales-history__notice">
                    {restriction}
                </p>

            )}

            {error && (

                <div
                    className="sales-history__error"
                    role="alert"
                >
                    {error}
                </div>

            )}

            {uncertain && (

                <section className="sale-details__section">

                    <p>
                        Não execute outra devolução.
                        Consulte primeiro o registro da venda.
                    </p>

                    <button
                        type="button"
                        className="sales-history__button"
                        disabled={busy}
                        onClick={checkStatus}
                    >
                        {busy
                            ? "Consultando..."
                            : "Consultar situação da venda"}
                    </button>

                    {checked && (

                        <small>
                            Consulta realizada.
                            Caso o cancelamento não esteja
                            registrado, confira o resultado
                            no servidor antes de iniciar
                            outra operação.
                        </small>

                    )}

                </section>

            )}

            {/* AÇÕES */}

            <div className="sale-details__actions">

                <button
                    type="button"
                    className="sales-history__button"
                    disabled={busy}
                    onClick={onBack}
                >
                    Voltar aos detalhes
                </button>

                <button
                    type="submit"
                    className="sales-history__button sale-cancellation__submit"
                    disabled={!canSubmit}
                >
                    {busy
                        ? "Processando..."
                        : "Confirmar cancelamento"}
                </button>

            </div>

        </form>

    )
}
