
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

function DashboardWorkspace({ store }) {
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

                    <Metrics
                        summary={report.summary}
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

                    <PeriodTable
                        report={report}
                        onMonthSelect={onMonthSelect}
                    />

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
