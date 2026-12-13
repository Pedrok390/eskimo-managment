
import {
    useEffect,
    useRef,
    useState
} from "react"

import { createPortal } from "react-dom"

import Popup from "../../Popup"

import pdvApi from "../../../../utils/pdvApi"

// =====================================
// FORMAS DE PAGAMENTO
// =====================================

const PAYMENT_LABELS = {
    cash: "Dinheiro",
    pix: "Pix",
    credit: "Cartão de crédito",
    debit: "Cartão de débito",
    voucher: "Vale"
}

// =====================================
// FORMATAÇÃO
// =====================================

function money(cents) {
    return (cents / 100).toLocaleString(
        "pt-BR",
        {
            style: "currency",
            currency: "BRL"
        }
    )
}

function formatDate(value) {
    return new Date(value).toLocaleString(
        "pt-BR",
        {
            timeZone: "America/Sao_Paulo",
            dateStyle: "short",
            timeStyle: "medium"
        }
    )
}

// =====================================
// CONTEÚDO DO COMPROVANTE
// =====================================

function ReceiptContent({ receipt }) {
    const {
        store,
        cashRegister,
        employee,
        totals,
        items,
        payments
    } = receipt

    return (
        <article className="pdv-receipt">

            {/* IDENTIFICAÇÃO */}

            <header className="pdv-receipt__header">

                <h2>ESKIMÓ SORVETERIA</h2>

                <strong>{store.name}</strong>

                <p>COMPROVANTE DE VENDA</p>

                {receipt.environment === "test" && (
                    <p>AMBIENTE DE TESTES</p>
                )}

            </header>

            {/* INFORMAÇÕES DA VENDA */}

            <section className="pdv-receipt__details">

                <p>
                    Data: {formatDate(receipt.createdAt)}
                </p>

                <p>
                    Caixa: {cashRegister.name}
                    {" — "}
                    {cashRegister.code}
                </p>

                <p>
                    Operador: {employee?.name || "Não identificado"}
                </p>

                <p>Pedido: {receipt.orderId}</p>

            </section>

            {/* PRODUTOS */}

            <table className="pdv-receipt__table">

                <thead>
                    <tr>
                        <th>Produto</th>
                        <th>Qtd.</th>
                        <th>Total</th>
                    </tr>
                </thead>

                <tbody>

                    {items.map((item, index) => (

                        <tr key={`${item.productId}-${index}`}>

                            <td>

                                <strong>
                                    {item.name}
                                </strong>

                                <small>
                                    {money(item.unitPriceInCents)}
                                    {" / un."}
                                </small>

                                {item.promotionName && (
                                    <small>
                                        {item.promotionName}
                                    </small>
                                )}

                            </td>

                            <td>
                                {item.quantity}
                            </td>

                            <td>
                                {money(item.subtotalInCents)}
                            </td>

                        </tr>

                    ))}

                </tbody>

            </table>

            {/* TOTALIZADORES */}

            <section className="pdv-receipt__totals">

                <p>
                    <span>Subtotal</span>

                    <span>
                        {money(
                            totals.originalSubtotalInCents
                        )}
                    </span>
                </p>

                <p>
                    <span>Desconto promocional</span>

                    <span>
                        {money(totals.discountInCents)}
                    </span>
                </p>

                {(totals.manualDiscountInCents ?? 0) > 0 && (
                    <p>
                        <span>Desconto manual</span>

                        <span>
                            {money(totals.manualDiscountInCents)}
                        </span>
                    </p>
                )}

                {(totals.manualSurchargeInCents ?? 0) > 0 && (
                    <p>
                        <span>Acréscimo manual</span>

                        <span>
                            {money(totals.manualSurchargeInCents)}
                        </span>
                    </p>
                )}

                <p>
                    <span>Quantidade de itens</span>

                    <span>
                        {items.reduce(
                            (sum, item) =>
                                sum + item.quantity,
                            0
                        )}
                    </span>
                </p>

                <p className="pdv-receipt__total">

                    <strong>TOTAL</strong>

                    <strong>
                        {money(totals.totalInCents)}
                    </strong>

                </p>

            </section>

            {/* PAGAMENTOS */}

            <section className="pdv-receipt__totals">

                <strong>FORMAS DE PAGAMENTO</strong>

                {payments.map((payment, index) => (

                    <div key={index}>

                        <p>

                            <span>
                                {PAYMENT_LABELS[payment.method] ||
                                    payment.method}

                                {payment.method === "credit" &&
                                    payment.installments && (
                                        ` (${payment.installments}x)`
                                    )}
                            </span>

                            <span>
                                {money(payment.amountInCents)}
                            </span>

                        </p>

                    </div>

                ))}

                {totals.cashReceivedInCents > 0 && (

                    <>
                        <p>
                            <span>Dinheiro recebido</span>

                            <span>
                                {money(
                                    totals.cashReceivedInCents
                                )}
                            </span>
                        </p>

                        <p>
                            <span>Troco</span>

                            <span>
                                {money(
                                    totals.cashChangeInCents
                                )}
                            </span>
                        </p>
                    </>

                )}

            </section>

            {/* RODAPÉ */}

            <footer className="pdv-receipt__footer">

                <strong>SEM VALOR FISCAL</strong>

                {receipt.fiscal?.requested &&
                    !receipt.fiscal?.issued && (
                        <p>
                            Documento fiscal ainda não emitido.
                        </p>
                    )}

                {receipt.environment === "test" && (
                    <p>Venda de teste. Sem cobrança real.</p>
                )}

                <p>Obrigado pela preferência!</p>

            </footer>

        </article>
    )
}

// =====================================
// POPUP DO COMPROVANTE
// =====================================

export default function PdvReceipt({
    storeId,
    cashRegisterId,
    cashSessionId,
    onClosePopup
}) {
    const [receipt, setReceipt] =
        useState(null)

    const [loading, setLoading] =
        useState(true)

    const [error, setError] =
        useState("")

    const [revision, setRevision] =
        useState(0)

    const printingRef =
        useRef(false)

    // =====================================
    // CONSULTAR ÚLTIMA VENDA
    // =====================================

    useEffect(() => {
        let active = true

        const controller =
            new AbortController()

        setLoading(true)
        setReceipt(null)
        setError("")

        async function loadReceipt() {
            try {
                const data =
                    await pdvApi.getLastReceipt({
                        storeId,
                        cashRegisterId,
                        cashSessionId,

                        signal: controller.signal
                    })

                if (!active) return

                setReceipt(data)

            } catch (error) {
                if (
                    !active ||
                    controller.signal.aborted
                ) {
                    return
                }

                setError(
                    error.name === "TimeoutError"
                        ? "Tempo limite da consulta excedido."
                        : error.message ||
                            "Não foi possível consultar a última venda."
                )

            } finally {
                if (active) {
                    setLoading(false)
                }
            }
        }

        loadReceipt()

        return () => {
            active = false

            controller.abort()
        }

    }, [
        storeId,
        cashRegisterId,
        cashSessionId,
        revision
    ])

    // =====================================
    // IMPRIMIR
    // =====================================

    function handlePrint() {
        if (
            !receipt ||
            loading ||
            error ||
            printingRef.current
        ) {
            return
        }

        printingRef.current = true

        try {
            // O CSS de impressão exibe
            // exclusivamente a folha térmica.

            window.print()

        } catch {
            setError(
                "Não foi possível abrir a impressão."
            )

        } finally {
            printingRef.current = false
        }
    }

    return (
        <>

            <Popup
                title="Imprimir última compra"
                onClosePopup={onClosePopup}
            >

                {loading && (
                    <p
                        className="pdv__notice"
                        role="status"
                    >
                        Consultando última venda...
                    </p>
                )}

                {error && (
                    <p
                        className="pdv__error"
                        role="alert"
                    >
                        {error}
                    </p>
                )}

                {!loading && receipt && (
                    <>

                        <div className="pdv__receipt-preview">

                            <ReceiptContent
                                receipt={receipt}
                            />

                        </div>

                        <p className="payment-form__notice">
                            Selecione a impressora térmica
                            e o papel de 80 mm na janela
                            de impressão.
                        </p>

                    </>
                )}

                <div className="confirmation__actions">

                    <button
                        type="button"
                        className="confirmation__cancel"
                        onClick={onClosePopup}
                    >
                        Fechar
                    </button>

                    {error && !loading && (
                        <button
                            type="button"
                            className="confirmation__cancel"
                            onClick={() =>
                                setRevision(value => value + 1)
                            }
                        >
                            Consultar novamente
                        </button>
                    )}

                    <button
                        type="button"
                        className="confirmation__submit"
                        disabled={
                            loading ||
                            !receipt ||
                            Boolean(error)
                        }
                        onClick={handlePrint}
                    >
                        Imprimir
                    </button>

                </div>

            </Popup>

            {/* FOLHA DESTINADA À IMPRESSÃO */}

            {!loading &&
                receipt &&
                createPortal(

                    <div
                        className="pdv-print-sheet"
                        aria-hidden="true"
                    >

                        <ReceiptContent
                            receipt={receipt}
                        />

                    </div>,

                    document.body
                )}

        </>
    )
}
