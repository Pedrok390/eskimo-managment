
import {
    useContext,
    useEffect,
    useState
} from "react"

import {
    Link
} from "react-router-dom"

import {
    FiBarChart2,
    FiCalendar,
    FiDollarSign,
    FiShoppingBag,
    FiCreditCard,
    FiPackage,
    FiTrendingUp,
    FiPercent,
    FiRefreshCw,
    FiAlertTriangle,
    FiArrowRight,
    FiFilter,
    FiPieChart,
    FiRotateCcw,
    FiClock,
    FiDownload,
    FiLock
} from "react-icons/fi"

import CurrentUserContext from "../../contexts/CurrentUserContext"

import salesHistoryApi from "../../utils/salesHistoryApi"

// =====================================
// CONFIGURAÇÕES
// =====================================

const TIME_ZONE =
    "America/Sao_Paulo"

const MONTHS = [
    "Janeiro",
    "Fevereiro",
    "Março",
    "Abril",
    "Maio",
    "Junho",
    "Julho",
    "Agosto",
    "Setembro",
    "Outubro",
    "Novembro",
    "Dezembro"
]

const REPORT_TYPES = [
    {
        id: "annual",
        name: "Anual"
    },
    {
        id: "monthly",
        name: "Mensal"
    },
    {
        id: "custom",
        name: "Personalizado"
    }
]

const PAYMENT_NAMES = {
    cash: "Dinheiro",
    pix: "Pix",
    credit: "Crédito",
    debit: "Débito",
    voucher: "Voucher"
}

const CHANNEL_NAMES = {
    all: "Todos os canais",
    store: "Loja física",
    online: "Loja online",
    unknown: "Não identificado"
}

const dateFormatter = new Intl.DateTimeFormat(
    "en-CA",
    {
        timeZone: TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }
)

const currencyFormatter =
    new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL"
    })

const numberFormatter =
    new Intl.NumberFormat("pt-BR")

// =====================================
// FORMATAÇÃO
// =====================================

function formatMoney(value) {
    if (!Number.isSafeInteger(value)) {
        return "—"
    }

    return currencyFormatter.format(
        value / 100
    )
}

function formatNumber(value) {
    if (!Number.isSafeInteger(value)) {
        return "—"
    }

    return numberFormatter.format(value)
}

function formatPercent(value) {
    if (!Number.isFinite(value)) {
        return "—"
    }

    return `${value.toLocaleString(
        "pt-BR",
        {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }
    )}%`
}

function formatDate(value) {
    if (!value) return "—"

    return value
        .split("-")
        .reverse()
        .join("/")
}

function getToday() {
    const parts = Object.fromEntries(
        dateFormatter.formatToParts(new Date())
            .map(part => [
                part.type,
                part.value
            ])
    )

    return `${parts.year}-${parts.month}-${parts.day}`
}

function formatPeriod(period, groupBy) {
    if (groupBy === "month") {
        const [year, month] =
            period.split("-")

        return `${MONTHS[Number(month) - 1]} / ${year}`
    }

    return formatDate(period)
}

function formatShortPeriod(period, groupBy) {
    if (groupBy === "month") {
        const [year, month] =
            period.split("-")

        return `${MONTHS[Number(month) - 1].slice(0, 3)}/${year.slice(2)}`
    }

    const [, month, day] =
        period.split("-")

    return `${day}/${month}`
}

function validDate(value) {
    if (
        typeof value !== "string" ||
        !/^20\d{2}-\d{2}-\d{2}$/.test(value)
    ) {
        return false
    }

    const date = new Date(
        `${value}T00:00:00.000Z`
    )

    return (
        Number.isFinite(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
    )
}

// =====================================
// FILTROS INICIAIS
// =====================================

function createInitialFilters() {
    const today = getToday()

    return {
        type: "monthly",

        year: today.slice(0, 4),

        month: today.slice(5, 7),

        startDate: `${today.slice(0, 7)}-01`,

        endDate: today,

        channel: "all",

        groupBy: "day"
    }
}

// =====================================
// MONTAR CONSULTA
// =====================================

function buildReportQuery(filters) {
    if (filters.type === "annual") {
        return {
            year: filters.year,
            channel: filters.channel,
            groupBy: "month"
        }
    }

    if (filters.type === "monthly") {
        const year = Number(filters.year)
        const month = Number(filters.month)

        const lastDay = new Date(
            Date.UTC(year, month, 0)
        ).getUTCDate()

        return {
            startDate:
                `${filters.year}-${filters.month}-01`,

            endDate:
                `${filters.year}-${filters.month}-${String(lastDay).padStart(2, "0")}`,

            channel: filters.channel,

            groupBy: "day"
        }
    }

    return {
        startDate: filters.startDate,
        endDate: filters.endDate,
        channel: filters.channel,
        groupBy: filters.groupBy
    }
}

function validateFilters(filters) {
    if (
        !["annual", "monthly", "custom"].includes(
            filters.type
        )
    ) {
        return "Tipo de relatório inválido."
    }

    if (
        filters.type !== "custom" &&
        !/^20\d{2}$/.test(filters.year)
    ) {
        return "Selecione um ano válido."
    }

    if (
        filters.type === "monthly" &&
        !/^(0[1-9]|1[0-2])$/.test(filters.month)
    ) {
        return "Selecione um mês válido."
    }

    if (filters.type === "custom") {
        if (
            !validDate(filters.startDate) ||
            !validDate(filters.endDate)
        ) {
            return "Informe as duas datas."
        }

        if (filters.startDate > filters.endDate) {
            return "A data inicial deve ser anterior ou igual à data final."
        }

        const days =
            (
                Date.parse(
                    `${filters.endDate}T00:00:00Z`
                ) -
                Date.parse(
                    `${filters.startDate}T00:00:00Z`
                )
            ) / 86400000 + 1

        if (days > 3660) {
            return "O intervalo máximo é de 3660 dias."
        }

        if (
            filters.groupBy === "day" &&
            days > 366
        ) {
            return "Selecione o agrupamento mensal para períodos superiores a 366 dias."
        }
    }

    return ""
}

// =====================================
// FILTROS DO RELATÓRIO
// =====================================

function ReportFilters({
    filters,
    setFilters,
    onSubmit,
    loading,
    error
}) {
    const currentYear =
        Number(getToday().slice(0, 4))

    const years = Array.from(
        {
            length: currentYear - 1999
        },
        (_, index) =>
            String(currentYear - index)
    )

    function updateFilter(field, value) {
        setFilters(previous => ({
            ...previous,
            [field]: value
        }))
    }

    return (
        <form
            className="dashboard__filters"
            onSubmit={onSubmit}
        >
            <div className="dashboard__filters-heading">

                <div>
                    <h2>
                        Período de análise
                    </h2>

                    <p>
                        Selecione o tipo de relatório.
                    </p>
                </div>

                <FiCalendar />
            </div>

            <div
                className="dashboard__report-types"
                role="group"
                aria-label="Tipo de relatório"
            >
                {REPORT_TYPES.map(type => (
                    <button
                        key={type.id}
                        type="button"
                        aria-pressed={
                            filters.type === type.id
                        }
                        className={
                            `dashboard__report-type ${
                                filters.type === type.id
                                    ? "dashboard__report-type_active"
                                    : ""
                            }`
                        }
                        onClick={() =>
                            updateFilter(
                                "type",
                                type.id
                            )
                        }
                    >
                        {type.name}
                    </button>
                ))}
            </div>

            <div className="dashboard__filter-fields">

                {filters.type !== "custom" && (
                    <label className="dashboard__field">
                        <span>Ano</span>

                        <select
                            value={filters.year}
                            onChange={event =>
                                updateFilter(
                                    "year",
                                    event.target.value
                                )
                            }
                        >
                            {years.map(year => (
                                <option
                                    key={year}
                                    value={year}
                                >
                                    {year}
                                </option>
                            ))}
                        </select>
                    </label>
                )}

                {filters.type === "monthly" && (
                    <label className="dashboard__field">
                        <span>Mês</span>

                        <select
                            value={filters.month}
                            onChange={event =>
                                updateFilter(
                                    "month",
                                    event.target.value
                                )
                            }
                        >
                            {MONTHS.map((month, index) => (
                                <option
                                    key={month}
                                    value={
                                        String(index + 1)
                                            .padStart(2, "0")
                                    }
                                >
                                    {month}
                                </option>
                            ))}
                        </select>
                    </label>
                )}

                {filters.type === "custom" && (
                    <>
                        <label className="dashboard__field">
                            <span>Data inicial</span>

                            <input
                                type="date"
                                required
                                value={filters.startDate}
                                onChange={event =>
                                    updateFilter(
                                        "startDate",
                                        event.target.value
                                    )
                                }
                            />
                        </label>

                        <label className="dashboard__field">
                            <span>Data final</span>

                            <input
                                type="date"
                                required
                                value={filters.endDate}
                                onChange={event =>
                                    updateFilter(
                                        "endDate",
                                        event.target.value
                                    )
                                }
                            />
                        </label>

                        <label className="dashboard__field">
                            <span>Agrupamento</span>

                            <select
                                value={filters.groupBy}
                                onChange={event =>
                                    updateFilter(
                                        "groupBy",
                                        event.target.value
                                    )
                                }
                            >
                                <option value="day">
                                    Por dia
                                </option>

                                <option value="month">
                                    Por mês
                                </option>
                            </select>
                        </label>
                    </>
                )}

                <label className="dashboard__field">
                    <span>Canal de venda</span>

                    <select
                        value={filters.channel}
                        onChange={event =>
                            updateFilter(
                                "channel",
                                event.target.value
                            )
                        }
                    >
                        <option value="all">
                            Todos os canais
                        </option>

                        <option value="store">
                            Loja física
                        </option>

                        <option value="online">
                            Loja online
                        </option>
                    </select>
                </label>

                <button
                    type="submit"
                    className="dashboard__button dashboard__button_primary"
                    disabled={loading}
                >
                    <FiFilter />

                    {loading
                        ? "Consultando..."
                        : "Gerar relatório"}
                </button>

            </div>

            {error && (
                <p
                    className="dashboard__error"
                    role="alert"
                >
                    {error}
                </p>
            )}

        </form>
    )
}

// =====================================
// CARTÃO DE INDICADOR
// =====================================

function MetricCard({
    title,
    value,
    description,
    icon: Icon,
    tone = "default"
}) {
    return (
        <article
            className={
                `dashboard__metric dashboard__metric_${tone}`
            }
        >
            <div className="dashboard__metric-heading">

                <span>
                    {title}
                </span>

                {Icon && (
                    <div className="dashboard__metric-icon">
                        <Icon />
                    </div>
                )}

            </div>

            <strong className="dashboard__metric-value">
                {value}
            </strong>

            {description && (
                <span className="dashboard__metric-description">
                    {description}
                </span>
            )}
        </article>
    )
}

// =====================================
// INDICADORES PRINCIPAIS
// =====================================

function Metrics({ summary }) {
    const profit =
        summary.profitability

    return (
        <section className="dashboard__metrics">

            <MetricCard
                title="Faturamento"
                value={
                    formatMoney(summary.netInCents)
                }
                description="Após estornos, incluindo taxas cobradas"
                icon={FiDollarSign}
            />

            <MetricCard
                title="Vendas válidas"
                value={
                    formatNumber(summary.validSales)
                }
                description="Vendas com saldo recebido"
                icon={FiShoppingBag}
            />

            <MetricCard
                title="Ticket médio"
                value={
                    formatMoney(
                        summary.averageTicketInCents
                    )
                }
                description="Valor médio por venda válida"
                icon={FiCreditCard}
            />

            <MetricCard
                title="Estornos"
                value={
                    formatMoney(
                        summary.refundedInCents
                    )
                }
                description={
                    `${summary.cancelledSales} vendas canceladas`
                }
                icon={FiRotateCcw}
            />

            <MetricCard
                title={
                    profit.complete
                        ? "CMV"
                        : "CMV conhecido"
                }
                value={
                    formatMoney(
                        profit.complete
                            ? profit.costOfGoodsSoldInCents
                            : profit.knownSales > 0
                                ? profit.knownCostInCents
                                : null
                    )
                }
                description={
                    profit.complete
                        ? "Custo das mercadorias vendidas"
                        : "Resultado parcial"
                }
                icon={FiPackage}
            />

            <MetricCard
                title="Lucro bruto"
                value={
                    formatMoney(
                        profit.grossProfitInCents
                    )
                }
                description={
                    profit.complete
                        ? "Receita de produtos menos CMV"
                        : "Dados de custo incompletos"
                }
                icon={FiTrendingUp}
                tone={
                    !profit.complete
                        ? "warning"
                        : profit.grossProfitInCents < 0
                            ? "negative"
                            : "positive"
                }
            />

            <MetricCard
                title="Margem bruta"
                value={
                    formatPercent(
                        profit.grossMarginPercent
                    )
                }
                description="Margem sobre a receita de produtos"
                icon={FiPercent}
            />

            <MetricCard
                title="Produtos vendidos"
                value={
                    formatNumber(
                        profit.quantitySold
                    )
                }
                description={
                    profit.complete
                        ? "Quantidade líquida conciliada"
                        : "Quantidade consolidada indisponível"
                }
                icon={FiPackage}
            />

        </section>
    )
}

// =====================================
// COBERTURA DOS CUSTOS
// =====================================

function ProfitabilityPanel({ summary }) {
    const profit =
        summary.profitability

    const coverage =
        profit.coveragePercent ?? 0

    return (
        <section className="dashboard__panel">

            <div className="dashboard__section-heading">
                <div>
                    <h2>Lucratividade</h2>

                    <p>
                        Resultado baseado no custo histórico
                        das mercadorias.
                    </p>
                </div>

                <FiTrendingUp />
            </div>

            <div className="dashboard__financial-lines">

                <div className="dashboard__financial-line">
                    <span>Faturamento original</span>

                    <strong>
                        {formatMoney(summary.grossInCents)}
                    </strong>
                </div>

                <div className="dashboard__financial-line">
                    <span>Estornos</span>

                    <strong className="dashboard__negative">
                        {summary.refundedInCents > 0
                            ? "− "
                            : ""}
                        {formatMoney(summary.refundedInCents)}
                    </strong>
                </div>

                <div className="dashboard__financial-line dashboard__financial-line_total">
                    <span>Faturamento após estornos</span>

                    <strong>
                        {formatMoney(summary.netInCents)}
                    </strong>
                </div>

                <div className="dashboard__financial-line">
                    <span>Receita dos produtos</span>

                    <strong>
                        {formatMoney(
                            profit.productRevenueInCents
                        )}
                    </strong>
                </div>

                <div className="dashboard__financial-line">
                    <span>CMV consolidado</span>

                    <strong>
                        {formatMoney(
                            profit.costOfGoodsSoldInCents
                        )}
                    </strong>
                </div>

                <div className="dashboard__financial-line dashboard__financial-line_total">
                    <span>Lucro bruto consolidado</span>

                    <strong className={
                        profit.grossProfitInCents === null
                            ? ""
                            : profit.grossProfitInCents < 0
                                ? "dashboard__negative"
                                : "dashboard__positive"
                    }>
                        {formatMoney(
                            profit.grossProfitInCents
                        )}
                    </strong>
                </div>

            </div>

            <div className="dashboard__coverage">

                <div className="dashboard__financial-line">
                    <span>Cobertura da lucratividade</span>

                    <strong>
                        {formatPercent(
                            profit.coveragePercent
                        )}
                    </strong>
                </div>

                <div
                    className="dashboard__progress"
                    role="progressbar"
                    aria-label="Cobertura da lucratividade"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={coverage}
                >
                    <div
                        className={
                            `dashboard__progress-fill ${
                                profit.complete
                                    ? "dashboard__progress-fill_complete"
                                    : ""
                            }`
                        }
                        style={{
                            width: `${coverage}%`
                        }}
                    />
                </div>

                <p>
                    {profit.knownSales} de {summary.includedSales}
                    {" "}registros incluídos possuem
                    lucratividade determinável.
                </p>

            </div>

            {!profit.complete && (
                <div className="dashboard__warning">

                    <FiAlertTriangle />

                    <div>

                        <strong>
                            Lucratividade incompleta
                        </strong>

                        <p>
                            {profit.missingCostSales}
                            {" "}vendas sem custo histórico.
                        </p>

                        <p>
                            {profit.reviewSales}
                            {" "}vendas com lucratividade em revisão.
                        </p>

                        <p>
                            {summary.excludedSales}
                            {" "}registros financeiros excluídos.
                        </p>

                        {profit.knownSales > 0 && (
                            <p>
                                Lucro bruto conhecido:
                                {" "}
                                <strong>
                                    {formatMoney(
                                        profit.knownGrossProfitInCents
                                    )}
                                </strong>
                            </p>
                        )}

                        <p>
                            Os valores parciais não representam
                            o lucro consolidado do período.
                        </p>

                    </div>

                </div>
            )}

            <p className="dashboard__note">
                O lucro bruto não desconta despesas
                operacionais, impostos e taxas de pagamento.
            </p>

        </section>
    )
}

// =====================================
// GRÁFICO DE FATURAMENTO
// =====================================

// Gráfico construído com CSS.
//
// Não exige a instalação de
// bibliotecas adicionais.

function RevenueChart({
    periods,
    groupBy,
    onMonthSelect
}) {
    const maximum = Math.max(
        1,
        ...periods.map(item =>
            item.summary.netInCents
        )
    )

    const hasRevenue =
        periods.some(item =>
            item.summary.netInCents > 0
        )

    return (
        <section className="dashboard__panel dashboard__chart-panel">

            <div className="dashboard__section-heading">
                <div>
                    <h2>
                        Evolução do faturamento
                    </h2>

                    <p>
                        Valores após estornos.
                    </p>
                </div>

                <FiBarChart2 />
            </div>

            {hasRevenue ? (
                <div className="dashboard__chart-scroll">

                    <div
                        className="dashboard__chart"
                        style={{
                            minWidth:
                                `${Math.max(
                                    360,
                                    periods.length * 48
                                )}px`
                        }}
                    >
                        {periods.map(item => {
                            const value =
                                item.summary.netInCents

                            const height =
                                value / maximum * 100

                            return (
                                <div
                                    key={item.period}
                                    className="dashboard__chart-column"
                                    title={
                                        `${formatPeriod(
                                            item.period,
                                            groupBy
                                        )}: ${formatMoney(value)}`
                                    }
                                >
                                    <div className="dashboard__chart-track">

                                        <div
                                            className="dashboard__chart-bar"
                                            style={{
                                                height: `${height}%`
                                            }}
                                        />

                                    </div>

                                    {onMonthSelect ? (
                                        <button
                                            type="button"
                                            className="dashboard__chart-label dashboard__chart-label_button"
                                            onClick={() =>
                                                onMonthSelect(
                                                    item.period
                                                )
                                            }
                                        >
                                            {formatShortPeriod(
                                                item.period,
                                                groupBy
                                            )}
                                        </button>
                                    ) : (
                                        <span className="dashboard__chart-label">
                                            {formatShortPeriod(
                                                item.period,
                                                groupBy
                                            )}
                                        </span>
                                    )}

                                </div>
                            )
                        })}
                    </div>

                </div>
            ) : (
                <div className="dashboard__empty">

                    <FiBarChart2 />

                    <p>
                        Nenhum faturamento conciliado
                        neste período.
                    </p>

                </div>
            )}

            <div className="dashboard__chart-legend">

                <span />

                Faturamento após estornos

            </div>

            {onMonthSelect && (
                <p className="dashboard__note">
                    Selecione um mês para consultar
                    os resultados diários.
                </p>
            )}

        </section>
    )
}

// =====================================
// FORMAS DE PAGAMENTO
// =====================================

function PaymentMethods({ summary }) {
    const maximum = Math.max(
        1,
        ...summary.paymentMethods.map(
            item => item.netInCents
        )
    )

    return (
        <section className="dashboard__panel">

            <div className="dashboard__section-heading">

                <div>
                    <h2>Formas de pagamento</h2>

                    <p>
                        Recebimentos líquidos de estornos.
                    </p>
                </div>

                <FiCreditCard />

            </div>

            <div className="dashboard__breakdown">

                {summary.paymentMethods.map(item => (
                    <div
                        className="dashboard__breakdown-item"
                        key={item.method}
                    >
                        <div className="dashboard__financial-line">

                            <span>
                                {PAYMENT_NAMES[item.method]}
                            </span>

                            <strong>
                                {formatMoney(item.netInCents)}
                            </strong>

                        </div>

                        <div className="dashboard__progress">

                            <div
                                className="dashboard__progress-fill dashboard__progress-fill_payment"
                                style={{
                                    width:
                                        `${item.netInCents / maximum * 100}%`
                                }}
                            />

                        </div>

                        <small>
                            {item.paymentCount}
                            {" "}pagamentos registrados
                        </small>

                    </div>
                ))}

            </div>

        </section>
    )
}

// =====================================
// CANAIS DE VENDA
// =====================================

function SalesChannels({ channels, total }) {
    return (
        <section className="dashboard__panel">

            <div className="dashboard__section-heading">

                <div>
                    <h2>Canais de venda</h2>

                    <p>
                        Desempenho da loja física e online.
                    </p>
                </div>

                <FiPieChart />

            </div>

            <div className="dashboard__breakdown">

                {channels.map(item => {
                    const value =
                        item.summary.netInCents

                    const percentage =
                        total > 0
                            ? value / total * 100
                            : 0

                    return (
                        <div
                            key={item.channel}
                            className="dashboard__breakdown-item"
                        >
                            <div className="dashboard__financial-line">

                                <span>
                                    {CHANNEL_NAMES[item.channel] ||
                                        item.channel}
                                </span>

                                <strong>
                                    {formatMoney(value)}
                                </strong>

                            </div>

                            <div className="dashboard__progress">

                                <div
                                    className={
                                        `dashboard__progress-fill dashboard__progress-fill_${item.channel}`
                                    }
                                    style={{
                                        width: `${percentage}%`
                                    }}
                                />

                            </div>

                            <div className="dashboard__breakdown-footer">

                                <small>
                                    {item.summary.validSales}
                                    {" "}vendas válidas
                                </small>

                                <small>
                                    {formatPercent(percentage)}
                                </small>

                            </div>

                        </div>
                    )
                })}

            </div>

        </section>
    )
}

// =====================================
// CONFIGURAÇÕES DOS RANKINGS
// =====================================

const RANKING_METRICS = [
    {
        id: "quantity",
        name: "Quantidade vendida",
        format: formatNumber
    },
    {
        id: "revenueInCents",
        name: "Faturamento",
        format: formatMoney
    },
    {
        id: "grossProfitInCents",
        name: "Lucro bruto",
        format: formatMoney
    },
    {
        id: "grossMarginPercent",
        name: "Margem bruta",
        format: formatPercent
    }
]

const RANKING_INITIAL_LIMIT = 10

// =====================================
// ORDENAR RANKINGS
// =====================================

function sortRankingRows(rows, metric) {
    return [...rows].sort((first, second) => {
        const firstValue = first[metric]
        const secondValue = second[metric]

        const firstValid = Number.isFinite(firstValue)
        const secondValid = Number.isFinite(secondValue)

        if (firstValid !== secondValid) {
            return firstValid ? -1 : 1
        }

        if (
            firstValid &&
            secondValid &&
            firstValue !== secondValue
        ) {
            return secondValue - firstValue
        }

        return (
            second.revenueInCents -
                first.revenueInCents ||

            second.quantity -
                first.quantity ||

            (first.name || first.category)
                .localeCompare(
                    second.name || second.category,
                    "pt-BR"
                ) ||

            (first.productId || first.category)
                .localeCompare(
                    second.productId || second.category
                )
        )
    })
}

// =====================================
// CLASSE DOS RESULTADOS FINANCEIROS
// =====================================

function rankingValueClass(value) {
    if (!Number.isFinite(value)) {
        return "dashboard__ranking-unavailable"
    }

    if (value < 0) {
        return "dashboard__negative"
    }

    if (value > 0) {
        return "dashboard__positive"
    }

    return ""
}

// =====================================
// PAINEL INDIVIDUAL DO RANKING
// =====================================

function RankingPanel({
    title,
    rows,
    type
}) {
    const [metric, setMetric] =
        useState("quantity")

    const [showAll, setShowAll] =
        useState(false)

    const isProduct =
        type === "products"

    const selectedMetric =
        RANKING_METRICS.find(
            item => item.id === metric
        )

    const sortedRows =
        sortRankingRows(rows, metric)

    const visibleRows =
        showAll
            ? sortedRows
            : sortedRows.slice(
                0,
                RANKING_INITIAL_LIMIT
            )

    const maximum =
        rows.reduce((max, item) => {
            const value = item[metric]

            return Number.isFinite(value)
                ? Math.max(max, Math.abs(value))
                : max
        }, 0)

    const unavailableCount =
        rows.filter(item =>
            !Number.isFinite(item[metric])
        ).length

    return (
        <section className="dashboard__panel dashboard__ranking-panel">

            <div className="dashboard__section-heading">

                <div>
                    <h2>{title}</h2>

                    <p>
                        {formatNumber(rows.length)}
                        {" "}
                        {isProduct
                            ? "produtos"
                            : "categorias"}
                        {" no período selecionado."}
                    </p>
                </div>

                {isProduct
                    ? <FiPackage />
                    : <FiBarChart2 />}

            </div>

            <div className="dashboard__ranking-controls">

                <label className="dashboard__ranking-field">

                    <span>Ordenar por</span>

                    <select
                        value={metric}
                        onChange={event => {
                            setMetric(event.target.value)
                            setShowAll(false)
                        }}
                    >
                        {RANKING_METRICS.map(item => (
                            <option
                                key={item.id}
                                value={item.id}
                            >
                                {item.name}
                            </option>
                        ))}
                    </select>

                </label>

                <span className="dashboard__ranking-count">

                    Exibindo
                    {" "}
                    {formatNumber(visibleRows.length)}
                    {" de "}
                    {formatNumber(rows.length)}

                </span>

            </div>

            {unavailableCount > 0 && (
                <p className="dashboard__note">
                    {formatNumber(unavailableCount)}
                    {" "}
                    registros não possuem valor
                    disponível para o indicador
                    selecionado e aparecem sem
                    posição no ranking.
                </p>
            )}

            {rows.length === 0 ? (
                <div className="dashboard__ranking-empty">

                    <FiPackage />

                    <strong>
                        Nenhum registro encontrado
                    </strong>

                    <p>
                        Não existem itens elegíveis
                        para este ranking no período.
                    </p>

                </div>
            ) : (
                <div className="dashboard__table-wrapper">

                    <table className="dashboard__table dashboard__ranking-table">

                        <thead>
                            <tr>
                                <th scope="col">Pos.</th>

                                <th scope="col">
                                    {isProduct
                                        ? "Produto"
                                        : "Categoria"}
                                </th>

                                <th scope="col">Qtd.</th>

                                <th scope="col">
                                    Faturamento
                                </th>

                                <th scope="col">
                                    Custo
                                </th>

                                <th scope="col">
                                    Lucro bruto
                                </th>

                                <th scope="col">
                                    Margem
                                </th>

                                <th scope="col">
                                    Participação
                                </th>

                                <th scope="col">
                                    Cobertura de custo
                                </th>
                            </tr>
                        </thead>

                        <tbody>

                            {visibleRows.map((item, index) => {
                                const value =
                                    item[metric]

                                const hasValue =
                                    Number.isFinite(value)

                                const width =
                                    hasValue && maximum > 0
                                        ? Math.abs(value) /
                                            maximum * 100
                                        : 0

                                return (
                                    <tr
                                        key={
                                            isProduct
                                                ? item.productId
                                                : item.category
                                        }
                                    >
                                        <td>
                                            {hasValue ? (
                                                <span className="dashboard__ranking-position">
                                                    {index + 1}º
                                                </span>
                                            ) : "—"}
                                        </td>

                                        <td>
                                            <div className="dashboard__ranking-item">

                                                <strong className="dashboard__ranking-name">
                                                    {isProduct
                                                        ? item.name
                                                        : item.category}
                                                </strong>

                                                <small>
                                                    {isProduct
                                                        ? item.category
                                                        : `${formatNumber(
                                                            item.productCount
                                                        )} produtos`}
                                                </small>

                                                {hasValue && (
                                                    <>
                                                        <div
                                                            className="dashboard__ranking-bar"
                                                            aria-hidden="true"
                                                        >
                                                            <div
                                                                className={
                                                                    `dashboard__ranking-bar-fill ${
                                                                        value < 0
                                                                            ? "dashboard__ranking-bar-fill_negative"
                                                                            : ""
                                                                    }`
                                                                }
                                                                style={{
                                                                    width: `${width}%`
                                                                }}
                                                            />
                                                        </div>

                                                        <small>
                                                            {selectedMetric.name}
                                                            {": "}
                                                            {selectedMetric.format(value)}
                                                        </small>
                                                    </>
                                                )}

                                                {item.missingCostQuantity > 0 && (
                                                    <span className="dashboard__ranking-cost-warning">
                                                        {formatNumber(
                                                            item.missingCostQuantity
                                                        )}
                                                        {" "}
                                                        un. sem custo histórico
                                                    </span>
                                                )}

                                            </div>
                                        </td>

                                        <td>
                                            {formatNumber(
                                                item.quantity
                                            )}
                                        </td>

                                        <td>
                                            {formatMoney(
                                                item.revenueInCents
                                            )}
                                        </td>

                                        <td>
                                            {formatMoney(
                                                item.costInCents
                                            )}
                                        </td>

                                        <td className={
                                            rankingValueClass(
                                                item.grossProfitInCents
                                            )
                                        }>
                                            {formatMoney(
                                                item.grossProfitInCents
                                            )}
                                        </td>

                                        <td className={
                                            rankingValueClass(
                                                item.grossMarginPercent
                                            )
                                        }>
                                            {formatPercent(
                                                item.grossMarginPercent
                                            )}
                                        </td>

                                        <td>
                                            {formatPercent(
                                                item.revenueSharePercent
                                            )}
                                        </td>

                                        <td>
                                            {formatPercent(
                                                item.costCoveragePercent
                                            )}
                                        </td>

                                    </tr>
                                )
                            })}

                        </tbody>

                    </table>

                </div>
            )}

            {rows.length > RANKING_INITIAL_LIMIT && (
                <div className="dashboard__ranking-footer">

                    <button
                        type="button"
                        className="dashboard__button"
                        aria-expanded={showAll}
                        onClick={() =>
                            setShowAll(value => !value)
                        }
                    >
                        {showAll
                            ? "Mostrar menos"
                            : `Mostrar todos (${formatNumber(rows.length)})`}
                    </button>

                </div>
            )}

        </section>
    )
}

// =====================================
// RANKINGS GERENCIAIS
// =====================================

function Rankings({ ranking }) {
    const totals = ranking.totals

    return (
        <div className="dashboard__rankings">

            <section className="dashboard__panel">

                <div className="dashboard__section-heading">

                    <div>
                        <h2>Desempenho dos produtos</h2>

                        <p>
                            Indicadores históricos dos
                            itens vendidos no período.
                        </p>
                    </div>

                    <FiTrendingUp />

                </div>

                <div className="dashboard__ranking-overview">

                    <div className="dashboard__ranking-stat">
                        <span>Unidades vendidas</span>

                        <strong>
                            {formatNumber(totals.quantity)}
                        </strong>
                    </div>

                    <div className="dashboard__ranking-stat">
                        <span>Produtos diferentes</span>

                        <strong>
                            {formatNumber(
                                ranking.productCount
                            )}
                        </strong>
                    </div>

                    <div className="dashboard__ranking-stat">
                        <span>Faturamento dos produtos</span>

                        <strong>
                            {formatMoney(
                                totals.revenueInCents
                            )}
                        </strong>
                    </div>

                    <div className="dashboard__ranking-stat">
                        <span>Lucro bruto dos itens incluídos</span>

                        <strong className={
                            rankingValueClass(
                                totals.grossProfitInCents
                            )
                        }>
                            {formatMoney(
                                totals.grossProfitInCents
                            )}
                        </strong>
                    </div>

                    <div className="dashboard__ranking-stat">
                        <span>Margem bruta</span>

                        <strong>
                            {formatPercent(
                                totals.grossMarginPercent
                            )}
                        </strong>
                    </div>

                    <div className="dashboard__ranking-stat">
                        <span>Cobertura de custo</span>

                        <strong>
                            {formatPercent(
                                totals.costCoveragePercent
                            )}
                        </strong>
                    </div>

                </div>

                {!ranking.complete && (
                    <div
                        className="dashboard__warning"
                        role="status"
                    >
                        <FiAlertTriangle />

                        <div>
                            <strong>
                                Ranking com informações
                                incompletas
                            </strong>

                            {totals.missingCostQuantity > 0 && (
                                <p>
                                    {formatNumber(
                                        totals.missingCostQuantity
                                    )}
                                    {" "}
                                    unidades sem custo
                                    histórico registrado.
                                </p>
                            )}

                            {ranking.reviewSales > 0 && (
                                <p>
                                    {formatNumber(
                                        ranking.reviewSales
                                    )}
                                    {" "}
                                    vendas pendentes de
                                    revisão dos itens.
                                </p>
                            )}

                            {ranking.financialExcludedSales > 0 && (
                                <p>
                                    {formatNumber(
                                        ranking.financialExcludedSales
                                    )}
                                    {" "}
                                    vendas excluídas pelos
                                    critérios financeiros.
                                </p>
                            )}

                            <p>
                                Os resultados representam
                                somente os registros
                                considerados no ranking.
                                Valores indisponíveis não
                                são tratados como zero.
                            </p>

                        </div>
                    </div>
                )}

                <div className="dashboard__ranking-information">

                    <span>
                        {formatNumber(ranking.rankedSales)}
                        {" "}vendas consideradas
                    </span>

                    <span>
                        {formatNumber(
                            ranking.fullyReturnedSales
                        )}
                        {" "}vendas integralmente devolvidas
                    </span>

                </div>

                <p className="dashboard__note">
                    Os rankings utilizam os preços,
                    categorias e custos históricos
                    registrados nas vendas, considerando
                    os ajustes financeiros aplicáveis.
                    A participação é calculada sobre o
                    faturamento dos produtos incluídos.
                </p>

            </section>

            <RankingPanel
                title="Ranking de produtos"
                type="products"
                rows={ranking.products}
            />

            <RankingPanel
                title="Ranking de categorias"
                type="categories"
                rows={ranking.categories}
            />

        </div>
    )
}

// =====================================
// TABELA DETALHADA DO RELATÓRIO
// =====================================

function PeriodTable({
    report,
    onMonthSelect
}) {
    const monthly =
        report.groupBy === "month"

    return (
        <section className="dashboard__panel">

            <div className="dashboard__section-heading">

                <div>
                    <h2>
                        {monthly
                            ? "Detalhamento mensal"
                            : "Detalhamento diário"}
                    </h2>

                    <p>
                        Faturamento, custos e resultados
                        de cada período.
                    </p>
                </div>

                <FiCalendar />

            </div>

            <div className="dashboard__table-wrapper">

                <table className="dashboard__table">

                    <thead>
                        <tr>
                            <th>Período</th>
                            <th>Vendas</th>
                            <th>Faturamento</th>
                            <th>CMV</th>
                            <th>Lucro bruto</th>
                            <th>Margem</th>
                            <th>Sem custo</th>
                        </tr>
                    </thead>

                    <tbody>

                        {report.periods.map(item => {
                            const summary =
                                item.summary

                            const profit =
                                summary.profitability

                            return (
                                <tr key={item.period}>

                                    <td>
                                        {onMonthSelect ? (
                                            <button
                                                type="button"
                                                className="dashboard__period-link"
                                                onClick={() =>
                                                    onMonthSelect(
                                                        item.period
                                                    )
                                                }
                                            >
                                                {formatPeriod(
                                                    item.period,
                                                    report.groupBy
                                                )}

                                                <FiArrowRight />
                                            </button>
                                        ) : (
                                            formatPeriod(
                                                item.period,
                                                report.groupBy
                                            )
                                        )}
                                    </td>

                                    <td>
                                        {formatNumber(
                                            summary.validSales
                                        )}
                                    </td>

                                    <td>
                                        {formatMoney(
                                            summary.netInCents
                                        )}
                                    </td>

                                    <td>
                                        {formatMoney(
                                            profit.costOfGoodsSoldInCents
                                        )}
                                    </td>

                                    <td className={
                                        profit.grossProfitInCents === null
                                            ? ""
                                            : profit.grossProfitInCents < 0
                                                ? "dashboard__negative"
                                                : "dashboard__positive"
                                    }>
                                        {formatMoney(
                                            profit.grossProfitInCents
                                        )}
                                    </td>

                                    <td>
                                        {formatPercent(
                                            profit.grossMarginPercent
                                        )}
                                    </td>

                                    <td>
                                        {profit.missingCostSales}
                                    </td>

                                </tr>
                            )
                        })}

                    </tbody>

                    <tfoot>
                        <tr>
                            <td>Total</td>

                            <td>
                                {formatNumber(
                                    report.summary.validSales
                                )}
                            </td>

                            <td>
                                {formatMoney(
                                    report.summary.netInCents
                                )}
                            </td>

                            <td>
                                {formatMoney(
                                    report.summary.profitability
                                        .costOfGoodsSoldInCents
                                )}
                            </td>

                            <td>
                                {formatMoney(
                                    report.summary.profitability
                                        .grossProfitInCents
                                )}
                            </td>

                            <td>
                                {formatPercent(
                                    report.summary.profitability
                                        .grossMarginPercent
                                )}
                            </td>

                            <td>
                                {report.summary.profitability
                                    .missingCostSales}
                            </td>
                        </tr>
                    </tfoot>

                </table>

            </div>

            <p className="dashboard__note">
                O símbolo — indica um resultado indisponível
                ou uma margem que não pode ser calculada.
                Períodos sem registros conciliados podem
                apresentar faturamento zero.
            </p>

        </section>
    )
}

// =====================================
// ÁREA GERENCIAL DA UNIDADE
// =====================================

// =====================================
// NAVEGAÇÃO DO DASHBOARD
// =====================================

const DASHBOARD_TABS = [
    {
        id: "revenue",
        name: "Faturamento",
        Icon: FiBarChart2
    },
    {
        id: "products",
        name: "Desempenho dos Produtos",
        Icon: FiPackage
    },
    {
        id: "daily",
        name: "Detalhamento Diário",
        Icon: FiCalendar
    },
    {
        id: "activity",
        name: "Análise de Movimento",
        Icon: FiClock
    }
]

function DashboardNavigation({
    activeTab,
    onChange
}) {
    return (
        <nav
            className="dashboard__analysis-nav"
            aria-label="Seções do dashboard"
        >
            {DASHBOARD_TABS.map(tab => {
                const Icon = tab.Icon

                const active =
                    activeTab === tab.id

                return (
                    <button
                        key={tab.id}
                        type="button"
                        aria-pressed={active}
                        className={
                            `dashboard__analysis-tab ${
                                active
                                    ? "dashboard__analysis-tab_active"
                                    : ""
                            }`
                        }
                        onClick={() =>
                            onChange(tab.id)
                        }
                    >
                        <Icon aria-hidden="true" />

                        <span>{tab.name}</span>

                    </button>
                )
            })}
        </nav>
    )
}

// =====================================
// COMPARAÇÃO ENTRE PERÍODOS
// =====================================

const COMPARISON_DAY_MS = 86400000

function comparisonDate(timestamp) {
    return new Date(timestamp)
        .toISOString()
        .slice(0, 10)
}

function getComparisonQuery(
    report,
    reportType,
    mode
) {
    const year = Number(
        report.startDate.slice(0, 4)
    )

    const month = Number(
        report.startDate.slice(5, 7)
    )

    let startDate
    let endDate

    // Relatório anual: ano anterior.

    if (reportType === "annual") {
        startDate = `${year - 1}-01-01`
        endDate = `${year - 1}-12-31`

    // Relatório mensal: mês anterior
    // ou mesmo mês do ano anterior.

    } else if (reportType === "monthly") {
        const targetYear =
            mode === "year"
                ? year - 1
                : year

        const targetMonth =
            mode === "year"
                ? month - 1
                : month - 2

        startDate = comparisonDate(
            Date.UTC(
                targetYear,
                targetMonth,
                1
            )
        )

        endDate = comparisonDate(
            Date.UTC(
                targetYear,
                targetMonth + 1,
                0
            )
        )

    // Período personalizado:
    // intervalo anterior de mesma duração.

    } else {
        const currentStart = Date.parse(
            `${report.startDate}T00:00:00Z`
        )

        const currentEnd = Date.parse(
            `${report.endDate}T00:00:00Z`
        )

        const duration =
            currentEnd -
            currentStart +
            COMPARISON_DAY_MS

        startDate = comparisonDate(
            currentStart - duration
        )

        endDate = comparisonDate(
            currentStart - COMPARISON_DAY_MS
        )
    }

    return {
        startDate,
        endDate,

        channel: report.channel,

        groupBy: report.groupBy
    }
}

// =====================================
// INDICADORES COMPARÁVEIS
// =====================================

const COMPARISON_METRICS = [
    {
        id: "revenue",
        name: "Faturamento",
        read: summary => summary.netInCents,
        format: formatMoney
    },
    {
        id: "sales",
        name: "Vendas válidas",
        read: summary => summary.validSales,
        format: formatNumber
    },
    {
        id: "ticket",
        name: "Ticket médio",
        read: summary =>
            summary.averageTicketInCents,
        format: formatMoney
    },
    {
        id: "cost",
        name: "CMV",
        read: summary =>
            summary.profitability.complete
                ? summary.profitability.costOfGoodsSoldInCents
                : null,
        format: formatMoney,
        neutral: true
    },
    {
        id: "profit",
        name: "Lucro bruto",
        read: summary =>
            summary.profitability.complete
                ? summary.profitability.grossProfitInCents
                : null,
        format: formatMoney
    },
    {
        id: "margin",
        name: "Margem bruta",
        read: summary =>
            summary.profitability.complete
                ? summary.profitability.grossMarginPercent
                : null,
        format: formatPercent,
        percentagePoints: true
    },
    {
        id: "refunds",
        name: "Estornos",
        read: summary =>
            summary.refundedInCents,
        format: formatMoney,
        neutral: true
    }
]

// =====================================
// CALCULAR VARIAÇÃO
// =====================================

function calculateComparison(
    current,
    previous,
    percentagePoints
) {
    if (
        !Number.isFinite(current) ||
        !Number.isFinite(previous)
    ) {
        return null
    }

    // Margens são comparadas em
    // pontos percentuais.

    if (percentagePoints) {
        return Math.round(
            (current - previous) * 100
        ) / 100
    }

    // Não apresentar crescimento percentual
    // quando a base é zero ou negativa.

    if (previous <= 0) {
        return null
    }

    return Math.round(
        (
            (current - previous) /
            previous * 100
        ) * 100
    ) / 100
}

function formatComparison(
    value,
    percentagePoints
) {
    if (!Number.isFinite(value)) {
        return "—"
    }

    const formatted = value.toLocaleString(
        "pt-BR",
        {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }
    )

    return `${value > 0 ? "+" : ""}${formatted}${
        percentagePoints ? " p.p." : "%"
    }`
}

function comparisonTone(value, neutral) {
    if (
        neutral ||
        !Number.isFinite(value) ||
        value === 0
    ) {
        return ""
    }

    return value > 0
        ? "dashboard__positive"
        : "dashboard__negative"
}

// =====================================
// TABELA DO COMPARATIVO
// =====================================

// =====================================
// IDENTIFICAÇÃO DOS PERÍODOS
// =====================================

function formatComparisonPeriod(
    period,
    reportType
) {
    const year =
        period.startDate.slice(0, 4)

    const month =
        Number(period.startDate.slice(5, 7))

    if (reportType === "annual") {
        return `Ano de ${year}`
    }

    if (reportType === "monthly") {
        return `${MONTHS[month - 1]} de ${year}`
    }

    return `${formatDate(
        period.startDate
    )} até ${formatDate(
        period.endDate
    )}`
}

function getComparisonOptionLabel(
    report,
    reportType,
    mode
) {
    const period = getComparisonQuery(
        report,
        reportType,
        mode
    )

    const label = formatComparisonPeriod(
        period,
        reportType
    )

    if (reportType === "annual") {
        return `Ano anterior — ${label}`
    }

    if (reportType === "monthly") {
        return mode === "year"
            ? `Mesmo mês do ano anterior — ${label}`
            : `Mês anterior — ${label}`
    }

    return `Intervalo anterior — ${label}`
}

function getComparisonDescription(
    reportType,
    mode
) {
    if (reportType === "annual") {
        return (
            "Compara o ano selecionado " +
            "com o ano imediatamente anterior."
        )
    }

    if (reportType === "monthly") {
        return mode === "year"
            ? "Compara o mesmo mês em anos diferentes, permitindo analisar a sazonalidade das vendas."
            : "Compara o mês selecionado com o mês imediatamente anterior."
    }

    return (
        "Compara o intervalo selecionado " +
        "com os dias imediatamente anteriores, " +
        "mantendo a mesma duração."
    )
}

// =====================================
// GRÁFICO COMPARATIVO DE FATURAMENTO
// =====================================

function buildComparisonChartRows(
    current,
    previous,
    reportType
) {
    const length = Math.max(
        current.periods.length,
        previous.periods.length
    )

    return Array.from(
        { length },
        (_, index) => {
            const currentPeriod =
                current.periods[index] || null

            const previousPeriod =
                previous.periods[index] || null

            let label

            if (reportType === "annual") {
                label =
                    MONTHS[index]?.slice(0, 3) ||
                    String(index + 1)

            } else if (reportType === "monthly") {
                label =
                    String(index + 1).padStart(2, "0")

            } else {
                label =
                    current.groupBy === "month"
                        ? `Mês ${index + 1}`
                        : `Dia ${index + 1}`
            }

            return {
                index,

                label,

                currentPeriod,

                previousPeriod,

                currentValue:
                    currentPeriod?.summary.netInCents ??
                    null,

                previousValue:
                    previousPeriod?.summary.netInCents ??
                    null
            }
        }
    )
}

// =====================================
// IDENTIFICAR DATAS DO GRÁFICO
// =====================================

function formatComparisonChartDate(
    period,
    report
) {
    if (!period) {
        return "Não existe neste intervalo"
    }

    if (report.groupBy === "day") {
        return formatDate(period.period)
    }

    const [year, month] =
        period.period.split("-").map(Number)

    const firstDay =
        `${period.period}-01`

    const lastDay = comparisonDate(
        Date.UTC(year, month, 0)
    )

    const start =
        firstDay < report.startDate
            ? report.startDate
            : firstDay

    const end =
        lastDay > report.endDate
            ? report.endDate
            : lastDay

    return `${formatDate(start)} até ${formatDate(end)}`
}

function comparisonChartDescription(
    reportType,
    groupBy
) {
    if (reportType === "annual") {
        return "Comparação dos mesmos meses em anos diferentes."
    }

    if (reportType === "monthly") {
        return "Comparação dos mesmos dias do mês. Dias inexistentes em um dos meses são identificados por um traço."
    }

    return groupBy === "month"
        ? "Comparação dos meses em ordem cronológica de cada intervalo. Os meses nas extremidades podem ser parciais."
        : "Comparação dos dias pela posição que ocupam em cada intervalo selecionado."
}

// =====================================
// BARRA INDIVIDUAL
// =====================================

function ComparisonChartBar({
    value,
    maximum,
    type
}) {
    const available =
        Number.isFinite(value)

    const height =
        available && maximum > 0
            ? value / maximum * 100
            : 0

    return (
        <div className="dashboard__comparison-chart-track">

            {available ? (
                <div
                    className={
                        `dashboard__comparison-chart-bar dashboard__comparison-chart-bar_${type}`
                    }
                    style={{
                        height: `${height}%`
                    }}
                />
            ) : (
                <span className="dashboard__comparison-chart-missing">
                    —
                </span>
            )}

        </div>
    )
}

// =====================================
// GRÁFICO PRINCIPAL
// =====================================

function ComparisonRevenueChart({
    current,
    previous,
    reportType
}) {
    const [selectedIndex, setSelectedIndex] =
        useState(0)

    const rows = buildComparisonChartRows(
        current,
        previous,
        reportType
    )

    const maximum = rows.reduce(
        (max, item) =>
            Math.max(
                max,
                item.currentValue ?? 0,
                item.previousValue ?? 0
            ),
        0
    )

    const selected =
        rows[selectedIndex] || rows[0]

    if (!selected) {
        return null
    }

    const variation = calculateComparison(
        selected.currentValue,
        selected.previousValue,
        false
    )

    const difference =
        Number.isFinite(selected.currentValue) &&
        Number.isFinite(selected.previousValue)
            ? selected.currentValue -
                selected.previousValue
            : null

    const currentLabel =
        formatComparisonPeriod(
            current,
            reportType
        )

    const previousLabel =
        formatComparisonPeriod(
            previous,
            reportType
        )

    return (
        <section className="dashboard__comparison-chart">

            <div className="dashboard__section-heading">

                <div>
                    <h2>
                        Evolução comparativa do faturamento
                    </h2>

                    <p>
                        {comparisonChartDescription(
                            reportType,
                            current.groupBy
                        )}
                    </p>
                </div>

                <FiBarChart2 />

            </div>

            <div className="dashboard__comparison-chart-legend">

                <div className="dashboard__comparison-chart-legend-item">

                    <span className="dashboard__comparison-chart-color dashboard__comparison-chart-color_current" />

                    <div>
                        <strong>{currentLabel}</strong>
                        <small>Período analisado</small>
                    </div>

                </div>

                <div className="dashboard__comparison-chart-legend-item">

                    <span className="dashboard__comparison-chart-color dashboard__comparison-chart-color_reference" />

                    <div>
                        <strong>{previousLabel}</strong>
                        <small>Período de referência</small>
                    </div>

                </div>

            </div>

            {maximum === 0 && (
                <p className="dashboard__note">
                    Nenhum faturamento conciliado
                    nos dois períodos.
                </p>
            )}

            <div className="dashboard__comparison-chart-scale">

                <span>Faturamento após estornos</span>

                <strong>
                    Escala: {formatMoney(0)}
                    {" a "}
                    {formatMoney(maximum)}
                </strong>

            </div>

            <div className="dashboard__comparison-chart-viewport">

                <div className="dashboard__comparison-chart-axis">

                    {[1, 0.75, 0.5, 0.25, 0].map(
                        fraction => (
                            <span key={fraction}>
                                {formatMoney(
                                    Math.round(
                                        maximum * fraction
                                    )
                                )}
                            </span>
                        )
                    )}

                </div>

                <div className="dashboard__comparison-chart-scroll">

                    <div
                        className="dashboard__comparison-chart-columns"
                        style={{
                            minWidth: `${
                                Math.max(
                                    300,
                                    rows.length * 52
                                )
                            }px`
                        }}
                    >
                        {rows.map(item => {
                            const currentDate =
                                formatComparisonChartDate(
                                    item.currentPeriod,
                                    current
                                )

                            const previousDate =
                                formatComparisonChartDate(
                                    item.previousPeriod,
                                    previous
                                )

                            const description =
                                `${currentDate}: ${
                                    formatMoney(
                                        item.currentValue
                                    )
                                } | ${previousDate}: ${
                                    formatMoney(
                                        item.previousValue
                                    )
                                }`

                            return (
                                <button
                                    type="button"
                                    key={item.index}
                                    title={description}
                                    aria-label={description}
                                    aria-pressed={
                                        selected.index ===
                                        item.index
                                    }
                                    className={
                                        `dashboard__comparison-chart-column ${
                                            selected.index === item.index
                                                ? "dashboard__comparison-chart-column_active"
                                                : ""
                                        }`
                                    }
                                    onClick={() =>
                                        setSelectedIndex(
                                            item.index
                                        )
                                    }
                                >
                                    <div className="dashboard__comparison-chart-pair">

                                        <ComparisonChartBar
                                            value={item.currentValue}
                                            maximum={maximum}
                                            type="current"
                                        />

                                        <ComparisonChartBar
                                            value={item.previousValue}
                                            maximum={maximum}
                                            type="reference"
                                        />

                                    </div>

                                    <span className="dashboard__comparison-chart-label">
                                        {item.label}
                                    </span>

                                </button>
                            )
                        })}

                    </div>

                </div>

            </div>

            <p className="dashboard__note">
                Clique em um grupo de barras
                para consultar os valores e as
                datas correspondentes.
                O traço indica ausência de um
                dia ou mês correspondente,
                e não faturamento zero.
            </p>

            <div
                className="dashboard__comparison-chart-details"
                aria-live="polite"
            >
                <div className="dashboard__comparison-chart-detail dashboard__comparison-chart-detail_current">

                    <span>Período analisado</span>

                    <small>
                        {formatComparisonChartDate(
                            selected.currentPeriod,
                            current
                        )}
                    </small>

                    <strong>
                        {formatMoney(
                            selected.currentValue
                        )}
                    </strong>

                </div>

                <div className="dashboard__comparison-chart-detail dashboard__comparison-chart-detail_reference">

                    <span>Período de referência</span>

                    <small>
                        {formatComparisonChartDate(
                            selected.previousPeriod,
                            previous
                        )}
                    </small>

                    <strong>
                        {formatMoney(
                            selected.previousValue
                        )}
                    </strong>

                </div>

                <div className="dashboard__comparison-chart-detail">

                    <span>Diferença de faturamento</span>

                    <strong className={
                        comparisonTone(
                            difference,
                            false
                        )
                    }>
                        {formatMoney(difference)}
                    </strong>

                </div>

                <div className="dashboard__comparison-chart-detail">

                    <span>Variação percentual</span>

                    <strong className={
                        comparisonTone(
                            variation,
                            false
                        )
                    }>
                        {formatComparison(
                            variation,
                            false
                        )}
                    </strong>

                    {!Number.isFinite(variation) && (
                        <small>
                            Base zero ou valor indisponível
                        </small>
                    )}

                </div>

            </div>

        </section>
    )
}

function ComparisonTable({
    current,
    previous,
    reportType
}) {
    return (
        <div className="dashboard__table-wrapper">

            <table className="dashboard__table dashboard__comparison-table">

                <thead>
                    <tr>
                        <th scope="col">
                            Indicador
                        </th>

                        <th scope="col">
                            <div className="dashboard__comparison-table-heading">

                                <strong>
                                    {formatComparisonPeriod(
                                        current,
                                        reportType
                                    )}
                                </strong>

                                <small>
                                    Período analisado
                                </small>

                            </div>
                        </th>

                        <th scope="col">
                            <div className="dashboard__comparison-table-heading">

                                <strong>
                                    {formatComparisonPeriod(
                                        previous,
                                        reportType
                                    )}
                                </strong>

                                <small>
                                    Período de referência
                                </small>

                            </div>
                        </th>

                        <th scope="col">
                            Variação
                        </th>
                    </tr>
                </thead>

                <tbody>
                    {COMPARISON_METRICS.map(metric => {
                        const currentValue =
                            metric.read(current.summary)

                        const previousValue =
                            metric.read(previous.summary)

                        const variation =
                            calculateComparison(
                                currentValue,
                                previousValue,
                                metric.percentagePoints
                            )

                        return (
                            <tr key={metric.id}>

                                <td>
                                    <strong>
                                        {metric.name}
                                    </strong>
                                </td>

                                <td>
                                    {metric.format(
                                        currentValue
                                    )}
                                </td>

                                <td>
                                    {metric.format(
                                        previousValue
                                    )}
                                </td>

                                <td>
                                    <strong className={
                                        comparisonTone(
                                            variation,
                                            metric.neutral
                                        )
                                    }>
                                        {formatComparison(
                                            variation,
                                            metric.percentagePoints
                                        )}
                                    </strong>
                                </td>

                            </tr>
                        )
                    })}
                </tbody>

            </table>

        </div>
    )
}

// =====================================
// PAINEL DE COMPARAÇÃO
// =====================================

function ComparisonPanel({
    report,
    reportType,
    storeId
}) {
    const [mode, setMode] =
        useState("previous")

    const [request, setRequest] =
        useState(null)

    const [result, setResult] =
        useState(null)

    const query =
        getComparisonQuery(
            report,
            reportType,
            mode
        )

    const validPeriod =
        validDate(query.startDate) &&
        validDate(query.endDate) &&
        query.startDate <= query.endDate

    const currentResult =
        request &&
        result?.request === request
            ? result
            : null

    const loading =
        request !== null &&
        currentResult === null

    const previous =
        currentResult?.report || null

    const error =
        currentResult?.error || ""

    // A consulta só ocorre após
    // solicitação explícita do usuário.

    useEffect(() => {
        if (!request) return

        let active = true

        const controller =
            new AbortController()

        salesHistoryApi.getReport({
            storeId,

            ...request.query,

            signal: controller.signal
        })
            .then(data => {
                if (!active) return

                setResult({
                    request,
                    report: data,
                    error: ""
                })
            })
            .catch(error => {
                if (
                    !active ||
                    error.name === "AbortError"
                ) {
                    return
                }

                setResult({
                    request,
                    report: null,

                    error:
                        error.name === "TimeoutError"
                            ? "A consulta excedeu o tempo limite."
                            : error.message ||
                                "Não foi possível consultar o comparativo."
                })
            })

        return () => {
            active = false
            controller.abort()
        }

    }, [storeId, request])

    function handleModeChange(event) {
        setMode(event.target.value)
        setRequest(null)
        setResult(null)
    }

    function handleCompare() {
        if (!validPeriod) return

        setRequest({
            query: { ...query }
        })

        setResult(null)
    }

    const incomplete =
        previous && (
            !report.summary.profitability.complete ||
            !previous.summary.profitability.complete ||
            report.summary.excludedSales > 0 ||
            previous.summary.excludedSales > 0
        )

    return (
        <section className="dashboard__panel dashboard__comparison">

            <div className="dashboard__section-heading">

                <div>
                    <h2>
                        Comparação de desempenho
                    </h2>

                    <p>
                        Compare os resultados financeiros
                        de dois períodos.
                    </p>
                </div>

                <FiTrendingUp />

            </div>

            <div className="dashboard__comparison-controls">

                <label className="dashboard__comparison-field">

                    <span>Selecione o período de referência</span>

                    <select
                        value={mode}
                        onChange={handleModeChange}
                    >
                        <option value="previous">
                            {getComparisonOptionLabel(
                                report,
                                reportType,
                                "previous"
                            )}
                        </option>

                        {reportType === "monthly" && (
                            <option value="year">
                                {getComparisonOptionLabel(
                                    report,
                                    reportType,
                                    "year"
                                )}
                            </option>
                        )}

                    </select>

                </label>

                <button
                    type="button"
                    className="dashboard__button dashboard__button_primary"
                    onClick={handleCompare}
                    disabled={loading || !validPeriod}
                >
                    <FiBarChart2 />

                    {loading
                        ? "Consultando..."
                        : "Comparar períodos"}
                </button>

            </div>

            <p className="dashboard__comparison-description">

                {getComparisonDescription(
                    reportType,
                    mode
                )}

            </p>

            <div className="dashboard__comparison-periods">

                <div className="dashboard__comparison-period dashboard__comparison-period_current">

                    <span className="dashboard__comparison-period-label">
                        Período analisado
                    </span>

                    <h3>
                        {formatComparisonPeriod(
                            report,
                            reportType
                        )}
                    </h3>

                    <p>
                        {formatDate(report.startDate)}
                        {" até "}
                        {formatDate(report.endDate)}
                    </p>

                    <div className="dashboard__comparison-period-result">

                        <strong>
                            {formatMoney(
                                report.summary.netInCents
                            )}
                        </strong>

                        <small>
                            Faturamento após estornos
                        </small>

                    </div>

                </div>

                <div className="dashboard__comparison-period dashboard__comparison-period_reference">

                    <span className="dashboard__comparison-period-label">
                        Período de referência
                    </span>

                    <h3>
                        {formatComparisonPeriod(
                            query,
                            reportType
                        )}
                    </h3>

                    <p>
                        {formatDate(query.startDate)}
                        {" até "}
                        {formatDate(query.endDate)}
                    </p>

                    <div className="dashboard__comparison-period-result">

                        <strong>
                            {loading
                                ? "Consultando..."
                                : previous
                                    ? formatMoney(
                                        previous.summary.netInCents
                                    )
                                    : "—"}
                        </strong>

                        <small>
                            {previous
                                ? "Faturamento após estornos"
                                : loading
                                    ? "Carregando faturamento"
                                    : "Comparação ainda não disponível"}
                        </small>

                    </div>

                </div>

            </div>

            {!validPeriod && (
                <p className="dashboard__note">
                    O intervalo de comparação está
                    fora dos limites permitidos.
                </p>
            )}

            {report.endDate >= getToday() && (
                <div className="dashboard__warning">

                    <FiAlertTriangle />

                    <div>
                        <strong>
                            Período ainda em andamento
                        </strong>

                        <p>
                            A comparação considera os
                            intervalos completos
                            selecionados. O período
                            atual ainda pode receber
                            novas vendas.
                        </p>
                    </div>

                </div>
            )}

            {loading && (
                <div
                    className="dashboard__loading"
                    role="status"
                >
                    <div className="dashboard__spinner" />

                    Consultando período de comparação...
                </div>
            )}

            {error && (
                <div
                    className="dashboard__error-panel"
                    role="alert"
                >
                    <FiAlertTriangle />

                    <p>{error}</p>

                    <button
                        type="button"
                        className="dashboard__button"
                        onClick={handleCompare}
                    >
                        Tentar novamente
                    </button>
                </div>
            )}

            {previous && (
                <>
                    {incomplete && (
                        <div
                            className="dashboard__warning"
                            role="status"
                        >
                            <FiAlertTriangle />

                            <div>
                                <strong>
                                    Atenção à cobertura
                                    dos dados
                                </strong>

                                <p>
                                    Um ou ambos os períodos
                                    possuem custos incompletos
                                    ou vendas excluídas.
                                    Os valores consolidados
                                    indisponíveis não são
                                    considerados como zero.
                                </p>
                            </div>
                        </div>
                    )}

                    <div className="dashboard__comparison-result-heading">

                        <h3>
                            Resultado da comparação
                        </h3>

                        <p>
                            Diferença entre o período analisado
                            e o período de referência.
                        </p>

                    </div>

                    <ComparisonTable
                        current={report}
                        previous={previous}
                        reportType={reportType}
                    />

                    <ComparisonRevenueChart
                        key={
                            `${report.startDate}:${report.endDate}:${previous.startDate}:${previous.endDate}:${report.groupBy}:${report.channel}`
                        }
                        current={report}
                        previous={previous}
                        reportType={reportType}
                    />

                    <p className="dashboard__note">
                        A variação percentual é calculada
                        dividindo a diferença entre os períodos
                        pelo valor do período de referência
                        e multiplicando por 100.
                        Valores positivos indicam aumento
                        e valores negativos indicam redução.
                        Margens são comparadas em pontos
                        percentuais (p.p.).
                        O símbolo — indica um resultado
                        indisponível ou uma variação que não
                        pode ser calculada.
                        A comparação utiliza a mesma unidade
                        e o mesmo canal de venda.
                    </p>
                </>
            )}

            {!request && validPeriod && (
                <p className="dashboard__note">
                    Clique em Comparar períodos
                    para consultar os resultados.
                </p>
            )}

        </section>
    )
}

// =====================================
// ANÁLISE DE MOVIMENTO
// =====================================

const ACTIVITY_METRICS = [
    {
        id: "validSales",
        name: "Quantidade de vendas"
    },
    {
        id: "netInCents",
        name: "Faturamento após estornos"
    }
]

const ACTIVITY_WEEKDAY_SHORT = [
    "Segunda",
    "Terça",
    "Quarta",
    "Quinta",
    "Sexta",
    "Sábado",
    "Domingo"
]

const activityAverageFormatter =
    new Intl.NumberFormat("pt-BR", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2
    })

// =====================================
// FORMATAR FAIXA HORÁRIA
// =====================================

function formatActivityHour(hour) {
    const start =
        String(hour).padStart(2, "0")

    const end =
        String(hour + 1).padStart(2, "0")

    return `${start}h – ${end}h`
}

// =====================================
// FORMATAR INDICADORES
// =====================================

function formatActivityValue(value, metric) {
    if (!Number.isFinite(value)) {
        return "—"
    }

    return metric === "netInCents"

        ? formatMoney(Math.round(value))

        : activityAverageFormatter.format(value)
}

// =====================================
// CALCULAR VALOR DO AGRUPAMENTO
// =====================================

function readActivityValue(
    summary,
    metric,
    aggregation,
    days
) {
    const value =
        summary[metric]

    if (aggregation === "total") {
        return value
    }

    return days > 0
        ? value / days
        : null
}

// =====================================
// IDENTIFICAR PICOS
// =====================================

function findActivityPeak(rows, metric) {
    const maximum = rows.reduce(
        (max, item) =>
            Math.max(
                max,
                item.summary[metric]
            ),

        0
    )

    if (maximum === 0) {
        return null
    }

    const matches =
        rows.filter(item =>
            item.summary[metric] === maximum
        )

    return {
        item: matches[0],

        value: maximum,

        ties:
            matches.length - 1
    }
}

function activityPeakDescription(
    peak,
    metric
) {
    if (!peak) {
        return "Sem movimento registrado"
    }

    const value =
        formatActivityValue(
            peak.value,
            metric
        )

    const description =
        metric === "validSales"
            ? `${value} vendas válidas`
            : `${value} após estornos`

    return peak.ties > 0

        ? `${description} · Empate com mais ${peak.ties}`

        : description
}

// =====================================
// INDICADORES DE MAIOR MOVIMENTO
// =====================================

function ActivityMetrics({ activity }) {
    const weekdaySales =
        findActivityPeak(
            activity.weekdays,
            "validSales"
        )

    const hourSales =
        findActivityPeak(
            activity.hours,
            "validSales"
        )

    const weekdayRevenue =
        findActivityPeak(
            activity.weekdays,
            "netInCents"
        )

    const hourRevenue =
        findActivityPeak(
            activity.hours,
            "netInCents"
        )

    return (
        <section className="dashboard__metrics dashboard__activity-metrics">

            <MetricCard
                title="Dia com mais vendas"
                value={
                    weekdaySales?.item.name ||
                    "—"
                }
                description={
                    activityPeakDescription(
                        weekdaySales,
                        "validSales"
                    )
                }
                icon={FiCalendar}
            />

            <MetricCard
                title="Horário de pico"
                value={
                    hourSales
                        ? formatActivityHour(
                            hourSales.item.hour
                        )
                        : "—"
                }
                description={
                    activityPeakDescription(
                        hourSales,
                        "validSales"
                    )
                }
                icon={FiClock}
            />

            <MetricCard
                title="Dia de maior faturamento"
                value={
                    weekdayRevenue?.item.name ||
                    "—"
                }
                description={
                    activityPeakDescription(
                        weekdayRevenue,
                        "netInCents"
                    )
                }
                icon={FiDollarSign}
            />

            <MetricCard
                title="Horário de maior faturamento"
                value={
                    hourRevenue
                        ? formatActivityHour(
                            hourRevenue.item.hour
                        )
                        : "—"
                }
                description={
                    activityPeakDescription(
                        hourRevenue,
                        "netInCents"
                    )
                }
                icon={FiTrendingUp}
            />

        </section>
    )
}

// =====================================
// MOVIMENTO POR DIA DA SEMANA
// =====================================

function ActivityWeekdayChart({
    activity,
    metric,
    aggregation
}) {
    const rows =
        activity.weekdays.map(item => ({
            ...item,

            value: readActivityValue(
                item.summary,
                metric,
                aggregation,
                item.elapsedCalendarDays
            )
        }))

    const maximum = rows.reduce(
        (max, item) =>
            Math.max(
                max,
                item.value ?? 0
            ),

        0
    )

    return (
        <section className="dashboard__panel dashboard__activity-panel">

            <div className="dashboard__section-heading">

                <div>
                    <h2>
                        Movimento por dia da semana
                    </h2>

                    <p>
                        {aggregation === "average"
                            ? "Média por ocorrência de cada dia da semana."
                            : "Total acumulado por dia da semana."}
                    </p>
                </div>

                <FiCalendar />

            </div>

            <div className="dashboard__activity-weekdays">

                {rows.map((item, index) => {
                    const width =
                        Number.isFinite(item.value) &&
                        maximum > 0

                            ? item.value /
                                maximum * 100

                            : 0

                    return (
                        <div
                            className="dashboard__activity-weekday"
                            key={item.weekday}
                        >
                            <div className="dashboard__activity-weekday-label">

                                <strong>
                                    {ACTIVITY_WEEKDAY_SHORT[index]}
                                </strong>

                                <small>
                                    {item.elapsedCalendarDays}
                                    {" de "}
                                    {item.calendarDays}
                                    {" dias"}
                                </small>

                            </div>

                            <div className="dashboard__activity-weekday-track">

                                <div
                                    className="dashboard__activity-weekday-fill"
                                    style={{
                                        width: `${width}%`
                                    }}
                                />

                            </div>

                            <strong className="dashboard__activity-weekday-value">

                                {formatActivityValue(
                                    item.value,
                                    metric
                                )}

                            </strong>

                        </div>
                    )
                })}

            </div>

            <p className="dashboard__note">
                Os dias são apresentados em ordem
                de segunda-feira a domingo.
                A quantidade de ocorrências inclui
                os dias sem vendas.
            </p>

        </section>
    )
}

// =====================================
// MOVIMENTO POR FAIXA HORÁRIA
// =====================================

function ActivityHourlyChart({
    activity,
    metric,
    aggregation
}) {
    const [selectedHour, setSelectedHour] =
        useState(null)

    const rows =
        activity.hours.map(item => ({
            ...item,

            value: readActivityValue(
                item.summary,
                metric,
                aggregation,
                activity.elapsedCalendarDays
            )
        }))

    const maximum = rows.reduce(
        (max, item) =>
            Math.max(
                max,
                item.value ?? 0
            ),

        0
    )

    const peak =
        rows.find(item =>
            maximum > 0 &&
            item.value === maximum
        )

    const selected =
        selectedHour === null
            ? peak || rows[0]
            : rows[selectedHour] || rows[0]

    return (
        <section className="dashboard__panel dashboard__activity-panel">

            <div className="dashboard__section-heading">

                <div>
                    <h2>
                        Movimento por faixa horária
                    </h2>

                    <p>
                        Distribuição das vendas
                        ao longo das 24 horas.
                    </p>
                </div>

                <FiClock />

            </div>

            <div className="dashboard__activity-hourly-scale">

                <span>
                    {ACTIVITY_METRICS.find(
                        item => item.id === metric
                    )?.name}

                    {aggregation === "average"
                        ? " — média diária"
                        : ""}
                </span>

                <strong>
                    Escala máxima:
                    {" "}
                    {formatActivityValue(
                        maximum,
                        metric
                    )}
                </strong>

            </div>

            <div className="dashboard__activity-hourly-scroll">

                <div className="dashboard__activity-hourly-chart">

                    {rows.map(item => {
                        const height =
                            Number.isFinite(item.value) &&
                            maximum > 0

                                ? item.value /
                                    maximum * 100

                                : 0

                        const description =
                            `${formatActivityHour(item.hour)}: ${
                                formatActivityValue(
                                    item.value,
                                    metric
                                )
                            }`

                        return (
                            <button
                                key={item.hour}
                                type="button"
                                title={description}
                                aria-label={description}
                                aria-pressed={
                                    item.hour ===
                                    selected.hour
                                }
                                className={
                                    `dashboard__activity-hour ${
                                        item.hour === selected.hour
                                            ? "dashboard__activity-hour_active"
                                            : ""
                                    }`
                                }
                                onClick={() =>
                                    setSelectedHour(
                                        item.hour
                                    )
                                }
                            >
                                <div className="dashboard__activity-hour-track">

                                    {Number.isFinite(item.value) ? (
                                        <div
                                            className="dashboard__activity-hour-bar"
                                            style={{
                                                height: `${height}%`
                                            }}
                                        />
                                    ) : (
                                        <span>—</span>
                                    )}

                                </div>

                                <span className="dashboard__activity-hour-label">
                                    {String(item.hour).padStart(2, "0")}h
                                </span>

                            </button>
                        )
                    })}

                </div>

            </div>

            <p className="dashboard__note">
                Clique em uma faixa horária para
                consultar seus indicadores.
                Deslize horizontalmente para
                visualizar todos os horários.
            </p>

            <div
                className="dashboard__activity-hour-detail"
                aria-live="polite"
            >
                <div className="dashboard__activity-detail-heading">

                    <FiClock />

                    <div>

                        <strong>
                            {formatActivityHour(
                                selected.hour
                            )}
                        </strong>

                        <p>
                            Indicadores acumulados
                            no período selecionado
                        </p>

                    </div>

                </div>

                <div className="dashboard__activity-detail-grid">

                    <div className="dashboard__activity-detail-stat">

                        <span>Vendas válidas</span>

                        <strong>
                            {formatNumber(
                                selected.summary.validSales
                            )}
                        </strong>

                    </div>

                    <div className="dashboard__activity-detail-stat">

                        <span>Faturamento após estornos</span>

                        <strong>
                            {formatMoney(
                                selected.summary.netInCents
                            )}
                        </strong>

                    </div>

                    <div className="dashboard__activity-detail-stat">

                        <span>Ticket médio</span>

                        <strong>
                            {formatMoney(
                                selected.summary.averageTicketInCents
                            )}
                        </strong>

                    </div>

                    <div className="dashboard__activity-detail-stat">

                        <span>Média diária de vendas</span>

                        <strong>
                            {formatActivityValue(
                                readActivityValue(
                                    selected.summary,
                                    "validSales",
                                    "average",
                                    activity.elapsedCalendarDays
                                ),
                                "validSales"
                            )}
                        </strong>

                    </div>

                </div>

            </div>

        </section>
    )
}

// =====================================
// PAINEL PRINCIPAL DE MOVIMENTO
// =====================================

function ActivityPanel({ report }) {
    const [metric, setMetric] =
        useState("validSales")

    const [aggregation, setAggregation] =
        useState("total")

    const activity =
        report.activity

    if (!activity) {
        return (
            <section className="dashboard__panel">

                <div className="dashboard__warning">

                    <FiAlertTriangle />

                    <p>
                        A análise de movimento
                        não está disponível.
                    </p>

                </div>

            </section>
        )
    }

    return (
        <div className="dashboard__activity">

            <section className="dashboard__panel dashboard__activity-panel">

                <div className="dashboard__section-heading">

                    <div>
                        <h2>
                            Análise de Movimento
                        </h2>

                        <p>
                            Identifique os dias e horários
                            com maior volume de vendas.
                        </p>
                    </div>

                    <FiTrendingUp />

                </div>

                <div className="dashboard__activity-overview">

                    <div className="dashboard__activity-detail-stat">

                        <span>Vendas válidas</span>

                        <strong>
                            {formatNumber(
                                activity.totals.validSales
                            )}
                        </strong>

                    </div>

                    <div className="dashboard__activity-detail-stat">

                        <span>Faturamento após estornos</span>

                        <strong>
                            {formatMoney(
                                activity.totals.netInCents
                            )}
                        </strong>

                    </div>

                    <div className="dashboard__activity-detail-stat">

                        <span>Dias decorridos</span>

                        <strong>
                            {formatNumber(
                                activity.elapsedCalendarDays
                            )}
                            {" / "}
                            {formatNumber(
                                activity.calendarDays
                            )}
                        </strong>

                    </div>

                </div>

                {!activity.complete && (
                    <div className="dashboard__warning">

                        <FiAlertTriangle />

                        <div>

                            <strong>
                                Dados financeiros incompletos
                            </strong>

                            <p>
                                {formatNumber(
                                    activity.totals.excludedSales
                                )}
                                {" "}
                                registros foram excluídos
                                pelos critérios de
                                conciliação financeira.
                            </p>

                        </div>

                    </div>
                )}

                {activity.elapsedCalendarDays <
                    activity.calendarDays && (
                    <div className="dashboard__warning">

                        <FiCalendar />

                        <p>
                            O intervalo selecionado
                            contém dias futuros.
                            As médias consideram apenas
                            os dias decorridos.
                        </p>

                    </div>
                )}

                <p className="dashboard__note">
                    Movimento representa vendas
                    financeiramente válidas,
                    e não a quantidade de visitantes
                    da loja. Os horários correspondem
                    ao registro financeiro das vendas,
                    utilizando o horário de Brasília.
                </p>

            </section>

            <div className="dashboard__activity-heading">

                <h2>
                    Dias e horários de pico
                </h2>

                <p>
                    Indicadores baseados nos totais
                    acumulados do período.
                </p>

            </div>

            <ActivityMetrics
                activity={activity}
            />

            <section className="dashboard__panel dashboard__activity-panel">

                <div className="dashboard__section-heading">

                    <div>
                        <h2>
                            Configurar análise
                        </h2>

                        <p>
                            Escolha como visualizar
                            os gráficos de movimento.
                        </p>
                    </div>

                    <FiFilter />

                </div>

                <div className="dashboard__activity-controls">

                    <label className="dashboard__activity-field">

                        <span>Indicador</span>

                        <select
                            value={metric}
                            onChange={event =>
                                setMetric(
                                    event.target.value
                                )
                            }
                        >
                            {ACTIVITY_METRICS.map(item => (
                                <option
                                    key={item.id}
                                    value={item.id}
                                >
                                    {item.name}
                                </option>
                            ))}

                        </select>

                    </label>

                    <label className="dashboard__activity-field">

                        <span>Visualização</span>

                        <select
                            value={aggregation}
                            onChange={event =>
                                setAggregation(
                                    event.target.value
                                )
                            }
                        >
                            <option value="total">
                                Total do período
                            </option>

                            <option value="average">
                                Média por dia de calendário
                            </option>

                        </select>

                    </label>

                </div>

                <p className="dashboard__note">
                    {aggregation === "average"
                        ? "As médias utilizam os dias de calendário decorridos, incluindo dias sem vendas e o dia atual, quando pertence ao intervalo. Não representam exclusivamente dias de funcionamento da loja."
                        : "Os gráficos apresentam os valores acumulados em todo o intervalo selecionado."}
                </p>

            </section>

            <ActivityWeekdayChart
                activity={activity}
                metric={metric}
                aggregation={aggregation}
            />

            <ActivityHourlyChart
                activity={activity}
                metric={metric}
                aggregation={aggregation}
            />

        </div>
    )
}

// =====================================
// EXPORTAÇÃO DE RELATÓRIOS
// =====================================

const REPORT_EXPORT_OPTIONS = [
    {
        id: "summary",
        name: "Resumo financeiro"
    },
    {
        id: "periods",
        name: "Detalhamento por período"
    },
    {
        id: "payments",
        name: "Formas de pagamento"
    },
    {
        id: "channels",
        name: "Canais de venda"
    },
    {
        id: "products",
        name: "Ranking de produtos"
    },
    {
        id: "categories",
        name: "Ranking de categorias"
    },
    {
        id: "weekdays",
        name: "Movimento por dia da semana"
    },
    {
        id: "hours",
        name: "Movimento por horário"
    }
]

// =====================================
// CONVERTER VALORES FINANCEIROS
// =====================================

function exportMoney(value) {
    return Number.isSafeInteger(value)
        ? value / 100
        : null
}

function exportAverage(value, days) {
    return Number.isFinite(value) && days > 0
        ? Math.round(value / days * 100) / 100
        : null
}

// =====================================
// COLUNAS FINANCEIRAS
// =====================================

const EXPORT_FINANCIAL_HEADERS = [
    "Registros encontrados",
    "Vendas incluídas",
    "Vendas excluídas",
    "Vendas válidas",
    "Vendas canceladas",
    "Vendas integralmente estornadas",
    "Faturamento original (R$)",
    "Estornos (R$)",
    "Faturamento após estornos (R$)",
    "Ticket médio (R$)"
]

function exportFinancialValues(summary) {
    return [
        summary.totalRecords,
        summary.includedSales,
        summary.excludedSales,
        summary.validSales,
        summary.cancelledSales,
        summary.fullyRefundedSales,

        exportMoney(summary.grossInCents),
        exportMoney(summary.refundedInCents),
        exportMoney(summary.netInCents),
        exportMoney(summary.averageTicketInCents)
    ]
}

// =====================================
// COLUNAS DE LUCRATIVIDADE
// =====================================

const EXPORT_PROFIT_HEADERS = [
    "Receita dos produtos (R$)",
    "CMV (R$)",
    "Lucro bruto (R$)",
    "Margem bruta (%)",
    "Unidades vendidas",
    "CMV conhecido (R$)",
    "Lucro bruto conhecido (R$)",
    "Cobertura de custos (%)",
    "Vendas sem custo histórico",
    "Vendas em revisão",
    "Lucratividade completa"
]

function exportProfitValues(summary) {
    const profit =
        summary.profitability

    return [
        exportMoney(
            profit.productRevenueInCents
        ),

        exportMoney(
            profit.costOfGoodsSoldInCents
        ),

        exportMoney(
            profit.grossProfitInCents
        ),

        profit.grossMarginPercent,

        profit.quantitySold,

        exportMoney(
            profit.knownCostInCents
        ),

        exportMoney(
            profit.knownGrossProfitInCents
        ),

        profit.coveragePercent,

        profit.missingCostSales,

        profit.reviewSales,

        profit.complete ? "Sim" : "Não"
    ]
}

// =====================================
// COLUNAS DOS RANKINGS
// =====================================

const EXPORT_RANKING_HEADERS = [
    "Quantidade vendida",
    "Faturamento (R$)",
    "Custo total (R$)",
    "Lucro bruto (R$)",
    "Margem bruta (%)",
    "Participação no faturamento (%)",
    "Cobertura de custo (%)",
    "Quantidade sem custo histórico",
    "Dados de custo completos"
]

function exportRankingValues(item) {
    return [
        item.quantity,

        exportMoney(item.revenueInCents),

        exportMoney(item.costInCents),

        exportMoney(item.grossProfitInCents),

        item.grossMarginPercent,

        item.revenueSharePercent,

        item.costCoveragePercent,

        item.missingCostQuantity,

        item.complete ? "Sim" : "Não"
    ]
}

// =====================================
// MONTAR DADOS DO RELATÓRIO
// =====================================

function buildReportExport(report, type) {
    switch (type) {
        case "summary":
            return {
                headers: [
                    ...EXPORT_FINANCIAL_HEADERS,
                    ...EXPORT_PROFIT_HEADERS
                ],

                rows: [
                    [
                        ...exportFinancialValues(
                            report.summary
                        ),

                        ...exportProfitValues(
                            report.summary
                        )
                    ]
                ]
            }

        case "periods":
            return {
                headers: [
                    "Período",

                    ...EXPORT_FINANCIAL_HEADERS,
                    ...EXPORT_PROFIT_HEADERS
                ],

                rows: report.periods.map(item => [
                    item.period,

                    ...exportFinancialValues(
                        item.summary
                    ),

                    ...exportProfitValues(
                        item.summary
                    )
                ])
            }

        case "payments":
            return {
                headers: [
                    "Forma de pagamento",
                    "Quantidade de pagamentos",
                    "Valor original (R$)",
                    "Estornos (R$)",
                    "Valor após estornos (R$)"
                ],

                rows: report.summary.paymentMethods
                    .map(item => [
                        PAYMENT_NAMES[item.method] ||
                            item.method,

                        item.paymentCount,

                        exportMoney(
                            item.grossInCents
                        ),

                        exportMoney(
                            item.refundedInCents
                        ),

                        exportMoney(
                            item.netInCents
                        )
                    ])
            }

        case "channels":
            return {
                headers: [
                    "Canal de venda",

                    ...EXPORT_FINANCIAL_HEADERS,
                    ...EXPORT_PROFIT_HEADERS
                ],

                rows: report.channels.map(item => [
                    CHANNEL_NAMES[item.channel] ||
                        item.channel,

                    ...exportFinancialValues(
                        item.summary
                    ),

                    ...exportProfitValues(
                        item.summary
                    )
                ])
            }

        case "products":
            return {
                headers: [
                    "ID do produto",
                    "Produto",
                    "Categoria",

                    ...EXPORT_RANKING_HEADERS
                ],

                rows: report.ranking.products.map(
                    item => [
                        item.productId,
                        item.name,
                        item.category,

                        ...exportRankingValues(
                            item
                        )
                    ]
                )
            }

        case "categories":
            return {
                headers: [
                    "Categoria",
                    "Produtos diferentes",

                    ...EXPORT_RANKING_HEADERS
                ],

                rows: report.ranking.categories.map(
                    item => [
                        item.category,
                        item.productCount,

                        ...exportRankingValues(
                            item
                        )
                    ]
                )
            }

        case "weekdays":
            return {
                headers: [
                    "Dia da semana",
                    "Dias no intervalo",
                    "Dias decorridos",

                    ...EXPORT_FINANCIAL_HEADERS,

                    "Média de vendas por dia",
                    "Faturamento médio por dia (R$)"
                ],

                rows: report.activity.weekdays.map(
                    item => [
                        item.name,
                        item.calendarDays,
                        item.elapsedCalendarDays,

                        ...exportFinancialValues(
                            item.summary
                        ),

                        exportAverage(
                            item.summary.validSales,
                            item.elapsedCalendarDays
                        ),

                        exportAverage(
                            exportMoney(
                                item.summary.netInCents
                            ),
                            item.elapsedCalendarDays
                        )
                    ]
                )
            }

        case "hours":
            return {
                headers: [
                    "Faixa horária",
                    "Dias decorridos",

                    ...EXPORT_FINANCIAL_HEADERS,

                    "Média de vendas por dia",
                    "Faturamento médio por dia (R$)"
                ],

                rows: report.activity.hours.map(
                    item => [
                        formatActivityHour(
                            item.hour
                        ),

                        report.activity.elapsedCalendarDays,

                        ...exportFinancialValues(
                            item.summary
                        ),

                        exportAverage(
                            item.summary.validSales,
                            report.activity.elapsedCalendarDays
                        ),

                        exportAverage(
                            exportMoney(
                                item.summary.netInCents
                            ),
                            report.activity.elapsedCalendarDays
                        )
                    ]
                )
            }

        default:
            throw new Error(
                "Tipo de relatório inválido."
            )
    }
}

// =====================================
// PROTEGER E FORMATAR CÉLULAS CSV
// =====================================

function encodeReportCsvCell(value) {
    if (
        value === null ||
        value === undefined
    ) {
        return ""
    }

    if (typeof value === "number") {
        return Number.isFinite(value)
            ? String(value).replace(".", ",")
            : ""
    }

    let text = String(value)

    // Impedir que nomes de produtos e
    // outros textos sejam interpretados
    // como fórmulas pelo Excel.

    if (
        /^[\s\u0000-\u001f]*[=+\-@]/u.test(text) ||
        /^[\t\r\n]/.test(text)
    ) {
        text = "'" + text
    }

    return `"${text.replace(/"/g, '""')}"`
}

// =====================================
// GERAR CSV COMPATÍVEL COM EXCEL
// =====================================

function createReportCsv(report, type) {
    const { headers, rows } =
        buildReportExport(
            report,
            type
        )

    const metadataHeaders = [
        "Unidade",
        "Data inicial",
        "Data final",
        "Canal selecionado",
        "Ambiente",
        "Fuso horário",
        "Calculado em",
        "Vendas excluídas no relatório",
        "Situação dos dados"
    ]

    const metadata = [
        report.store.name,

        report.startDate,
        report.endDate,

        CHANNEL_NAMES[report.channel] ||
            report.channel,

        report.environment === "test"
            ? "TESTES"
            : report.environment,

        report.timeZone,

        report.calculatedAt,

        report.summary.excludedSales
    ]

    const exportRows =
        rows.length > 0

            ? rows.map(row => [
                ...metadata,

                "Registros disponíveis",

                ...row
            ])

            : [
                [
                    ...metadata,

                    "Sem registros",

                    ...headers.map(() => null)
                ]
            ]

    const lines = [
        [
            ...metadataHeaders,
            ...headers
        ],

        ...exportRows
    ]

    // BOM UTF-8 para preservar
    // acentos no Excel.

    return "\uFEFF" +
        lines.map(row =>
            row.map(
                encodeReportCsvCell
            ).join(";")
        ).join("\r\n") +
        "\r\n"
}

// =====================================
// REALIZAR DOWNLOAD
// =====================================

function downloadReportCsv(report, type) {
    const csv =
        createReportCsv(
            report,
            type
        )

    const blob = new Blob(
        [csv],
        {
            type: "text/csv;charset=utf-8"
        }
    )

    const url =
        URL.createObjectURL(blob)

    const link =
        document.createElement("a")

    const filename =
        `eskimo-${type}-${report.startDate}_${report.endDate}.csv`

    link.href = url
    link.download = filename

    try {
        document.body.appendChild(link)
        link.click()

    } finally {
        link.remove()

        window.setTimeout(() => {
            URL.revokeObjectURL(url)
        }, 30000)
    }
}

// =====================================
// EXPORTAÇÃO NO DASHBOARD
// =====================================

function ReportExport({
    report,
    activeTab
}) {
    const defaultTypes = {
        revenue: "summary",
        products: "products",
        daily: "periods",
        activity: "weekdays"
    }

    const [type, setType] =
        useState(
            defaultTypes[activeTab] ||
            "summary"
        )

    const [error, setError] =
        useState("")

    function handleExport() {
        setError("")

        try {
            downloadReportCsv(
                report,
                type
            )

        } catch (error) {
            setError(
                error.message ||
                "Não foi possível exportar o relatório."
            )
        }
    }

    return (
        <section className="dashboard__panel dashboard__export">

            <div className="dashboard__export-heading">

                <div>
                    <h2>
                        Exportar relatório
                    </h2>

                    <p>
                        Utilize os dados do período
                        selecionado em uma planilha.
                    </p>
                </div>

                <FiDownload />

            </div>

            <div className="dashboard__export-controls">

                <label className="dashboard__export-field">

                    <span>
                        Informações para exportação
                    </span>

                    <select
                        value={type}
                        onChange={event => {
                            setType(
                                event.target.value
                            )

                            setError("")
                        }}
                    >
                        {REPORT_EXPORT_OPTIONS.map(
                            item => (
                                <option
                                    key={item.id}
                                    value={item.id}
                                >
                                    {item.name}
                                </option>
                            )
                        )}
                    </select>

                </label>

                <button
                    type="button"
                    className="dashboard__button dashboard__button_primary"
                    onClick={handleExport}
                >
                    <FiDownload />

                    Exportar CSV
                </button>

            </div>

            <p className="dashboard__note">
                Arquivo compatível com Excel.
                Os valores financeiros são
                exportados em reais.
            </p>

            {report.environment === "test" && (
                <p className="dashboard__export-environment">
                    O arquivo contém dados do
                    ambiente de testes.
                </p>
            )}

            {error && (
                <div
                    className="dashboard__error-panel"
                    role="alert"
                >
                    <FiAlertTriangle />

                    <p>{error}</p>
                </div>
            )}

        </section>
    )
}

function DashboardWorkspace({ store }) {

    const [activeTab, setActiveTab] =
        useState("revenue")
    const storeId =
        String(store._id)

    const [filters, setFilters] =
        useState(createInitialFilters)

    const [applied, setApplied] =
        useState(createInitialFilters)

    const [revision, setRevision] =
        useState(0)

    const [formError, setFormError] =
        useState("")

    const [result, setResult] =
        useState(null)

    // Cada consulta possui sua própria identidade.
    // Evita exibir dados antigos após mudar o período.

    const queryKey = JSON.stringify({
        storeId,
        applied,
        revision
    })

    const currentResult =
        result?.key === queryKey
            ? result
            : null

    const report =
        currentResult?.report || null

    const error =
        currentResult?.error || ""

    const loading =
        currentResult === null

    // =====================================
    // CARREGAR RELATÓRIO
    // =====================================

    useEffect(() => {
        let active = true

        const controller =
            new AbortController()

        const query =
            buildReportQuery(applied)

        salesHistoryApi.getReport({
            storeId,

            ...query,

            signal: controller.signal
        })
            .then(data => {
                if (!active) return

                setResult({
                    key: queryKey,
                    report: data,
                    error: ""
                })
            })
            .catch(error => {
                if (
                    !active ||
                    error.name === "AbortError"
                ) {
                    return
                }

                setResult({
                    key: queryKey,

                    report: null,

                    error:
                        error.name === "TimeoutError"
                            ? "A consulta excedeu o tempo limite. Tente novamente."
                            : error.message ||
                                "Não foi possível carregar o relatório."
                })
            })

        return () => {
            active = false
            controller.abort()
        }

    }, [
        storeId,
        applied,
        queryKey
    ])

    // =====================================
    // APLICAR FILTROS
    // =====================================

    function handleSubmit(event) {
        event.preventDefault()

        const validation =
            validateFilters(filters)

        if (validation) {
            setFormError(validation)
            return
        }

        setFormError("")

        setApplied({
            ...filters
        })

        setRevision(value => value + 1)
    }

    // =====================================
    // CONSULTAR MÊS DO RELATÓRIO ANUAL
    // =====================================

    function handleMonthSelect(period) {
        const [year, month] =
            period.split("-")

        const next = {
            ...applied,
            type: "monthly",
            year,
            month
        }

        setFilters(next)
        setApplied(next)
        setFormError("")
        setRevision(value => value + 1)
    }

    function handleRefresh() {
        setRevision(value => value + 1)
    }

    const onMonthSelect =
        applied.type === "annual"
            ? handleMonthSelect
            : undefined

    const filtersChanged =
        JSON.stringify(filters) !==
        JSON.stringify(applied)

    return (
        <main className="dashboard">

            <header className="dashboard__header">

                <div className="dashboard__header-content">

                    <span className="dashboard__eyebrow">
                        GESTÃO FINANCEIRA
                    </span>

                    <h1>Dashboard gerencial</h1>

                    <p>
                        {store.name}
                    </p>

                </div>

                <button
                    type="button"
                    className="dashboard__button"
                    onClick={handleRefresh}
                    disabled={loading}
                >
                    <FiRefreshCw />

                    Atualizar
                </button>

            </header>

            <div className="dashboard__environment">
                Ambiente de testes
            </div>

            <ReportFilters
                filters={filters}
                setFilters={setFilters}
                onSubmit={handleSubmit}
                loading={loading}
                error={formError}
            />

            <DashboardNavigation
                activeTab={activeTab}
                onChange={setActiveTab}
            />

            {filtersChanged && (
                <p className="dashboard__note">
                    Os filtros foram alterados.
                    Clique em Gerar relatório para
                    atualizar os resultados.
                </p>
            )}

            {loading && (
                <div
                    className="dashboard__loading"
                    role="status"
                >
                    <div className="dashboard__spinner" />

                    <strong>
                        Consultando relatório financeiro...
                    </strong>
                </div>
            )}

            {!loading && error && (
                <div
                    className="dashboard__error-panel"
                    role="alert"
                >
                    <FiAlertTriangle />

                    <div>
                        <strong>
                            Não foi possível carregar o relatório.
                        </strong>

                        <p>{error}</p>
                    </div>

                    <button
                        type="button"
                        className="dashboard__button"
                        onClick={handleRefresh}
                    >
                        Tentar novamente
                    </button>
                </div>
            )}

            {!loading && report && (
                <>
                    <div className="dashboard__report-heading">

                        <div>
                            <h2>
                                {applied.type === "annual"
                                    ? `Relatório anual de ${applied.year}`
                                    : applied.type === "monthly"
                                        ? `${MONTHS[
                                            Number(applied.month) - 1
                                        ]} de ${applied.year}`
                                        : "Relatório personalizado"}
                            </h2>

                            <p>
                                {formatDate(report.startDate)}
                                {" até "}
                                {formatDate(report.endDate)}
                                {" · "}
                                {CHANNEL_NAMES[report.channel]}
                            </p>
                        </div>

                    </div>

                    <ReportExport
                        key={activeTab}
                        report={report}
                        activeTab={activeTab}
                    />

                    {activeTab === "revenue" && (
                        <>
                    <Metrics
                        summary={report.summary}
                    />

                    <ComparisonPanel
                        report={report}
                        reportType={applied.type}
                        storeId={storeId}
                    />

                    <RevenueChart
                        periods={report.periods}
                        groupBy={report.groupBy}
                        onMonthSelect={onMonthSelect}
                    />

                    <div className="dashboard__two-columns">

                        <ProfitabilityPanel
                            summary={report.summary}
                        />

                        <div className="dashboard__side-panels">

                            <PaymentMethods
                                summary={report.summary}
                            />

                            <SalesChannels
                                channels={report.channels}
                                total={report.summary.netInCents}
                            />

                        </div>

                    </div>

                        </>
                    )}

                    {activeTab === "products" && (
                    <Rankings
                        ranking={report.ranking}
                    />

                    )}

                    {activeTab === "activity" && (
                        <ActivityPanel
                            report={report}
                        />
                    )}

                    {activeTab === "daily" && (
                        <>
                            {report.groupBy === "month" && (
                                <p className="dashboard__note">
                                    O relatório anual é
                                    agrupado por mês.
                                    Selecione um mês na tabela
                                    para visualizar seu
                                    detalhamento diário.
                                </p>
                            )}

                    <PeriodTable
                        report={report}
                        onMonthSelect={onMonthSelect}
                    />

                        </>
                    )}

                    <p className="dashboard__note">
                        Os estornos são contabilizados
                        na data original da venda.
                        Todos os períodos utilizam
                        o horário de Brasília.
                    </p>

                </>
            )}

        </main>
    )
}

// =====================================
// DASHBOARD PRINCIPAL
// =====================================

export default function Dashboard() {
    const {
        currentUser,
        selectedStore,
        storesLoading,
        storesError,
        reloadStores
    } = useContext(CurrentUserContext)

    // =====================================
    // PERMISSÃO GERENCIAL
    // =====================================

    if (currentUser?.role !== "owner") {
        return (
            <main className="dashboard">

                <section className="dashboard__panel dashboard__access">

                    <FiLock />

                    <h1>Área gerencial</h1>

                    <p>
                        Os relatórios de custos e
                        lucratividade são exclusivos
                        do proprietário.
                    </p>

                    <Link
                        to="/pdv"
                        className="dashboard__button dashboard__button_primary"
                    >
                        Acessar caixa da loja

                        <FiArrowRight />
                    </Link>

                </section>

            </main>
        )
    }

    // =====================================
    // CARREGAMENTO DA UNIDADE
    // =====================================

    if (storesLoading) {
        return (
            <main className="dashboard">

                <div
                    className="dashboard__loading"
                    role="status"
                >
                    <div className="dashboard__spinner" />

                    Carregando unidade...
                </div>

            </main>
        )
    }

    if (storesError) {
        return (
            <main className="dashboard">

                <div
                    className="dashboard__error-panel"
                    role="alert"
                >
                    <FiAlertTriangle />

                    <p>{storesError}</p>

                    <button
                        type="button"
                        className="dashboard__button"
                        onClick={reloadStores}
                    >
                        Tentar novamente
                    </button>

                </div>

            </main>
        )
    }

    if (!selectedStore) {
        return (
            <main className="dashboard">

                <section className="dashboard__panel">

                    <h2>
                        Nenhuma unidade disponível
                    </h2>

                    <p>
                        Verifique as unidades autorizadas
                        para este usuário.
                    </p>

                </section>

            </main>
        )
    }

    // Reiniciar o estado ao trocar a unidade
    // ou o proprietário autenticado.

    return (
        <DashboardWorkspace
            key={
                `${currentUser._id || currentUser.id}:${selectedStore._id}`
            }
            store={selectedStore}
        />
    )
}
