
import {
    useContext,
    useEffect,
    useState
} from "react"

import Popup from "../../Popup"

import SaleHistoryReceipt from "./SaleHistoryReceipt"

import {
    getFiscalCancellationView
} from "../../../../utils/fiscalCancellationView"

import SaleCancellation, {
    getCancellationRestriction
} from "./SaleCancellation"

import CurrentUserContext from
    "../../../../contexts/CurrentUserContext"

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
    voucher: "Voucher",
    mixed: "Pagamento misto"
}

const PAYMENT_STATUS = {
    approved: "Aprovado",
    pending: "Pendente",
    processing: "Processando",
    rejected: "Rejeitado",
    cancelled: "Cancelado",
    refunded: "Estornado",
    partially_refunded: "Estornado parcialmente",
    needs_review: "Em revisão"
}

const ORDER_STATUS = {
    completed: "Concluída",
    confirmed: "Confirmada",
    pending: "Pendente",
    preparing: "Em preparação",
    out_for_delivery: "Em entrega",
    cancelled: "Cancelada"
}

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

function formatDate(value) {
    const date = new Date(value)

    if (!value || !Number.isFinite(date.getTime())) {
        return "—"
    }

    return date.toLocaleString("pt-BR", {
        timeZone: "America/Sao_Paulo"
    })
}

function TotalLine({
    label,
    value,
    discount = false
}) {
    return (
        <div className="sale-details__total-line">
            <span>{label}</span>

            <strong>
                {discount && value > 0 ? "− " : ""}
                {money(value)}
            </strong>
        </div>
    )
}

// =====================================
// AUDITORIA DO CANCELAMENTO
// =====================================

function CancellationDetails({ sale }) {
    if (sale.status !== "cancelled") {
        return null
    }

    const cancellation = sale.cancellation

    if (!cancellation) {
        return (
            <div className="sale-cancellation__cancelled">

                <strong>Venda cancelada</strong>

                <p>
                    {sale.paymentStatus === "refunded"
                        ? "Pagamento registrado como estornado."
                        : "Consulte a situação financeira."}
                </p>

                <p>
                    {sale.pdvSaleId
                        ? "O registro detalhado do cancelamento não está disponível. Atualize os detalhes ou confira a auditoria no servidor."
                        : "Esta venda não possui registro de cancelamento do PDV."}
                </p>

            </div>
        )
    }

    const operator = cancellation.cancelledBy

    const refunds = Array.isArray(cancellation.refunds)
        ? cancellation.refunds
        : []

    const returnedItems =
        Array.isArray(cancellation.returnedItems)
            ? cancellation.returnedItems
            : []

    const confirmedTotal =
        Number.isSafeInteger(cancellation.refundInCents) &&
        cancellation.refundInCents >= 0

    const netAmount =
        confirmedTotal &&
        cancellation.refundConfirmed &&
        sale.paymentStatus === "refunded" &&
        cancellation.refundInCents === sale.totalInCents
            ? 0
            : null

    const returnedProducts = new Map()

    for (const item of returnedItems) {
        returnedProducts.set(
            item.productId,
            (returnedProducts.get(item.productId) || 0) +
                item.quantity
        )
    }

    // =====================================
    // EXIBIR CANCELAMENTO
    // =====================================

    return (
        <>

            <div className="sale-cancellation__cancelled">

                <strong>Venda cancelada</strong>

                <p>
                    Os dados originais da compra foram
                    preservados no histórico.
                </p>

                <p>
                    {sale.paymentStatus === "refunded"
                        ? "Pagamento registrado como estornado."
                        : "A situação financeira precisa ser conferida."}
                </p>

            </div>

            <section className="sale-details__section">

                <div className="sale-details__heading">

                    <div>
                        <h3>Informações do cancelamento</h3>

                        <small>
                            {cancellation.environment === "test"
                                ? "Registro de teste"
                                : "Registro de cancelamento"}
                        </small>
                    </div>

                    <strong className="sale-cancellation__amount">
                        {money(cancellation.refundInCents)}
                    </strong>

                </div>

                <dl className="sale-details__metadata">

                    <div>
                        <dt>Cancelado por</dt>
                        <dd>
                            {operator?.name ||
                                operator?._id ||
                                "Não informado"}
                        </dd>
                    </div>

                    <div>
                        <dt>Data e horário</dt>
                        <dd>
                            {formatDate(
                                cancellation.cancelledAt
                            )}
                        </dd>
                    </div>

                    <div>
                        <dt>Forma de devolução</dt>
                        <dd>
                            {METHODS[cancellation.refundMethod] ||
                                "Não informada"}
                        </dd>
                    </div>

                    <div>
                        <dt>Confirmação do estorno</dt>
                        <dd>
                            {cancellation.refundConfirmed
                                ? "Confirmado pelo operador"
                                : "Não confirmado"}
                        </dd>
                    </div>

                    <div>
                        <dt>Retorno ao estoque</dt>
                        <dd>
                            {cancellation.stockReturnConfirmed
                                ? "Confirmado"
                                : "Não confirmado"}
                        </dd>
                    </div>

                    <div>
                        <dt>Unidades devolvidas</dt>
                        <dd>
                            {cancellation.returnedQuantity ??
                                "Não informado"}
                        </dd>
                    </div>

                </dl>

                <article className="sale-details__payment">

                    <h3>Motivo do cancelamento</h3>

                    <p>
                        {cancellation.reason ||
                            "Motivo não informado."}
                    </p>

                </article>

            </section>

            {/* ESTORNOS INDIVIDUAIS */}

            <section className="sale-details__section">

                <h3>Estornos registrados</h3>

                {refunds.length === 0 && (

                    <p className="sale-details__notice">

                        {cancellation.schemaVersion === 1
                            ? "Cancelamento registrado no formato anterior. O detalhamento individual dos pagamentos não está disponível."
                            : "Detalhamento individual dos estornos indisponível. Confira o registro de auditoria."}

                    </p>

                )}

                {refunds.map((refund, index) => (

                    <article
                        className="sale-details__payment"
                        key={refund.paymentId || index}
                    >

                        <div className="sale-details__heading">

                            <div>

                                <strong>
                                    {METHODS[refund.method] ||
                                        refund.method}
                                </strong>

                                <small>
                                    {refund.processingMode === "manual"
                                        ? "Estorno manual"
                                        : "Modo de processamento não informado"}
                                </small>

                            </div>

                            <strong>
                                {money(refund.amountInCents)}
                            </strong>

                        </div>

                        {refund.method !== "cash" && (

                            <p>
                                Maquininha: {
                                    refund.terminalName ||
                                    "Não informada"
                                }
                            </p>

                        )}

                        {refund.terminalOperator && (

                            <p>
                                Operadora: {
                                    refund.terminalOperator
                                }
                            </p>

                        )}

                        {refund.installments > 0 && (

                            <p>
                                Parcelamento original: {
                                    refund.installments
                                }x
                            </p>

                        )}

                        <p>
                            {refund.confirmed
                                ? "Confirmado pelo operador"
                                : "Confirmação indisponível"}
                        </p>

                        {refund.confirmedAt && (

                            <small>
                                Registro: {
                                    formatDate(
                                        refund.confirmedAt
                                    )
                                }
                            </small>

                        )}

                    </article>

                ))}

                <TotalLine
                    label="Devolução em dinheiro"
                    value={
                        cancellation.cashRefundInCents
                    }
                />

                <TotalLine
                    label="Estornos eletrônicos"
                    value={
                        cancellation.electronicRefundInCents
                    }
                />

                <div className="sale-details__grand-total">

                    <span>Total estornado</span>

                    <strong>
                        {money(cancellation.refundInCents)}
                    </strong>

                </div>

                <TotalLine
                    label="Valor da venda após estorno"
                    value={netAmount}
                />

                {netAmount === null && (

                    <p className="sale-details__notice">
                        Não foi possível confirmar o valor
                        líquido da venda com os registros
                        disponíveis.
                    </p>

                )}

                {cancellation.environment === "test" && (

                    <p className="sale-details__notice">
                        Estornos simulados. Nenhuma operação
                        financeira real foi executada pelo sistema.
                    </p>

                )}

            </section>

            {/* PRODUTOS DEVOLVIDOS */}

            <section className="sale-details__section">

                <h3>Produtos devolvidos ao estoque</h3>

                {returnedProducts.size === 0 && (

                    <p className="sale-details__notice">
                        Detalhamento da devolução indisponível.
                    </p>

                )}

                {[...returnedProducts.entries()].map(
                    ([productId, quantity]) => {

                        const product = sale.items.find(
                            item =>
                                item.productId === productId
                        )

                        return (

                            <div
                                className="sale-details__total-line"
                                key={productId}
                            >

                                <span>
                                    {product?.name ||
                                        `Produto ${productId}`}
                                </span>

                                <strong>
                                    {quantity} un.
                                </strong>

                            </div>

                        )
                    }
                )}

                <div className="sale-details__grand-total">

                    <span>Total devolvido</span>

                    <strong>
                        {cancellation.returnedQuantity ??
                            "—"} un.
                    </strong>

                </div>

                <small>
                    Registro de auditoria: {
                        cancellation.cancellationId
                    }
                </small>

            </section>

        </>
    )
}

// =====================================
// DETALHES DA VENDA
// =====================================

export default function SaleDetails({
    storeId,
    orderId,
    onClosePopup,
    onSaleChanged
}) {
    const {
        selectedStore,
        currentUser
    } = useContext(CurrentUserContext)

    const storeName =
        String(selectedStore?._id) === String(storeId)
            ? selectedStore.name
            : ""

    const [sale, setSale] = useState(null)

    const [loading, setLoading] = useState(true)

    const [error, setError] = useState("")

    const [revision, setRevision] = useState(0)

    const [view, setView] = useState("details")

    const [cancelling, setCancelling] = useState(false)

    // =====================================
    // CONSULTAR VENDA
    // =====================================

    useEffect(() => {
        let active = true

        const controller = new AbortController()

        setLoading(true)
        setError("")
        setSale(null)

        salesHistoryApi.getSaleDetails({
            storeId,
            orderId,
            signal: controller.signal
        })
            .then(result => {
                if (active) {
                    setSale(result)
                }
            })
            .catch(error => {
                if (
                    active &&
                    error.name !== "AbortError"
                ) {
                    setError(
                        error.name === "TimeoutError"
                            ? "Tempo de consulta excedido."
                            : error.message
                    )
                }
            })
            .finally(() => {
                if (active) {
                    setLoading(false)
                }
            })

        return () => {
            active = false
            controller.abort()
        }

    }, [storeId, orderId, revision])

    // =====================================
    // PERMISSÕES
    // =====================================

    const authorizedOperator =
        ["owner", "employee"].includes(
            currentUser?.role
        )

    const fiscalCancellationView =
        getFiscalCancellationView(sale)

    const cancellationRestriction =
        getCancellationRestriction(
            sale,
            currentUser
        )

    const canCancel =
        authorizedOperator &&
        !loading &&
        !error &&
        !cancelling &&
        !cancellationRestriction

    function openCancellation() {
        if (!canCancel) {
            return
        }

        setView("cancel")
    }

    function backToDetails() {
        if (cancelling) {
            return
        }

        setSale(null)
        setLoading(true)
        setError("")
        setView("details")

        setRevision(value => value + 1)

        onSaleChanged?.()
    }

    function handleSaleChanged(latestSale) {
        if (latestSale) {
            setSale(latestSale)
        }

        onSaleChanged?.()
    }

    function handleClosePopup() {
        if (cancelling) {
            return
        }

        onClosePopup?.()
    }

    // =====================================
    // INTERFACE
    // =====================================

    return (

        <Popup
            title={
                view === "cancel"
                    ? "Cancelar venda"
                    : "Detalhes da venda"
            }
            disabled={cancelling}
            onClosePopup={handleClosePopup}
        >

            <div className="sale-details">

                {loading && (

                    <p role="status">
                        Carregando detalhes da venda...
                    </p>

                )}

                {error && (

                    <div
                        className="sales-history__error"
                        role="alert"
                    >

                        <p>{error}</p>

                        <button
                            type="button"
                            className="sales-history__button"
                            onClick={() =>
                                setRevision(value => value + 1)
                            }
                        >
                            Tentar novamente
                        </button>

                    </div>

                )}

                {/* FORMULÁRIO DE CANCELAMENTO */}

                {!loading && !error && sale &&
                    view === "cancel" && (

                    <SaleCancellation
                        key={sale.orderId}
                        sale={sale}
                        storeId={storeId}
                        currentUser={currentUser}
                        onBack={backToDetails}
                        onBusyChange={setCancelling}
                        onSaleChanged={handleSaleChanged}
                    />

                )}

                {/* DETALHES DA COMPRA */}

                {!loading && !error && sale &&
                    view === "details" && (

                    <>

                        {/* IDENTIFICAÇÃO */}

                        <section className="sale-details__section">

                            <div className="sale-details__heading">

                                <div>

                                    <h3>
                                        Venda #{sale.orderId.slice(-8).toUpperCase()}
                                    </h3>

                                    <small>
                                        {formatDate(sale.soldAt)}
                                    </small>

                                </div>

                                <strong className="sale-details__sale-total">
                                    {money(sale.totalInCents)}
                                </strong>

                            </div>

                            <dl className="sale-details__metadata">

                                <div>
                                    <dt>Situação</dt>
                                    <dd>
                                        {ORDER_STATUS[sale.status] ||
                                            sale.status}
                                    </dd>
                                </div>

                                <div>
                                    <dt>Canal</dt>
                                    <dd>
                                        {sale.channel === "online"
                                            ? "Online"
                                            : "Loja física"}
                                    </dd>
                                </div>

                                <div>
                                    <dt>Caixa</dt>
                                    <dd>
                                        {sale.cashRegister?.name ||
                                            "Não informado"}
                                    </dd>
                                </div>

                                <div>
                                    <dt>Funcionário da venda</dt>
                                    <dd>
                                        {sale.employee?.name ||
                                            "Não informado"}
                                    </dd>
                                </div>

                                <div>
                                    <dt>Unidades vendidas</dt>
                                    <dd>{sale.totalQuantity}</dd>
                                </div>

                                <div>
                                    <dt>Ambiente</dt>
                                    <dd>
                                        {sale.environment === "test"
                                            ? "Testes"
                                            : sale.environment === "production"
                                                ? "Produção"
                                                : "Não informado"}
                                    </dd>
                                </div>

                            </dl>

                            {sale.legacy && (

                                <p className="sale-details__notice">
                                    Venda do modelo antigo.
                                    Alguns dados podem não
                                    estar disponíveis.
                                </p>

                            )}

                        </section>

                        {/* AUDITORIA DO CANCELAMENTO */}

                        <CancellationDetails sale={sale} />

                        {/* PRODUTOS ORIGINAIS */}

                        <section className="sale-details__section">

                            <h3>
                                {sale.status === "cancelled"
                                    ? "Produtos da venda original"
                                    : "Produtos vendidos"}
                            </h3>

                            <div className="sale-details__table-scroll">

                                <table className="sale-details__table">

                                    <thead>
                                        <tr>
                                            <th>Produto</th>
                                            <th>Qtd.</th>
                                            <th>Preço normal</th>
                                            <th>Preço aplicado</th>
                                            <th>Subtotal</th>
                                        </tr>
                                    </thead>

                                    <tbody>

                                        {sale.items.map((item, index) => (

                                            <tr key={`${item.productId}-${index}`}>

                                                <td>

                                                    <strong>
                                                        {item.name}
                                                    </strong>

                                                    <small>
                                                        {item.category}
                                                    </small>

                                                    {item.promotionName && (

                                                        <small className="sale-details__promotion">
                                                            {item.promotionName}
                                                        </small>

                                                    )}

                                                </td>

                                                <td>
                                                    {item.quantity}
                                                </td>

                                                <td>
                                                    {money(item.originalUnitPriceInCents)}
                                                </td>

                                                <td>
                                                    {money(item.unitPriceInCents)}
                                                </td>

                                                <td>

                                                    <strong>
                                                        {money(item.subtotalInCents)}
                                                    </strong>

                                                </td>

                                            </tr>

                                        ))}

                                    </tbody>

                                </table>

                            </div>

                        </section>

                        {/* PAGAMENTOS ORIGINAIS */}

                        <section className="sale-details__section">

                            <h3>Formas de pagamento</h3>

                            {!sale.payments.length && (

                                <p className="sale-details__notice">
                                    Não existem pagamentos
                                    detalhados disponíveis
                                    para esta venda.
                                </p>

                            )}

                            {sale.payments.map((payment, index) => (

                                <article
                                    className="sale-details__payment"
                                    key={payment.paymentId || index}
                                >

                                    <div className="sale-details__heading">

                                        <div>

                                            <strong>
                                                {METHODS[payment.method] ||
                                                    payment.method}
                                            </strong>

                                            <small>
                                                {PAYMENT_STATUS[payment.status] ||
                                                    payment.status}
                                            </small>

                                        </div>

                                        <strong>
                                            {money(payment.amountInCents)}
                                        </strong>

                                    </div>

                                    {payment.method === "cash" && (

                                        <>

                                            <TotalLine
                                                label="Valor recebido"
                                                value={payment.receivedInCents}
                                            />

                                            <TotalLine
                                                label="Troco"
                                                value={payment.changeInCents}
                                            />

                                        </>

                                    )}

                                    {payment.terminalName && (

                                        <p>
                                            Maquininha: {
                                                payment.terminalName
                                            }
                                        </p>

                                    )}

                                    {payment.terminalOperator && (

                                        <p>
                                            Operadora: {
                                                payment.terminalOperator
                                            }
                                        </p>

                                    )}

                                    {payment.installments > 0 && (

                                        <p>
                                            Parcelamento: {
                                                payment.installments
                                            }x
                                        </p>

                                    )}

                                    {payment.refundedInCents > 0 && (

                                        <TotalLine
                                            label="Valor estornado"
                                            value={payment.refundedInCents}
                                        />

                                    )}

                                </article>

                            ))}

                        </section>

                        {/* RESUMO FINANCEIRO */}

                        <section className="sale-details__section">

                            <h3>Resumo financeiro</h3>

                            <TotalLine
                                label="Subtotal normal"
                                value={sale.totals.originalSubtotalInCents}
                            />

                            <TotalLine
                                label="Desconto promocional"
                                value={sale.totals.promotionDiscountInCents}
                                discount
                            />

                            <TotalLine
                                label="Subtotal após promoções"
                                value={sale.totals.subtotalInCents}
                            />

                            {sale.totals.manualDiscountInCents > 0 && (

                                <TotalLine
                                    label="Desconto manual"
                                    value={sale.totals.manualDiscountInCents}
                                    discount
                                />

                            )}

                            {sale.totals.manualSurchargeInCents > 0 && (

                                <TotalLine
                                    label="Acréscimo"
                                    value={sale.totals.manualSurchargeInCents}
                                />

                            )}

                            {sale.totals.serviceFeeInCents > 0 && (

                                <TotalLine
                                    label="Taxa de serviço"
                                    value={sale.totals.serviceFeeInCents}
                                />

                            )}

                            {sale.totals.deliveryFeeInCents > 0 && (

                                <TotalLine
                                    label="Entrega"
                                    value={sale.totals.deliveryFeeInCents}
                                />

                            )}

                            <div className="sale-details__grand-total">

                                <span>
                                    {sale.status === "cancelled"
                                        ? "Total original da venda"
                                        : "Total da venda"}
                                </span>

                                <strong>
                                    {money(sale.totals.totalInCents)}
                                </strong>

                            </div>

                            {sale.status === "cancelled" &&
                                sale.paymentStatus === "refunded" && (

                                <TotalLine
                                    label="Total estornado"
                                    value={
                                        sale.payments.length > 0 &&
                                        sale.payments.every(payment =>
                                            Number.isSafeInteger(
                                                payment.refundedInCents
                                            )
                                        )
                                            ? sale.payments.reduce(
                                                (total, payment) =>
                                                    total +
                                                    payment.refundedInCents,
                                                0
                                            )
                                            : null
                                    }
                                />

                            )}

                        </section>

                        {/* DOCUMENTO FISCAL */}

                        <section className="sale-details__section">

                            <h3>Documento fiscal</h3>

                            {fiscalCancellationView.notice && (

                                <p className="sale-details__notice">

                                    {fiscalCancellationView.notice}

                                </p>
                            )}

                            {(sale.fiscal?.requested ||

                                sale.fiscal?.issued ||

                                sale.fiscal?.number) && (

                                <p className="sale-details__notice">

                                    Cancelamento fiscal:

                                    {" "}

                                    {currentUser?.role !== "owner"

                                        ? "Acesso exclusivo do propriet\u00e1rio."

                                        : fiscalCancellationView.documentStatus === "not_issued"

                                            ? "Nenhuma NFC-e emitida."

                                            : "Indispon\u00edvel at\u00e9 a habilita\u00e7\u00e3o fiscal."}

                                </p>
                            )}

                            <dl className="sale-details__metadata">

                                <div>
                                    <dt>Nota solicitada</dt>
                                    <dd>
                                        {sale.fiscal?.requested
                                            ? "Sim"
                                            : "Não"}
                                    </dd>
                                </div>

                                <div>
                                    <dt>CPF na nota</dt>
                                    <dd>
                                        {sale.fiscal?.includeCpf
                                            ? "Sim"
                                            : "Não"}
                                    </dd>
                                </div>

                                <div>
                                    <dt>Situação</dt>
                                    <dd>
                                        {fiscalCancellationView.label}
                                    </dd>
                                </div>

                                <div>
                                    <dt>Número da nota</dt>
                                    <dd>
                                        {sale.fiscal?.number || "—"}
                                    </dd>
                                </div>

                            </dl>

                        </section>

                        {/* AÇÕES */}

                        {authorizedOperator &&
                            sale.status !== "cancelled" &&
                            cancellationRestriction && (

                            <p className="sale-details__notice">
                                Cancelamento indisponível: {
                                    cancellationRestriction
                                }
                            </p>

                        )}

                        <div className="sale-details__actions">

                            <SaleHistoryReceipt
                                sale={sale}
                                storeName={storeName}
                            />

                            <button
                                type="button"
                                className="sales-history__button"
                                disabled
                                title="Integração fiscal ainda indisponível"
                            >
                                Imprimir nota fiscal
                            </button>

                            {sale.status !== "cancelled" &&
                                authorizedOperator && (

                                <button
                                    type="button"
                                    className="sales-history__button sales-history__button--danger"
                                    disabled={!canCancel}
                                    title={
                                        cancellationRestriction ||
                                        "Cancelar esta venda"
                                    }
                                    onClick={openCancellation}
                                >
                                    Cancelar venda
                                </button>

                            )}

                            <button
                                type="button"
                                className="sales-history__button sales-history__button--primary"
                                onClick={handleClosePopup}
                            >
                                Fechar
                            </button>

                        </div>

                    </>

                )}

            </div>

        </Popup>

    )
}
