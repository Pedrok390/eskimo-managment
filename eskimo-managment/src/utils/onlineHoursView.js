
export const TIME_ZONE = "America/Sao_Paulo"

export const WEEKDAYS = [
    "Segunda-feira",
    "Terca-feira",
    "Quarta-feira",
    "Quinta-feira",
    "Sexta-feira",
    "Sabado",
    "Domingo"
]

export const CLOSURE_DURATIONS = [
    [15, "15 minutos"],
    [30, "30 minutos"],
    [60, "1 hora"],
    [120, "2 horas"],
    [240, "4 horas"],
    [480, "8 horas"],
    [1440, "24 horas"]
]

const normalTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/

const formatter = new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIME_ZONE,
    dateStyle: "short",
    timeStyle: "short"
})

export function formatLocalDateTime(value) {

    const date = new Date(value)

    if (!value || !Number.isFinite(date.getTime())) {
        return "Horario indisponivel"
    }

    return formatter.format(date)
}

export function createInitialHours() {

    // Preservar o comportamento anterior da loja.
    // Nao gravar esta configuracao automaticamente.

    return {

        weekly: Array.from(
            { length: 7 },
            (_, index) => ({

                weekday: index + 1,
                closed: false,
                opensAt: "00:00",
                closesAt: "24:00"
            })
        ),

        exceptions: [],

        manualClosedUntil: null
    }
}

function validCivilDate(value) {

    if (
        typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) return false

    const date = new Date(value + "T00:00:00Z")

    return Number.isFinite(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
}

function normalizeInterval(day) {

    if (typeof day.closed !== "boolean") {
        throw new Error("Situacao do dia invalida.")
    }

    if (day.closed) {

        return {
            closed: true,
            opensAt: null,
            closesAt: null
        }
    }

    if (
        !normalTime.test(day.opensAt || "") ||
        !(
            normalTime.test(day.closesAt || "") ||
            day.closesAt === "24:00"
        ) ||
        day.opensAt >= day.closesAt
    ) {
        throw new Error(
            "Informe um horario de abertura anterior ao fechamento."
        )
    }

    return {
        closed: false,
        opensAt: day.opensAt,
        closesAt: day.closesAt
    }
}

export function setDayClosed(day, closed) {

    return {

        ...day,

        closed,

        opensAt: closed
            ? null
            : day.opensAt || "10:00",

        closesAt: closed
            ? null
            : day.closesAt || "18:00"
    }
}

export function normalizeHoursDraft(draft) {

    if (
        !draft ||
        !Array.isArray(draft.weekly) ||
        draft.weekly.length !== 7
    ) {
        throw new Error("A semana deve possuir sete dias.")
    }

    const weekdays = new Set()

    const weekly = draft.weekly.map(day => {

        if (
            !Number.isInteger(day.weekday) ||
            day.weekday < 1 ||
            day.weekday > 7 ||
            weekdays.has(day.weekday)
        ) {
            throw new Error("Dia da semana invalido ou duplicado.")
        }

        weekdays.add(day.weekday)

        return {
            weekday: day.weekday,
            ...normalizeInterval(day)
        }

    }).sort((a, b) => a.weekday - b.weekday)

    if (
        !Array.isArray(draft.exceptions) ||
        draft.exceptions.length > 366
    ) {
        throw new Error("Quantidade de datas especiais invalida.")
    }

    const dates = new Set()

    const exceptions = draft.exceptions.map(day => {

        if (!validCivilDate(day.date)) {
            throw new Error("Informe uma data especial valida.")
        }

        if (dates.has(day.date)) {
            throw new Error("Existem datas especiais duplicadas.")
        }

        dates.add(day.date)

        return {
            date: day.date,
            ...normalizeInterval(day)
        }

    }).sort((a, b) => a.date.localeCompare(b.date))

    const manualClosedUntil = draft.manualClosedUntil

    if (manualClosedUntil !== null) {

        const date = new Date(manualClosedUntil)

        if (
            typeof manualClosedUntil !== "string" ||
            !Number.isFinite(date.getTime()) ||
            date.toISOString() !== manualClosedUntil
        ) {
            throw new Error("Fechamento temporario invalido.")
        }
    }

    return {
        weekly,
        exceptions,
        manualClosedUntil
    }
}

export function validateHoursResponse(data, storeId) {

    if (
        !data ||
        data.storeId !== storeId ||
        data.timeZone !== TIME_ZONE ||
        !Number.isSafeInteger(data.revision) ||
        data.revision < 0 ||
        !data.status ||
        data.status.timeZone !== TIME_ZONE ||
        typeof data.status.open !== "boolean" ||
        typeof data.status.configured !== "boolean" ||
        typeof data.status.reason !== "string" ||
        typeof data.status.evaluatedAt !== "string" ||
        !Number.isFinite(
            Date.parse(data.status.evaluatedAt)
        ) ||
        !Object.hasOwn(data, "settings") ||
        data.status.configured !== (data.settings !== null)
    ) {
        throw new Error(
            "Resposta de horarios da unidade invalida."
        )
    }

    return {

        ...data,

        settings: data.settings === null
            ? null
            : normalizeHoursDraft(data.settings)
    }
}

export function calculateClosureUntil(evaluatedAt, minutes) {

    if (
        !CLOSURE_DURATIONS.some(
            ([value]) => value === minutes
        )
    ) {
        throw new Error("Duracao de fechamento invalida.")
    }

    const timestamp = Date.parse(evaluatedAt)

    if (!Number.isFinite(timestamp)) {
        throw new Error("Horario do servidor indisponivel.")
    }

    return new Date(
        timestamp + minutes * 60000
    ).toISOString()
}

export function getOnlineStatusLabel(status) {

    if (status.reason === "not_configured") {

        return {
            title: "Horario ainda nao configurado",
            description: "A loja permanece aceitando pedidos.",
            tone: "warning"
        }
    }

    if (status.reason === "manual_closed") {

        return {
            title: "Temporariamente fechada",
            description: "Existe uma suspensao manual ativa.",
            tone: "closed"
        }
    }

    if (status.reason === "invalid_configuration") {

        return {
            title: "Configuracao invalida",
            description: "Revise os horarios da unidade.",
            tone: "closed"
        }
    }

    if (status.open) {

        return {
            title: "Loja aberta",
            description: "Dentro do horario programado.",
            tone: "open"
        }
    }

    return {
        title: "Loja fechada",
        description: status.reason === "closed_day"
            ? "Sem funcionamento nesta data."
            : "Fora do horario de funcionamento.",
        tone: "closed"
    }
}
