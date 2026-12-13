
import {
    useContext,
    useEffect,
    useState
} from "react"

import CurrentUserContext from
    "../../contexts/CurrentUserContext"

import salesHistoryApi from
    "../../utils/salesHistoryApi"

import Popup from "../Popup/Popup"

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
    voucher: "Voucher"
}

const CHANNELS = {
    all: "Todos os canais",
    store: "Loja física",
    online: "Pedidos online"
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

const EXCLUSION_REASONS = {
    legacy: "Registros antigos",
    environment: "Ambiente incompatível",
    financialReview: "Em revisão financeira",
    inconsistent: "Registros inconsistentes"
}

// =====================================
// FORMATAÇÃO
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

function formatDate(value) {
    if (!value) return "—"

    const parts = value.split("-")

    return parts.length === 3
        ? parts.reverse().join("/")
        : value
}

function formatTime(value) {
    const date = new Date(value)

    if (
        !value ||
        !Number.isFinite(date.getTime())
    ) {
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

    return methods.length
        ? methods.map(
            method => METHODS[method] || method
        ).join(" + ")
        : "Não informado"
}

// =====================================
// INDICADOR FINANCEIRO
// =====================================

function FinancialCard({
    label,
    value,
    type = ""
}) {
    return (
        <article
            className={
                "sales-financial__card" +
                (
                    type
                        ? ` sales-financial__card--${type}`
                        : ""
                )
            }
        >
            <span>{label}</span>
            <strong>{value}</strong>
        </article>
    )
}

// =====================================
// POPUP DE RESUMO FINANCEIRO
// =====================================

function FinancialSummaryPopup({
    store,
    date,
    channel,
    onClosePopup
}) {
    const [data, setData] = useState(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState("")
    const [revision, setRevision] = useState(0)

    // =====================================
    // CARREGAR RESUMO
    // =====================================

    useEffect(() => {
        let active = true

        const controller = new AbortController()

        setLoading(true)
        setError("")
        setData(null)

        salesHistoryApi.getSummary({
            storeId: store._id,
            date,
            channel,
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
        date,
        channel,
        revision
    ])

    const summary = data?.summary

    const noReliableData =
        summary &&
        summary.includedSales === 0 &&
        summary.excludedSales > 0

    function financialMoney(value) {
        return noReliableData
            ? "—"
            : money(value)
    }

    // =====================================
    // INTERFACE DO POPUP
    // =====================================

    return (
        <Popup
            title="Resumo financeiro do dia"
            onClosePopup={onClosePopup}
        >
            <div className="sale-details sales-financial">

                <div className="sales-financial__heading">

                    <div>
                        <h3>{store.name}</h3>

                        <p>
                            {formatDate(date)}
                            {" · "}
                            {CHANNELS[channel]}
                        </p>
                    </div>

                    <button
                        type="button"
                        className="sales-history__button"
                        disabled={loading}
                        onClick={() => {
                            setLoading(true)
                            setRevision(value => value + 1)
                        }}
                    >
                        Atualizar
                    </button>

                </div>

                {loading && (
                    <p
                        className="sales-history__notice"
                        role="status"
                    >
                        Calculando indicadores financeiros...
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

                {!loading && !error && summary && (
                    <>

                        {/* PRINCIPAIS INDICADORES */}

                        <div className="sales-financial__grid">

                            <FinancialCard
                                label="Vendas brutas"
                                value={
                                    financialMoney(
                                        summary.grossInCents
                                    )
                                }
                            />

                            <FinancialCard
                                label="Estornos"
                                type="negative"
                                value={
                                    financialMoney(
                                        summary.refundedInCents
                                    )
                                }
                            />

                            <FinancialCard
                                label="Vendas após estornos"
                                type="positive"
                                value={
                                    financialMoney(
                                        summary.netInCents
                                    )
                                }
                            />

                            <FinancialCard
                                label="Ticket médio"
                                value={
                                    financialMoney(
                                        summary.averageTicketInCents
                                    )
                                }
                            />

                        </div>

                        {/* QUANTIDADES */}

                        <div className="sales-financial__counts">

                            <div>
                                <span>Registros</span>
                                <strong>
                                    {summary.totalRecords}
                                </strong>
                            </div>

                            <div>
                                <span>Vendas válidas</span>
                                <strong>
                                    {noReliableData
                                        ? "—"
                                        : summary.validSales}
                                </strong>
                            </div>

                            <div>
                                <span>Canceladas e estornadas</span>
                                <strong>
                                    {noReliableData
                                        ? "—"
                                        : summary.cancelledSales}
                                </strong>
                            </div>

                        </div>

                        {/* FORMAS DE PAGAMENTO */}

                        <section className="sales-financial__section">

                            <h3>Formas de pagamento</h3>

                            <div className="sale-details__table-scroll">

                                <table className="sales-financial__table">

                                    <thead>
                                        <tr>
                                            <th>Pagamento</th>
                                            <th>Bruto</th>
                                            <th>Estornos</th>
                                            <th>Saldo</th>
                                        </tr>
                                    </thead>

                                    <tbody>

                                        {summary.paymentMethods.map(
                                            payment => (
                                                <tr key={payment.method}>

                                                    <td>
                                                        {METHODS[payment.method] ||
                                                            payment.method}
                                                    </td>

                                                    <td>
                                                        {financialMoney(
                                                            payment.grossInCents
                                                        )}
                                                    </td>

                                                    <td>
                                                        {financialMoney(
                                                            payment.refundedInCents
                                                        )}
                                                    </td>

                                                    <td>
                                                        <strong>
                                                            {financialMoney(
                                                                payment.netInCents
                                                            )}
                                                        </strong>
                                                    </td>

                                                </tr>
                                            )
                                        )}

                                    </tbody>

                                    <tfoot>

                                        <tr>
                                            <th>Total</th>

                                            <td>
                                                {financialMoney(
                                                    summary.grossInCents
                                                )}
                                            </td>

                                            <td>
                                                {financialMoney(
                                                    summary.refundedInCents
                                                )}
                                            </td>

                                            <td>
                                                {financialMoney(
                                                    summary.netInCents
                                                )}
                                            </td>
                                        </tr>

                                    </tfoot>

                                </table>

                            </div>

                        </section>

                        {/* REGISTROS EXCLUÍDOS */}

                        {summary.excludedSales > 0 && (

                            <div className="sales-history__error">

                                <strong>
                                    Resumo financeiro parcial
                                </strong>

                                <p>
                                    {summary.excludedSales} registro(s)
                                    não foram considerados nos indicadores.
                                </p>

                                {Object.entries(
                                    summary.excludedReasons
                                )
                                    .filter(([, count]) => count > 0)
                                    .map(([reason, count]) => (

                                        <p key={reason}>
                                            {EXCLUSION_REASONS[reason] ||
                                                reason}: {count}
                                        </p>

                                    ))}

                            </div>

                        )}

                        {summary.fullyRefundedSales >
                            summary.cancelledSales && (

                            <p className="sales-history__notice">
                                Vendas totalmente estornadas sem
                                cancelamento registrado: {
                                    summary.fullyRefundedSales -
                                    summary.cancelledSales
                                }.
                            </p>

                        )}

                        {/* INFORMAÇÕES COMPLEMENTARES */}

                        <div className="sales-financial__notes">

                            <p>
                                {summary.includedSales} de{" "}
                                {summary.totalRecords} registros
                                considerados.
                            </p>

                            <p>
                                Estornos vinculados às vendas
                                da data selecionada, registrados
                                até o momento da consulta.
                            </p>

                            <p>
                                Ambiente de testes. Valores antes
                                de taxas, despesas e impostos.
                            </p>

                            <p>
                                Atualizado às {
                                    formatTime(data.calculatedAt)
                                }.
                            </p>

                        </div>

                    </>
                )}

                <div className="sale-details__actions">

                    <button
                        type="button"
                        className="sales-history__button sales-history__button--primary"
                        onClick={onClosePopup}
                    >
                        Fechar resumo
                    </button>

                </div>

            </div>
        </Popup>
    )
}

// =====================================
// LINHA DA VENDA
// =====================================

function SaleRow({
    sale,
    onOpenDetails
}) {
    const cancelled =
        sale.status === "cancelled"

    const refunded =
        sale.paymentStatus === "refunded"

    return (
        <tr
            className={
                cancelled
                    ? "sales-history__row--cancelled"
                    : ""
            }
        >

            <td>
                <strong>
                    #{sale.orderId.slice(-8).toUpperCase()}
                </strong>

                <small>
                    {formatTime(sale.soldAt)}
                </small>

                <small>
                    {sale.fiscal?.issued
                        ? "NFC-e - Emissão registrada"
                        : sale.fiscal?.requested
                            ? "NFC-e - Não emitida"
                            : "Pedido"}
                </small>

                {sale.legacy && (
                    <small>Registro antigo</small>
                )}
            </td>

            <td>
                {sale.channel === "online"
                    ? "Online"
                    : "Loja física"}

                <small>
                    {sale.cashRegister?.name || "—"}
                </small>
            </td>

            <td>
                {sale.employee?.name || "—"}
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
                            cancelled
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

            <td className="sales-history__amount">

                {cancelled && refunded
                    ? (
                        <del>
                            {money(sale.totalInCents)}
                        </del>
                    )
                    : money(sale.totalInCents)}

                {cancelled && (
                    <small>Valor original</small>
                )}

            </td>

            <td>

                <button
                    type="button"
                    className="sales-history__button sales-history__button--details"
                    onClick={() =>
                        onOpenDetails(sale.orderId)
                    }
                >
                    Ver detalhes
                    <span aria-hidden="true"> ›</span>
                </button>

            </td>

        </tr>
    )
}

// =====================================
// HISTÓRICO DA UNIDADE
// =====================================

function SalesWorkspace({ store }) {
    const [filters, setFilters] = useState(() => ({
        date: today(),
        channel: "all",
        saleType: "all",
        page: 1
    }))

    const [data, setData] = useState(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState("")
    const [revision, setRevision] = useState(0)

    // Apenas um popup por vez.
    const [dialog, setDialog] = useState(null)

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
            saleType: filters.saleType,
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
        filters.saleType,
        filters.page,
        revision
    ])

    const sales = data?.sales || []
    const pagination = data?.pagination

    // =====================================
    // FILTROS E ATUALIZAÇÕES
    // =====================================

    function invalidateHistory() {
        setData(null)
        setLoading(true)
        setError("")
    }

    function changeFilters(changes) {
        if (dialog) return

        invalidateHistory()

        setFilters(current => ({
            ...current,
            ...changes,
            page: 1
        }))

        setRevision(value => value + 1)
    }

    function changePage(page) {
        if (
            dialog ||
            loading ||
            !Number.isSafeInteger(page) ||
            page < 1 ||
            page === filters.page
        ) {
            return
        }

        invalidateHistory()

        setFilters(current => ({
            ...current,
            page
        }))
    }

    function refresh() {
        changeFilters({})
    }

    function refreshCurrentPage() {
        // Atualizar após cancelamento sem
        // fechar os detalhes da venda.
        invalidateHistory()
        setRevision(value => value + 1)
    }

    // =====================================
    // POPUPS
    // =====================================

    function openSale(orderId) {
        if (dialog) return

        setDialog({
            type: "sale",
            orderId
        })
    }

    function openFinancialSummary() {
        if (dialog) return

        setDialog({
            type: "financial",
            date: filters.date,
            channel: filters.channel
        })
    }

    function closeDialog() {
        setDialog(null)
    }

    // =====================================
    // INTERFACE
    // =====================================

    return (
        <section className="sales-history sales-history--compact">

            {/* CABEÇALHO */}

            <header className="sales-history__header">

                <div>

                    <h1>Vendas</h1>

                    <p>{store.name}</p>

                </div>

                <div className="sales-history__header-actions">

                    <button
                        type="button"
                        className="sales-history__button"
                        disabled={loading || Boolean(dialog)}
                        onClick={refresh}
                    >
                        {loading
                            ? "Atualizando..."
                            : "Atualizar"}
                    </button>

                    <button
                        type="button"
                        className="sales-history__button sales-history__button--primary"
                        disabled={Boolean(dialog)}
                        onClick={openFinancialSummary}
                    >
                        Resumo financeiro do dia
                    </button>

                </div>

            </header>

            {/* FILTROS */}

            <div className="sales-history__filters">

                <label>
                    Data da venda

                    <input
                        type="date"
                        value={filters.date}
                        max={today()}
                        disabled={Boolean(dialog)}
                        onChange={event => {
                            if (event.target.value) {
                                changeFilters({
                                    date: event.target.value
                                })
                            }
                        }}
                    />
                </label>

                <button
                    type="button"
                    className="sales-history__button"
                    disabled={Boolean(dialog)}
                    onClick={() =>
                        changeFilters({
                            date: today()
                        })
                    }
                >
                    Hoje
                </button>

                <label>
                    Canal de venda

                    <select
                        value={filters.channel}
                        disabled={Boolean(dialog)}
                        onChange={event =>
                            changeFilters({
                                channel: event.target.value
                            })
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

                <label>
                    Tipo de venda

                    <select
                        value={filters.saleType}
                        disabled={Boolean(dialog)}
                        onChange={event =>
                            changeFilters({
                                saleType: event.target.value
                            })
                        }
                    >
                        <option value="all">
                            Todas as vendas
                        </option>

                        <option value="order">
                            Vendas - Pedido
                        </option>

                        <option value="fiscal">
                            Vendas - NFC-e
                        </option>
                    </select>
                </label>

                <span className="sales-history__test-label">
                    Ambiente de testes
                </span>

            </div>

            {/* LISTAGEM PRINCIPAL */}

            <div className="sales-history__list">

                <div className="sales-history__list-heading">

                    <div>

                        <h2>Histórico de vendas</h2>

                        <p>
                            {formatDate(filters.date)}
                            {" · "}
                            {CHANNELS[filters.channel]}
                            {" · "}
                            {{
                                all: "Todas as vendas",
                                order: "Pedido",
                                fiscal: "NFC-e"
                            }[filters.saleType]}
                        </p>

                    </div>

                    <span className="sales-history__record-count">

                        {pagination
                            ? `${pagination.total} registro(s)`
                            : "—"}

                    </span>

                </div>

                <div className="sales-history__table-container">

                    {loading && (

                        <p
                            className="sales-history__empty"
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

                    {!loading && !error && data && (

                        <table className="sales-history__table">

                            <thead>
                                <tr>
                                    <th>Venda / Horário</th>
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

                                    <SaleRow
                                        key={sale.orderId}
                                        sale={sale}
                                        onOpenDetails={openSale}
                                    />

                                ))}

                                {sales.length === 0 && (

                                    <tr>

                                        <td
                                            colSpan={8}
                                            className="sales-history__empty"
                                        >
                                            Nenhuma venda encontrada
                                            para os filtros selecionados.
                                        </td>

                                    </tr>

                                )}

                            </tbody>

                        </table>

                    )}

                </div>

                {/* PAGINAÇÃO */}

                {!loading && !error && pagination && (

                    <footer className="sales-history__pagination">

                        <p>
                            {sales.length} de{" "}
                            {pagination.total} registros
                        </p>

                        <div className="sales-history__page-controls">

                            <button
                                type="button"
                                className="sales-history__button"
                                disabled={
                                    filters.page <= 1 ||
                                    Boolean(dialog)
                                }
                                onClick={() =>
                                    changePage(filters.page - 1)
                                }
                            >
                                ‹ Anterior
                            </button>

                            <span>
                                {pagination.page} / {
                                    Math.max(
                                        1,
                                        pagination.totalPages
                                    )
                                }
                            </span>

                            <button
                                type="button"
                                className="sales-history__button"
                                disabled={
                                    !pagination.hasNext ||
                                    Boolean(dialog)
                                }
                                onClick={() =>
                                    changePage(filters.page + 1)
                                }
                            >
                                Próxima ›
                            </button>

                        </div>

                    </footer>

                )}

            </div>

            {/* POPUP DE DETALHES DA VENDA */}

            {dialog?.type === "sale" && (

                <SaleDetails
                    key={`${store._id}:${dialog.orderId}`}
                    storeId={store._id}
                    orderId={dialog.orderId}
                    onSaleChanged={refreshCurrentPage}
                    onClosePopup={closeDialog}
                />

            )}

            {/* POPUP FINANCEIRO */}

            {dialog?.type === "financial" && (

                <FinancialSummaryPopup
                    store={store}
                    date={dialog.date}
                    channel={dialog.channel}
                    onClosePopup={closeDialog}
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
