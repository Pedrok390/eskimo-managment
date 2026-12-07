
import {
    useContext,
    useEffect,
    useState
} from "react"

import CurrentUserContext from "../../contexts/CurrentUserContext"

import salesHistoryApi from "../../utils/salesHistoryApi"

import SaleDetails from
    "../Popup/components/SaleDetails/SaleDetails"

// =====================================
// CONFIGURAÇÕES
// =====================================

const TIME_ZONE = "America/Sao_Paulo"

const METHODS = {
    cash: "Dinheiro",
    pix: "Pix",
    credit: "Crédito",
    debit: "Débito",
    voucher: "Vale"
}

const STATUSES = {
    completed: "Concluída",
    confirmed: "Confirmada",
    pending: "Pendente",
    preparing: "Em preparação",
    out_for_delivery: "Em entrega",
    cancelled: "Cancelada"
}

const PAYMENT_STATUSES = {
    paid: "Pago",
    unpaid: "Não pago",
    partially_paid: "Pago parcialmente",
    refunded: "Estornado",
    partially_refunded: "Estorno parcial",
    needs_review: "Em revisão"
}

// =====================================
// FUNÇÕES AUXILIARES
// =====================================

function today() {
    const formatter = new Intl.DateTimeFormat(
        "en-CA",
        {
            timeZone: TIME_ZONE,
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
        }
    )

    const parts = Object.fromEntries(
        formatter.formatToParts(new Date())
            .map(part => [
                part.type,
                part.value
            ])
    )

    return `${parts.year}-${parts.month}-${parts.day}`
}

function money(cents) {
    if (!Number.isSafeInteger(cents)) {
        return "—"
    }

    return (cents / 100).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    })
}

function formatTime(value) {
    const date = new Date(value)

    if (!value || !Number.isFinite(date.getTime())) {
        return "—"
    }

    return date.toLocaleTimeString("pt-BR", {
        timeZone: TIME_ZONE,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
    })
}

function paymentMethods(sale) {
    const methods = sale.paymentMethods || []

    if (!methods.length) {
        return "Não informado"
    }

    return methods
        .map(method => METHODS[method] || method)
        .join(" + ")
}

// =====================================
// HISTÓRICO DA UNIDADE
// =====================================

function SalesWorkspace({ store }) {
    const [filters, setFilters] = useState(() => ({
        date: today(),
        channel: "all",
        page: 1
    }))

    const [data, setData] = useState(null)

    const [loading, setLoading] = useState(true)

    const [error, setError] = useState("")

    const [revision, setRevision] = useState(0)

    const [selectedOrderId, setSelectedOrderId] =
        useState(null)

    // =====================================
    // CONSULTAR HISTÓRICO
    // =====================================

    useEffect(() => {
        let active = true

        const controller = new AbortController()

        setLoading(true)
        setError("")
        setData(null)

        salesHistoryApi.getHistory({
            storeId: store._id,
            date: filters.date,
            channel: filters.channel,
            page: filters.page,
            limit: 50,
            signal: controller.signal
        })
            .then(result => {
                if (active) {
                    setData(result)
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

    }, [
        store._id,
        filters.date,
        filters.channel,
        filters.page,
        revision
    ])

    const sales = data?.sales || []

    const pagination = data?.pagination

    // =====================================
    // FILTROS
    // =====================================

    function changeDate(value) {
        if (!value) return

        setSelectedOrderId(null)
        setData(null)
        setLoading(true)
        setError("")

        setFilters(current => ({
            ...current,
            date: value,
            page: 1
        }))

        setRevision(value => value + 1)
    }

    function changeChannel(value) {
        setSelectedOrderId(null)
        setData(null)
        setLoading(true)
        setError("")

        setFilters(current => ({
            ...current,
            channel: value,
            page: 1
        }))

        setRevision(value => value + 1)
    }

    function changePage(page) {
        if (
            !Number.isSafeInteger(page) ||
            page < 1 ||
            loading ||
            page === filters.page
        ) {
            return
        }

        setData(null)
        setLoading(true)
        setError("")

        setFilters(current => ({
            ...current,
            page
        }))
    }

    // =====================================
    // ATUALIZAÇÃO MANUAL
    // =====================================

    function refresh() {
        setData(null)
        setLoading(true)
        setError("")

        setFilters(current => ({
            ...current,
            page: 1
        }))

        setRevision(value => value + 1)
    }

    // =====================================
    // ATUALIZAR APÓS ALTERAÇÃO DE VENDA
    // =====================================

    function refreshCurrentPage() {
        setData(null)
        setLoading(true)
        setError("")

        // Preservar os filtros, a página
        // e o popup atualmente selecionado.

        setRevision(value => value + 1)
    }

    // =====================================
    // INTERFACE
    // =====================================

    return (
        <section className="sales-history">

            {/* CABEÇALHO */}

            <header className="sales-history__header">

                <div>

                    <h1>Histórico de vendas</h1>

                    <p>{store.name}</p>

                </div>

                <button
                    type="button"
                    className="sales-history__button sales-history__button--primary"
                    disabled={loading}
                    onClick={refresh}
                >
                    {loading
                        ? "Atualizando..."
                        : "Atualizar vendas"}
                </button>

            </header>

            {/* AMBIENTE */}

            <p className="sales-history__notice">
                Ambiente de testes. Os valores exibidos
                não representam faturamento real.
            </p>

            {/* FILTROS */}

            <div className="sales-history__filters">

                <label>

                    Data da venda

                    <input
                        type="date"
                        value={filters.date}
                        max={today()}
                        onChange={event =>
                            changeDate(event.target.value)
                        }
                    />

                </label>

                <label>

                    Canal de venda

                    <select
                        value={filters.channel}
                        onChange={event =>
                            changeChannel(event.target.value)
                        }
                    >

                        <option value="all">
                            Todos os canais
                        </option>

                        <option value="store">
                            Loja física
                        </option>

                        <option value="online">
                            Pedidos online
                        </option>

                    </select>

                </label>

                <button
                    type="button"
                    className="sales-history__button"
                    onClick={() => changeDate(today())}
                >
                    Hoje
                </button>

            </div>

            {/* RESUMO */}

            <div className="sales-history__summary">

                <article className="sales-history__summary-card">

                    <span>Registros na data selecionada</span>

                    <strong>
                        {pagination?.total ?? "—"}
                    </strong>

                    <small>
                        Inclui vendas canceladas
                    </small>

                </article>

                <article className="sales-history__summary-card">

                    <span>Registros nesta página</span>

                    <strong>
                        {data ? sales.length : "—"}
                    </strong>

                    <small>Até 50 vendas por página</small>

                </article>

            </div>

            {/* MENSAGENS */}

            {loading && (

                <p
                    className="sales-history__notice"
                    role="status"
                >
                    Consultando vendas...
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
                        onClick={refresh}
                    >
                        Tentar novamente
                    </button>

                </div>

            )}

            {/* LISTAGEM */}

            {!loading && !error && data && (

                <div className="sales-history__list">

                    <div className="sales-history__table-container">

                        <table className="sales-history__table">

                            <thead>

                                <tr>
                                    <th>Horário</th>
                                    <th>Venda</th>
                                    <th>Canal / Caixa</th>
                                    <th>Funcionário</th>
                                    <th>Produtos</th>
                                    <th>Pagamento</th>
                                    <th>Situação</th>
                                    <th>Total</th>
                                    <th>Ações</th>
                                </tr>

                            </thead>

                            <tbody>

                                {sales.map(sale => (

                                    <tr
                                        key={sale.orderId}
                                        className={
                                            sale.status === "cancelled"
                                                ? "sales-history__row--cancelled"
                                                : ""
                                        }
                                    >

                                        <td>
                                            {formatTime(sale.soldAt)}
                                        </td>

                                        <td>

                                            <strong>
                                                #{sale.orderId.slice(-8).toUpperCase()}
                                            </strong>

                                            {sale.legacy && (

                                                <small>
                                                    Registro antigo
                                                </small>

                                            )}

                                        </td>

                                        <td>

                                            {sale.channel === "online"
                                                ? "Online"
                                                : "Loja física"}

                                            <small>
                                                {sale.cashRegister?.name ||
                                                    "—"}
                                            </small>

                                        </td>

                                        <td>
                                            {sale.employee?.name ||
                                                "—"}
                                        </td>

                                        <td>
                                            {sale.totalQuantity} un.
                                        </td>

                                        <td>
                                            {paymentMethods(sale)}
                                        </td>

                                        <td>

                                            <span
                                                className={
                                                    "sales-history__status" +
                                                    (
                                                        sale.status === "cancelled"
                                                            ? " sales-history__status--cancelled"
                                                            : sale.status === "completed"
                                                                ? " sales-history__status--completed"
                                                                : ""
                                                    )
                                                }
                                            >

                                                {STATUSES[sale.status] ||
                                                    sale.status}

                                            </span>

                                            <small>

                                                {PAYMENT_STATUSES[sale.paymentStatus] ||
                                                    "—"}

                                            </small>

                                        </td>

                                        <td
                                            className="sales-history__amount"
                                        >

                                            {sale.status === "cancelled"
                                                ? (
                                                    <>

                                                        <del>
                                                            {money(sale.totalInCents)}
                                                        </del>

                                                        <small>
                                                            Valor original
                                                        </small>

                                                    </>
                                                )
                                                : money(sale.totalInCents)}

                                        </td>

                                        <td>

                                            <button
                                                type="button"
                                                className="sales-history__button sales-history__button--details"
                                                onClick={() =>
                                                    setSelectedOrderId(
                                                        sale.orderId
                                                    )
                                                }
                                            >
                                                Ver detalhes
                                            </button>

                                        </td>

                                    </tr>

                                ))}

                                {sales.length === 0 && (

                                    <tr>

                                        <td
                                            colSpan={9}
                                            className="sales-history__empty"
                                        >
                                            Nenhuma venda encontrada
                                            nesta página.
                                        </td>

                                    </tr>

                                )}

                            </tbody>

                        </table>

                    </div>

                    {/* PAGINAÇÃO */}

                    {pagination && (

                        <footer className="sales-history__pagination">

                            <p>

                                Página {pagination.page} de{" "}

                                {Math.max(
                                    1,
                                    pagination.totalPages
                                )}

                                {" · "}

                                {pagination.total} registro(s)

                            </p>

                            <div>

                                <button
                                    type="button"
                                    className="sales-history__button"
                                    disabled={filters.page <= 1}
                                    onClick={() =>
                                        changePage(filters.page - 1)
                                    }
                                >
                                    Anterior
                                </button>

                                <button
                                    type="button"
                                    className="sales-history__button"
                                    disabled={!pagination.hasNext}
                                    onClick={() =>
                                        changePage(filters.page + 1)
                                    }
                                >
                                    Próxima
                                </button>

                            </div>

                        </footer>

                    )}

                </div>

            )}

            {/* POPUP DE DETALHES */}

            {selectedOrderId && (

                <SaleDetails
                    key={`${store._id}:${selectedOrderId}`}
                    storeId={store._id}
                    orderId={selectedOrderId}
                    onSaleChanged={refreshCurrentPage}
                    onClosePopup={() =>
                        setSelectedOrderId(null)
                    }
                />

            )}

        </section>
    )
}

// =====================================
// PÁGINA PRINCIPAL
// =====================================

export default function Sales() {
    const {
        currentUser,
        selectedStore,
        storesLoading,
        storesError,
        reloadStores
    } = useContext(CurrentUserContext)

    if (
        !["owner", "employee"].includes(
            currentUser?.role
        )
    ) {
        return (
            <p className="sales-history__error">
                Você não possui acesso ao histórico de vendas.
            </p>
        )
    }

    if (storesLoading) {
        return (
            <p className="sales-history__notice">
                Carregando unidade...
            </p>
        )
    }

    if (storesError) {
        return (
            <div className="sales-history__error">

                <p>{storesError}</p>

                <button
                    type="button"
                    className="sales-history__button"
                    onClick={reloadStores}
                >
                    Tentar novamente
                </button>

            </div>
        )
    }

    if (!selectedStore) {
        return (
            <p className="sales-history__error">
                Nenhuma unidade autorizada.
            </p>
        )
    }

    return (
        <SalesWorkspace
            key={selectedStore._id}
            store={selectedStore}
        />
    )
}
