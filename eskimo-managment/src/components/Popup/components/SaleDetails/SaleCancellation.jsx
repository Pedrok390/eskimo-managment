
import { useRef, useState } from "react"

import {
    getFiscalCancellationView
} from "../../../../utils/fiscalCancellationView"

import salesHistoryApi from
    "../../../../utils/salesHistoryApi"

// =====================================
// CONFIGURAÇÕES
// =====================================

const METHODS = {
    cash: "Dinheiro",
    pix: "Pix",
    credit: "Crédito",
    debit: "Débito",
    voucher: "Voucher"
}

const ALLOWED_METHODS = Object.keys(METHODS)

const ALLOWED_ROLES = [
    "owner",
    "employee"
]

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

function validId(value) {
    return typeof value === "string" &&
        /^[a-f0-9]{24}$/i.test(value)
}

// =====================================
// RESTRIÇÕES DE CANCELAMENTO
// =====================================

export function getCancellationRestriction(
    sale,
    currentUser
) {
    if (
        !ALLOWED_ROLES.includes(
            currentUser?.role
        )
    ) {
        return "Usuário sem permissão para cancelar vendas."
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

        getFiscalCancellationView(
            sale
        ).requiresFiscalReview

    ) {
        return "Vendas com nota emitida ou situação fiscal desconhecida exigem tratamento específico."
    }

    if (
        !Array.isArray(sale.items) ||
        !sale.items.length ||
        !Array.isArray(sale.payments) ||
        !sale.payments.length ||
        sale.payments.length > 20
    ) {
        return "Produtos ou pagamentos indisponíveis."
    }

    if (
        sale.payments.some(payment =>
            !validId(payment.paymentId) ||
            !ALLOWED_METHODS.includes(payment.method) ||
            payment.status !== "approved" ||
            payment.processingMode !== "manual" ||
            payment.refundedInCents !== 0 ||
            !Number.isSafeInteger(payment.amountInCents) ||
            payment.amountInCents <= 0
        )
    ) {
        return "Existe um pagamento incompatível com o estorno manual."
    }

    const paymentIds = sale.payments.map(
        payment => payment.paymentId
    )

    if (
        new Set(paymentIds).size !==
        paymentIds.length
    ) {
        return "Existem pagamentos duplicados."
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
// IDENTIFICAR ALTERAÇÕES NA VENDA
// =====================================

function saleFingerprint(sale) {
    const payments = sale.payments
        .map(payment => ({
            paymentId: payment.paymentId,
            method: payment.method,
            amountInCents: payment.amountInCents,
            processingMode: payment.processingMode,
            terminalName: payment.terminalName,
            terminalOperator: payment.terminalOperator,
            installments: payment.installments
        }))
        .sort((a, b) =>
            String(a.paymentId).localeCompare(
                String(b.paymentId)
            )
        )

    const items = sale.items
        .map(item => ({
            productId: item.productId,
            quantity: item.quantity,
            subtotalInCents: item.subtotalInCents
        }))
        .sort((a, b) =>
            String(a.productId).localeCompare(
                String(b.productId)
            )
        )

    return JSON.stringify({
        orderId: sale.orderId,
        totalInCents: sale.totalInCents,
        cashSessionId: sale.cashSessionId,
        payments,
        items
    })
}

// =====================================
// FORMULÁRIO DE CANCELAMENTO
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

    const [
        confirmedPaymentIds,
        setConfirmedPaymentIds
    ] = useState([])

    const [
        stockReturnConfirmed,
        setStockReturnConfirmed
    ] = useState(false)

    const [busy, setBusy] = useState(false)

    const [error, setError] = useState("")

    const [result, setResult] = useState(null)

    const [uncertain, setUncertain] = useState(false)

    const lockRef = useRef(false)

    const restriction =
        getCancellationRestriction(
            sale,
            currentUser
        )

    const payments = sale.payments || []

    // =====================================
    // RESUMO FINANCEIRO
    // =====================================

    const cashRefund = payments
        .filter(payment =>
            payment.method === "cash"
        )
        .reduce(
            (total, payment) =>
                total + payment.amountInCents,
            0
        )

    const electronicRefund = payments
        .filter(payment =>
            payment.method !== "cash"
        )
        .reduce(
            (total, payment) =>
                total + payment.amountInCents,
            0
        )

    const confirmedTotal = payments
        .filter(payment =>
            confirmedPaymentIds.includes(
                payment.paymentId
            )
        )
        .reduce(
            (total, payment) =>
                total + payment.amountInCents,
            0
        )

    const allConfirmed =
        payments.length > 0 &&
        payments.every(payment =>
            confirmedPaymentIds.includes(
                payment.paymentId
            )
        )

    const canSubmit =
        !busy &&
        !result &&
        !uncertain &&
        !restriction &&
        reason.trim().length >= 3 &&
        reason.trim().length <= 500 &&
        allConfirmed &&
        stockReturnConfirmed

    // =====================================
    // CONFIRMAR PAGAMENTO INDIVIDUAL
    // =====================================

    function togglePayment(paymentId, checked) {
        if (
            busy ||
            uncertain ||
            restriction
        ) {
            return
        }

        setConfirmedPaymentIds(current =>
            checked
                ? [...new Set([
                    ...current,
                    paymentId
                ])]
                : current.filter(
                    id => id !== paymentId
                )
        )
    }

    // =====================================
    // CONTROLAR OPERAÇÃO
    // =====================================

    function startOperation() {
        if (lockRef.current) {
            return false
        }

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
    // CONFIRMAR CANCELAMENTO
    // =====================================

    async function handleSubmit(event) {
        event.preventDefault()

        if (
            !canSubmit ||
            !startOperation()
        ) {
            return
        }

        setError("")

        try {
            // Conferir novamente o estado
            // da venda antes do envio.

            const latestSale =
                await salesHistoryApi.getSaleDetails({
                    storeId,
                    orderId: sale.orderId
                })

            if (
                latestSale.status === "cancelled" &&
                latestSale.paymentStatus === "refunded"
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
                saleFingerprint(latestSale) !==
                    saleFingerprint(sale)
            ) {
                setUncertain(true)

                setError(
                    latestRestriction ||
                    "Os dados da venda foram alterados. Confira a operação antes de continuar."
                )

                return
            }

            const response =
                await salesHistoryApi.cancelSale({
                    storeId,

                    orderId: sale.orderId,

                    reason,

                    refundConfirmed: allConfirmed,

                    stockReturnConfirmed,

                    confirmedPaymentIds
                })

            setResult(response)

            setUncertain(false)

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
    // CONFERIR RESULTADO
    // =====================================

    async function checkStatus() {
        if (!startOperation()) {
            return
        }

        setError("")

        try {
            const latestSale =
                await salesHistoryApi.getSaleDetails({
                    storeId,
                    orderId: sale.orderId
                })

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

            setError(
                "O cancelamento ainda não foi confirmado. " +
                "Não repita nenhuma devolução externa. " +
                "Confira a operação antes de tentar novamente."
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
    // CANCELAMENTO CONFIRMADO
    // =====================================

    if (result) {
        const cancellation = result.cancellation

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

                    <strong>
                        {money(
                            cancellation?.refundInCents ??
                            sale.totalInCents
                        )}
                    </strong>

                    <p>
                        Estorno manual registrado
                        no ambiente de testes.
                    </p>

                    {cancellation && (

                        <>

                            <p>
                                Motivo: {cancellation.reason}
                            </p>

                            {Number.isSafeInteger(
                                cancellation.cashRefundInCents
                            ) && (

                                <p>
                                    Dinheiro: {
                                        money(
                                            cancellation.cashRefundInCents
                                        )
                                    }
                                </p>

                            )}

                            {Number.isSafeInteger(
                                cancellation.electronicRefundInCents
                            ) && (

                                <p>
                                    Pagamentos eletrônicos: {
                                        money(
                                            cancellation.electronicRefundInCents
                                        )
                                    }
                                </p>

                            )}

                            {Array.isArray(
                                cancellation.refunds
                            ) &&

                                cancellation.refunds.map(
                                    refund => (

                                        <p key={refund.paymentId}>

                                            {METHODS[refund.method] ||
                                                refund.method}

                                            {" — "}

                                            {money(refund.amountInCents)}

                                            {refund.terminalName &&
                                                ` — ${refund.terminalName}`}

                                        </p>

                                    )
                                )}

                            <p>
                                Produtos devolvidos: {
                                    cancellation.returnedItems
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
                        A venda original continuará
                        disponível no histórico.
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
    // INTERFACE
    // =====================================

    return (

        <form
            className="sale-cancellation"
            onSubmit={handleSubmit}
        >

            {/* RESUMO DA VENDA */}

            <section className="sale-details__section">

                <h3>
                    Venda #{sale.orderId.slice(-8).toUpperCase()}
                </h3>

                <span>Valor total a devolver</span>

                <strong className="sale-cancellation__amount">
                    {money(sale.totalInCents)}
                </strong>

                <p className="sale-details__notice">
                    Ambiente de testes. Simule os
                    estornos sem movimentar dinheiro real.
                    O sistema não envia solicitações
                    às maquininhas.
                </p>

            </section>

            {/* CONFIRMAÇÃO DE CADA PAGAMENTO */}

            <section className="sale-details__section">

                <h3>Confirmação dos estornos</h3>

                {payments.map(payment => (

                    <article
                        className="sale-details__payment"
                        key={payment.paymentId}
                    >

                        <div className="sale-details__heading">

                            <div>

                                <strong>
                                    {METHODS[payment.method] ||
                                        payment.method}
                                </strong>

                                <small>
                                    {payment.method === "cash"
                                        ? "Devolução em espécie"
                                        : "Estorno manual"}
                                </small>

                            </div>

                            <strong>
                                {money(payment.amountInCents)}
                            </strong>

                        </div>

                        {payment.method !== "cash" && (

                            <>

                                <p>
                                    Maquininha: {
                                        payment.terminalName ||
                                        "Não informada"
                                    }
                                </p>

                                {payment.terminalOperator && (

                                    <p>
                                        Operadora: {
                                            payment.terminalOperator
                                        }
                                    </p>

                                )}

                            </>

                        )}

                        {payment.installments > 0 && (

                            <p>
                                Parcelamento: {
                                    payment.installments
                                }x
                            </p>

                        )}

                        <label className="sale-cancellation__check">

                            <input
                                type="checkbox"
                                checked={confirmedPaymentIds.includes(
                                    payment.paymentId
                                )}
                                disabled={
                                    busy ||
                                    uncertain ||
                                    Boolean(restriction)
                                }
                                onChange={event =>
                                    togglePayment(
                                        payment.paymentId,
                                        event.target.checked
                                    )
                                }
                                required
                            />

                            <span>
                                {payment.method === "cash"
                                    ? "Confirmo a devolução simulada em dinheiro."
                                    : "Confirmo o estorno manual simulado deste pagamento."}
                            </span>

                        </label>

                    </article>

                ))}

                <div className="sale-details__total-line">

                    <span>Devolução em dinheiro</span>

                    <strong>{money(cashRefund)}</strong>

                </div>

                <div className="sale-details__total-line">

                    <span>Estornos eletrônicos</span>

                    <strong>{money(electronicRefund)}</strong>

                </div>

                <div className="sale-details__grand-total">

                    <span>Total confirmado</span>

                    <strong>
                        {money(confirmedTotal)}
                        {" / "}
                        {money(sale.totalInCents)}
                    </strong>

                </div>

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

            {/* MOTIVO */}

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

            </section>

            {/* AVISOS */}

            <p className="sale-cancellation__warning">
                O cancelamento é definitivo.
                A sessão original do caixa deverá
                estar aberta.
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
                        Consulte primeiro a situação
                        da venda.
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
