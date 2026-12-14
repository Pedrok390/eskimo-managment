import OrderActionPortal from "./OrderActionPortal"

import { useEffect, useRef, useState } from "react"

import api from "../../utils/api"

import { useOrderMonitor } from "./OrderMonitor"

import DeliveryInfo from "./DeliveryInfo"
import IfoodDeliveryInfo from "./IfoodDeliveryInfo"
import LalamoveDeliveryInfo from "./LalamoveDeliveryInfo"

// =====================================
// STATUS
// =====================================

const statusLabels = {
    pending: "Pendente",
    confirmed: "Aguardando preparação",
    preparing: "Em preparação",
    out_for_delivery: "Saiu para entrega",
    completed: "Concluído",
    cancelled: "Cancelado"
}

const paymentLabels = {
    unpaid: "Não pago",
    partially_paid: "Parcialmente pago",
    paid: "Pagamento aprovado",
    partially_refunded: "Parcialmente estornado",
    refunded: "Estornado",
    needs_review: "Pagamento em análise"
}

const packageSizes = [
    { value: "small", label: "Pequena" },
    { value: "medium", label: "Média" },
    { value: "large", label: "Grande" },
    { value: "xlarge", label: "Extragrande" }
]

// =====================================
// FORMATAÇÃO
// =====================================

function formatMoney(value) {
    return Number(value || 0).toLocaleString(
        "pt-BR",
        {
            style: "currency",
            currency: "BRL"
        }
    )
}

function formatDate(value) {
    if (!value) return "—"

    const date = new Date(value)

    return Number.isFinite(date.getTime())
        ? date.toLocaleString("pt-BR")
        : "—"
}

function formatTime(value) {
    if (!value) return "—"

    const date = new Date(value)

    return Number.isFinite(date.getTime())
        ? date.toLocaleTimeString("pt-BR", {
            hour: "2-digit",
            minute: "2-digit"
        })
        : "—"
}

function getOrderNumber(order) {
    return String(order._id)
        .slice(-6)
        .toUpperCase()
}

function getItemCount(order) {
    return (order.items || []).reduce(
        (total, item) =>
            total + Number(item.quantity || 0),
        0
    )
}

// =====================================
// DESCRIÇÃO DE PENDÊNCIAS
// =====================================

function getReviewDescription(order) {
    if (order.paymentStatus === "needs_review") {
        return "O pagamento precisa ser verificado."
    }

    if (
        ["refunded", "partially_refunded"]
            .includes(order.paymentStatus)
    ) {
        return "O pagamento possui estorno registrado."
    }

    if (order.paymentStatus === "partially_paid") {
        return "O valor integral ainda não foi confirmado."
    }

    if (order.deliveryStatus === "quote_review") {
        return "A cotação de entrega precisa ser verificada."
    }

    const reason =
        order.delivery?.reviewReason ||
        order.reviewReason

    if (
        reason === "dispatch_result_unknown" ||
        order.delivery?.dispatchStalled
    ) {
        return "A contratação não foi confirmada. " +
            "Não solicite outro entregador."
    }

    if (reason === "delivery_canceled") {
        return "A entrega foi cancelada pela transportadora."
    }

    if (reason === "delivery_returned") {
        return "A entrega foi devolvida. Verifique os produtos."
    }

    if (
        order.deliveryStatus === "delivery_review" ||
        order.delivery?.status === "needs_review"
    ) {
        return "A entrega possui informações que precisam ser verificadas."
    }

    if (order.paymentStatus === "paid") {
        return "Pagamento aprovado, aguardando resolução do pedido."
    }

    return "Pedido aguardando análise."
}

// =====================================
// STATUS DO PEDIDO
// =====================================

function OrderStatus({ order, review = false }) {
    return (
        <span
            className={
                "online-order__status " +
                (
                    review
                        ? "order-workspace__status--review"
                        : `online-order__status--${order.status}`
                )
            }
        >
            {review
                ? "Em análise"
                : statusLabels[order.status] ||
                    order.status}
        </span>
    )
}

// =====================================
// ITEM DA LISTA DE PEDIDOS
// =====================================

function OrderListItem({
    order,
    selected,
    onSelect,
    review
}) {
    const itemCount = getItemCount(order)

    return (
        <button
            type="button"
            className={
                "order-workspace__list-item" +
                (
                    selected
                        ? " order-workspace__list-item--selected"
                        : ""
                )
            }
            aria-pressed={selected}
            onClick={() => onSelect(order._id)}
        >
            <div className="order-workspace__list-top">
                <strong>
                    #{getOrderNumber(order)}
                </strong>

                <time dateTime={order.createdAt}>
                    {formatTime(order.createdAt)}
                </time>
            </div>

            <span className="order-workspace__list-customer">
                {order.customer?.name ||
                    "Cliente não identificado"}
            </span>

            <OrderStatus
                order={order}
                review={review}
            />

            <div className="order-workspace__list-bottom">
                <span>
                    {itemCount}{" "}
                    {itemCount === 1
                        ? "unidade"
                        : "unidades"}
                </span>

                <strong>
                    {formatMoney(order.total)}
                </strong>
            </div>
        </button>
    )
}

// =====================================
// PAINEL DE DETALHES
// =====================================

function OrderDetails({
    order,
    onAction,
    onBack,
    busyId,
    canPrepare,
    canDispatch,
    canRecover,
    review = false
}) {

    const [

        orderActionTarget,

        setOrderActionTarget

    ] = useState(null)

    const [packageSize, setPackageSize] =
        useState("")

    const [recoveryId, setRecoveryId] =
        useState("")

    const address =
        order.customer?.address || {}

    const delivery = order.delivery

    const busy = Boolean(busyId)

    const currentBusy =
        busyId === order._id

    const canStartPreparation =
        canPrepare &&
        !review &&
        order.status === "confirmed" &&
        order.paymentStatus === "paid" &&
        order.stockReservationStatus === "consumed"

    const canRequestDelivery =
        canDispatch &&
        !review &&
        order.canRequestDelivery &&
        !delivery

    const canRefreshDelivery =
        canDispatch &&
        delivery?.provider === "uber_direct" &&
        delivery?.canSync

    const canRecoverDelivery =
        canRecover &&
        review &&
        delivery?.provider === "uber_direct" &&
        !delivery.providerDeliveryId &&
        (
            delivery.status === "needs_review" ||
            delivery.dispatchStalled
        )

    // =====================================
    // SOLICITAR ENTREGADOR
    // =====================================

    function handleRequestDelivery() {
        if (
            !canRequestDelivery ||
            !packageSize ||
            busy
        ) {
            return
        }

        const confirmed = window.confirm(
            "Os produtos estão prontos para retirada? " +
            "Deseja solicitar o entregador de teste?"
        )

        if (confirmed) {
            onAction(
                order._id,
                "dispatch",
                packageSize
            )
        }
    }

    // =====================================
    // RECUPERAÇÃO ADMINISTRATIVA
    // =====================================

    function handleRecoverDelivery() {
        const id = recoveryId.trim()

        if (
            !canRecoverDelivery ||
            busy ||
            !/^del_[a-zA-Z0-9_-]+$/.test(id)
        ) {
            return
        }

        onAction(
            order._id,
            "recover",
            id
        )
    }

    return (
        <article className="order-workspace__detail-card">

            {/* CABEÇALHO FIXO DOS DETALHES */}

            <header className="order-workspace__detail-header">

                <button
                    type="button"
                    className="order-workspace__back"
                    onClick={onBack}
                >
                    ← Voltar aos pedidos
                </button>

                <div className="order-workspace__detail-heading">
                    <div>
                        <h2>
                            Pedido #{getOrderNumber(order)}
                        </h2>

                        <p className="online-order__date">
                            {formatDate(order.createdAt)}
                        </p>
                    </div>

                    <OrderStatus
                        order={order}
                        review={review}
                    />
                </div>

                <div
                    className={
                        "online-order__payment" +
                        (
                            order.paymentStatus !== "paid"
                                ? " online-order__payment--review"
                                : ""
                        )
                    }
                >
                    {paymentLabels[order.paymentStatus] ||
                        order.paymentStatus}
                </div>
            </header>

            {/* ÁREA DE ROLAGEM DOS DETALHES */}

            <div className="order-workspace__detail-scroll">

                {review && (
                    <div className="online-order__warning">
                        <strong>
                            Atenção necessária
                        </strong>

                        <p>
                            {getReviewDescription(order)}
                        </p>

                        {order.deliveryStatus === "quote_review" &&
                            order.latestDeliveryFee != null && (
                                <>
                                    <p>
                                        Frete pago pelo cliente:{" "}
                                        {formatMoney(order.deliveryFee)}
                                    </p>

                                    <p>
                                        Nova cotação:{" "}
                                        {formatMoney(
                                            order.latestDeliveryFee
                                        )}
                                    </p>
                                </>
                            )}
                    </div>
                )}

                <div className="order-workspace__detail-grid">

                    {/* COLUNA DE DADOS DO PEDIDO */}

                    <div className="order-workspace__detail-column">

                        {/* CLIENTE */}

                        <section className="order-workspace__section online-order__section">
                            <h3>Cliente</h3>

                            <strong>
                                {order.customer?.name ||
                                    "Não informado"}
                            </strong>

                            <p>
                                {order.customer?.phone ||
                                    "Telefone não informado"}
                            </p>
                        </section>

                        {/* ENDEREÇO */}

                        <section className="order-workspace__section online-order__section">
                            <h3>
                                {order.fulfillmentMethod === "pickup"
                                    ? "Forma de recebimento"
                                    : "Endereço de entrega"}
                            </h3>

                            {order.fulfillmentMethod === "pickup" ? (
                                <p>Retirada na loja</p>
                            ) : (
                                <>
                                    <p>
                                        {address.street}, {address.number}

                                        {address.complement
                                            ? ` - ${address.complement}`
                                            : ""}
                                    </p>

                                    <p>
                                        {address.neighborhood} -{" "}
                                        {address.city}/{address.state}
                                    </p>

                                    <p>
                                        CEP: {address.zipCode}
                                    </p>

                                    {address.reference && (
                                        <p>
                                            Referência: {address.reference}
                                        </p>
                                    )}
                                </>
                            )}
                        </section>

                        {/* PRODUTOS */}

                        <section className="order-workspace__section online-order__section">
                            <div className="order-workspace__section-heading">
                                <h3>Produtos do pedido</h3>

                                <span>
                                    {getItemCount(order)} un.
                                </span>
                            </div>

                            <div className="online-order__items">
                                {(order.items || []).map(
                                    (item, index) => (
                                        <div
                                            key={item._id || index}
                                            className="order-workspace__product online-order__item"
                                        >
                                            <div className="order-workspace__product-quantity">
                                                {item.quantity}x
                                            </div>

                                            <div className="order-workspace__product-name">
                                                <strong>
                                                    {item.name}
                                                </strong>

                                                {item.category && (
                                                    <p className="online-order__category">
                                                        {item.category}
                                                    </p>
                                                )}

                                                <p className="order-workspace__unit-price">
                                                    {formatMoney(item.unitPrice)}
                                                    {" / un."}
                                                </p>
                                            </div>

                                            <strong>
                                                {formatMoney(item.subtotal)}
                                            </strong>
                                        </div>
                                    )
                                )}
                            </div>
                        </section>
                    </div>

                    {/* COLUNA FINANCEIRA E DE ENTREGA */}

                    <div className="order-workspace__detail-column">

                        {/* INFORMAÇÕES UBER DIRECT */}

                        {delivery?.provider === "uber_direct" && (
                            <DeliveryInfo
                                delivery={delivery}
                            />
                        )}

                        {import.meta.env.DEV &&
                            order.fulfillmentMethod === "delivery" &&
                            order.deliveryProvider !== "lalamove" && (

                            <IfoodDeliveryInfo
                                key={order._id}
                                orderId={order._id}
                            />
                        )}

                        {import.meta.env.DEV &&

                            order.fulfillmentMethod === "delivery" &&

                            order.deliveryProvider === "lalamove" && (

                                <LalamoveDeliveryInfo

                                actionTarget={orderActionTarget}

                                deliveryInTransit={order.status === "out_for_delivery"}

                                    key={order._id}

                                    orderId={order._id}

                                />
                            )}

                        <section className="order-workspace__section">
                            <h3>Resumo financeiro</h3>

                            <div className="online-order__totals">
                                <div className="online-order__total-row">
                                    <span>Subtotal</span>

                                    <span>
                                        {formatMoney(order.subtotal)}
                                    </span>
                                </div>

                                <div className="online-order__total-row">
                                    <span>Taxa de serviço</span>

                                    <span>
                                        {formatMoney(order.serviceFee)}
                                    </span>
                                </div>

                                <div className="online-order__total-row">
                                    <span>Entrega</span>

                                    <span>
                                        {formatMoney(order.deliveryFee)}
                                    </span>
                                </div>

                                <div className="online-order__total-row online-order__total-row--final">
                                    <strong>Total</strong>

                                    <strong>
                                        {formatMoney(order.total)}
                                    </strong>
                                </div>
                            </div>
                        </section>

                        {/* SOLICITAÇÃO DE ENTREGADOR */}

                        {canRequestDelivery && (
                            <section className="order-workspace__section online-order__dispatch">
                                <h3>Solicitar entrega</h3>

                                <label htmlFor={`package-${order._id}`}>
                                    Tamanho da embalagem
                                </label>

                                <select
                                    id={`package-${order._id}`}
                                    value={packageSize}
                                    disabled={busy}
                                    onChange={event =>
                                        setPackageSize(
                                            event.target.value
                                        )
                                    }
                                >
                                    <option value="">
                                        Selecione o tamanho
                                    </option>

                                    {packageSizes.map(size => (
                                        <option
                                            key={size.value}
                                            value={size.value}
                                        >
                                            {size.label}
                                        </option>
                                    ))}
                                </select>

                                <OrderActionPortal target={orderActionTarget}>
<button
                                    type="button"
                                    className="online-order__button"
                                    disabled={busy || !packageSize}
                                    onClick={handleRequestDelivery}
                                >
                                    {currentBusy
                                        ? "Solicitando..."
                                        : "Solicitar entregador"}
                                </button>
</OrderActionPortal>

                                <p className="online-order__notice">
                                    Solicite a coleta somente quando
                                    os produtos estiverem prontos.
                                </p>
                            </section>
                        )}

                        {!review &&
                            order.status === "preparing" &&
                            !delivery &&
                            !canRequestDelivery && (
                                <p className="online-order__notice">
                                    Pedido em preparação.
                                    Solicitação de entrega indisponível.
                                </p>
                            )}

                        {/* ATUALIZAR ENTREGA */}

                        {canRefreshDelivery && (
                            <OrderActionPortal target={orderActionTarget} completionCheck={order.status === "out_for_delivery"}>
<button
                                type="button"
                                className="online-order__secondary"
                                disabled={busy}
                                onClick={() =>
                                    onAction(
                                        order._id,
                                        "refresh"
                                    )
                                }
                            >
                                {currentBusy
                                    ? "Consultando..."
                                    : "Atualizar situação da entrega"}
                            </button>
</OrderActionPortal>
                        )}

                        {/* RECUPERAÇÃO ADMINISTRATIVA */}

                        {canRecoverDelivery && (
                            <section className="online-order__recovery">
                                <strong>
                                    Recuperação administrativa
                                </strong>

                                <p>
                                    Localize o identificador da entrega
                                    no painel da Uber Direct.
                                    Não solicite uma nova entrega.
                                </p>

                                <label htmlFor={`recovery-${order._id}`}>
                                    Identificador Uber
                                </label>

                                <input
                                    id={`recovery-${order._id}`}
                                    type="text"
                                    placeholder="del_..."
                                    value={recoveryId}
                                    maxLength={200}
                                    disabled={busy}
                                    onChange={event =>
                                        setRecoveryId(
                                            event.target.value
                                        )
                                    }
                                />

                                <button
                                    type="button"
                                    className="online-order__secondary"
                                    disabled={
                                        busy ||
                                        !/^del_[a-zA-Z0-9_-]+$/.test(
                                            recoveryId.trim()
                                        )
                                    }
                                    onClick={handleRecoverDelivery}
                                >
                                    Recuperar entrega
                                </button>
                            </section>
                        )}

                        {review && (
                            <p className="online-order__notice">
                                Resolva a pendência antes de
                                prosseguir com o atendimento.
                            </p>
                        )}
                    </div>
                </div>
            </div>

            {/* AÇÃO PRINCIPAL FIXA NO RODAPÉ */}

            <footer className="order-workspace__detail-footer order-workspace__detail-footer--fixed">

                <div className="order-workspace__actions-heading">

                    <strong>Ações do pedido</strong>

                    <span className="order-workspace__actions-empty">
                        Nenhuma ação disponível nesta etapa.
                    </span>

                </div>

                {canStartPreparation && (

                    <button
                        type="button"
                        className="online-order__button"
                        disabled={busy}
                        onClick={() =>
                            onAction(
                                order._id,
                                "prepare"
                            )
                        }
                    >
                        {currentBusy
                            ? "Atualizando..."
                            : "Aceitar pedido"}
                    </button>

                )}

                <div

                    className="order-workspace__actions-slot"

                    ref={setOrderActionTarget}

                />

            </footer>
        </article>
    )
}

// =====================================
// ESTADO VAZIO
// =====================================

function EmptyDetails() {
    return (
        <div className="order-workspace__detail-empty">
            <svg
                width="60"
                height="60"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
            >
                <rect
                    x="5"
                    y="3"
                    width="14"
                    height="18"
                    rx="2"
                />

                <path d="M9 8h6M9 12h6M9 16h4" />
            </svg>

            <h3>Nenhum pedido selecionado</h3>

            <p>
                Selecione um pedido na lista para
                visualizar todas as informações.
            </p>
        </div>
    )
}

// =====================================
// PÁGINA DE PEDIDOS
// =====================================

export default function Orders() {
    const {
        data,
        loading,
        refreshing,
        error,
        lastUpdate,
        refresh
    } = useOrderMonitor()

    const orders =
        data.orders || []

    const reviewOrders =
        data.reviewOrders || []

    const store = data.store

    const canPrepare =
        !error &&
        data.canPrepare === true

    const canDispatch =
        !error &&
        data.canDispatch === true

    const canRecover =
        !error &&
        data.canRecover === true

    const [busyId, setBusyId] =
        useState("")

    const [actionError, setActionError] =
        useState("")

    const [selectedTab, setSelectedTab] =
        useState("confirmed")

    const [selectedOrderId, setSelectedOrderId] =
        useState("")

    const [mobileDetailOpen, setMobileDetailOpen] =
        useState(false)

    const actionRef = useRef(false)

    // =====================================
    // SEPARAR PEDIDOS POR STATUS
    // =====================================

    const confirmedOrders = orders.filter(
        order => order.status === "confirmed"
    )

    const preparingOrders = orders.filter(
        order => order.status === "preparing"
    )

    const deliveryOrders = orders.filter(
        order => order.status === "out_for_delivery"
    )

    const completedOrders = orders.filter(
        order => order.status === "completed"
    )

    const tabs = [
        {
            id: "confirmed",
            label: "Novos pedidos",
            orders: confirmedOrders
        },
        {
            id: "preparing",
            label: "Em preparação",
            orders: preparingOrders
        },
        {
            id: "out_for_delivery",
            label: "Em entrega",
            orders: deliveryOrders
        },
        {
            id: "completed",
            label: "Concluídos",
            orders: completedOrders
        },
        {
            id: "review",
            label: "Em análise",
            orders: reviewOrders
        }
    ]

    // =====================================
    // MANTER PEDIDO SELECIONADO
    // =====================================

    // Localizar o pedido selecionado em todas
    // as abas, inclusive após mudar de status.

    const selectedOrderTab = selectedOrderId
        ? tabs.find(tab =>
            tab.orders.some(
                order => order._id === selectedOrderId
            )
        )
        : null

    const activeTab =
        selectedOrderTab ||
        tabs.find(
            tab => tab.id === selectedTab
        )

    const visibleOrders =
        activeTab?.orders || []

    const selectedOrder =
        visibleOrders.find(
            order => order._id === selectedOrderId
        ) ||
        visibleOrders[0] ||
        null

    const effectiveOrderId =
        selectedOrder?._id || ""

    const effectiveTabId =
        activeTab?.id || selectedTab

    // Sincronizar a seleção quando o monitor
    // atualizar os dados dos pedidos.

    useEffect(() => {
        if (busyId) return

        if (selectedTab !== effectiveTabId) {
            setSelectedTab(effectiveTabId)
        }

        if (selectedOrderId !== effectiveOrderId) {
            setSelectedOrderId(effectiveOrderId)
        }

        if (!effectiveOrderId) {
            setMobileDetailOpen(false)
        }
    }, [
        selectedTab,
        effectiveTabId,
        selectedOrderId,
        effectiveOrderId,
        busyId
    ])

    // =====================================
    // INDICADORES
    // =====================================

    const stats = [
        {
            label: "Novos pedidos",
            value: confirmedOrders.length,
            type: "new",
            tab: "confirmed"
        },
        {
            label: "Em preparação",
            value: preparingOrders.length,
            type: "preparing",
            tab: "preparing"
        },
        {
            label: "Em entrega",
            value: deliveryOrders.length,
            type: "delivery",
            tab: "out_for_delivery"
        },
        {
            label: "Em análise",
            value: reviewOrders.length,
            type: "review",
            tab: "review"
        }
    ]

    // =====================================
    // SELEÇÃO
    // =====================================

    function handleSelectTab(tabId) {
        setSelectedTab(tabId)
        setSelectedOrderId("")
        setMobileDetailOpen(false)
        setActionError("")
    }

    function handleSelectOrder(orderId) {
        setSelectedOrderId(orderId)
        setMobileDetailOpen(true)
        setActionError("")
    }

    // =====================================
    // EXECUTAR AÇÕES
    // =====================================

    async function handleOrderAction(
        orderId,
        action,
        value
    ) {
        if (
            actionRef.current ||
            error
        ) {
            return
        }

        if (
            action === "prepare" &&
            !canPrepare
        ) {
            return
        }

        if (
            ["dispatch", "refresh"].includes(action) &&
            !canDispatch
        ) {
            return
        }

        if (
            action === "recover" &&
            !canRecover
        ) {
            return
        }

        actionRef.current = true

        setBusyId(orderId)
        setActionError("")

        try {
            let response

            switch (action) {
                case "prepare":
                    response =
                        await api.prepareOnlineOrder(
                            orderId
                        )

                    if (
                        response?.status !== "preparing"
                    ) {
                        throw new Error(
                            "Resposta de preparação inválida."
                        )
                    }

                    break

                case "dispatch":
                    response =
                        await api.requestOnlineDelivery(
                            orderId,
                            value
                        )

                    break

                case "refresh":
                    response =
                        await api.refreshOnlineDelivery(
                            orderId
                        )

                    break

                case "recover":
                    response =
                        await api.recoverOnlineDelivery(
                            orderId,
                            value
                        )

                    break

                default:
                    throw new Error(
                        "Operação inválida."
                    )
            }

            if (
                response?.orderId !== orderId
            ) {
                throw new Error(
                    "Resposta incompatível com o pedido."
                )
            }

            if (action === "prepare") {
                setSelectedTab("preparing")
                setSelectedOrderId(orderId)
            }

        } catch (error) {
            setActionError(
                error.message ||
                "Não foi possível concluir a operação."
            )

        } finally {
            try {
                await refresh(true)
            } finally {
                actionRef.current = false
                setBusyId("")
            }
        }
    }

    // =====================================
    // RENDERIZAÇÃO
    // =====================================

    return (
        <section className="online-orders online-orders--workspace">

            {/* CABEÇALHO */}

            <header className="online-orders__header">
                <div>
                    <h1 className="online-orders__title">
                        Pedidos online
                    </h1>

                    <p className="online-orders__subtitle">
                        {store?.name || "Eskimó"}
                        {" — Central de atendimento"}
                    </p>
                </div>

                <button
                    type="button"
                    className="online-orders__refresh"
                    onClick={() => refresh(true)}
                    disabled={
                        loading ||
                        refreshing ||
                        Boolean(busyId)
                    }
                >
                    {refreshing
                        ? "Atualizando..."
                        : "Atualizar pedidos"}
                </button>
            </header>

            {/* AMBIENTE E MONITORAMENTO */}

            <div className="order-workspace__information">
                <div className="online-orders__environment">
                    Ambiente de teste — não realizar entregas reais.

                    {!loading && !error && !canPrepare &&
                        " Apenas consulta disponível."}

                    {!loading && !error && canPrepare &&
                        !canDispatch &&
                        " Entregas desativadas."}
                </div>

                {lastUpdate && (
                    <p className="online-orders__updated">
                        Última atualização:{" "}
                        {lastUpdate.toLocaleTimeString("pt-BR")}

                        {!error &&
                            " — Monitoramento automático ativo"}
                    </p>
                )}
            </div>

            {/* INDICADORES */}

            <div className="online-orders__stats">
                {stats.map(stat => (
                    <button
                        key={stat.type}
                        type="button"
                        className={
                            `online-orders__stat online-orders__stat--${stat.type}`
                        }
                        aria-pressed={
                            effectiveTabId === stat.tab
                        }
                        disabled={Boolean(busyId)}
                        onClick={() =>
                            handleSelectTab(stat.tab)
                        }
                    >
                        <div className="online-orders__stat-container">
                            <span>{stat.label}</span>

                            <strong>{stat.value}</strong>
                        </div>
                    </button>
                ))}
            </div>

            {/* FILTROS */}

            <nav
                className="online-orders__tabs"
                aria-label="Filtrar pedidos"
            >
                {tabs.map(tab => (
                    <button
                        key={tab.id}
                        type="button"
                        className={
                            "online-orders__tab" +
                            (
                                effectiveTabId === tab.id
                                    ? " online-orders__tab--active"
                                    : ""
                            )
                        }
                        aria-pressed={
                            effectiveTabId === tab.id
                        }
                        disabled={Boolean(busyId)}
                        onClick={() =>
                            handleSelectTab(tab.id)
                        }
                    >
                        {tab.label}

                        <span className="online-orders__tab-count">
                            {tab.orders.length}
                        </span>
                    </button>
                ))}
            </nav>

            {/* MENSAGENS */}

            {error && (
                <p
                    className="online-orders__error"
                    role="alert"
                >
                    {error}

                    {" — Dados possivelmente desatualizados. "}

                    Operações bloqueadas até a reconexão.
                </p>
            )}

            {actionError && (
                <p
                    className="online-orders__error"
                    role="alert"
                >
                    {actionError}
                </p>
            )}

            {/* CENTRAL DE PEDIDOS */}

            <div
                className={
                    "order-workspace" +
                    (
                        mobileDetailOpen &&
                        selectedOrder
                            ? " order-workspace--detail-open"
                            : ""
                    )
                }
            >

                {/* LISTA VERTICAL À ESQUERDA */}

                <aside
                    className="order-workspace__list-panel"
                    aria-label="Lista de pedidos"
                >
                    <header className="order-workspace__list-header">
                        <h2>
                            {activeTab?.label || "Pedidos"}
                        </h2>

                        <p>
                            {visibleOrders.length}{" "}
                            {visibleOrders.length === 1
                                ? "pedido encontrado"
                                : "pedidos encontrados"}
                        </p>
                    </header>

                    <div className="order-workspace__list-scroll">

                        {loading && (
                            <p
                                className="order-workspace__list-empty"
                                role="status"
                            >
                                Carregando pedidos...
                            </p>
                        )}

                        {!loading &&
                            visibleOrders.length === 0 && (
                                <p className="order-workspace__list-empty">
                                    {error
                                        ? "Não foi possível consultar os pedidos."
                                        : "Nenhum pedido nesta seção."}
                                </p>
                            )}

                        {visibleOrders.map(order => (
                            <OrderListItem
                                key={order._id}
                                order={order}
                                selected={
                                    effectiveOrderId === order._id
                                }
                                review={
                                    effectiveTabId === "review"
                                }
                                onSelect={orderId => {
                                    if (!busyId) {
                                        handleSelectOrder(orderId)
                                    }
                                }}
                            />
                        ))}
                    </div>
                </aside>

                {/* PEDIDO DETALHADO À DIREITA */}

                <main
                    className="order-workspace__detail-panel"
                    aria-label="Detalhes do pedido"
                >
                    {selectedOrder ? (
                        <OrderDetails
                            key={selectedOrder._id}
                            order={selectedOrder}
                            busyId={busyId}
                            canPrepare={canPrepare}
                            canDispatch={canDispatch}
                            canRecover={canRecover}
                            review={
                                effectiveTabId === "review"
                            }
                            onAction={handleOrderAction}
                            onBack={() =>
                                setMobileDetailOpen(false)
                            }
                        />
                    ) : (
                        <EmptyDetails />
                    )}
                </main>
            </div>
        </section>
    )
}
