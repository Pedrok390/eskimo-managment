
import {
    useEffect,
    useState
} from "react"

import {
    FiCalendar,
    FiMonitor,
    FiLayers,
    FiClock,
    FiRefreshCw,
    FiChevronRight,
    FiChevronLeft,
    FiCheckCircle,
    FiAlertTriangle,
    FiFilter
} from "react-icons/fi"

import Popup from "../Popup/Popup"

import CashClosingReceipt from
    "../Popup/components/CashClosing/CashClosingReceipt"

import cashClosingApi from
    "../../utils/cashClosingApi"

import settingsApi from
    "../../utils/settingsApi"

// =====================================
// CONFIGURAÇÕES
// =====================================

const PAGE_LIMIT = 30

const TIME_ZONE = "America/Sao_Paulo"

const METHOD_LABELS = {
    cash: "Dinheiro",
    pix: "Pix",
    credit: "Crédito",
    debit: "Débito",
    voucher: "Voucher"
}

const HISTORY_MODES = [
    {
        value: "all",
        label: "Todos"
    },
    {
        value: "individual",
        label: "Individual"
    },
    {
        value: "group",
        label: "Em grupo"
    }
]

// =====================================
// FORMATAÇÃO
// =====================================

function money(value) {
    return Number.isSafeInteger(value)
        ? (value / 100).toLocaleString("pt-BR", {
            style: "currency",
            currency: "BRL"
        })
        : "—"
}

function formatDate(value) {
    if (!value) return "—"

    const date = new Date(value)

    return Number.isFinite(date.getTime())
        ? date.toLocaleString("pt-BR", {
            timeZone: TIME_ZONE
        })
        : "—"
}

function today() {
    const parts = Object.fromEntries(
        new Intl.DateTimeFormat("en-CA", {
            timeZone: TIME_ZONE,
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
        })
            .formatToParts(new Date())
            .filter(item =>
                item.type !== "literal"
            )
            .map(item => [
                item.type,
                item.value
            ])
    )

    return (
        `${parts.year}-` +
        `${parts.month}-` +
        `${parts.day}`
    )
}

function closingKey(item) {
    return `${item.closingMode}:${item.closingId}`
}

function getRegisterNames(item) {
    if (item.closingMode === "group") {
        return item.sessions
            .map(session =>
                session.cashRegister.name
            )
            .join(" + ")
    }

    return item.cashRegister.name
}

function getTerminalKey(terminal) {
    return terminal.terminalId ||
        "without-terminal"
}

// =====================================
// COMPONENTES AUXILIARES
// =====================================

function Difference({ value }) {
    const valid =
        Number.isSafeInteger(value)

    return (
        <strong
            className={
                !valid
                    ? ""
                    : value === 0
                        ? "cash-history__balanced"
                        : "cash-history__unbalanced"
            }
        >
            {valid && value > 0 ? "+ " : ""}

            {money(value)}
        </strong>
    )
}

function SummaryLine({
    label,
    children
}) {
    return (
        <div className="cash-history__summary-line">

            <span>{label}</span>

            <strong>{children}</strong>

        </div>
    )
}

function MoneyLine({
    label,
    value
}) {
    return (
        <SummaryLine label={label}>
            {money(value)}
        </SummaryLine>
    )
}

function DifferenceLine({
    label,
    value
}) {
    return (
        <div className="cash-history__summary-line">

            <span>{label}</span>

            <Difference value={value} />

        </div>
    )
}

// =====================================
// STATUS DO FECHAMENTO
// =====================================

function ClosingStatus({
    hasDifferences
}) {
    const Icon = hasDifferences
        ? FiAlertTriangle
        : FiCheckCircle

    return (
        <span
            className={
                "cash-history__status" +

                (
                    hasDifferences
                        ? " cash-history__status--difference"
                        : " cash-history__status--balanced"
                )
            }
        >

            <Icon aria-hidden="true" />

            {hasDifferences
                ? "Com diferenças"
                : "Sem diferenças"}

        </span>
    )
}

// =====================================
// ITEM DO HISTÓRICO
// =====================================

function HistoryItem({
    item,
    onSelect
}) {
    const isGroup =
        item.closingMode === "group"

    const Icon = isGroup
        ? FiLayers
        : FiMonitor

    return (
        <button
            type="button"
            className="cash-history__item"
            onClick={() => onSelect(item)}
        >

            <div className="cash-history__item-main">

                <span>

                    <Icon aria-hidden="true" />

                    {isGroup
                        ? "Fechamento em grupo"
                        : "Fechamento individual"}

                </span>

                <strong>
                    {getRegisterNames(item)}
                </strong>

                <span>

                    <FiClock aria-hidden="true" />

                    {formatDate(item.closedAt)}

                </span>

                <small>
                    {item.closedBy.name}
                </small>

                {isGroup && (
                    <small>
                        {item.sessionCount} caixa(s)
                    </small>
                )}

            </div>

            <div className="cash-history__item-values">

                <span>Dinheiro contado</span>

                <strong>
                    {money(item.cash.countedInCents)}
                </strong>

                <span>Eletrônico conferido</span>

                <strong>
                    {money(
                        item.electronic.countedInCents
                    )}
                </strong>

            </div>

            <div className="cash-history__item-result">

                <ClosingStatus
                    hasDifferences={item.hasDifferences}
                />

                <small>Diferença em dinheiro</small>

                <Difference
                    value={item.cash.differenceInCents}
                />

                <small>Diferença eletrônica</small>

                <Difference
                    value={
                        item.electronic.differenceInCents
                    }
                />

            </div>

            <FiChevronRight
                className="cash-history__item-arrow"
                aria-hidden="true"
            />

        </button>
    )
}

// =====================================
// COMPOSIÇÃO DO SALDO EM DINHEIRO
// =====================================

function CashComposition({
    snapshot
}) {
    const cash = snapshot?.cash

    if (!cash) return null

    return (
        <>

            <MoneyLine
                label="Troco inicial"
                value={cash.openingCashInCents}
            />

            <MoneyLine
                label="Vendas em dinheiro"
                value={cash.cashSalesInCents}
            />

            <MoneyLine
                label="Estornos em dinheiro"
                value={-cash.cashRefundsInCents}
            />

            <MoneyLine
                label="Suprimentos"
                value={cash.suppliesInCents}
            />

            <MoneyLine
                label="Sangrias"
                value={-cash.withdrawalsInCents}
            />

        </>
    )
}

// =====================================
// RESULTADO DA CONFERÊNCIA
// =====================================

function Reconciliation({
    record
}) {
    return (
        <>

            <MoneyLine
                label="Valor esperado"
                value={record.expectedInCents}
            />

            <MoneyLine
                label="Valor conferido"
                value={record.countedInCents}
            />

            <DifferenceLine
                label="Diferença"
                value={record.differenceInCents}
            />

        </>
    )
}

// =====================================
// CONTAGEM DE NOTAS E MOEDAS
// =====================================

function DenominationTable({
    denominations
}) {
    const records = [
        ...(denominations || [])
    ].sort(
        (first, second) =>
            second.value - first.value
    )

    return (
        <div className="cash-history__table-wrapper">

            <table className="cash-history__table">

                <thead>
                    <tr>
                        <th>Denominação</th>
                        <th>Quantidade</th>
                        <th>Subtotal</th>
                    </tr>
                </thead>

                <tbody>

                    {records.map(item => (
                        <tr key={item.value}>

                            <td>
                                {money(item.value)}
                            </td>

                            <td>
                                {item.quantity}
                            </td>

                            <td>
                                {money(
                                    item.value *
                                    item.quantity
                                )}
                            </td>

                        </tr>
                    ))}

                </tbody>

                <tfoot>

                    <tr>

                        <td colSpan={2}>
                            <strong>Total contado</strong>
                        </td>

                        <td>
                            <strong>
                                {money(
                                    records.reduce(
                                        (sum, item) =>
                                            sum +
                                            item.value *
                                            item.quantity,
                                        0
                                    )
                                )}
                            </strong>
                        </td>

                    </tr>

                </tfoot>

            </table>

        </div>
    )
}

// =====================================
// RESUMO DE VENDAS
// =====================================

function SalesSummary({
    snapshot
}) {
    const sales = snapshot?.sales

    if (!sales) return null

    return (
        <section className="cash-history__section">

            <h3>Resumo de vendas</h3>

            <SummaryLine label="Total de vendas">
                {sales.totalSales}
            </SummaryLine>

            <SummaryLine label="Vendas válidas">
                {sales.validSales}
            </SummaryLine>

            <SummaryLine label="Vendas canceladas">
                {sales.cancelledSales}
            </SummaryLine>

            <MoneyLine
                label="Valor bruto"
                value={sales.grossInCents}
            />

            <MoneyLine
                label="Estornos"
                value={-sales.refundedInCents}
            />

            <div className="cash-history__subtotal">

                <MoneyLine
                    label="Vendas após estornos"
                    value={sales.netInCents}
                />

            </div>

        </section>
    )
}

// =====================================
// PAGAMENTOS POR MODALIDADE
// =====================================

function PaymentMethods({
    methods
}) {
    if (
        !Array.isArray(methods) ||
        !methods.length
    ) {
        return null
    }

    return (
        <section className="cash-history__section">

            <h3>Vendas por forma de pagamento</h3>

            <div className="cash-history__table-wrapper">

                <table className="cash-history__table">

                    <thead>
                        <tr>
                            <th>Forma</th>
                            <th>Bruto</th>
                            <th>Estornos</th>
                            <th>Líquido</th>
                        </tr>
                    </thead>

                    <tbody>

                        {methods.map(item => (
                            <tr key={item.method}>

                                <td>
                                    {METHOD_LABELS[item.method] ||
                                        item.method}
                                </td>

                                <td>
                                    {money(item.grossInCents)}
                                </td>

                                <td>
                                    {money(
                                        item.refundedInCents
                                    )}
                                </td>

                                <td>
                                    {money(item.netInCents)}
                                </td>

                            </tr>
                        ))}

                    </tbody>

                </table>

            </div>

        </section>
    )
}

// =====================================
// CONSOLIDAR FORMAS DE PAGAMENTO
// =====================================

// O grupo preserva as vendas de cada
// sessão dentro do snapshot financeiro.
//
// Somar apenas essas vendas, sem somar
// novamente os totais das maquininhas.

function getGroupPaymentMethods(sessions) {
    const totals = new Map()

    for (const session of sessions) {
        const methods =
            session.financialSnapshot
                ?.paymentMethods

        if (!Array.isArray(methods)) {
            return null
        }

        for (const item of methods) {
            if (!totals.has(item.method)) {
                totals.set(
                    item.method,
                    {
                        method: item.method,
                        paymentCount: 0,
                        grossInCents: 0,
                        refundedInCents: 0,
                        netInCents: 0
                    }
                )
            }

            const target =
                totals.get(item.method)

            for (const field of [
                "paymentCount",
                "grossInCents",
                "refundedInCents",
                "netInCents"
            ]) {
                if (
                    !Number.isSafeInteger(
                        item[field]
                    )
                ) {
                    return null
                }

                target[field] += item[field]

                if (
                    !Number.isSafeInteger(
                        target[field]
                    )
                ) {
                    return null
                }
            }
        }
    }

    return Array.from(
        totals.values()
    )
}

// =====================================
// ORIGEM DOS PAGAMENTOS COMPARTILHADOS
// =====================================

function TerminalSources({
    sources
}) {
    if (
        !Array.isArray(sources) ||
        !sources.length
    ) {
        return null
    }

    return (
        <div className="cash-history__subtotal">

            <strong>Origem dos pagamentos</strong>

            <div className="cash-history__table-wrapper">

                <table className="cash-history__table">

                    <thead>
                        <tr>
                            <th>Caixa</th>
                            <th>Bruto</th>
                            <th>Estornos</th>
                            <th>Líquido</th>
                        </tr>
                    </thead>

                    <tbody>

                        {sources.map(item => (
                            <tr key={item.cashSessionId}>

                                <td>
                                    {item.cashRegisterName}
                                </td>

                                <td>
                                    {money(item.grossInCents)}
                                </td>

                                <td>
                                    {money(item.refundedInCents)}
                                </td>

                                <td>
                                    {money(item.netInCents)}
                                </td>

                            </tr>
                        ))}

                    </tbody>

                </table>

            </div>

            <p className="equipment__hint">
                Estes valores representam os
                pagamentos registrados em cada
                sessão, não a atribuição das
                diferenças da maquininha.
            </p>

        </div>
    )
}

// =====================================
// CONFERÊNCIA DE MAQUININHAS
// =====================================

function ElectronicSummary({
    electronic,
    snapshot
}) {
    const expectedTerminals =
        snapshot?.electronic?.terminals || []

    return (
        <section className="cash-history__section">

            <h3>Conferência eletrônica</h3>

            <MoneyLine
                label="Pagamentos brutos"
                value={
                    snapshot?.electronic?.grossInCents
                }
            />

            <MoneyLine
                label="Estornos eletrônicos"
                value={
                    -snapshot?.electronic?.refundedInCents
                }
            />

            <Reconciliation
                record={electronic}
            />

            {!electronic.terminals.length && (
                <p className="equipment__hint">
                    Nenhum pagamento eletrônico
                    registrado neste fechamento.
                </p>
            )}

            {electronic.terminals.map(terminal => {
                const original =
                    expectedTerminals.find(
                        item =>
                            item.terminalId ===
                            terminal.terminalId
                    )

                return (
                    <details
                        key={getTerminalKey(terminal)}
                        className="cash-history__terminal"
                    >

                        <summary>

                            {terminal.terminalName ||
                                "Pagamentos sem maquininha"}

                            {original?.shared
                                ? " — Compartilhada"
                                : ""}

                            {" — "}

                            {money(
                                terminal.countedInCents
                            )}

                        </summary>

                        <div className="cash-history__section">

                            <Reconciliation
                                record={terminal}
                            />

                            <div className="cash-history__table-wrapper">

                                <table className="cash-history__table">

                                    <thead>
                                        <tr>
                                            <th>Forma</th>
                                            <th>Esperado</th>
                                            <th>Conferido</th>
                                            <th>Diferença</th>
                                        </tr>
                                    </thead>

                                    <tbody>

                                        {terminal.methods.map(method => (
                                            <tr key={method.method}>

                                                <td>
                                                    {
                                                        METHOD_LABELS[
                                                            method.method
                                                        ] ||
                                                        method.method
                                                    }
                                                </td>

                                                <td>
                                                    {money(
                                                        method.expectedInCents
                                                    )}
                                                </td>

                                                <td>
                                                    {money(
                                                        method.countedInCents
                                                    )}
                                                </td>

                                                <td>

                                                    <Difference
                                                        value={
                                                            method.differenceInCents
                                                        }
                                                    />

                                                </td>

                                            </tr>
                                        ))}

                                    </tbody>

                                </table>

                            </div>

                            <TerminalSources
                                sources={original?.sources}
                            />

                        </div>

                    </details>
                )
            })}

        </section>
    )
}

// =====================================
// OBSERVAÇÕES E AVISOS
// =====================================

function ClosingNotes({
    closing
}) {
    const warnings =
        closing.financialSnapshot?.warnings || []

    return (
        <section className="cash-history__section">

            <h3>Observações</h3>

            <strong>Justificativa das diferenças</strong>

            <p className="cash-history__notes">
                {closing.differenceReason ||
                    "Nenhuma justificativa informada."}
            </p>

            <strong>Observações do fechamento</strong>

            <p className="cash-history__notes">
                {closing.closingNotes ||
                    "Nenhuma observação informada."}
            </p>

            {warnings.length > 0 && (
                <>

                    <strong>Avisos registrados</strong>

                    {warnings.map((warning, index) => (
                        <p
                            key={index}
                            className="cash-history__notes"
                        >
                            {typeof warning === "string"

                                ? warning

                                : (
                                    warning.cashRegisterName
                                        ? `${warning.cashRegisterName}: `
                                        : ""
                                ) +
                                (warning.message ||
                                    "Aviso registrado.")}

                        </p>
                    ))}

                </>
            )}

        </section>
    )
}

// =====================================
// DETALHES DO FECHAMENTO INDIVIDUAL
// =====================================

function IndividualDetails({
    details
}) {
    const closing =
        details.closing

    return (
        <>

            <header className="cash-history-details__header">

                <div>

                    <h2>
                        {details.cashRegister.name}
                    </h2>

                    <p>
                        Fechamento individual
                    </p>

                </div>

                <ClosingStatus
                    hasDifferences={
                        details.hasDifferences
                    }
                />

            </header>

            <section className="cash-history__section">

                <h3>Identificação</h3>

                <SummaryLine label="Unidade">
                    {details.store.name}
                </SummaryLine>

                <SummaryLine label="Abertura">
                    {formatDate(
                        details.cashSession.openedAt
                    )}
                </SummaryLine>

                <SummaryLine label="Encerramento">
                    {formatDate(closing.closedAt)}
                </SummaryLine>

                <SummaryLine label="Responsável">
                    {closing.closedBy.name}
                </SummaryLine>

                <p className="cash-history__identifier">
                    Sessão: {closing.cashSessionId}
                </p>

                <p className="cash-history__identifier">
                    Fechamento: {closing.closingId}
                </p>

                {details.cashRegister.nameSource ===
                    "current" && (
                        <p className="equipment__hint">
                            Nome atual do terminal.
                        </p>
                    )}

            </section>

            <SalesSummary
                snapshot={closing.financialSnapshot}
            />

            <PaymentMethods
                methods={
                    closing.financialSnapshot
                        ?.paymentMethods
                }
            />

            <section className="cash-history__section">

                <h3>Conferência de dinheiro</h3>

                <CashComposition
                    snapshot={closing.financialSnapshot}
                />

                <div className="cash-history__subtotal">

                    <Reconciliation
                        record={closing.cash}
                    />

                </div>

                <details>

                    <summary>
                        Consultar notas e moedas
                    </summary>

                    <DenominationTable
                        denominations={
                            closing.cash.denominations
                        }
                    />

                </details>

            </section>

            <ElectronicSummary
                electronic={closing.electronic}
                snapshot={closing.financialSnapshot}
            />

            <ClosingNotes closing={closing} />

            {/* PRESERVAR REIMPRESSÃO INDIVIDUAL */}

            <CashClosingReceipt
                closing={closing}
                storeName={details.store.name}
                registerName={details.cashRegister.name}
                history={true}
            />

        </>
    )
}

// =====================================
// GAVETA INTEGRANTE DO GRUPO
// =====================================

function GroupRegisterDetails({
    session
}) {
    return (
        <details className="cash-history__terminal">

            <summary>

                {session.cashRegisterName}

                {" — "}

                {money(session.cash.countedInCents)}

            </summary>

            <div className="cash-history__section">

                <SummaryLine label="Código">
                    {session.cashRegisterCode || "—"}
                </SummaryLine>

                <SummaryLine label="Abertura">
                    {formatDate(session.openedAt)}
                </SummaryLine>

                <CashComposition
                    snapshot={session.financialSnapshot}
                />

                <div className="cash-history__subtotal">

                    <Reconciliation
                        record={session.cash}
                    />

                </div>

                <MoneyLine
                    label="Vendas após estornos"
                    value={
                        session.financialSnapshot
                            ?.sales?.netInCents
                    }
                />

                <MoneyLine
                    label="Eletrônico registrado na sessão"
                    value={
                        session.financialSnapshot
                            ?.electronic?.netInCents
                    }
                />

                <details>

                    <summary>
                        Consultar notas e moedas
                    </summary>

                    <DenominationTable
                        denominations={
                            session.cash.denominations
                        }
                    />

                </details>

                <p className="cash-history__identifier">
                    Sessão: {session.cashSessionId}
                </p>

            </div>

        </details>
    )
}

// =====================================
// DETALHES DO FECHAMENTO EM GRUPO
// =====================================

function GroupDetails({
    closing
}) {
    const snapshot =
        closing.financialSnapshot

    const methods =
        getGroupPaymentMethods(
            closing.sessions
        )

    return (
        <>

            <header className="cash-history-details__header">

                <div>

                    <h2>Fechamento em grupo</h2>

                    <p>
                        {closing.sessionCount} caixa(s)
                        encerrado(s)
                    </p>

                </div>

                <ClosingStatus
                    hasDifferences={
                        closing.hasDifferences
                    }
                />

            </header>

            <section className="cash-history__section">

                <h3>Identificação</h3>

                <SummaryLine label="Unidade">
                    {closing.storeName}
                </SummaryLine>

                <SummaryLine label="Encerramento">
                    {formatDate(closing.closedAt)}
                </SummaryLine>

                <SummaryLine label="Responsável">
                    {closing.closedBy.name}
                </SummaryLine>

                <SummaryLine label="Caixas encerrados">
                    {closing.sessionCount}
                </SummaryLine>

                <p className="cash-history__identifier">
                    Registro: {closing.groupClosingId}
                </p>

                <p className="cash-history__identifier">
                    Operação: {closing.requestId}
                </p>

            </section>

            <SalesSummary
                snapshot={snapshot}
            />

            <PaymentMethods
                methods={methods}
            />

            <section className="cash-history__section">

                <h3>Dinheiro consolidado</h3>

                <CashComposition
                    snapshot={snapshot}
                />

                <div className="cash-history__subtotal">

                    <Reconciliation
                        record={closing.cash}
                    />

                </div>

            </section>

            <section className="cash-history__section">

                <h3>Conferência individual das gavetas</h3>

                <p className="equipment__hint">
                    Selecione um caixa para consultar
                    suas contagens de dinheiro.
                </p>

                {closing.sessions.map(session => (
                    <GroupRegisterDetails
                        key={session.cashSessionId}
                        session={session}
                    />
                ))}

            </section>

            <ElectronicSummary
                electronic={closing.electronic}
                snapshot={snapshot}
            />

            <section className="cash-history__section">

                <h3>Resultado consolidado</h3>

                <DifferenceLine
                    label="Diferença em dinheiro"
                    value={closing.cash.differenceInCents}
                />

                <DifferenceLine
                    label="Diferença eletrônica"
                    value={
                        closing.electronic.differenceInCents
                    }
                />

                <ClosingStatus
                    hasDifferences={
                        closing.hasDifferences
                    }
                />

                <p className="equipment__hint">
                    As diferenças das maquininhas
                    compartilhadas pertencem ao
                    grupo e não são atribuídas
                    arbitrariamente a um caixa.
                </p>

            </section>

            <ClosingNotes closing={closing} />

            {/* A impressão coletiva permanece
                pausada nesta etapa. */}

        </>
    )
}

// =====================================
// POPUP DE DETALHES
// =====================================

function HistoryDetailsPopup({
    storeId,
    item,
    onClose
}) {
    const [details, setDetails] =
        useState(null)

    const [loading, setLoading] =
        useState(true)

    const [error, setError] =
        useState("")

    const [revision, setRevision] =
        useState(0)

    const isGroup =
        item.closingMode === "group"

    useEffect(() => {
        let active = true

        const controller =
            new AbortController()

        setLoading(true)
        setError("")
        setDetails(null)

        async function loadDetails() {
            try {
                const response = isGroup

                    ? await cashClosingApi.history
                        .getGroupDetails(
                            storeId,
                            item.requestId,
                            controller.signal
                        )

                    : await cashClosingApi.history
                        .getDetails(
                            storeId,
                            item.closingId,
                            controller.signal
                        )

                if (!active) return

                const returnedId = isGroup

                    ? response.groupClosingId

                    : response.closing.closingId

                const returnedStore = isGroup

                    ? response.storeId

                    : response.closing.storeId

                if (
                    returnedId !== item.closingId ||

                    returnedStore !== storeId
                ) {
                    throw new Error(
                        "O registro retornado não corresponde ao fechamento selecionado."
                    )
                }

                setDetails(response)

            } catch (error) {
                if (
                    !active ||
                    controller.signal.aborted
                ) {
                    return
                }

                setError(
                    error.message ||
                    "Não foi possível consultar o fechamento."
                )

            } finally {
                if (active) {
                    setLoading(false)
                }
            }
        }

        loadDetails()

        return () => {
            active = false
            controller.abort()
        }

    }, [
        storeId,
        item.closingId,
        item.requestId,
        isGroup,
        revision
    ])

    return (
        <Popup
            title={
                isGroup
                    ? "Detalhes do fechamento em grupo"
                    : "Detalhes do fechamento"
            }
            onClosePopup={onClose}
        >

            <div className="cash-history-details">

                {loading && (
                    <p
                        className="settings__notice"
                        role="status"
                    >
                        Consultando fechamento...
                    </p>
                )}

                {error && (
                    <>

                        <p
                            className="settings__error"
                            role="alert"
                        >
                            {error}
                        </p>

                        <button
                            type="button"
                            className="settings__button-secondary"
                            onClick={() =>
                                setRevision(
                                    value => value + 1
                                )
                            }
                        >
                            Tentar novamente
                        </button>

                    </>
                )}

                {!loading &&
                    !error &&
                    details && (

                        isGroup

                            ? <GroupDetails
                                closing={details}
                            />

                            : <IndividualDetails
                                details={details}
                            />

                    )}

                <footer className="settings__actions">

                    <button
                        type="button"
                        className="settings__button-secondary"
                        onClick={onClose}
                    >
                        Fechar
                    </button>

                </footer>

            </div>

        </Popup>
    )
}

// =====================================
// PÁGINA DO HISTÓRICO
// =====================================

export default function CashClosingHistory({
    store
}) {
    const storeId =
        String(store._id)

    const [date, setDate] =
        useState(today)

    const [cashRegisterId, setCashRegisterId] =
        useState("")

    const [closingMode, setClosingMode] =
        useState("all")

    const [page, setPage] =
        useState(1)

    const [registers, setRegisters] =
        useState([])

    const [observedRegisters, setObservedRegisters] =
        useState({})

    const [registerError, setRegisterError] =
        useState("")

    const [data, setData] =
        useState(null)

    const [loading, setLoading] =
        useState(true)

    const [error, setError] =
        useState("")

    const [revision, setRevision] =
        useState(0)

    const [selected, setSelected] =
        useState(null)

    // Identificar a consulta atual para
    // não exibir resultados de filtros
    // anteriores durante o carregamento.

    const queryKey = JSON.stringify({
        storeId,
        date,
        cashRegisterId,
        closingMode,
        page,
        revision
    })

    // =====================================
    // CONSULTAR TERMINAIS
    // =====================================

    useEffect(() => {
        let active = true

        const controller =
            new AbortController()

        setRegisterError("")

        async function loadRegisters() {
            try {
                const response =
                    await settingsApi.getCashRegisters(
                        storeId,
                        controller.signal
                    )

                if (!active) return

                if (!Array.isArray(response)) {
                    throw new Error(
                        "Lista de terminais inválida."
                    )
                }

                setRegisters(
                    response.filter(item =>
                        item?._id &&

                        String(item.store) === storeId
                    )
                )

            } catch (error) {
                if (
                    active &&
                    !controller.signal.aborted
                ) {
                    setRegisterError(
                        error.message ||
                        "Não foi possível carregar os terminais."
                    )
                }
            }
        }

        loadRegisters()

        return () => {
            active = false
            controller.abort()
        }

    }, [storeId, revision])

    // =====================================
    // CONSULTAR HISTÓRICO
    // =====================================

    useEffect(() => {
        let active = true

        const controller =
            new AbortController()

        setLoading(true)
        setError("")
        setData(null)

        if (!date) {
            setLoading(false)

            return () => {
                active = false
                controller.abort()
            }
        }

        async function loadHistory() {
            try {
                const response =
                    await cashClosingApi.history
                        .getHistory(
                            storeId,
                            {
                                date,
                                cashRegisterId,
                                closingMode,
                                page,
                                limit: PAGE_LIMIT
                            },
                            controller.signal
                        )

                if (!active) return

                const totalPages =
                    response.pagination.totalPages

                if (
                    page > 1 &&
                    page > Math.max(1, totalPages)
                ) {
                    setPage(
                        Math.max(1, totalPages)
                    )

                    return
                }

                setData({
                    key: queryKey,
                    response
                })

                // Preservar terminais encontrados
                // nos registros históricos,
                // inclusive os desativados.

                const historicalRegisters =
                    response.closings.flatMap(item =>

                        item.closingMode === "group"

                            ? item.sessions.map(
                                session =>
                                    session.cashRegister
                            )

                            : [item.cashRegister]
                    )

                setObservedRegisters(current => {
                    const next = {
                        ...current
                    }

                    for (
                        const register of
                        historicalRegisters
                    ) {
                        if (register?._id) {
                            next[register._id] =
                                register
                        }
                    }

                    return next
                })

            } catch (error) {
                if (
                    !active ||
                    controller.signal.aborted
                ) {
                    return
                }

                setError(
                    error.message ||
                    "Não foi possível carregar o histórico."
                )

            } finally {
                if (active) {
                    setLoading(false)
                }
            }
        }

        loadHistory()

        return () => {
            active = false
            controller.abort()
        }

    }, [
        storeId,
        date,
        cashRegisterId,
        closingMode,
        page,
        revision,
        queryKey
    ])

    // =====================================
    // PREPARAR OPÇÕES DO FILTRO
    // =====================================

    const registerMap = new Map(
        Object.values(
            observedRegisters
        ).map(item => [
            String(item._id),
            item
        ])
    )

    for (const register of registers) {
        registerMap.set(
            String(register._id),
            register
        )
    }

    const registerOptions =
        Array.from(
            registerMap.values()
        ).sort((first, second) =>
            String(first.name).localeCompare(
                String(second.name),
                "pt-BR"
            )
        )

    const history =
        data?.key === queryKey
            ? data.response
            : null

    const records =
        history?.closings || []

    const pagination =
        history?.pagination

    const reachedMixedLimit =
        closingMode === "all" &&

        (page + 1) * PAGE_LIMIT > 10000

    // =====================================
    // ALTERAR FILTROS
    // =====================================

    function handleChangeDate(value) {
        setDate(value)
        setPage(1)
        setSelected(null)
    }

    function handleChangeRegister(value) {
        setCashRegisterId(value)
        setPage(1)
        setSelected(null)
    }

    function handleChangeMode(value) {
        setClosingMode(value)
        setPage(1)
        setSelected(null)
    }

    function handleRefresh() {
        setRevision(value => value + 1)
    }

    function handleSelect(item) {
        setSelected(item)
    }

    // =====================================
    // INTERFACE
    // =====================================

    return (
        <section className="cash-history">

            <header className="cash-history__header">

                <div>

                    <h2>Histórico de fechamentos</h2>

                    <p className="equipment__hint">
                        Consulte os fechamentos individuais
                        e coletivos da unidade.
                    </p>

                </div>

                <button
                    type="button"
                    className="settings__button-secondary"
                    disabled={loading}
                    onClick={handleRefresh}
                >

                    <FiRefreshCw aria-hidden="true" />

                    Atualizar

                </button>

            </header>

            {/* FILTROS */}

            <div className="cash-history__filters">

                <label htmlFor="cash-history-date">

                    <span>
                        <FiCalendar aria-hidden="true" />
                        Data de fechamento
                    </span>

                    <input
                        id="cash-history-date"
                        type="date"
                        value={date}
                        max={today()}
                        onChange={event =>
                            handleChangeDate(
                                event.target.value
                            )
                        }
                    />

                </label>

                <label htmlFor="cash-history-register">

                    <span>
                        <FiMonitor aria-hidden="true" />
                        Terminal de caixa
                    </span>

                    <select
                        id="cash-history-register"
                        value={cashRegisterId}
                        onChange={event =>
                            handleChangeRegister(
                                event.target.value
                            )
                        }
                    >

                        <option value="">
                            Todos os caixas
                        </option>

                        {registerOptions.map(register => (
                            <option
                                key={register._id}
                                value={register._id}
                            >

                                {register.name}

                                {register.active === false
                                    ? " — Desativado"
                                    : ""}

                            </option>
                        ))}

                    </select>

                </label>

            </div>

            {/* MODALIDADE DO FECHAMENTO */}

            <nav
                className="cash__navigation"
                aria-label="Modalidade do fechamento"
            >

                {HISTORY_MODES.map(mode => {
                    const Icon = {
                        all: FiFilter,
                        individual: FiMonitor,
                        group: FiLayers
                    }[mode.value]

                    return (
                        <button
                            key={mode.value}
                            type="button"
                            className={
                                "cash__navigation-button" +

                                (
                                    closingMode === mode.value

                                        ? " cash__navigation-button--active"

                                        : ""
                                )
                            }
                            aria-pressed={
                                closingMode === mode.value
                            }
                            onClick={() =>
                                handleChangeMode(
                                    mode.value
                                )
                            }
                        >

                            <Icon aria-hidden="true" />

                            {mode.label}

                        </button>
                    )
                })}

            </nav>

            {cashRegisterId &&
                closingMode !== "individual" && (

                    <p className="equipment__hint">
                        Os fechamentos em grupo que
                        incluem o terminal selecionado
                        são exibidos com seus valores
                        consolidados completos.
                    </p>

                )}

            {/* AVISOS */}

            {registerError && (
                <p className="settings__notice">
                    {registerError}

                    {" "}

                    Os terminais encontrados no
                    histórico continuam disponíveis
                    para filtragem.
                </p>
            )}

            {error && (
                <p
                    className="settings__error"
                    role="alert"
                >
                    {error}
                </p>
            )}

            {!date && (
                <p className="settings__notice">
                    Selecione uma data para
                    consultar o histórico.
                </p>
            )}

            {loading && (
                <p
                    className="settings__notice"
                    role="status"
                >
                    Consultando fechamentos...
                </p>
            )}

            {/* RESULTADOS */}

            {!loading &&
                !error &&
                history && (

                    <>

                        <div className="cash-history__result-heading">

                            <strong>
                                {pagination.total}
                                {" fechamento(s) encontrado(s)"}
                            </strong>

                            <small>
                                Horário de Brasília
                            </small>

                        </div>

                        {!records.length ? (

                            <div className="cash-history__empty">

                                <FiClock
                                    size={32}
                                    aria-hidden="true"
                                />

                                <strong>
                                    Nenhum fechamento encontrado
                                </strong>

                                <span>
                                    Altere a data ou os filtros
                                    para consultar outros registros.
                                </span>

                            </div>

                        ) : (

                            <div className="cash-history__list">

                                {records.map(item => (
                                    <HistoryItem
                                        key={closingKey(item)}
                                        item={item}
                                        onSelect={handleSelect}
                                    />
                                ))}

                            </div>

                        )}

                        {/* PAGINAÇÃO */}

                        {pagination.totalPages > 1 && (

                            <footer className="cash-history__pagination">

                                <button
                                    type="button"
                                    className="settings__button-secondary"
                                    disabled={
                                        loading ||
                                        page <= 1
                                    }
                                    onClick={() =>
                                        setPage(
                                            value => value - 1
                                        )
                                    }
                                >

                                    <FiChevronLeft
                                        aria-hidden="true"
                                    />

                                    Anterior

                                </button>

                                <span>
                                    Página {page} de {
                                        pagination.totalPages
                                    }
                                </span>

                                <button
                                    type="button"
                                    className="settings__button-secondary"
                                    disabled={
                                        loading ||

                                        !pagination.hasMore ||

                                        reachedMixedLimit
                                    }
                                    onClick={() =>
                                        setPage(
                                            value => value + 1
                                        )
                                    }
                                >

                                    Próxima

                                    <FiChevronRight
                                        aria-hidden="true"
                                    />

                                </button>

                            </footer>

                        )}

                        {reachedMixedLimit &&
                            pagination.hasMore && (

                                <p className="equipment__hint">
                                    Limite da consulta combinada
                                    atingido. Selecione uma
                                    modalidade específica para
                                    continuar a consulta.
                                </p>

                            )}

                    </>

                )}

            {/* DETALHES */}

            {selected && (
                <HistoryDetailsPopup
                    key={closingKey(selected)}
                    storeId={storeId}
                    item={selected}
                    onClose={() =>
                        setSelected(null)
                    }
                />
            )}

        </section>
    )
}
