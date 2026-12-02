
import { useEffect, useRef, useState } from "react"

import api from "../../utils/api"


const POLLING_INTERVAL = 15000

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

    return new Date(value).toLocaleString("pt-BR")
}

function getReviewDescription(order) {

    if (order.paymentStatus === "needs_review") {

        return "O pagamento precisa ser verificado."
    }

    if (order.deliveryStatus === "quote_review") {

        return "A cotação de entrega foi alterada."
    }

    if (order.paymentStatus === "paid") {

        return "Pagamento aprovado, aguardando finalização."
    }

    if (
        order.paymentStatus === "refunded" ||
        order.paymentStatus === "partially_refunded"
    ) {

        return "O pagamento possui estorno registrado."
    }

    if (order.paymentStatus === "partially_paid") {

        return "O valor integral ainda não foi confirmado."
    }

    return "Pedido aguardando análise."
}

// =====================================
// CARD DO PEDIDO
// =====================================

function OrderCard({

    order,

    onPrepare,

    busyId,

    canPrepare,

    review = false

}) {

    const address =
        order.customer?.address || {}

    const canStartPreparation =

        canPrepare &&

        !review &&

        order.status === "confirmed" &&

        order.paymentStatus === "paid" &&

        order.stockReservationStatus === "consumed"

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

                        Pedido #{
                            order._id.slice(-6).toUpperCase()
                        }

                    </span>

                    <p className="online-order__date">

                        {formatDate(order.createdAt)}

                    </p>

                </div>

                <span

                    className={

                        "online-order__status " +

                        `online-order__status--${order.status}`

                    }

                >

                    {statusLabels[order.status] || order.status}

                </span>

            </header>

            <div className="online-order__payment">

                {paymentLabels[order.paymentStatus] ||
                    order.paymentStatus}

            </div>

            {review && (

                <div className="online-order__warning">

                    <strong>

                        Atenção necessária

                    </strong>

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

                                    {
                                        formatMoney(
                                            order.latestDeliveryFee
                                        )
                                    }

                                </p>

                            </>

                        )}

                </div>

            )}

            {/* CLIENTE */}

            <div className="online-order__section">

                <h3>

                    Cliente

                </h3>

                <strong>

                    {order.customer?.name || "Não informado"}

                </strong>

                <p>

                    {order.customer?.phone || "Telefone não informado"}

                </p>

            </div>

            {/* ENDEREÇO */}

            <div className="online-order__section">

                <h3>

                    Endereço de entrega

                </h3>

                <p>

                    {address.street}, {address.number}

                    {address.complement

                        ? ` - ${address.complement}`

                        : ""}

                </p>

                <p>

                    {address.neighborhood}{" - "}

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

            </div>

            {/* PRODUTOS */}

            <div className="online-order__section">

                <h3>

                    Produtos

                </h3>

                <div className="online-order__items">

                    {(order.items || []).map((item, index) => (

                        <div

                            className="online-order__item"

                            key={item._id || index}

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

            </div>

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

                    <strong>

                        Total

                    </strong>

                    <strong>

                        {formatMoney(order.total)}

                    </strong>

                </div>

            </div>

            {/* AÇÕES */}

            {canStartPreparation && (

                <button

                    type="button"

                    className="online-order__button"

                    disabled={Boolean(busyId)}

                    onClick={() => onPrepare(order._id)}

                >

                    {

                        busyId === order._id

                            ? "Atualizando..."

                            : "Iniciar preparação"

                    }

                </button>

            )}

            {!review && order.status === "preparing" && (

                <p className="online-order__notice">

                    Pedido em preparação.

                </p>

            )}

            {review && (

                <p className="online-order__notice">

                    Aguarde a resolução da pendência antes

                    de iniciar o atendimento.

                </p>

            )}

        </article>
    )
}

// =====================================
// CENTRAL DE PEDIDOS
// =====================================

export default function Orders() {

    const [orders, setOrders] = useState([])

    const [reviewOrders, setReviewOrders] = useState([])

    const [store, setStore] = useState(null)

    const [canPrepare, setCanPrepare] = useState(false)

    const [loading, setLoading] = useState(true)

    const [error, setError] = useState("")

    const [actionError, setActionError] = useState("")

    const [busyId, setBusyId] = useState("")

    const [lastUpdate, setLastUpdate] = useState(null)

    const [refreshVersion, setRefreshVersion] = useState(0)

    const [selectedTab, setSelectedTab] =
        useState("confirmed")

    const actionRef = useRef(false)

    const mountedRef = useRef(false)

    useEffect(() => {

        mountedRef.current = true

        return () => {

            mountedRef.current = false
        }

    }, [])

    // =====================================
    // CARREGAR PEDIDOS AUTOMATICAMENTE
    // =====================================

    useEffect(() => {

        if (busyId) return

        let active = true

        let timeout

        const controller = new AbortController()

        async function loadOrders() {

            try {

                const response =
                    await api.getOnlineOrders(

                        controller.signal

                    )

                if (!active) return

                if (

                    !Array.isArray(response?.orders) ||

                    !Array.isArray(response?.reviewOrders)

                ) {

                    throw new Error(
                        "Resposta inválida ao consultar pedidos."
                    )
                }

                setOrders(response.orders)

                setReviewOrders(response.reviewOrders)

                setStore(response.store)

                setCanPrepare(
                    response.canPrepare === true
                )

                setLastUpdate(new Date())

                setError("")

            } catch (error) {

                if (

                    !active ||

                    error.name === "AbortError"

                ) {

                    return
                }

                setError(

                    error.message ||

                    "Não foi possível carregar os pedidos."

                )

                setCanPrepare(false)

                if (
                    [401, 403, 404].includes(error.status)
                ) {

                    setOrders([])

                    setReviewOrders([])

                    setStore(null)
                }

            } finally {

                if (active) {

                    setLoading(false)

                    timeout = setTimeout(

                        loadOrders,

                        POLLING_INTERVAL

                    )
                }
            }
        }

        loadOrders()

        return () => {

            active = false

            controller.abort()

            clearTimeout(timeout)
        }

    }, [
        refreshVersion,
        busyId
    ])

    // =====================================
    // ATUALIZAÇÃO MANUAL
    // =====================================

    function handleRefresh() {

        if (busyId) return

        setRefreshVersion(
            current => current + 1
        )
    }

    // =====================================
    // INICIAR PREPARAÇÃO
    // =====================================

    async function handlePrepare(orderId) {

        if (
            actionRef.current ||
            !canPrepare
        ) return

        actionRef.current = true

        setBusyId(orderId)

        setActionError("")

        try {

            const response =
                await api.prepareOnlineOrder(orderId)

            if (!mountedRef.current) return

            if (

                response?.orderId !== orderId ||

                response?.status !== "preparing"

            ) {

                throw new Error(
                    "Resposta inválida ao atualizar pedido."
                )
            }

            setOrders(currentOrders =>

                currentOrders.map(order =>

                    order._id === orderId

                        ? {

                            ...order,

                            status: "preparing"

                        }

                        : order
                )
            )

            setSelectedTab("preparing")

        } catch (error) {

            if (mountedRef.current) {

                setActionError(

                    error.message ||

                    "Não foi possível iniciar a preparação."

                )
            }

        } finally {

            actionRef.current = false

            if (mountedRef.current) {

                setBusyId("")
            }
        }
    }

    // =====================================
    // FILTRAR PEDIDOS
    // =====================================

    const confirmedOrders =
        orders.filter(
            order => order.status === "confirmed"
        )

    const preparingOrders =
        orders.filter(
            order => order.status === "preparing"
        )

    const deliveryOrders =
        orders.filter(
            order => order.status === "out_for_delivery"
        )

    const completedOrders =
        orders.filter(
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

        tabs.find(tab => tab.id === selectedTab)?.orders || []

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

                        {store?.name || "Eskimó"}

                        {" — "}

                        Central de atendimento

                    </p>

                </div>

                <button

                    className="online-orders__refresh"

                    type="button"

                    onClick={handleRefresh}

                    disabled={loading || Boolean(busyId)}

                >

                    Atualizar pedidos

                </button>

            </header>

            <div className="online-orders__environment">

                Ambiente de teste — não realizar entregas reais.

            </div>

            {!canPrepare && !loading && !error && (

                <p className="online-orders__environment">

                    Operações desativadas. Apenas consulta disponível.

                </p>

            )}

            {lastUpdate && (

                <p className="online-orders__updated">

                    Última atualização: {

                        lastUpdate.toLocaleTimeString("pt-BR")

                    }

                </p>

            )}

            {/* INDICADORES */}

            <div className="online-orders__stats">

                <div className="online-orders__stat">
                    <div className="online-orders__stat-container">
                        <span>Novos pedidos</span>

                        <strong>{confirmedOrders.length}</strong>
                    </div>

                </div>

                <div className="online-orders__stat">
                    <div className="online-orders__stat-container">
                        <span>Em preparação</span>

                        <strong>{preparingOrders.length}</strong>
                    </div>
                </div>

                <div className="online-orders__stat">

                    <div className="online-orders__stat-container">
                        <span>Em entrega</span>

                        <strong>{deliveryOrders.length}</strong>
                    </div>

                </div>

                <div className="online-orders__stat online-orders__stat--review">
                    <div className="online-orders__stat-container">
                        <span>Em análise</span>

                        <strong>{reviewOrders.length}</strong>
                    </div>

                </div>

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

                        aria-pressed={selectedTab === tab.id}

                        onClick={() => setSelectedTab(tab.id)}

                    >

                        {tab.label}

                        <span className="online-orders__tab-count">

                            {tab.orders.length}

                        </span>

                    </button>

                ))}

            </nav>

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

            {!loading && !error && visibleOrders.length === 0 && (

                <div className="online-orders__empty">

                    <h3>

                        Nenhum pedido nesta seção

                    </h3>

                    <p>

                        Novos pedidos aparecerão automaticamente aqui.

                    </p>

                </div>

            )}

            {/* LISTA DE PEDIDOS */}

            <div className="online-orders__grid">

                {visibleOrders.map(order => (

                    <OrderCard

                        key={order._id}

                        order={order}

                        onPrepare={handlePrepare}

                        busyId={busyId}

                        canPrepare={canPrepare}

                        review={selectedTab === "review"}

                    />

                ))}

            </div>

        </section>
    )
}
