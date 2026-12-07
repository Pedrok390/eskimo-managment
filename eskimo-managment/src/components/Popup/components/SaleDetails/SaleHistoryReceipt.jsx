import { createPortal } from "react-dom"

// =====================================
// FORMAS DE PAGAMENTO
// =====================================

const METHODS = {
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
    if (!Number.isSafeInteger(cents)) {
        return "—"
    }

    return (cents / 100).toLocaleString("pt-BR", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })
}

function formatDate(value) {
    const date = new Date(value)

    if (!value || !Number.isFinite(date.getTime())) {
        return "—"
    }

    return date.toLocaleString("pt-BR", {
        timeZone: "America/Sao_Paulo"
    })
}

function validAmount(value) {
    return Number.isSafeInteger(value) &&
        value >= 0
}

// =====================================
// VALIDAR POSSIBILIDADE DE IMPRESSÃO
// =====================================

function getPrintRestriction(sale) {

    if (!sale) {
        return "Venda não localizada."
    }

    if (sale.status === "cancelled") {
        return "Venda cancelada. Consulte os detalhes."
    }

    if (
        !sale.legacy &&
        sale.paymentStatus !== "paid"
    ) {
        return "O pagamento não está integralmente confirmado."
    }

    if (
        !Array.isArray(sale.items) ||
        !sale.items.length ||
        !Array.isArray(sale.payments) ||
        !sale.totals
    ) {
        return "Dados da venda incompletos."
    }

    if (
        sale.payments.some(payment =>
            ["refunded", "partially_refunded", "needs_review"]
                .includes(payment.status) ||
            payment.refundedInCents > 0
        )
    ) {
        return "Venda com estorno ou pagamento em revisão."
    }

    const approvedPayments = sale.payments.filter(
        payment => payment.status === "approved"
    )

    if (
        !approvedPayments.length ||
        approvedPayments.some(payment =>
            !validAmount(payment.amountInCents) ||
            payment.amountInCents === 0
        )
    ) {
        return "Pagamentos aprovados indisponíveis."
    }

    const paidInCents = approvedPayments.reduce(
        (total, payment) =>
            total + payment.amountInCents,
        0
    )

    if (
        !validAmount(sale.totalInCents) ||
        sale.totalInCents === 0 ||
        paidInCents !== sale.totalInCents ||
        sale.totals.totalInCents !== sale.totalInCents
    ) {
        return "Valores financeiros inconsistentes."
    }

    for (const item of sale.items) {

        if (
            !item.name ||
            !Number.isSafeInteger(item.quantity) ||
            item.quantity < 1 ||
            !validAmount(item.unitPriceInCents) ||
            !validAmount(item.subtotalInCents)
        ) {
            return "Dados dos produtos incompletos."
        }

    }

    const itemTotal = sale.items.reduce(
        (total, item) =>
            total + item.subtotalInCents,
        0
    )

    if (
        !validAmount(sale.totals.subtotalInCents) ||
        itemTotal !== sale.totals.subtotalInCents
    ) {
        return "Subtotais dos produtos inconsistentes."
    }

    const {
        manualDiscountInCents,
        manualSurchargeInCents,
        serviceFeeInCents,
        deliveryFeeInCents
    } = sale.totals

    const adjustments = [
        manualDiscountInCents,
        manualSurchargeInCents,
        serviceFeeInCents,
        deliveryFeeInCents
    ]

    if (adjustments.some(value => !validAmount(value))) {
        return "Ajustes financeiros incompletos."
    }

    const calculatedTotal =
        itemTotal -
        manualDiscountInCents +
        manualSurchargeInCents +
        serviceFeeInCents +
        deliveryFeeInCents

    if (calculatedTotal !== sale.totalInCents) {
        return "O total registrado precisa ser conferido."
    }

    return ""
}

// =====================================
// LINHA DO COMPROVANTE
// =====================================

function ReceiptLine({
    label,
    value,
    strong = false
}) {
    return (

        <div
            className={
                "sale-history-print__line" +
                (
                    strong
                        ? " sale-history-print__line--strong"
                        : ""
                )
            }
        >

            <span>{label}</span>

            <span>{value}</span>

        </div>

    )
}

// =====================================
// COMPROVANTE DE VENDA ESPECÍFICA
// =====================================

export default function SaleHistoryReceipt({
    sale,
    storeName
}) {

    const restriction = getPrintRestriction(sale)

    const canPrint = !restriction

    function handlePrint() {

        if (!canPrint) return

        // Abre a janela de impressão.
        // Nenhuma venda é criada ou modificada.

        window.print()

    }

    const payments = canPrint
        ? sale.payments.filter(
            payment => payment.status === "approved"
        )
        : []

    return (

        <>

            <button
                type="button"
                className="sales-history__button"
                disabled={!canPrint}
                title={
                    restriction ||
                    "Imprimir comprovante desta venda"
                }
                onClick={handlePrint}
            >
                Imprimir comprovante
            </button>

            {!canPrint && (
                <small className="sale-history-print__restriction">
                    {restriction}
                </small>
            )}

            {/* O comprovante fica fora do popup,
                diretamente no body.

                Ele somente será exibido durante
                a impressão. */}

            {canPrint && createPortal(

                <article
                    className="sale-history-print-sheet"
                    aria-hidden="true"
                >

                    {/* CABEÇALHO */}

                    <header className="sale-history-print__header">

                        <h1>ESKIMÓ SORVETERIA</h1>

                        <p>{storeName || "Unidade Eskimó"}</p>

                        <h2>COMPROVANTE NÃO FISCAL</h2>

                        <strong>
                            AMBIENTE DE TESTES
                        </strong>

                    </header>

                    <hr />

                    {/* IDENTIFICAÇÃO */}

                    <section className="sale-history-print__section">

                        <p>
                            Venda: #{sale.orderId.slice(-8).toUpperCase()}
                        </p>

                        <p className="sale-history-print__identifier">
                            ID: {sale.orderId}
                        </p>

                        <p>
                            Data: {formatDate(sale.soldAt)}
                        </p>

                        {sale.legacy && (
                            <p>
                                Data de registro — venda antiga
                            </p>
                        )}

                        <p>
                            Canal: {
                                sale.channel === "online"
                                    ? "Online"
                                    : "Loja física"
                            }
                        </p>

                        {sale.cashRegister?.name && (

                            <p>
                                Caixa: {sale.cashRegister.name}
                            </p>

                        )}

                        {sale.employee?.name && (

                            <p>
                                Operador: {sale.employee.name}
                            </p>

                        )}

                    </section>

                    <hr />

                    {/* PRODUTOS */}

                    <section className="sale-history-print__section">

                        <ReceiptLine
                            label="PRODUTOS"
                            value="TOTAL"
                            strong
                        />

                        {sale.items.map((item, index) => (

                            <div
                                key={`${item.productId}-${index}`}
                                className="sale-history-print__item"
                            >

                                <strong>{item.name}</strong>

                                {item.category && (
                                    <p>{item.category}</p>
                                )}

                                <ReceiptLine
                                    label={
                                        `${item.quantity} UN x ${money(item.unitPriceInCents)}`
                                    }
                                    value={money(item.subtotalInCents)}
                                />

                            </div>

                        ))}

                        <ReceiptLine
                            label="Quantidade de unidades"
                            value={sale.totalQuantity}
                        />

                    </section>

                    <hr />

                    {/* TOTALIZADORES */}

                    <section className="sale-history-print__section">

                        <ReceiptLine
                            label="Subtotal normal"
                            value={money(
                                sale.totals.originalSubtotalInCents
                            )}
                        />

                        <ReceiptLine
                            label="Desconto promocional"
                            value={money(
                                sale.totals.promotionDiscountInCents
                            )}
                        />

                        {sale.totals.manualDiscountInCents > 0 && (

                            <ReceiptLine
                                label="Desconto manual"
                                value={money(
                                    sale.totals.manualDiscountInCents
                                )}
                            />

                        )}

                        {sale.totals.manualSurchargeInCents > 0 && (

                            <ReceiptLine
                                label="Acréscimo"
                                value={money(
                                    sale.totals.manualSurchargeInCents
                                )}
                            />

                        )}

                        {sale.totals.serviceFeeInCents > 0 && (

                            <ReceiptLine
                                label="Taxa de serviço"
                                value={money(
                                    sale.totals.serviceFeeInCents
                                )}
                            />

                        )}

                        {sale.totals.deliveryFeeInCents > 0 && (

                            <ReceiptLine
                                label="Entrega"
                                value={money(
                                    sale.totals.deliveryFeeInCents
                                )}
                            />

                        )}

                        <div className="sale-history-print__total">

                            <ReceiptLine
                                label="TOTAL R$"
                                value={money(sale.totalInCents)}
                                strong
                            />

                        </div>

                    </section>

                    <hr />

                    {/* PAGAMENTOS */}

                    <section className="sale-history-print__section">

                        <strong>FORMAS DE PAGAMENTO</strong>

                        {payments.map((payment, index) => (

                            <div
                                className="sale-history-print__payment"
                                key={payment.paymentId || index}
                            >

                                <ReceiptLine
                                    label={
                                        METHODS[payment.method] ||
                                        payment.method
                                    }
                                    value={money(payment.amountInCents)}
                                />

                                {payment.method === "cash" && (

                                    <>

                                        <ReceiptLine
                                            label="Valor recebido"
                                            value={money(
                                                payment.receivedInCents
                                            )}
                                        />

                                        <ReceiptLine
                                            label="Troco"
                                            value={money(
                                                payment.changeInCents
                                            )}
                                        />

                                    </>

                                )}

                                {payment.installments > 0 && (

                                    <p>
                                        Parcelamento: {payment.installments}x
                                    </p>

                                )}

                            </div>

                        ))}

                    </section>

                    <hr />

                    {/* RODAPÉ */}

                    <footer className="sale-history-print__footer">

                        <p>Reimpressão de comprovante</p>

                        <strong>SEM VALOR FISCAL</strong>

                        <p>Obrigado pela preferência!</p>

                    </footer>

                </article>,

                document.body

            )}

        </>

    )
}