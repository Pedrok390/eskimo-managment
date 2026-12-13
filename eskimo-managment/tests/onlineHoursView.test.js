
import test from "node:test"
import assert from "node:assert/strict"

import {
    createInitialHours,
    normalizeHoursDraft,
    setDayClosed,
    validateHoursResponse,
    calculateClosureUntil,
    getOnlineStatusLabel,
    formatLocalDateTime
} from "../src/utils/onlineHoursView.js"

const STORE = "111111111111111111111111"

function response() {

    return {

        storeId: STORE,

        timeZone: "America/Sao_Paulo",

        revision: 1,

        settings: createInitialHours(),

        status: {

            configured: true,

            open: true,

            reason: "within_hours",

            timeZone: "America/Sao_Paulo",

            evaluatedAt: "2026-12-14T14:00:00.000Z"
        }
    }
}

test("Configuracao inicial preserva funcionamento anterior", () => {

    const settings = createInitialHours()

    assert.equal(settings.weekly.length, 7)

    for (const day of settings.weekly) {

        assert.equal(day.closed, false)
        assert.equal(day.opensAt, "00:00")
        assert.equal(day.closesAt, "24:00")
    }
})

test("Configuracao inicial possui objetos independentes", () => {

    const first = createInitialHours()
    const second = createInitialHours()

    first.weekly[0].opensAt = "11:00"

    assert.equal(second.weekly[0].opensAt, "00:00")
})

test("Fechar dia remove horarios anteriores", () => {

    const day = setDayClosed(
        createInitialHours().weekly[0],
        true
    )

    assert.deepEqual(day, {

        weekday: 1,
        closed: true,
        opensAt: null,
        closesAt: null
    })
})

test("Reabrir dia permite configurar novos horarios", () => {

    const day = setDayClosed({

        weekday: 1,
        closed: true,
        opensAt: null,
        closesAt: null

    }, false)

    assert.equal(day.closed, false)

    assert.equal(day.opensAt, "10:00")
    assert.equal(day.closesAt, "18:00")
})

test("Horario invertido rejeitado", () => {

    const settings = createInitialHours()

    settings.weekly[0].opensAt = "20:00"
    settings.weekly[0].closesAt = "10:00"

    assert.throws(
        () => normalizeHoursDraft(settings)
    )
})

test("Fechamento no final do dia aceito", () => {

    const settings = createInitialHours()

    assert.deepEqual(
        normalizeHoursDraft(settings),
        settings
    )
})

test("Data especial inexistente rejeitada", () => {

    const settings = createInitialHours()

    settings.exceptions.push({

        date: "2027-02-30",
        closed: true,
        opensAt: null,
        closesAt: null
    })

    assert.throws(
        () => normalizeHoursDraft(settings)
    )
})

test("Datas especiais duplicadas rejeitadas", () => {

    const settings = createInitialHours()

    const exception = {

        date: "2026-12-25",
        closed: true,
        opensAt: null,
        closesAt: null
    }

    settings.exceptions = [
        exception,
        { ...exception }
    ]

    assert.throws(
        () => normalizeHoursDraft(settings)
    )
})

test("Datas especiais ordenadas corretamente", () => {

    const settings = createInitialHours()

    settings.exceptions = [

        {
            date: "2027-01-01",
            closed: true,
            opensAt: null,
            closesAt: null
        },

        {
            date: "2026-12-25",
            closed: true,
            opensAt: null,
            closesAt: null
        }
    ]

    const normalized =
        normalizeHoursDraft(settings)

    assert.equal(
        normalized.exceptions[0].date,
        "2026-12-25"
    )
})

test("Resposta de outra unidade rejeitada", () => {

    assert.throws(
        () => validateHoursResponse(
            response(),
            "222222222222222222222222"
        )
    )
})

test("Revisao administrativa invalida rejeitada", () => {

    assert.throws(
        () => validateHoursResponse({
            ...response(),
            revision: -1
        }, STORE)
    )
})

test("Resposta valida preserva configuracao", () => {

    assert.deepEqual(
        validateHoursResponse(response(), STORE),
        response()
    )
})

test("Loja sem horario configurado permanece compativel", () => {

    const data = response()

    data.settings = null
    data.revision = 0

    data.status.configured = false
    data.status.reason = "not_configured"

    assert.equal(
        validateHoursResponse(data, STORE).settings,
        null
    )
})

test("Fechamento usa horario de referencia do servidor", () => {

    assert.equal(

        calculateClosureUntil(
            "2026-12-14T14:00:00.000Z",
            60
        ),

        "2026-12-14T15:00:00.000Z"
    )
})

test("Duracao nao permitida rejeitada", () => {

    assert.throws(
        () => calculateClosureUntil(
            "2026-12-14T14:00:00.000Z",
            -30
        )
    )
})

test("Fechamento manual recebe identificacao propria", () => {

    const result = getOnlineStatusLabel({

        open: false,

        reason: "manual_closed"
    })

    assert.equal(
        result.title,
        "Temporariamente fechada"
    )
})

test("Loja aberta recebe identificacao correta", () => {

    assert.equal(

        getOnlineStatusLabel({

            open: true,

            reason: "within_hours"

        }).tone,

        "open"
    )
})

test("Data apresentada no fuso de Sao Paulo", () => {

    assert.match(

        formatLocalDateTime(
            "2026-12-14T14:00:00.000Z"
        ),

        /11:00/
    )
})
