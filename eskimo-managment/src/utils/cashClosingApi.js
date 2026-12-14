import { API_BASE_URL } from "../config/environment.js";


import pdvApi, {
    PDV_TEST_ENABLED
} from "./pdvApi"

// =====================================
// CONFIGURAÇÕES
// =====================================

const BASE_URL = (
    API_BASE_URL
).replace(/\/+$/, "")

export const DENOMINATIONS = [
    20000, 10000, 5000, 2000,
    1000, 500, 200,
    100, 50, 25, 10, 5, 1
]

export const METHODS = [
    "pix", "credit", "debit", "voucher"
]

const CLOSING_MODES = [
    "individual", "group", "both"
]

const HISTORY_MODES = [
    "individual", "group", "all"
]

const FINANCIAL_FIELDS = [
    "grossInCents",
    "refundedInCents",
    "netInCents"
]

const RECONCILIATION_FIELDS = [
    "expectedInCents",
    "countedInCents",
    "differenceInCents"
]

const CASH_FIELDS = [
    "openingCashInCents",
    "cashSalesInCents",
    "cashRefundsInCents",
    "suppliesInCents",
    "withdrawalsInCents",
    "movementCount",
    "legacyMovementCount"
]

const SALES_COUNT_FIELDS = [
    "totalSales",
    "validSales",
    "cancelledSales"
]

// =====================================
// REJEIÇÕES DEFINITIVAS
// =====================================

const INDIVIDUAL_REJECTIONS = new Map([
    ["CASH_CLOSING_INVALID_INPUT", 400],
    ["CASH_CLOSING_NOT_CONFIRMED", 400],
    ["CASH_CLOSING_ACCESS_DENIED", 403],
    ["CASH_CLOSING_MODE_NOT_ALLOWED", 409],
    ["CASH_CLOSING_INVALID_MODE", 409],
    ["CASH_CLOSING_STALE_REVISION", 409],
    ["CASH_CLOSING_TERMINALS_CHANGED", 409],
    ["CASH_CLOSING_LEGACY_MOVEMENTS", 409],
    ["CASH_CLOSING_SCHEMA_ERROR", 409]
])

const GROUP_REJECTIONS = new Map([
    ["CASH_GROUP_INVALID_INPUT", 400],
    ["CASH_GROUP_NOT_CONFIRMED", 400],
    ["CASH_GROUP_ACCESS_DENIED", 403],
    ["CASH_GROUP_MODE_NOT_ALLOWED", 409],
    ["CASH_GROUP_SESSIONS_CHANGED", 409],
    ["CASH_GROUP_STALE_REVISION", 409],
    ["CASH_GROUP_TERMINALS_CHANGED", 409],
    ["CASH_GROUP_BLOCKED", 409],
    ["CASH_GROUP_FINANCIAL_ERROR", 409],
    ["CASH_GROUP_SCHEMA_ERROR", 409]
])

// =====================================
// FUNÇÕES AUXILIARES
// =====================================

function invalid(message) {
    throw new Error(
        message || "Resposta financeira inconsistente."
    )
}

function validId(value) {
    return (
        typeof value === "string" &&
        /^[a-f0-9]{24}$/i.test(value)
    )
}

function validRequestId(value) {
    return (
        typeof value === "string" &&
        /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i
            .test(value)
    )
}

function integer(value) {
    return Number.isSafeInteger(value)
}

function nonnegative(value) {
    return integer(value) && value >= 0
}

function unique(values) {
    return new Set(values).size === values.length
}

function validDate(value) {
    if (
        typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value)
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

function validTimestamp(value) {
    return (
        typeof value === "string" &&
        Number.isFinite(new Date(value).getTime())
    )
}

function validTerminalId(id) {
    return id === null || validId(id)
}

export function terminalKey(id) {
    return id || "without-terminal"
}

function sum(records, getValue) {
    let total = 0

    for (const record of records) {
        const value = getValue(record)

        if (!integer(value)) {
            invalid("Valor financeiro inválido.")
        }

        total += value

        if (!integer(total)) {
            invalid(
                "Limite de cálculo financeiro excedido."
            )
        }
    }

    return total
}

function equalSums(target, records, fields) {
    return fields.every(
        field =>
            sum(records, record => record[field]) ===
            target[field]
    )
}

// =====================================
// REQUISIÇÕES AUTENTICADAS
// =====================================

// Centralizar comunicação, autenticação,
// timeout e tratamento de erros.
//
// Futuramente, Electron e Capacitor
// poderão utilizar uma camada de
// autenticação adaptada neste ponto.

async function request(
    path,
    {
        method = "GET",
        body,
        signal
    } = {}
) {
    if (!PDV_TEST_ENABLED) {
        invalid(
            "Operação de fechamento desabilitada neste ambiente."
        )
    }

    const token = sessionStorage.getItem("jwt")

    if (!token) {
        invalid("Usuário não autenticado.")
    }

    const timeout = AbortSignal.timeout(30000)

    const response = await fetch(
        `${BASE_URL}${path}`,
        {
            method,
            cache: "no-store",

            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json"
            },

            signal: signal
                ? AbortSignal.any([signal, timeout])
                : timeout,

            ...(body !== undefined
                ? { body: JSON.stringify(body) }
                : {})
        }
    )

    const data = await response.json()
        .catch(() => null)

    if (!response.ok) {
        const error = new Error(
            data?.message ||
            "Não foi possível realizar a operação."
        )

        error.status = response.status

        error.code =
            typeof data?.code === "string"
                ? data.code
                : null

        throw error
    }

    if (
        !data ||
        typeof data !== "object" ||
        Array.isArray(data)
    ) {
        invalid("Resposta inválida do servidor.")
    }

    return data
}

// =====================================
// CAMINHOS DAS APIs
// =====================================

function getStorePath(storeId) {
    if (!validId(storeId)) {
        invalid("Identificador da unidade inválido.")
    }

    return `/cash/stores/${encodeURIComponent(storeId)}`
}

function getSessionPath({
    cashRegisterId,
    cashSessionId
}) {
    if (
        !validId(cashRegisterId) ||
        !validId(cashSessionId)
    ) {
        invalid("Sessão de caixa inválida.")
    }

    return (
        `/cash/registers/${encodeURIComponent(cashRegisterId)}` +
        `/sessions/${encodeURIComponent(cashSessionId)}`
    )
}

// =====================================
// CLASSIFICAR ERROS
// =====================================

function matchesRejection(error, rejections) {
    return Boolean(
        error?.code &&
        rejections.has(error.code) &&
        rejections.get(error.code) === error.status
    )
}

function isIndividualDefinitiveRejection(error) {
    return matchesRejection(
        error,
        INDIVIDUAL_REJECTIONS
    )
}

function isGroupDefinitiveRejection(error) {
    return matchesRejection(
        error,
        GROUP_REJECTIONS
    )
}

function requiresNewPreview(error) {
    return (
        error?.status === 409 &&
        [
            "CASH_CLOSING_STALE_REVISION",
            "CASH_CLOSING_TERMINALS_CHANGED"
        ].includes(error.code)
    )
}

function isClosingModeError(error) {
    return (
        error?.status === 409 &&
        [
            "CASH_CLOSING_MODE_NOT_ALLOWED",
            "CASH_CLOSING_INVALID_MODE"
        ].includes(error.code)
    )
}

// =====================================
// CONFIGURAÇÕES DA UNIDADE
// =====================================

async function getPolicy(storeId, signal) {
    if (!validId(storeId)) {
        invalid("Identificador da unidade inválido.")
    }

    const data = await request(
        `/stores/${encodeURIComponent(storeId)}/cash-settings`,
        { signal }
    )

    const settings = data.settings

    if (
        !settings ||
        String(settings.storeId) !== String(storeId) ||
        !CLOSING_MODES.includes(settings.closingMode)
    ) {
        invalid(
            "Configuração de fechamento da unidade inválida."
        )
    }

    return {
        storeId: String(settings.storeId),
        storeName: settings.storeName || "",
        operationMode: settings.operationMode,
        closingMode: settings.closingMode,

        individualAllowed:
            ["individual", "both"].includes(
                settings.closingMode
            ),

        groupAllowed:
            ["group", "both"].includes(
                settings.closingMode
            )
    }
}

// =====================================
// VALIDAÇÕES FINANCEIRAS COMPARTILHADAS
// =====================================

function validFinancial(record) {
    return Boolean(
        record &&
        FINANCIAL_FIELDS.every(
            field => nonnegative(record[field])
        ) &&
        record.grossInCents -
            record.refundedInCents ===
            record.netInCents
    )
}

function validSales(sales) {
    return (
        validFinancial(sales) &&
        SALES_COUNT_FIELDS.every(
            field => nonnegative(sales[field])
        ) &&
        sales.validSales +
            sales.cancelledSales === sales.totalSales
    )
}

function validReconciliation(
    record,
    allowNegativeExpected = false
) {
    return Boolean(
        record &&
        RECONCILIATION_FIELDS.every(
            field => integer(record[field])
        ) &&
        (
            allowNegativeExpected ||
            record.expectedInCents >= 0
        ) &&
        record.countedInCents -
            record.expectedInCents ===
            record.differenceInCents
    )
}

function validMethods(records, validator) {
    return (
        Array.isArray(records) &&
        records.length === METHODS.length &&
        METHODS.every(method => {
            const matches = records.filter(
                item => item?.method === method
            )

            return (
                matches.length === 1 &&
                validator(matches[0])
            )
        })
    )
}

// =====================================
// VALIDAR DENOMINAÇÕES
// =====================================

function validDenominations(records) {
    return (
        Array.isArray(records) &&
        records.length === DENOMINATIONS.length &&
        DENOMINATIONS.every(value => {
            const matches = records.filter(
                item => item?.value === value
            )

            return (
                matches.length === 1 &&
                nonnegative(matches[0].quantity) &&
                matches[0].quantity <= 100000
            )
        })
    )
}

function validCashCount(cash) {
    return (
        validReconciliation(cash, true) &&
        nonnegative(cash.countedInCents) &&
        validDenominations(cash.denominations) &&
        sum(
            cash.denominations,
            item => item.value * item.quantity
        ) === cash.countedInCents
    )
}

// =====================================
// VALIDAR MAQUININHAS
// =====================================

function validElectronic(
    electronic,
    reconciled = false
) {
    const validator = reconciled
        ? record => validReconciliation(record)
        : validFinancial

    const fields = reconciled
        ? RECONCILIATION_FIELDS
        : FINANCIAL_FIELDS

    if (
        !validator(electronic) ||
        !Array.isArray(electronic.terminals)
    ) {
        return false
    }

    const ids = new Set()

    for (const terminal of electronic.terminals) {
        if (
            !validator(terminal) ||
            !validTerminalId(terminal.terminalId) ||
            !validMethods(terminal.methods, validator)
        ) {
            return false
        }

        const key = terminalKey(terminal.terminalId)

        if (ids.has(key)) {
            return false
        }

        ids.add(key)

        if (
            !equalSums(
                terminal,
                terminal.methods,
                fields
            )
        ) {
            return false
        }
    }

    return equalSums(
        electronic,
        electronic.terminals,
        fields
    )
}

// =====================================
// VALIDAR COMPOSIÇÃO DO SALDO
// =====================================

function calculateExpectedCash(cash) {
    return sum(
        [
            cash.openingCashInCents,
            cash.cashSalesInCents,
            -cash.cashRefundsInCents,
            cash.suppliesInCents,
            -cash.withdrawalsInCents
        ],
        value => value
    )
}

function validFinancialPreview(preview) {
    const cash = preview?.cash
    const sales = preview?.sales
    const electronic = preview?.electronic

    if (
        !cash ||
        !CASH_FIELDS.every(
            field => nonnegative(cash[field])
        ) ||
        !integer(cash.expectedCashInCents) ||
        !validSales(sales) ||
        !validElectronic(electronic)
    ) {
        return false
    }

    return (
        calculateExpectedCash(cash) ===
            cash.expectedCashInCents &&

        cash.cashRefundsInCents <=
            cash.cashSalesInCents &&

        cash.legacyMovementCount <=
            cash.movementCount &&

        sales.grossInCents ===
            cash.cashSalesInCents +
            electronic.grossInCents &&

        sales.refundedInCents ===
            cash.cashRefundsInCents +
            electronic.refundedInCents
    )
}

// =====================================
// VALIDAR SNAPSHOT FINANCEIRO
// =====================================

function validSnapshot(closing) {
    const snapshot = closing?.financialSnapshot

    const cash = snapshot?.cash
    const electronic = snapshot?.electronic
    const sales = snapshot?.sales

    if (
        !cash ||
        !closing.cash ||
        !closing.electronic ||
        !validFinancial(electronic) ||
        !validSales(sales) ||
        ![
            cash.openingCashInCents,
            cash.cashSalesInCents,
            cash.cashRefundsInCents,
            cash.suppliesInCents,
            cash.withdrawalsInCents
        ].every(nonnegative)
    ) {
        return false
    }

    const expectedCash = calculateExpectedCash(cash)

    return (
        expectedCash === cash.expectedCashInCents &&
        expectedCash === closing.cash.expectedInCents &&

        electronic.netInCents ===
            closing.electronic.expectedInCents &&

        sales.grossInCents ===
            cash.cashSalesInCents +
            electronic.grossInCents &&

        sales.refundedInCents ===
            cash.cashRefundsInCents +
            electronic.refundedInCents
    )
}

// =====================================
// IDENTIFICAR DIFERENÇAS ELETRÔNICAS
// =====================================

function hasElectronicDifferences(electronic) {
    return electronic.terminals.some(
        terminal => terminal.methods.some(
            method => method.differenceInCents !== 0
        )
    )
}

// =====================================
// COMPARAR CONTAGENS
// =====================================

function matchesCashCount(saved, informed) {
    return (
        validDenominations(saved) &&
        validDenominations(informed) &&
        saved.every(item =>
            informed.some(count =>
                count.value === item.value &&
                count.quantity === item.quantity
            )
        )
    )
}

function matchesTerminals(saved, informed) {
    return (
        Array.isArray(saved) &&
        Array.isArray(informed) &&
        saved.length === informed.length &&
        saved.every(terminal =>
            informed.some(expected =>
                expected?.terminalId === terminal.terminalId &&
                Array.isArray(expected.methods) &&
                expected.methods.length === METHODS.length &&
                terminal.methods.every(method =>
                    expected.methods.some(item =>
                        item?.method === method.method &&
                        item.countedInCents === method.countedInCents
                    )
                )
            )
        )
    )
}

// =====================================
// FECHAMENTO INDIVIDUAL
// VALIDAR PRÉVIA
// =====================================

function validateIndividualPreview(data, scope) {
    return Boolean(
        data &&
        data.environment === "test" &&
        data.store?._id === String(scope.storeId) &&
        data.cashRegister?._id === String(scope.cashRegisterId) &&
        data.cashSession?._id === String(scope.cashSessionId) &&
        data.cashSession?.status === "open" &&
        nonnegative(data.cashSession.revision) &&
        Array.isArray(data.preview?.warnings) &&
        validFinancialPreview(data.preview)
    )
}

// =====================================
// FECHAMENTO INDIVIDUAL
// VALIDAR RESULTADO
// =====================================

function validateIndividualClosing(closing, scope) {
    return Boolean(
        validId(closing?.closingId) &&
        closing.storeId === String(scope.storeId) &&
        closing.cashRegisterId === String(scope.cashRegisterId) &&
        closing.cashSessionId === String(scope.cashSessionId) &&
        closing.environment === "test" &&
        closing.status === "closed" &&
        closing.closingMode === "individual" &&
        validCashCount(closing.cash) &&
        validElectronic(closing.electronic, true)
    )
}

// =====================================
// FECHAMENTO INDIVIDUAL
// CONFERIR IDENTIDADE
// =====================================

function matchesIndividualRequest(
    closing,
    scope,
    payload
) {
    return Boolean(
        validateIndividualClosing(closing, scope) &&
        payload &&
        closing.requestId === payload.requestId &&
        closing.closedBy?._id === String(scope.userId) &&

        matchesCashCount(
            closing.cash.denominations,
            payload.cashCount
        ) &&

        matchesTerminals(
            closing.electronic.terminals,
            payload.terminals
        ) &&

        (closing.differenceReason || "") ===
            payload.differenceReason &&

        (closing.closingNotes || "") ===
            payload.closingNotes
    )
}

// =====================================
// FECHAMENTO INDIVIDUAL
// CONSULTAS E ENCERRAMENTO
// =====================================

async function getIndividualPreview(scope, signal) {
    const data = await request(
        `${getSessionPath(scope)}/closing-preview`,
        { signal }
    )

    if (!validateIndividualPreview(data, scope)) {
        invalid(
            "A conferência financeira retornada está inconsistente."
        )
    }

    return data
}

async function closeIndividualSession(scope, payload) {
    const data = await request(
        `${getSessionPath(scope)}/close`,
        {
            method: "POST",
            body: payload
        }
    )

    if (
        !matchesIndividualRequest(
            data.closing,
            scope,
            payload
        )
    ) {
        invalid(
            "Não foi possível confirmar o resultado do fechamento."
        )
    }

    return data.closing
}

async function getIndividualClosing(scope, signal) {
    const data = await request(
        `${getSessionPath(scope)}/closing`,
        { signal }
    )

    if (!validateIndividualClosing(data.closing, scope)) {
        invalid("Registro de fechamento inconsistente.")
    }

    return data.closing
}

// =====================================
// FECHAMENTO EM GRUPO
// VALIDAR ORIGEM DAS MAQUININHAS
// =====================================

function validateConsolidatedTerminals(
    sessions,
    consolidated
) {
    const allTerminals = sessions.flatMap(item =>
        item.preview.electronic.terminals.map(
            terminal => ({
                sessionId: item.cashSessionId,
                registerId: item.cashRegisterId,
                terminal
            })
        )
    )

    const expectedKeys = new Set(
        allTerminals.map(item =>
            terminalKey(item.terminal.terminalId)
        )
    )

    if (expectedKeys.size !== consolidated.length) {
        invalid(
            "Quantidade de maquininhas consolidadas inconsistente."
        )
    }

    for (const terminal of consolidated) {
        const key = terminalKey(terminal.terminalId)

        const origins = allTerminals.filter(
            item => terminalKey(item.terminal.terminalId) === key
        )

        if (
            !origins.length ||
            !Array.isArray(terminal.sources) ||
            terminal.sources.length !== origins.length ||
            terminal.sessionCount !== origins.length ||
            terminal.shared !== (
                terminal.terminalId !== null &&
                origins.length > 1
            ) ||
            !unique(
                terminal.sources.map(
                    source => source.cashSessionId
                )
            )
        ) {
            invalid(
                "Origem dos pagamentos eletrônicos inconsistente."
            )
        }

        for (const origin of origins) {
            const source = terminal.sources.find(
                item => item.cashSessionId === origin.sessionId
            )

            if (
                !source ||
                source.cashRegisterId !== origin.registerId ||
                !validFinancial(source) ||
                !validMethods(source.methods, validFinancial)
            ) {
                invalid("Origem da maquininha inválida.")
            }

            for (const field of FINANCIAL_FIELDS) {
                if (source[field] !== origin.terminal[field]) {
                    invalid()
                }

                for (const method of METHODS) {
                    const original =
                        origin.terminal.methods.find(
                            item => item.method === method
                        )

                    const informed = source.methods.find(
                        item => item.method === method
                    )

                    if (original[field] !== informed[field]) {
                        invalid()
                    }
                }
            }
        }

        for (const method of METHODS) {
            const consolidatedMethod =
                terminal.methods.find(
                    item => item.method === method
                )

            for (const field of FINANCIAL_FIELDS) {
                const total = sum(
                    origins,
                    item =>
                        item.terminal.methods.find(
                            record => record.method === method
                        )[field]
                )

                if (total !== consolidatedMethod[field]) {
                    invalid(
                        "Total consolidado da maquininha inconsistente."
                    )
                }
            }
        }
    }
}

// =====================================
// FECHAMENTO EM GRUPO
// VALIDAR TOTAIS CONSOLIDADOS
// =====================================

function validateGroupTotals(sessions, totals) {
    if (!validFinancialPreview(totals)) {
        invalid("Totais financeiros do grupo inconsistentes.")
    }

    const fields = {
        cash: [
            ...CASH_FIELDS,
            "expectedCashInCents"
        ],

        sales: [
            ...SALES_COUNT_FIELDS,
            ...FINANCIAL_FIELDS
        ],

        electronic: FINANCIAL_FIELDS
    }

    for (const [section, names] of Object.entries(fields)) {
        for (const field of names) {
            if (
                sum(
                    sessions,
                    item => item.preview[section][field]
                ) !== totals[section][field]
            ) {
                invalid(
                    "Os totais do grupo não correspondem às sessões."
                )
            }
        }
    }

    validateConsolidatedTerminals(
        sessions,
        totals.electronic.terminals
    )
}

// =====================================
// FECHAMENTO EM GRUPO
// VALIDAR PRÉVIA
// =====================================

function validateGroupPreview(data, storeId) {
    const preview = data.preview

    if (
        data.environment !== "test" ||
        data.closingMode !== "group" ||
        !["group", "both"].includes(data.configuredClosingMode) ||
        data.store?._id !== storeId ||
        !validId(data.operator?._id) ||
        !preview ||
        !Array.isArray(preview.sessions) ||
        preview.sessionCount !== preview.sessions.length ||
        !Array.isArray(preview.blockers) ||
        !Array.isArray(preview.warnings) ||
        preview.canProceed !== (preview.blockers.length === 0)
    ) {
        invalid("Prévia do fechamento em grupo inválida.")
    }

    for (const item of preview.sessions) {
        if (
            !validId(item.cashSessionId) ||
            !validId(item.cashRegisterId) ||
            !nonnegative(item.revision) ||
            typeof item.cashRegisterName !== "string" ||
            !validFinancialPreview(item.preview)
        ) {
            invalid("Sessão integrante do grupo inconsistente.")
        }
    }

    if (
        !unique(
            preview.sessions.map(item => item.cashSessionId)
        ) ||
        !unique(
            preview.sessions.map(item => item.cashRegisterId)
        )
    ) {
        invalid("Sessão de caixa duplicada.")
    }

    validateGroupTotals(
        preview.sessions,
        preview.totals
    )

    if (
        preview.canProceed && (
            !preview.sessionCount ||
            preview.totals.cash.legacyMovementCount > 0
        )
    ) {
        invalid("Existem bloqueios incompatíveis com a prévia.")
    }

    return data
}

// =====================================
// FECHAMENTO EM GRUPO
// VALIDAR PAYLOAD
// =====================================

function validateGroupPayload(payload) {
    if (
        !payload ||
        !validRequestId(payload.requestId) ||
        payload.confirmed !== true ||
        !Array.isArray(payload.sessions) ||
        !payload.sessions.length ||
        payload.sessions.length > 100 ||
        !Array.isArray(payload.terminals) ||
        payload.terminals.length > 200 ||
        typeof payload.differenceReason !== "string" ||
        payload.differenceReason.length > 500 ||
        typeof payload.closingNotes !== "string" ||
        payload.closingNotes.length > 1000
    ) {
        invalid("Registro pendente do grupo inválido.")
    }

    for (const item of payload.sessions) {
        if (
            !validId(item?.cashSessionId) ||
            !validId(item.cashRegisterId) ||
            !nonnegative(item.expectedRevision) ||
            !validDenominations(item.cashCount)
        ) {
            invalid("Sessão pendente inválida.")
        }
    }

    if (
        !unique(
            payload.sessions.map(item => item.cashSessionId)
        ) ||
        !unique(
            payload.sessions.map(item => item.cashRegisterId)
        )
    ) {
        invalid("Sessão pendente duplicada.")
    }

    for (const terminal of payload.terminals) {
        if (
            !terminal ||
            !validTerminalId(terminal.terminalId) ||
            !validMethods(
                terminal.methods,
                item =>
                    integer(item.countedInCents) &&
                    Math.abs(item.countedInCents) <=
                        1000000000000
            )
        ) {
            invalid("Conferência eletrônica pendente inválida.")
        }
    }

    if (
        !unique(
            payload.terminals.map(item =>
                terminalKey(item.terminalId)
            )
        )
    ) {
        invalid("Maquininha pendente duplicada.")
    }

    return payload
}

// =====================================
// FECHAMENTO EM GRUPO
// VALIDAR RESULTADO DEFINITIVO
// =====================================

function validateGroupClosing(closing, storeId) {
    if (
        !validId(closing?.groupClosingId) ||
        closing.storeId !== storeId ||
        !validRequestId(closing.requestId) ||
        closing.environment !== "test" ||
        closing.closingMode !== "group" ||
        closing.status !== "closed" ||
        !validId(closing.closedBy?._id) ||
        !Array.isArray(closing.sessions) ||
        !closing.sessions.length ||
        closing.sessionCount !== closing.sessions.length ||
        !validReconciliation(closing.cash, true) ||
        !nonnegative(closing.cash.countedInCents) ||
        !validElectronic(closing.electronic, true) ||
        typeof closing.hasDifferences !== "boolean" ||
        !validSnapshot(closing)
    ) {
        invalid("Registro de fechamento em grupo inconsistente.")
    }

    for (const item of closing.sessions) {
        if (
            !validId(item.cashSessionId) ||
            !validId(item.cashRegisterId) ||
            !nonnegative(item.sessionRevision) ||
            !validCashCount(item.cash) ||
            !validFinancialPreview(item.financialSnapshot) ||
            item.financialSnapshot.cash.expectedCashInCents !==
                item.cash.expectedInCents
        ) {
            invalid("Registro individual do grupo inconsistente.")
        }
    }

    if (
        !unique(
            closing.sessions.map(item => item.cashSessionId)
        ) ||
        !unique(
            closing.sessions.map(item => item.cashRegisterId)
        )
    ) {
        invalid("Sessão duplicada no fechamento.")
    }

    if (
        !equalSums(
            closing.cash,
            closing.sessions.map(item => item.cash),
            RECONCILIATION_FIELDS
        )
    ) {
        invalid(
            "O dinheiro consolidado não corresponde às gavetas."
        )
    }

    validateGroupTotals(
        closing.sessions.map(item => ({
            cashSessionId: item.cashSessionId,
            cashRegisterId: item.cashRegisterId,
            preview: item.financialSnapshot
        })),
        closing.financialSnapshot
    )

    // Conferir os valores esperados
    // de cada maquininha com o snapshot.

    const expectedTerminals =
        closing.financialSnapshot.electronic.terminals

    if (
        expectedTerminals.length !==
            closing.electronic.terminals.length
    ) {
        invalid("Maquininhas do fechamento inconsistentes.")
    }

    for (const terminal of closing.electronic.terminals) {
        const expected = expectedTerminals.find(
            item => item.terminalId === terminal.terminalId
        )

        if (
            !expected ||
            terminal.expectedInCents !== expected.netInCents ||
            !terminal.methods.every(method =>
                expected.methods.some(item =>
                    item.method === method.method &&
                    item.netInCents === method.expectedInCents
                )
            )
        ) {
            invalid(
                "Valores esperados da maquininha inconsistentes."
            )
        }
    }

    const hasDifferences =
        closing.sessions.some(
            item => item.cash.differenceInCents !== 0
        ) ||
        hasElectronicDifferences(closing.electronic)

    if (closing.hasDifferences !== hasDifferences) {
        invalid("Resultado financeiro do grupo inconsistente.")
    }

    return closing
}

// =====================================
// FECHAMENTO EM GRUPO
// CONFERIR IDENTIDADE
// =====================================

function matchesGroupRequest(
    closing,
    storeId,
    userId,
    payload
) {
    validateGroupPayload(payload)
    validateGroupClosing(closing, storeId)

    return (
        closing.requestId === payload.requestId &&
        closing.closedBy._id === userId &&
        closing.sessions.length === payload.sessions.length &&

        closing.sessions.every(item => {
            const original = payload.sessions.find(
                record =>
                    record.cashSessionId === item.cashSessionId
            )

            return Boolean(
                original &&
                original.cashRegisterId === item.cashRegisterId &&
                original.expectedRevision === item.sessionRevision &&
                matchesCashCount(
                    item.cash.denominations,
                    original.cashCount
                )
            )
        }) &&

        matchesTerminals(
            closing.electronic.terminals,
            payload.terminals
        ) &&

        (closing.differenceReason || "") ===
            payload.differenceReason &&

        (closing.closingNotes || "") ===
            payload.closingNotes
    )
}

// =====================================
// FECHAMENTO EM GRUPO
// CONSULTAS E ENCERRAMENTO
// =====================================

async function getGroupPreview(storeId, signal) {
    const data = await request(
        `${getStorePath(storeId)}/group-closing-preview`,
        { signal }
    )

    return validateGroupPreview(data, storeId)
}

async function closeGroup(
    storeId,
    userId,
    payload
) {
    validateGroupPayload(payload)

    const data = await request(
        `${getStorePath(storeId)}/group-closings`,
        {
            method: "POST",
            body: payload
        }
    )

    if (
        !matchesGroupRequest(
            data.groupClosing,
            storeId,
            userId,
            payload
        )
    ) {
        invalid(
            "Não foi possível confirmar a operação enviada."
        )
    }

    return data.groupClosing
}

async function getGroupClosing(
    storeId,
    requestId,
    signal
) {
    if (!validRequestId(requestId)) {
        invalid("Identificador da operação inválido.")
    }

    const data = await request(
        `${getStorePath(storeId)}/group-closings/${requestId}`,
        { signal }
    )

    const closing = validateGroupClosing(
        data.groupClosing,
        storeId
    )

    if (closing.requestId !== requestId) {
        invalid(
            "O fechamento não corresponde à operação consultada."
        )
    }

    return closing
}

// =====================================
// REGISTRO LOCAL DO FECHAMENTO EM GRUPO
// =====================================

// Preservar exatamente a chave anterior.
// Não modificar registros pendentes
// já existentes no localStorage.

function getJournalKey(storeId) {
    if (!validId(storeId)) {
        invalid("Unidade inválida.")
    }

    return [
        "eskimo",
        "cash-group-closing-v1",
        encodeURIComponent(
            pdvApi.getEnvironmentKey()
        ),
        storeId
    ].join(":")
}

// =====================================
// CONSULTAR OPERAÇÃO PENDENTE
// =====================================

function readPending(storeId) {
    const raw = localStorage.getItem(
        getJournalKey(storeId)
    )

    if (raw === null) {
        return null
    }

    let record

    try {
        record = JSON.parse(raw)

    } catch {
        invalid(
            "Registro local do grupo corrompido. Não exclua os dados."
        )
    }

    if (
        record?.storeId !== storeId ||
        !validId(record.userId)
    ) {
        invalid(
            "Identificação do fechamento pendente inválida."
        )
    }

    validateGroupPayload(record.payload)

    return record
}

// =====================================
// SALVAR OPERAÇÃO PENDENTE
// =====================================

function savePending(
    storeId,
    userId,
    payload
) {
    if (!validId(userId)) {
        invalid("Operador inválido.")
    }

    validateGroupPayload(payload)

    if (readPending(storeId)) {
        invalid(
            "Já existe um fechamento em grupo pendente."
        )
    }

    localStorage.setItem(
        getJournalKey(storeId),
        JSON.stringify({
            storeId,
            userId,
            payload
        })
    )
}

// =====================================
// REMOVER OPERAÇÃO CONFIRMADA
// =====================================

function removePending(
    storeId,
    userId,
    requestId
) {
    const current = readPending(storeId)

    if (!current) {
        return
    }

    if (
        current.userId !== userId ||
        current.payload.requestId !== requestId
    ) {
        invalid("A operação pendente foi alterada.")
    }

    localStorage.removeItem(
        getJournalKey(storeId)
    )
}

// =====================================
// CONSULTAR OPERAÇÕES INDIVIDUAIS
// =====================================

function hasIndividualPending(storeId) {
    const environment = encodeURIComponent(
        pdvApi.getEnvironmentKey()
    )

    const operations = [
        "cash-closing-v1",
        "cash-movement-v1"
    ]

    for (
        let index = 0;
        index < localStorage.length;
        index++
    ) {
        const key = localStorage.key(index)

        if (!key) continue

        const parts = key.split(":")

        if (
            parts[0] === "eskimo" &&
            operations.includes(parts[1]) &&
            parts[2] === environment &&
            parts[4] === storeId &&
            localStorage.getItem(key) !== null
        ) {
            return true
        }
    }

    return false
}

// =====================================
// HISTÓRICO
// VALIDAÇÃO COMPARTILHADA
// =====================================

function invalidHistory() {
    invalid(
        "O histórico retornou dados inconsistentes."
    )
}

function validHistoryBase(item, storeId) {
    return Boolean(
        item &&
        validId(item.closingId) &&
        item.storeId === storeId &&
        item.status === "closed" &&
        item.environment === "test" &&
        validTimestamp(item.closedAt) &&
        validId(item.closedBy?._id) &&
        typeof item.closedBy.name === "string" &&
        validReconciliation(item.cash, true) &&
        nonnegative(item.cash.countedInCents) &&
        validReconciliation(item.electronic) &&
        nonnegative(item.electronic.terminalCount) &&
        nonnegative(item.electronic.differenceCount) &&
        item.electronic.differenceCount <=
            item.electronic.terminalCount * METHODS.length &&
        validSales(item.sales)
    )
}

// =====================================
// HISTÓRICO INDIVIDUAL
// =====================================

function validIndividualHistoryItem(
    item,
    storeId
) {
    return Boolean(
        validHistoryBase(item, storeId) &&
        item.closingMode === "individual" &&
        validId(item.cashRegisterId) &&
        validId(item.cashSessionId) &&
        item.cashRegister?._id === item.cashRegisterId &&
        typeof item.cashRegister.name === "string" &&
        validTimestamp(item.openedAt) &&
        item.hasDifferences === (
            item.cash.differenceInCents !== 0 ||
            item.electronic.differenceCount > 0
        )
    )
}

// =====================================
// HISTÓRICO EM GRUPO
// =====================================

function validGroupHistoryItem(
    item,
    storeId
) {
    if (
        !validHistoryBase(item, storeId) ||
        item.closingMode !== "group" ||
        item.groupClosingId !== item.closingId ||
        !validRequestId(item.requestId) ||
        typeof item.storeName !== "string" ||
        !Array.isArray(item.sessions) ||
        !item.sessions.length ||
        item.sessionCount !== item.sessions.length
    ) {
        return false
    }

    for (const session of item.sessions) {
        if (
            !validId(session.cashSessionId) ||
            !validId(session.cashRegisterId) ||
            session.cashRegister?._id !== session.cashRegisterId ||
            typeof session.cashRegister.name !== "string" ||
            !validTimestamp(session.openedAt) ||
            !validReconciliation(session.cash, true) ||
            !nonnegative(session.cash.countedInCents)
        ) {
            return false
        }
    }

    if (
        !unique(
            item.sessions.map(session => session.cashSessionId)
        ) ||
        !unique(
            item.sessions.map(session => session.cashRegisterId)
        )
    ) {
        return false
    }

    if (
        !equalSums(
            item.cash,
            item.sessions.map(session => session.cash),
            RECONCILIATION_FIELDS
        )
    ) {
        return false
    }

    const cashDifferenceCount =
        item.sessions.filter(
            session => session.cash.differenceInCents !== 0
        ).length

    return (
        item.cashDifferenceCount === cashDifferenceCount &&
        item.hasDifferences === (
            cashDifferenceCount > 0 ||
            item.electronic.differenceCount > 0
        )
    )
}

// =====================================
// VALIDAR ITEM DO HISTÓRICO
// =====================================

function validHistoryItem(
    item,
    storeId,
    mode,
    cashRegisterId
) {
    if (!item) {
        return false
    }

    if (
        mode !== "all" &&
        item.closingMode !== mode
    ) {
        return false
    }

    if (item.closingMode === "individual") {
        return (
            validIndividualHistoryItem(item, storeId) &&
            (
                !cashRegisterId ||
                item.cashRegisterId === cashRegisterId
            )
        )
    }

    if (item.closingMode === "group") {
        return (
            validGroupHistoryItem(item, storeId) &&
            (
                !cashRegisterId ||
                item.sessions.some(
                    session =>
                        session.cashRegisterId === cashRegisterId
                )
            )
        )
    }

    return false
}

// =====================================
// CONSULTAR HISTÓRICO
// =====================================

// Manter o padrão individual para
// compatibilidade com chamadas antigas.
//
// A interface atual solicita "all"
// para apresentar ambas as modalidades.

async function getHistory(
    storeId,
    {
        date,
        cashRegisterId = "",
        closingMode = "individual",
        page = 1,
        limit = 30
    },
    signal
) {
    if (
        !validId(storeId) ||
        !validDate(date) ||
        !HISTORY_MODES.includes(closingMode) ||
        !integer(page) ||
        page < 1 ||
        page > 10000 ||
        !integer(limit) ||
        limit < 1 ||
        limit > 100 ||
        (
            cashRegisterId &&
            !validId(cashRegisterId)
        ) ||
        (
            closingMode === "all" &&
            page * limit > 10000
        )
    ) {
        invalid("Filtros do histórico inválidos.")
    }

    const params = new URLSearchParams({
        date,
        closingMode,
        page: String(page),
        limit: String(limit)
    })

    if (cashRegisterId) {
        params.set(
            "cashRegisterId",
            cashRegisterId
        )
    }

    const result = await request(
        `${getStorePath(storeId)}/closings?${params}`,
        { signal }
    )

    const pagination = result.pagination

    if (
        result.environment !== "test" ||
        result.store?._id !== storeId ||
        result.date !== date ||
        result.filters?.cashRegisterId !==
            (cashRegisterId || null) ||
        (
            result.filters?.closingMode ??
            "individual"
        ) !== closingMode ||
        result.timeZone !== "America/Sao_Paulo" ||
        !validTimestamp(result.interval?.start) ||
        !validTimestamp(result.interval?.end) ||
        !pagination ||
        pagination.page !== page ||
        pagination.limit !== limit ||
        !nonnegative(pagination.total) ||
        pagination.totalPages !== Math.ceil(
            pagination.total / limit
        ) ||
        typeof pagination.hasMore !== "boolean" ||
        !Array.isArray(result.closings) ||
        result.closings.length > limit ||
        pagination.hasMore !== (
            (page - 1) * limit +
                result.closings.length <
                pagination.total
        ) ||
        !result.closings.every(item =>
            validHistoryItem(
                item,
                storeId,
                closingMode,
                cashRegisterId
            )
        )
    ) {
        invalidHistory()
    }

    const keys = result.closings.map(
        item => `${item.closingMode}:${item.closingId}`
    )

    if (!unique(keys)) {
        invalidHistory()
    }

    return result
}

// =====================================
// HISTÓRICO
// DETALHES INDIVIDUAIS
// =====================================

async function getDetails(
    storeId,
    closingId,
    signal
) {
    if (
        !validId(storeId) ||
        !validId(closingId)
    ) {
        invalid("Identificador de fechamento inválido.")
    }

    const result = await request(
        `${getStorePath(storeId)}/closings/${closingId}`,
        { signal }
    )

    const closing = result.closing

    if (
        result.environment !== "test" ||
        result.store?._id !== storeId ||
        closing?.closingId !== closingId ||
        !validId(closing.cashRegisterId) ||
        !validId(closing.cashSessionId) ||

        !validateIndividualClosing(
            closing,
            {
                storeId,
                cashRegisterId: closing.cashRegisterId,
                cashSessionId: closing.cashSessionId
            }
        ) ||

        result.cashRegister?._id !== closing.cashRegisterId ||
        result.cashSession?._id !== closing.cashSessionId ||
        result.cashSession?.status !== "closed" ||
        !validTimestamp(result.cashSession.openedAt) ||
        !validTimestamp(closing.closedAt) ||
        result.cashSession.closedAt !== closing.closedAt ||
        !validId(closing.closedBy?._id) ||
        typeof closing.closedBy.name !== "string" ||
        typeof closing.requestId !== "string" ||
        !validSnapshot(closing)
    ) {
        invalidHistory()
    }

    const hasDifferences =
        closing.cash.differenceInCents !== 0 ||
        hasElectronicDifferences(closing.electronic)

    if (result.hasDifferences !== hasDifferences) {
        invalidHistory()
    }

    return result
}

// =====================================
// HISTÓRICO
// DETALHES EM GRUPO
// =====================================

// Reutilizar a rota de recuperação
// já existente, sem duplicar endpoints.

async function getGroupDetails(
    storeId,
    requestId,
    signal
) {
    return getGroupClosing(
        storeId,
        requestId,
        signal
    )
}

// =====================================
// EXPORTAR API INDIVIDUAL
// =====================================

export const individualApi = {
    getPolicy,

    getPreview:
        getIndividualPreview,

    closeSession:
        closeIndividualSession,

    getClosing:
        getIndividualClosing,

    matchesRequest:
        matchesIndividualRequest,

    isDefinitiveRejection:
        isIndividualDefinitiveRejection,

    requiresNewPreview,

    isClosingModeError
}

// =====================================
// EXPORTAR API EM GRUPO
// =====================================

export const groupApi = {
    getPreview:
        getGroupPreview,

    closeGroup,

    getClosing:
        getGroupClosing,

    matchesRequest:
        matchesGroupRequest,

    isDefinitiveRejection:
        isGroupDefinitiveRejection,

    getJournalKey,

    readPending,

    savePending,

    removePending,

    hasIndividualPending
}

// =====================================
// EXPORTAR API DO HISTÓRICO
// =====================================

export const historyApi = {
    getHistory,
    getDetails,
    getGroupDetails
}

// =====================================
// API CENTRALIZADA
// =====================================

const cashClosingApi = {
    // Compatibilidade com componentes
    // que utilizam a API individual antiga.

    ...individualApi,

    // Estrutura definitiva.

    individual: individualApi,

    group: groupApi,

    history: historyApi
}

// =====================================
// EXPORTAÇÃO PRINCIPAL
// =====================================

export default cashClosingApi
