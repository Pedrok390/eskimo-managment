
import { useRef, useState } from "react"

import api from "../../utils/api"

import { useOrderMonitor } from "./OrderMonitor"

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

const deliveryLabels = {
    pending: "Procurando entregador",
    pickup: "Entregador a caminho da loja",
    pickup_complete: "Produtos coletados",
    dropoff: "A caminho do cliente",
    delivered: "Entregue",
    canceled: "Entrega cancelada",
    returned: "Entrega devolvida"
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
    if (!value) return "Não informada"

    const date = new Date(value)

    return Number.isFinite(date.getTime())
        ? date.toLocaleTimeString("pt-BR", {
            hour: "2-digit",
            minute: "2-digit"
        })
        : "Não informada"
}

function getTrackingUrl(value) {
    if (!value) return null

    try {
        const url = new URL(value)

        const allowed = [
            "uber.com",
            "ubereats.com"
        ].some(domain =>
            url.hostname === domain ||
            url.hostname.endsWith(`.${domain}`)
        )

        return url.protocol === "https:" && allowed
            ? value
            : null

    } catch {
        return null
    }
}

// =====================================
// DESCRIÇÕES DE PENDÊNCIAS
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
        return "O valor da cotação de entrega foi alterado."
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
// IDENTIFICAÇÃO DO ENTREGADOR
// =====================================

function CourierInfo({ delivery }) {
    const terminal = [
        "delivered",
        "canceled",
        "returned"
    ].includes(delivery.providerStatus)

    const courier =
        terminal
            ? delivery.lastCourier
            : delivery.courier

    if (!courier) {
        return (
            <p className="online-order__notice">
                {terminal
                    ? "Identificação do entregador indisponível."
                    : "Aguardando informações do entregador."}
            </p>
        )
    }

    const vehicle = [
        courier.vehicleMake,
        courier.vehicleModel
    ].filter(Boolean).join(" ")

    return (
        <div className="online-order__courier">
            <p className="online-order__courier-label">
                {terminal
                    ? "Último entregador registrado"
                    : "Entregador designado"}
            </p>

            <strong className="online-order__courier-name">
                {courier.name || "Nome não informado"}
            </strong>

            <div className="online-order__vehicle-grid">
                <div>
                    <span>Veículo</span>
                    <strong>
                        {vehicle || "Não informado"}
                    </strong>
                </div>

                <div>
                    <span>Tipo</span>
                    <strong>
                        {courier.vehicleType || "Não informado"}
                    </strong>
                </div>

                <div>
                    <span>Cor</span>
                    <strong>
                        {courier.vehicleColor || "Não informada"}
                    </strong>
                </div>

                <div>
                    <span>Placa informada</span>
                    <strong className="online-order__plate">
                        {courier.vehicleLicensePlate ||
                            "Não informada"}
                    </strong>
                </div>
            </div>

            {!terminal && (
                <p className="online-order__notice">
                    Confira a identificação e o número do
                    pedido antes de entregar os produtos.
                </p>
            )}

            {courier.observedAt && (
                <p className="online-order__small">
                    Identificação atualizada em{" "}
                    {formatDate(courier.observedAt)}
                </p>
            )}
        </div>
    )
}

// =====================================
// INFORMAÇÕES DA ENTREGA
// =====================================

function DeliveryInfo({ delivery }) {
    const trackingUrl =
        getTrackingUrl(delivery.trackingUrl)

    const terminal = [
        "delivered",
        "canceled",
        "returned"
    ].includes(delivery.providerStatus)

    const collected = [
        "pickup_complete",
        "dropoff"
    ].includes(delivery.providerStatus)

    const status =
        delivery.status === "needs_review" ||
        delivery.dispatchStalled
            ? "Entrega em verificação"
            : delivery.status === "dispatching"
                ? "Confirmando contratação"
                : deliveryLabels[delivery.providerStatus] ||
                    "Aguardando informações"

    return (
        <section className="online-order__delivery">
            <div className="online-order__delivery-header">
                <h3>Uber Direct</h3>

                <span className="online-order__delivery-tag">
                    {status}
                </span>
            </div>

            {!terminal && (
                <>
                    {delivery.courierImminent && (
                        <div className="online-order__arrival">
                            {delivery.providerStatus === "pickup"
                                ? "Entregador próximo à loja"
                                : collected
                                    ? "Entregador próximo ao destino"
                                    : "Entregador próximo ao ponto de atendimento"}
                        </div>
                    )}

                    <div className="online-order__eta">
                        <span>
                            {collected
                                ? "Previsão de entrega"
                                : "Previsão de coleta"}
                        </span>

                        <strong>
                            {formatTime(
                                collected
                                    ? delivery.dropoffEta
                                    : delivery.pickupEta
                            )}
                        </strong>
                    </div>
                </>
            )}

            <CourierInfo delivery={delivery} />

            {trackingUrl && !terminal && (
                <a
                    className="online-order__tracking"
                    href={trackingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    Acompanhar entrega
                </a>
            )}

            {delivery.lastSyncedAt && (
                <p className="online-order__small">
                    Última consulta à Uber:{" "}
                    {formatDate(delivery.lastSyncedAt)}
                </p>
            )}
        </section>
    )
}

// =====================================
// CARD DO PEDIDO
// =====================================

function OrderCard({
    order,
    onAction,
    busyId,
    canPrepare,
    canDispatch,
    canRecover,
    review = false
}) {
    const [packageSize, setPackageSize] =
        useState("")

    const [recoveryId, setRecoveryId] =
        useState("")

    const address =
        order.customer?.address || {}

    const delivery =
        order.delivery

    const busy =
        Boolean(busyId)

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
        delivery?.canSync

    const canRecoverDelivery =
        canRecover &&
        review &&
        delivery &&
        !delivery.providerDeliveryId &&
        (
            delivery.status === "needs_review" ||
            delivery.dispatchStalled
        )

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

    function handleRecoverDelivery() {
        const id = recoveryId.trim()

        if (
            !canRecoverDelivery ||
            busy ||
            !/^del_[a-zA-Z0-9_-]+$/.test(id)
        ) {
            return
        }

        onAction(order._id, "recover", id)
    }

    return (
        <article
            className={
                "online-order" +
                (review ? " online-order--review" : "")
            }
        >
            <header className="online-order__header">
                <div>
                    <span className="online-order__number">
                        Pedido #{order._id.slice(-6).toUpperCase()}
                    </span>

                    <p className="online-order__date">
                        {formatDate(order.createdAt)}
                    </p>
                </div>

                <span
                    className={
                        `online-order__status online-order__status--${order.status}`
                    }
                >
                    {statusLabels[order.status] ||
                        order.status}
                </span>
            </header>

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

            {review && (
                <div className="online-order__warning">
                    <strong>Atenção necessária</strong>

                    <p>
                        {getReviewDescription(order)}
                    </p>

                    {order.deliveryStatus === "quote_review" &&
                        order.latestDeliveryFee !== null && (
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

            {/* CLIENTE */}

            <section className="online-order__section">
                <h3>Cliente</h3>

                <strong>
                    {order.customer?.name || "Não informado"}
                </strong>

                <p>
                    {order.customer?.phone ||
                        "Telefone não informado"}
                </p>
            </section>

            {/* ENDEREÇO */}

            <section className="online-order__section">
                <h3>Endereço de entrega</h3>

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
            </section>

            {/* PRODUTOS */}

            <section className="online-order__section">
                <h3>Produtos</h3>

                <div className="online-order__items">
                    {(order.items || []).map((item, index) => (
                        <div
                            key={item._id || index}
                            className="online-order__item"
                        >
                            <div>
                                <strong>
                                    {item.quantity}x {item.name}
                                </strong>

                                {item.category && (
                                    <p className="online-order__category">
                                        {item.category}
                                    </p>
                                )}
                            </div>

                            <span>
                                {formatMoney(item.subtotal)}
                            </span>
                        </div>
                    ))}
                </div>
            </section>

            {/* VALORES */}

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

            {/* IDENTIFICAÇÃO DO ENTREGADOR */}

            {delivery && (
                <DeliveryInfo delivery={delivery} />
            )}

            {/* INICIAR PREPARAÇÃO */}

            {canStartPreparation && (
                <button
                    type="button"
                    className="online-order__button"
                    disabled={busy}
                    onClick={() =>
                        onAction(order._id, "prepare")
                    }
                >
                    {currentBusy
                        ? "Atualizando..."
                        : "Iniciar preparação"}
                </button>
            )}

            {/* SOLICITAR ENTREGADOR */}

            {canRequestDelivery && (
                <div className="online-order__dispatch">
                    <label htmlFor={`package-${order._id}`}>
                        Tamanho da embalagem
                    </label>

                    <select
                        id={`package-${order._id}`}
                        value={packageSize}
                        disabled={busy}
                        onChange={event =>
                            setPackageSize(event.target.value)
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

                    <p className="online-order__notice">
                        Solicite a coleta somente quando
                        os produtos estiverem prontos.
                    </p>
                </div>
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
                <button
                    type="button"
                    className="online-order__secondary"
                    disabled={busy}
                    onClick={() =>
                        onAction(order._id, "refresh")
                    }
                >
                    {currentBusy
                        ? "Consultando..."
                        : "Atualizar situação da entrega"}
                </button>
            )}

            {/* RECUPERAÇÃO ADMINISTRATIVA */}

            {canRecoverDelivery && (
                <div className="online-order__recovery">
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
                            setRecoveryId(event.target.value)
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
                </div>
            )}

            {review && (
                <p className="online-order__notice">
                    Resolva a pendência antes de
                    prosseguir com o atendimento.
                </p>
            )}
        </article>
    )
}

// =====================================
// PÁGINA DE PEDIDOS
// =====================================

export default function Orders() {
    // Dados compartilhados pelo monitor global.

    const {
        data,
        loading,
        refreshing,
        error,
        lastUpdate,
        refresh
    } = useOrderMonitor()

    const orders = data.orders
    const reviewOrders = data.reviewOrders

    const store = data.store

    const canPrepare =
        !error && data.canPrepare === true

    const canDispatch =
        !error && data.canDispatch === true

    const canRecover =
        !error && data.canRecover === true

    const [busyId, setBusyId] = useState("")
    const [actionError, setActionError] = useState("")

    const [selectedTab, setSelectedTab] =
        useState("confirmed")

    const actionRef = useRef(false)

    // =====================================
    // EXECUTAR AÇÃO
    // =====================================

    async function handleOrderAction(
        orderId,
        action,
        value
    ) {
        if (actionRef.current || error) return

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
                        await api.prepareOnlineOrder(orderId)

                    if (response?.status !== "preparing") {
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
                    throw new Error("Operação inválida.")
            }

            if (response?.orderId !== orderId) {
                throw new Error(
                    "Resposta incompatível com o pedido."
                )
            }

            if (action === "prepare") {
                setSelectedTab("preparing")
            }

        } catch (error) {
            setActionError(
                error.message ||
                "Não foi possível concluir a operação."
            )

        } finally {
            // Forçar uma consulta atualizada após
            // qualquer operação, mesmo em caso de erro.

            await refresh(true)

            actionRef.current = false

            setBusyId("")
        }
    }

    // =====================================
    // FILTRAR PEDIDOS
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

    const visibleOrders =
        tabs.find(
            tab => tab.id === selectedTab
        )?.orders || []

    const stats = [
        {
            label: "Novos pedidos",
            value: confirmedOrders.length,
            type: "new"
        },
        {
            label: "Em preparação",
            value: preparingOrders.length,
            type: "preparing"
        },
        {
            label: "Em entrega",
            value: deliveryOrders.length,
            type: "delivery"
        },
        {
            label: "Em análise",
            value: reviewOrders.length,
            type: "review"
        }
    ]

    // =====================================
    // RENDERIZAÇÃO
    // =====================================

    return (
        <section className="online-orders">
            <header className="online-orders__header">
                <div>
                    <h1 className="online-orders__title">
                        Pedidos online
                    </h1>

                    <p className="online-orders__subtitle">
                        {store?.name || "Eskimó"} — Central de atendimento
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

            <div className="online-orders__environment">
                Ambiente de teste — não realizar entregas reais.
            </div>

            {!loading && !error && !canPrepare && (
                <p className="online-orders__environment">
                    Operações desativadas.
                    Apenas consulta disponível.
                </p>
            )}

            {!loading &&
                !error &&
                canPrepare &&
                !canDispatch && (
                    <p className="online-orders__environment">
                        Contratação de entregas desativada.
                    </p>
                )}

            {lastUpdate && (
                <p className="online-orders__updated">
                    Última atualização:{" "}
                    {lastUpdate.toLocaleTimeString("pt-BR")}

                    {!error && " — Monitoramento automático ativo"}
                </p>
            )}

            {/* INDICADORES */}

            <div className="online-orders__stats">
                {stats.map(stat => (
                    <div
                        key={stat.type}
                        className={
                            `online-orders__stat online-orders__stat--${stat.type}`
                        }
                    >
                        <div className="online-orders__stat-container">
                            <span>{stat.label}</span>
                            <strong>{stat.value}</strong>
                        </div>
                    </div>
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
                                selectedTab === tab.id
                                    ? " online-orders__tab--active"
                                    : ""
                            )
                        }
                        aria-pressed={
                            selectedTab === tab.id
                        }
                        onClick={() =>
                            setSelectedTab(tab.id)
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

            {loading && (
                <p role="status">
                    Carregando pedidos...
                </p>
            )}

            {error && (
                <p
                    className="online-orders__error"
                    role="alert"
                >
                    {error}

                    {" — "}

                    Os dados podem estar desatualizados.
                    As operações foram bloqueadas até
                    a reconexão.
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

            {!loading &&
                !error &&
                visibleOrders.length === 0 && (
                    <div className="online-orders__empty">
                        <h3>
                            Nenhum pedido nesta seção
                        </h3>

                        <p>
                            Os pedidos aparecerão automaticamente aqui.
                        </p>
                    </div>
                )}

            {/* LISTA DE PEDIDOS */}

            <div className="online-orders__grid">
                {visibleOrders.map(order => (
                    <OrderCard
                        key={order._id}
                        order={order}
                        onAction={handleOrderAction}
                        busyId={busyId}
                        canPrepare={canPrepare}
                        canDispatch={canDispatch}
                        canRecover={canRecover}
                        review={selectedTab === "review"}
                    />
                ))}
            </div>
        </section>
    )
}
