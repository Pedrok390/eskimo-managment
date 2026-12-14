import { API_BASE_URL } from "../config/environment.js";


const BASE_URL = (
    API_BASE_URL
).replace(/\/+$/, "")

// =====================================
// CONFIGURAÇÕES
// =====================================

const METHODS = [
    "cash",
    "pix",
    "credit",
    "debit",
    "voucher"
]

const CHANNELS = [
    "all",
    "store",
    "online"
]

const SUMMARY_FIELDS = [
    "totalRecords",
    "includedSales",
    "excludedSales",
    "validSales",
    "cancelledSales",
    "fullyRefundedSales",
    "grossInCents",
    "refundedInCents",
    "netInCents"
]

const EXCLUDED_REASONS = [
    "legacy",
    "environment",
    "financialReview",
    "inconsistent"
]

const PROFIT_FIELDS = [
    "knownSales",
    "missingCostSales",
    "reviewSales",
    "fullyReturnedSales",
    "knownProductRevenueInCents",
    "knownCostInCents",
    "knownQuantity"
]

const RANKING_FIELDS = [
    "quantity",
    "revenueInCents",
    "knownCostInCents",
    "knownRevenueInCents",
    "knownCostQuantity",
    "missingCostQuantity"
]

// =====================================
// REQUISIÇÕES AUTENTICADAS
// =====================================

async function request(
    path,
    {
        method = "GET",
        body,
        signal,
        timeoutMs = 15000
    } = {}
) {
    const token = sessionStorage.getItem("jwt")

    if (!token) {
        throw new Error("Usuário não autenticado.")
    }

    const timeout =
        AbortSignal.timeout(timeoutMs)

    const requestSignal = signal
        ? AbortSignal.any([signal, timeout])
        : timeout

    const headers = {
        Authorization: `Bearer ${token}`
    }

    if (body !== undefined) {
        headers["Content-Type"] =
            "application/json"
    }

    const response = await fetch(
        `${BASE_URL}${path}`,
        {
            method,
            cache: "no-store",
            signal: requestSignal,
            headers,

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
        error.data = data

        throw error
    }

    if (!data) {
        throw new Error(
            "Resposta do servidor inválida."
        )
    }

    return data
}

// =====================================
// HISTÓRICO DE VENDAS
// =====================================

async function getHistory({
    storeId,
    date,
    channel = "all",
    saleType = "all",
    page = 1,
    limit = 50,
    signal
}) {
    const params = new URLSearchParams({
        date,
        channel,
        saleType,
        page: String(page),
        limit: String(limit)
    })

    const data = await request(
        `/pdv/sales/store/${encodeURIComponent(storeId)}/history?${params}`,
        { signal }
    )

    if (
        !Array.isArray(data.sales) ||
        !data.pagination ||
        data.saleType !== saleType ||
        data.date !== date ||
        String(data.store?._id) !== String(storeId)
    ) {
        throw new Error(
            "Histórico de vendas inválido."
        )
    }

    return data
}

// =====================================
// FUNÇÕES DE VALIDAÇÃO
// =====================================

function validInteger(value) {
    return Number.isSafeInteger(value) &&
        value >= 0
}

function validId(value) {
    return typeof value === "string" &&
        /^[a-f0-9]{24}$/i.test(value)
}

function validText(value) {
    return typeof value === "string" &&
        value.trim().length > 0
}

function calculatePercentage(value, total) {
    return total > 0
        ? Number(
            ((value / total) * 100).toFixed(2)
        )
        : null
}

function calculateMargin(revenue, profit) {
    return calculatePercentage(
        profit,
        revenue
    )
}

// =====================================
// VALIDAR INDICADORES FINANCEIROS
// =====================================

function validateSummary(summary) {
    if (
        !summary ||
        SUMMARY_FIELDS.some(field =>
            !validInteger(summary[field])
        )
    ) {
        return false
    }

    if (
        summary.includedSales +
            summary.excludedSales !==
            summary.totalRecords ||

        summary.validSales +
            summary.fullyRefundedSales !==
            summary.includedSales ||

        summary.cancelledSales >
            summary.fullyRefundedSales ||

        summary.grossInCents -
            summary.refundedInCents !==
            summary.netInCents
    ) {
        return false
    }

    const expectedTicket =
        summary.validSales > 0
            ? Math.round(
                summary.netInCents /
                summary.validSales
            )
            : null

    if (
        summary.averageTicketInCents !==
            expectedTicket
    ) {
        return false
    }

    if (
        !Array.isArray(summary.paymentMethods) ||
        summary.paymentMethods.length !==
            METHODS.length
    ) {
        return false
    }

    const receivedMethods =
        summary.paymentMethods.map(
            payment => payment?.method
        )

    if (
        new Set(receivedMethods).size !==
            METHODS.length ||

        !METHODS.every(method =>
            receivedMethods.includes(method)
        )
    ) {
        return false
    }

    let gross = 0
    let refunded = 0
    let net = 0

    for (const payment of summary.paymentMethods) {
        if (
            !validInteger(payment.paymentCount) ||
            !validInteger(payment.grossInCents) ||
            !validInteger(payment.refundedInCents) ||
            !validInteger(payment.netInCents) ||

            payment.grossInCents -
                payment.refundedInCents !==
                payment.netInCents
        ) {
            return false
        }

        gross += payment.grossInCents
        refunded += payment.refundedInCents
        net += payment.netInCents
    }

    const reasons =
        summary.excludedReasons

    if (
        !reasons ||
        !EXCLUDED_REASONS.every(reason =>
            validInteger(reasons[reason])
        )
    ) {
        return false
    }

    const totalExcluded =
        EXCLUDED_REASONS.reduce(
            (sum, reason) =>
                sum + reasons[reason],
            0
        )

    return (
        gross === summary.grossInCents &&
        refunded === summary.refundedInCents &&
        net === summary.netInCents &&
        totalExcluded === summary.excludedSales
    )
}

// =====================================
// CONSULTAR INDICADORES DIÁRIOS
// =====================================

async function getSummary({
    storeId,
    date,
    channel = "all",
    signal
}) {
    const params = new URLSearchParams({
        date,
        channel
    })

    const data = await request(
        `/pdv/sales/store/${encodeURIComponent(storeId)}/summary?${params}`,
        {
            signal,
            timeoutMs: 25000
        }
    )

    if (
        String(data.store?._id) !==
            String(storeId) ||

        data.date !== date ||
        data.channel !== channel ||
        data.environment !== "test" ||

        data.basis !==
            "sales_date_current_refunds" ||

        !validateSummary(data.summary)
    ) {
        throw new Error(
            "Os indicadores financeiros retornados estão inconsistentes."
        )
    }

    return data
}

// =====================================
// VALIDAR DATAS
// =====================================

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

function nextDate(value) {
    const date = new Date(
        `${value}T00:00:00.000Z`
    )

    date.setUTCDate(
        date.getUTCDate() + 1
    )

    return date.toISOString().slice(0, 10)
}

// =====================================
// VALIDAR LUCRATIVIDADE
// =====================================

function validateProfitability(summary) {
    const profit =
        summary.profitability

    if (
        !profit ||
        !PROFIT_FIELDS.every(field =>
            validInteger(profit[field])
        )
    ) {
        return false
    }

    if (
        profit.knownSales +
            profit.missingCostSales +
            profit.reviewSales !==
            summary.includedSales ||

        profit.fullyReturnedSales >
            profit.knownSales ||

        profit.fullyReturnedSales >
            summary.fullyRefundedSales
    ) {
        return false
    }

    const expectedProfit =
        profit.knownProductRevenueInCents -
        profit.knownCostInCents

    if (
        !Number.isSafeInteger(
            profit.knownGrossProfitInCents
        ) ||

        profit.knownGrossProfitInCents !==
            expectedProfit
    ) {
        return false
    }

    const expectedMargin =
        calculateMargin(
            profit.knownProductRevenueInCents,
            expectedProfit
        )

    if (
        profit.knownGrossMarginPercent !==
            expectedMargin
    ) {
        return false
    }

    const expectedCoverage =
        calculatePercentage(
            profit.knownSales,
            summary.includedSales
        )

    if (
        profit.coveragePercent !==
            expectedCoverage
    ) {
        return false
    }

    const complete =
        summary.excludedSales === 0 &&
        profit.missingCostSales === 0 &&
        profit.reviewSales === 0 &&
        profit.knownSales ===
            summary.includedSales

    if (profit.complete !== complete) {
        return false
    }

    if (complete) {
        return (
            profit.productRevenueInCents ===
                profit.knownProductRevenueInCents &&

            profit.costOfGoodsSoldInCents ===
                profit.knownCostInCents &&

            profit.grossProfitInCents ===
                profit.knownGrossProfitInCents &&

            profit.grossMarginPercent ===
                profit.knownGrossMarginPercent &&

            profit.quantitySold ===
                profit.knownQuantity
        )
    }

    return (
        profit.productRevenueInCents === null &&
        profit.costOfGoodsSoldInCents === null &&
        profit.grossProfitInCents === null &&
        profit.grossMarginPercent === null &&
        profit.quantitySold === null
    )
}

// =====================================
// VALIDAR AGRUPAMENTOS
// =====================================

function validateReportSummary(summary) {
    return (
        validateSummary(summary) &&
        validateProfitability(summary)
    )
}

function validateGroupTotals(groups, summary) {
    if (
        !Array.isArray(groups) ||
        groups.some(item =>
            !validateReportSummary(item?.summary)
        )
    ) {
        return false
    }

    for (const field of SUMMARY_FIELDS) {
        const total = groups.reduce(
            (sum, item) =>
                sum + item.summary[field],
            0
        )

        if (
            !validInteger(total) ||
            total !== summary[field]
        ) {
            return false
        }
    }

    for (const field of PROFIT_FIELDS) {
        const total = groups.reduce(
            (sum, item) =>
                sum +
                item.summary.profitability[field],
            0
        )

        if (
            !validInteger(total) ||
            total !== summary.profitability[field]
        ) {
            return false
        }
    }

    for (const reason of EXCLUDED_REASONS) {
        const total = groups.reduce(
            (sum, item) =>
                sum +
                item.summary.excludedReasons[reason],
            0
        )

        if (
            total !==
                summary.excludedReasons[reason]
        ) {
            return false
        }
    }

    return true
}

function getExpectedPeriods(
    startDate,
    endDate,
    groupBy
) {
    const periods = new Set()

    let day = startDate

    while (day <= endDate) {
        periods.add(
            groupBy === "month"
                ? day.slice(0, 7)
                : day
        )

        day = nextDate(day)
    }

    return [...periods]
}

// =====================================
// VALIDAR LINHA DO RANKING
// =====================================

function validateRankingRow(
    row,
    totalRevenue
) {
    if (
        !row ||
        !RANKING_FIELDS.every(field =>
            validInteger(row[field])
        )
    ) {
        return false
    }

    if (
        row.knownCostQuantity +
            row.missingCostQuantity !==
            row.quantity ||

        row.knownRevenueInCents >
            row.revenueInCents ||

        row.revenueInCents >
            totalRevenue
    ) {
        return false
    }

    const expectedKnownProfit =
        row.knownRevenueInCents -
        row.knownCostInCents

    if (
        !Number.isSafeInteger(
            row.knownGrossProfitInCents
        ) ||

        row.knownGrossProfitInCents !==
            expectedKnownProfit
    ) {
        return false
    }

    const coverage =
        calculatePercentage(
            row.knownCostQuantity,
            row.quantity
        )

    const participation =
        calculatePercentage(
            row.revenueInCents,
            totalRevenue
        )

    if (
        row.costCoveragePercent !== coverage ||

        row.revenueSharePercent !==
            participation
    ) {
        return false
    }

    const complete =
        row.missingCostQuantity === 0

    if (row.complete !== complete) {
        return false
    }

    if (!complete) {
        return (
            row.costInCents === null &&
            row.grossProfitInCents === null &&
            row.grossMarginPercent === null
        )
    }

    const expectedProfit =
        row.revenueInCents -
        row.knownCostInCents

    return (
        row.costInCents ===
            row.knownCostInCents &&

        row.grossProfitInCents ===
            expectedProfit &&

        row.grossMarginPercent ===
            calculateMargin(
                row.revenueInCents,
                expectedProfit
            )
    )
}

// =====================================
// CONCILIAR TOTAIS DOS RANKINGS
// =====================================

function validateRankingTotals(
    rows,
    totals
) {
    for (const field of RANKING_FIELDS) {
        const sum = rows.reduce(
            (total, row) =>
                total + row[field],
            0
        )

        if (
            !validInteger(sum) ||
            sum !== totals[field]
        ) {
            return false
        }
    }

    return true
}

// =====================================
// VALIDAR RANKING GERENCIAL
// =====================================

function validateRanking(
    ranking,
    summary
) {
    if (
        !ranking ||
        ranking.basis !==
            "historical_items_adjusted_revenue" ||

        !Array.isArray(ranking.products) ||
        !Array.isArray(ranking.categories)
    ) {
        return false
    }

    const fields = [
        "rankedSales",
        "fullyReturnedSales",
        "reviewSales",
        "financialExcludedSales",
        "productCount",
        "categoryCount"
    ]

    if (
        fields.some(field =>
            !validInteger(ranking[field])
        )
    ) {
        return false
    }

    if (
        ranking.rankedSales +
            ranking.fullyReturnedSales +
            ranking.reviewSales !==
            summary.includedSales ||

        ranking.financialExcludedSales !==
            summary.excludedSales ||

        ranking.fullyReturnedSales !==
            summary.profitability.fullyReturnedSales ||

        ranking.productCount !==
            ranking.products.length ||

        ranking.categoryCount !==
            ranking.categories.length
    ) {
        return false
    }

    const totals =
        ranking.totals

    if (
        !validateRankingRow(
            totals,
            totals?.revenueInCents
        )
    ) {
        return false
    }

    for (const product of ranking.products) {
        if (
            !validRankingProduct(
                product,
                totals.revenueInCents
            )
        ) {
            return false
        }
    }

    for (const category of ranking.categories) {
        if (
            !validateRankingRow(
                category,
                totals.revenueInCents
            ) ||

            !validText(category.category) ||

            !validInteger(category.productCount) ||

            category.productCount === 0 ||

            category.productCount >
                ranking.productCount ||

            category.quantity === 0
        ) {
            return false
        }
    }

    const productIds =
        ranking.products.map(
            item => item.productId
        )

    const categories =
        ranking.categories.map(
            item => item.category
        )

    if (
        new Set(productIds).size !==
            productIds.length ||

        new Set(categories).size !==
            categories.length
    ) {
        return false
    }

    if (
        !validateRankingTotals(
            ranking.products,
            totals
        ) ||

        !validateRankingTotals(
            ranking.categories,
            totals
        )
    ) {
        return false
    }

    const salesComplete =
        ranking.reviewSales === 0 &&
        ranking.financialExcludedSales === 0

    const complete =
        salesComplete &&
        totals.complete

    if (
        ranking.salesComplete !==
            salesComplete ||

        ranking.complete !== complete
    ) {
        return false
    }

    // Quando todos os registros estão
    // conciliados, o ranking deve coincidir
    // com a lucratividade consolidada.

    if (
        summary.profitability.complete &&
        salesComplete
    ) {
        if (
            totals.quantity !==
                summary.profitability.quantitySold ||

            totals.revenueInCents !==
                summary.profitability.productRevenueInCents ||

            totals.costInCents !==
                summary.profitability.costOfGoodsSoldInCents
        ) {
            return false
        }
    }

    return true
}

function validRankingProduct(
    product,
    totalRevenue
) {
    return (
        validateRankingRow(
            product,
            totalRevenue
        ) &&

        validId(product.productId) &&
        validText(product.name) &&
        validText(product.category) &&
        product.quantity > 0
    )
}

// =====================================
// CONFIGURAÇÕES DE MOVIMENTO
// =====================================

const ACTIVITY_WEEKDAYS = [
    "Segunda-feira",
    "Terça-feira",
    "Quarta-feira",
    "Quinta-feira",
    "Sexta-feira",
    "Sábado",
    "Domingo"
]

// =====================================
// VALIDAR RESUMO FINANCEIRO DO MOVIMENTO
// =====================================

function validateActivitySummary(summary) {
    if (
        !summary ||
        SUMMARY_FIELDS.some(field =>
            !validInteger(summary[field])
        )
    ) {
        return false
    }

    if (
        summary.includedSales +
            summary.excludedSales !==
            summary.totalRecords ||

        summary.validSales +
            summary.fullyRefundedSales !==
            summary.includedSales ||

        summary.cancelledSales >
            summary.fullyRefundedSales ||

        summary.grossInCents -
            summary.refundedInCents !==
            summary.netInCents
    ) {
        return false
    }

    const expectedTicket =
        summary.validSales > 0

            ? Math.round(
                summary.netInCents /
                summary.validSales
            )

            : null

    return (
        summary.averageTicketInCents ===
        expectedTicket
    )
}

// =====================================
// CONCILIAR AGRUPAMENTOS DE MOVIMENTO
// =====================================

function validateActivityTotals(
    rows,
    expected
) {
    if (
        !Array.isArray(rows) ||
        !validateActivitySummary(expected)
    ) {
        return false
    }

    if (
        rows.some(row =>
            !validateActivitySummary(
                row?.summary
            )
        )
    ) {
        return false
    }

    for (const field of SUMMARY_FIELDS) {
        const total = rows.reduce(
            (sum, row) =>
                sum + row.summary[field],

            0
        )

        if (
            !validInteger(total) ||
            total !== expected[field]
        ) {
            return false
        }
    }

    return true
}

// =====================================
// VALIDAR CALENDÁRIO DO MOVIMENTO
// =====================================

function getExpectedActivityCalendar(
    startDate,
    endDate,
    asOfDate
) {
    const calendar = Array.from(
        { length: 7 },

        () => ({
            calendarDays: 0,
            elapsedCalendarDays: 0
        })
    )

    let current = startDate

    while (current <= endDate) {
        const date = new Date(
            `${current}T00:00:00.000Z`
        )

        const weekday =
            date.getUTCDay()

        const index =
            weekday === 0
                ? 6
                : weekday - 1

        calendar[index].calendarDays += 1

        if (current <= asOfDate) {
            calendar[index]
                .elapsedCalendarDays += 1
        }

        current = nextDate(current)
    }

    return calendar
}

// =====================================
// VALIDAR ANÁLISE DE MOVIMENTO
// =====================================

function validateActivity(
    activity,
    report
) {
    if (
        !activity ||
        !report ||

        activity.basis !==
            "sales_date_current_refunds" ||

        activity.timeZone !==
            "America/Sao_Paulo" ||

        activity.timeZone !==
            report.timeZone ||

        !validDate(activity.asOfDate) ||

        !validDate(report.startDate) ||

        !validDate(report.endDate) ||

        report.startDate > report.endDate ||

        !validInteger(report.days) ||

        report.days < 1 ||

        report.days > 3660 ||

        !Array.isArray(activity.weekdays) ||

        activity.weekdays.length !== 7 ||

        !Array.isArray(activity.hours) ||

        activity.hours.length !== 24 ||

        !Array.isArray(activity.matrix) ||

        activity.matrix.length !== 168
    ) {
        return false
    }

    // =====================================
    // VALIDAR TOTAIS
    // =====================================

    if (
        !validateActivitySummary(
            activity.totals
        ) ||

        !validateActivitySummary(
            report.summary
        )
    ) {
        return false
    }

    for (const field of SUMMARY_FIELDS) {
        if (
            activity.totals[field] !==
            report.summary[field]
        ) {
            return false
        }
    }

    if (
        activity.totals.averageTicketInCents !==
            report.summary.averageTicketInCents ||

        activity.complete !==
            (report.summary.excludedSales === 0)
    ) {
        return false
    }

    // =====================================
    // VALIDAR CALENDÁRIO
    // =====================================

    if (
        !validInteger(activity.calendarDays) ||

        !validInteger(
            activity.elapsedCalendarDays
        ) ||

        activity.calendarDays !==
            report.days ||

        activity.elapsedCalendarDays >
            activity.calendarDays
    ) {
        return false
    }

    const expectedCalendar =
        getExpectedActivityCalendar(
            report.startDate,
            report.endDate,
            activity.asOfDate
        )

    const expectedCalendarDays =
        expectedCalendar.reduce(
            (sum, item) =>
                sum + item.calendarDays,

            0
        )

    const expectedElapsedDays =
        expectedCalendar.reduce(
            (sum, item) =>
                sum + item.elapsedCalendarDays,

            0
        )

    if (
        activity.calendarDays !==
            expectedCalendarDays ||

        activity.elapsedCalendarDays !==
            expectedElapsedDays
    ) {
        return false
    }

    // =====================================
    // VALIDAR MATRIZ
    // =====================================

    for (
        let index = 0;
        index < activity.matrix.length;
        index++
    ) {
        const cell =
            activity.matrix[index]

        const expectedWeekday =
            Math.floor(index / 24) + 1

        const expectedHour =
            index % 24

        if (
            !cell ||

            cell.weekday !==
                expectedWeekday ||

            cell.hour !==
                expectedHour ||

            !validateActivitySummary(
                cell.summary
            )
        ) {
            return false
        }
    }

    // =====================================
    // VALIDAR DIAS DA SEMANA
    // =====================================

    for (
        let index = 0;
        index < 7;
        index++
    ) {
        const day =
            activity.weekdays[index]

        const expected =
            expectedCalendar[index]

        if (
            !day ||

            day.weekday !== index + 1 ||

            day.name !==
                ACTIVITY_WEEKDAYS[index] ||

            day.calendarDays !==
                expected.calendarDays ||

            day.elapsedCalendarDays !==
                expected.elapsedCalendarDays ||

            !validateActivitySummary(
                day.summary
            )
        ) {
            return false
        }

        // Não pode haver registros de um
        // dia da semana ausente do intervalo.

        if (
            day.calendarDays === 0 &&
            day.summary.totalRecords !== 0
        ) {
            return false
        }

        const dayCells =
            activity.matrix.slice(
                index * 24,
                (index + 1) * 24
            )

        if (
            !validateActivityTotals(
                dayCells,
                day.summary
            )
        ) {
            return false
        }
    }

    // =====================================
    // VALIDAR HORÁRIOS
    // =====================================

    for (
        let hour = 0;
        hour < 24;
        hour++
    ) {
        const item =
            activity.hours[hour]

        if (
            !item ||

            item.hour !== hour ||

            !validateActivitySummary(
                item.summary
            )
        ) {
            return false
        }

        const hourCells =
            activity.matrix.filter(
                cell => cell.hour === hour
            )

        if (
            !validateActivityTotals(
                hourCells,
                item.summary
            )
        ) {
            return false
        }
    }

    // =====================================
    // CONCILIAÇÃO FINANCEIRA FINAL
    // =====================================

    return (
        validateActivityTotals(
            activity.matrix,
            activity.totals
        ) &&

        validateActivityTotals(
            activity.weekdays,
            activity.totals
        ) &&

        validateActivityTotals(
            activity.hours,
            activity.totals
        )
    )
}

// =====================================
// RELATÓRIO GERENCIAL
// =====================================

// Relatório anual:
// year + groupBy month.
//
// Relatório mensal:
// startDate + endDate + groupBy day.
//
// Relatório personalizado:
// startDate + endDate + groupBy day/month.
//
// Os rankings utilizam exatamente
// os mesmos filtros do relatório.

async function getReport({
    storeId,
    year,
    startDate,
    endDate,
    groupBy = "month",
    channel = "all",
    signal
}) {
    if (!validId(String(storeId || ""))) {
        throw new Error("Unidade inválida.")
    }

    if (!CHANNELS.includes(channel)) {
        throw new Error("Canal de venda inválido.")
    }

    if (!["day", "month"].includes(groupBy)) {
        throw new Error("Agrupamento inválido.")
    }

    const params = new URLSearchParams({
        channel,
        groupBy
    })

    const annual =
        year !== undefined &&
        year !== null

    let expectedStart
    let expectedEnd

    if (annual) {
        if (
            !/^20\d{2}$/.test(String(year)) ||
            startDate !== undefined ||
            endDate !== undefined
        ) {
            throw new Error(
                "Ano do relatório inválido."
            )
        }

        expectedStart = `${year}-01-01`
        expectedEnd = `${year}-12-31`

        params.set(
            "year",
            String(year)
        )

    } else {
        expectedStart = startDate
        expectedEnd = endDate

        params.set(
            "startDate",
            startDate || ""
        )

        params.set(
            "endDate",
            endDate || ""
        )
    }

    if (
        !validDate(expectedStart) ||
        !validDate(expectedEnd) ||
        expectedStart > expectedEnd
    ) {
        throw new Error(
            "Informe um intervalo de datas válido."
        )
    }

    const days =
        (
            Date.parse(
                `${expectedEnd}T00:00:00Z`
            ) -
            Date.parse(
                `${expectedStart}T00:00:00Z`
            )
        ) / 86400000 + 1

    if (days > 3660) {
        throw new Error(
            "O período máximo é de 3660 dias."
        )
    }

    if (
        groupBy === "day" &&
        days > 366
    ) {
        throw new Error(
            "Selecione o agrupamento mensal para períodos superiores a 366 dias."
        )
    }

    const data = await request(
        `/pdv/sales/store/${encodeURIComponent(storeId)}/report?${params}`,
        {
            signal,
            timeoutMs: 75000
        }
    )

    if (
        String(data.store?._id) !==
            String(storeId) ||

        data.environment !== "test" ||

        data.timeZone !==
            "America/Sao_Paulo" ||

        data.basis !==
            "sales_date_current_refunds" ||

        data.profitabilityBasis !==
            "historical_product_cost" ||

        data.reportType !==
            (annual ? "annual" : "custom") ||

        data.year !==
            (annual ? Number(year) : null) ||

        data.startDate !== expectedStart ||
        data.endDate !== expectedEnd ||
        data.days !== days ||
        data.channel !== channel ||
        data.groupBy !== groupBy ||

        !validateReportSummary(data.summary)
    ) {
        throw new Error(
            "O relatório gerencial retornado está inconsistente."
        )
    }

    const expectedPeriods =
        getExpectedPeriods(
            expectedStart,
            expectedEnd,
            groupBy
        )

    if (
        !Array.isArray(data.periods) ||

        data.periods.length !==
            expectedPeriods.length ||

        data.periods.some((item, index) =>
            item?.period !==
                expectedPeriods[index]
        ) ||

        !validateGroupTotals(
            data.periods,
            data.summary
        )
    ) {
        throw new Error(
            "Os períodos do relatório não foram conciliados."
        )
    }

    if (
        !Array.isArray(data.channels) ||

        !validateGroupTotals(
            data.channels,
            data.summary
        )
    ) {
        throw new Error(
            "Os canais de venda não foram conciliados."
        )
    }

    const receivedChannels =
        data.channels.map(
            item => item.channel
        )

    if (
        new Set(receivedChannels).size !==
            receivedChannels.length ||

        !receivedChannels.includes("store") ||
        !receivedChannels.includes("online") ||

        receivedChannels.some(name =>
            !["store", "online", "unknown"].includes(name)
        )
    ) {
        throw new Error(
            "Canais de venda inválidos."
        )
    }

    if (
        channel !== "all" &&
        data.channels.some(item =>
            item.channel !== channel &&
            item.summary.totalRecords > 0
        )
    ) {
        throw new Error(
            "O filtro de canal não foi respeitado."
        )
    }

    // =====================================
    // VALIDAR OS NOVOS RANKINGS
    // =====================================

    if (!data.ranking) {
        throw new Error(
            "O backend ainda não disponibiliza os rankings. " +
            "Verifique a atualização do controller pdvSalesSummary.js."
        )
    }

    if (
        !validateRanking(
            data.ranking,
            data.summary
        )
    ) {
        throw new Error(
            "Os rankings de produtos e categorias retornados estão inconsistentes."
        )
    }

    // =====================================
    // VALIDAR ANÁLISE DE MOVIMENTO
    // =====================================

    if (!data.activity) {
        throw new Error(
            "O backend ainda não disponibiliza " +
            "a análise de movimento. " +
            "Verifique a atualização do controller " +
            "pdvSalesSummary.js."
        )
    }

    if (
        !validateActivity(
            data.activity,
            data
        )
    ) {
        throw new Error(
            "Os indicadores de movimento " +
            "retornados estão inconsistentes."
        )
    }

    return data
}

// =====================================
// DETALHES DA VENDA
// =====================================

async function getSaleDetails({
    storeId,
    orderId,
    signal
}) {
    const data = await request(
        `/pdv/sales/store/${encodeURIComponent(storeId)}/history/${encodeURIComponent(orderId)}`,
        { signal }
    )

    const sale = data.sale

    if (
        !sale ||
        sale.orderId !== orderId ||
        !Array.isArray(sale.items) ||
        !Array.isArray(sale.payments) ||
        !sale.totals
    ) {
        throw new Error(
            "Detalhes da venda inválidos."
        )
    }

    return sale
}

// =====================================
// CANCELAR VENDA
// =====================================

async function cancelSale({
    storeId,
    orderId,
    reason,
    refundConfirmed,
    stockReturnConfirmed,
    confirmedPaymentIds
}) {
    const normalizedReason =
        typeof reason === "string"
            ? reason.trim()
            : ""

    if (
        normalizedReason.length < 3 ||
        normalizedReason.length > 500
    ) {
        throw new Error(
            "Informe um motivo entre 3 e 500 caracteres."
        )
    }

    if (
        refundConfirmed !== true ||
        stockReturnConfirmed !== true
    ) {
        throw new Error(
            "Confirme os estornos e a devolução dos produtos."
        )
    }

    if (
        !Array.isArray(confirmedPaymentIds) ||
        !confirmedPaymentIds.length ||
        confirmedPaymentIds.length > 20 ||
        confirmedPaymentIds.some(id =>
            !validId(id)
        )
    ) {
        throw new Error(
            "Confirme individualmente todos os pagamentos."
        )
    }

    const normalizedIds =
        confirmedPaymentIds.map(
            id => id.toLowerCase()
        )

    if (
        new Set(normalizedIds).size !==
            normalizedIds.length
    ) {
        throw new Error(
            "Existem confirmações duplicadas."
        )
    }

    const data = await request(
        `/pdv/sales/store/${encodeURIComponent(storeId)}/history/${encodeURIComponent(orderId)}/cancel`,
        {
            method: "POST",
            timeoutMs: 30000,

            body: {
                reason: normalizedReason,
                refundConfirmed,
                stockReturnConfirmed,

                confirmedPaymentIds:
                    normalizedIds
            }
        }
    )

    const cancellation =
        data.cancellation

    if (
        cancellation?.orderId !== orderId ||
        cancellation?.status !== "cancelled" ||
        !cancellation?.cancellationId ||
        cancellation?.environment !== "test" ||

        !Number.isSafeInteger(
            cancellation?.refundInCents
        ) ||

        cancellation.refundInCents <= 0
    ) {
        throw new Error(
            "Não foi possível confirmar a resposta do cancelamento."
        )
    }

    return data
}

// =====================================
// EXPORTAR API
// =====================================

const salesHistoryApi = {
    getHistory,
    getSummary,
    getReport,
    getSaleDetails,
    cancelSale
}

export default salesHistoryApi
