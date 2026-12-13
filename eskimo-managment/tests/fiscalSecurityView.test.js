import {

    advanceFiscalClock,

    estimateFiscalNow,

    displayFiscalCheck,

    isLegacyAutomaticCheck

} from "../src/utils/fiscalSecurityView.js"

import test from "node:test"
import assert from "node:assert/strict"

import {

    SECURITY_POLICY_VERSION,

    validSecurityEvidence,

    validSecurityAudit,

    validSecurityStatus,

    validSecureAutomaticAudit

} from "../src/utils/fiscalSecurityView.js"

// =====================================
// FIXTURES
// =====================================

const ROOT =
    "CAA53FC6091C6951887C976E378F6EF89AA6377C55D97B6475422B71ED7E9B17"

const STORE =
    "aaaaaaaaaaaaaaaaaaaaaaaa"

const NOW =
    Date.UTC(2026, 11, 13, 13, 0, 0)

function iso(time) {

    return new Date(time).toISOString()
}

function evidence(changes = {}) {

    return {

        policyVersion:
            SECURITY_POLICY_VERSION,

        chainVerified: true,

        revocationVerified: true,

        officialRootMatched: true,

        rootVersion: "v5",

        rootFingerprint256: ROOT,

        chainElements: 4,

        revocationMode: "Online",

        checkedAt: iso(NOW - 2000),

        ...changes
    }
}

function audit(changes = {}) {

    return {

        id: "b".repeat(24),

        storeId: STORE,

        performedBy: "c".repeat(24),

        kind: "automatic",

        outcome: "passed",

        issuerRevision: "a".repeat(64),

        certificateRevision: "b".repeat(64),

        environment: "homologation",

        documentModel: 65,

        ownershipVerified: true,

        serviceCode: 107,

        failureCode: null,

        evidenceAt: null,

        createdAt: iso(NOW - 1000),

        emissionEnabled: false,

        securityEvidence: evidence(),

        ...changes
    }
}

function status() {

    return {

        checkedAt: iso(NOW),

        checks: {

            automatic: {

                status: "passed",

                matchesCurrentSnapshot: true,

                latest: audit(),

                validity: {

                    state: "current",

                    current: true,

                    validUntil:
                        iso(
                            NOW - 2000 + 86400000
                        )
                }
            }
        }
    }
}

// =====================================
// VALIDAR EVIDENCIAS
// =====================================

test("Evidencia ICP-Brasil valida aceita", () => {

    assert.equal(

        validSecurityEvidence(

            evidence(),

            iso(NOW)
        ),

        true
    )
})

test("Evidencia com politica desconhecida rejeitada", () => {

    assert.equal(

        validSecurityEvidence(

            evidence({
                policyVersion: 0
            }),

            iso(NOW)
        ),

        false
    )
})

test("Resultados de seguranca negativos rejeitados", () => {

    for (const field of [

        "chainVerified",

        "revocationVerified",

        "officialRootMatched"

    ]) {

        assert.equal(

            validSecurityEvidence(

                evidence({
                    [field]: false
                }),

                iso(NOW)
            ),

            false
        )
    }
})

test("Raiz divergente rejeitada", () => {

    for (const changes of [

        {
            rootFingerprint256:
                "F".repeat(64)
        },

        {
            rootVersion: "v12"
        }

    ]) {

        assert.equal(

            validSecurityEvidence(

                evidence(changes),

                iso(NOW)
            ),

            false
        )
    }
})

test("Politica de revogacao insegura rejeitada", () => {

    assert.equal(

        validSecurityEvidence(

            evidence({
                revocationMode: "Offline"
            }),

            iso(NOW)
        ),

        false
    )
})

test("Evidencia com data posterior ao registro rejeitada", () => {

    assert.equal(

        validSecurityEvidence(

            evidence({
                checkedAt: iso(NOW + 1000)
            }),

            iso(NOW)
        ),

        false
    )
})

test("Campos desconhecidos na evidencia rejeitados", () => {

    assert.equal(

        validSecurityEvidence(

            evidence({
                password: "SECRET"
            }),

            iso(NOW)
        ),

        false
    )
})

test("Cadeia com quantidade invalida rejeitada", () => {

    for (const chainElements of [0, 1, 2.5, "4"]) {

        assert.equal(

            validSecurityEvidence(

                evidence({
                    chainElements
                }),

                iso(NOW)
            ),

            false
        )
    }
})

// =====================================
// HISTORICO E RESULTADOS NOVOS
// =====================================

test("Auditoria antiga pode permanecer no historico", () => {

    const record = audit({

        securityEvidence: null
    })

    assert.equal(

        validSecurityAudit(record),

        true
    )

    assert.equal(

        validSecurityAudit(record, true),

        false
    )
})

test("Nova verificacao com evidencia aprovada", () => {

    assert.equal(

        validSecureAutomaticAudit(

            audit(),

            STORE
        ),

        true
    )
})

test("Nova verificacao sem evidencia rejeitada", () => {

    assert.equal(

        validSecureAutomaticAudit(

            audit({
                securityEvidence: null
            }),

            STORE
        ),

        false
    )
})

test("Nova verificacao de outra unidade rejeitada", () => {

    assert.equal(

        validSecureAutomaticAudit(

            audit(),

            "d".repeat(24)
        ),

        false
    )
})

test("Auditoria de erro sem evidencia aceita", () => {

    const record = audit({

        outcome: "error",

        ownershipVerified: null,

        serviceCode: null,

        failureCode: "execution_failed",

        securityEvidence: null
    })

    assert.equal(

        validSecureAutomaticAudit(

            record,

            STORE
        ),

        true
    )
})

test("Conferencia manual nao pode receber evidencia", () => {

    assert.equal(

        validSecurityAudit(

            audit({
                kind: "registration_cisc"
            })
        ),

        false
    )
})

// =====================================
// VALIDADE ATUAL
// =====================================

test("Situacao vigente com evidencia valida aceita", () => {

    assert.equal(

        validSecurityStatus(status()),

        true
    )
})

test("Situacao vigente sem evidencia rejeitada", () => {

    const value = status()

    value.checks.automatic.latest.securityEvidence =
        null

    assert.equal(

        validSecurityStatus(value),

        false
    )
})

test("Aprovacao historica nao vigente aceita", () => {

    const value = status()

    const check = value.checks.automatic

    check.latest.securityEvidence = null

    check.validity = {

        state: "invalid_record",

        current: false,

        validUntil: null
    }

    assert.equal(

        validSecurityStatus(value),

        true
    )
})

test("Prazo superior a 24 horas rejeitado", () => {

    const value = status()

    value.checks.automatic.validity.validUntil =
        iso(NOW + 86400000)

    assert.equal(

        validSecurityStatus(value),

        false
    )
})

test("Prazo vencido nao pode permanecer vigente", () => {

    const value = status()

    value.checks.automatic.validity.validUntil =
        iso(NOW)

    assert.equal(

        validSecurityStatus(value),

        false
    )
})

test("Registro posterior a consulta rejeitado como vigente", () => {

    const value = status()

    value.checks.automatic.latest.createdAt =
        iso(NOW + 1000)

    assert.equal(

        validSecurityStatus(value),

        false
    )
})


// =====================================
// VALIDADE COM A PAGINA ABERTA
// =====================================

test("Horario estimado utiliza referencia do servidor", () => {

    const result = estimateFiscalNow(

        iso(NOW),

        {
            wall: 100000,
            monotonic: 500
        },

        {
            wall: 101000,
            monotonic: 1500
        }
    )

    assert.equal(
        result,
        NOW + 1000
    )
})

test("Ajuste regressivo do relogio nao prolonga validade", () => {

    const result = estimateFiscalNow(

        iso(NOW),

        {
            wall: 100000,
            monotonic: 500
        },

        {
            wall: 50000,
            monotonic: 2500
        }
    )

    assert.equal(
        result,
        NOW + 2000
    )
})

test("Tempo decorrido durante suspensao considerado", () => {

    const result = estimateFiscalNow(

        iso(NOW),

        {
            wall: 100000,
            monotonic: 500
        },

        {
            wall: 160000,
            monotonic: 1500
        }
    )

    assert.equal(
        result,
        NOW + 60000
    )
})

test("Referencia temporal invalida nao aprovada", () => {

    assert.equal(

        estimateFiscalNow(
            "INVALID",
            {},
            {}
        ),

        null
    )

    assert.equal(

        estimateFiscalNow(
            iso(NOW),
            null,
            null
        ),

        null
    )
})

test("Aprovacao permanece vigente antes do prazo", () => {

    const check =
        status().checks.automatic

    const result =
        displayFiscalCheck(
            check,
            NOW
        )

    assert.equal(
        result.validity.current,
        true
    )
})

test("Aprovacao vence mesmo sem nova resposta da API", () => {

    const check =
        status().checks.automatic

    const deadline =
        Date.parse(
            check.validity.validUntil
        )

    const result =
        displayFiscalCheck(
            check,
            deadline
        )

    assert.equal(
        result.validity.state,
        "expired"
    )

    assert.equal(
        result.validity.current,
        false
    )

    // A resposta original nao e modificada.

    assert.equal(
        check.validity.current,
        true
    )
})

test("Falha de referencia temporal remove aprovacao visual", () => {

    const result =
        displayFiscalCheck(

            status().checks.automatic,

            null
        )

    assert.equal(
        result.validity.state,
        "validity_unknown"
    )

    assert.equal(
        result.validity.current,
        false
    )
})

test("Auditoria historica sem evidencia identificada", () => {

    const check =
        status().checks.automatic

    check.latest.securityEvidence =
        null

    assert.equal(
        isLegacyAutomaticCheck(check),
        true
    )

    const result =
        displayFiscalCheck(
            check,
            NOW
        )

    assert.equal(
        result.validity.state,
        "invalid_record"
    )

    assert.equal(
        result.validity.current,
        false
    )
})

test("Conferencia manual tambem vence com pagina aberta", () => {

    const check = {

        status: "confirmed",

        matchesCurrentSnapshot: true,

        latest: {

            kind: "registration_cisc",

            outcome: "confirmed"
        },

        validity: {

            state: "current",

            current: true,

            validUntil: iso(NOW)
        }
    }

    const result =
        displayFiscalCheck(
            check,
            NOW
        )

    assert.equal(
        result.validity.state,
        "expired"
    )

    assert.equal(
        result.validity.current,
        false
    )
})

test("Prazo superior ao permitido nao recebe aprovacao visual", () => {

    const check =
        status().checks.automatic

    check.validity.validUntil =
        iso(NOW + 86400000 * 2)

    const result =
        displayFiscalCheck(
            check,
            NOW
        )

    assert.equal(
        result.validity.current,
        false
    )

    assert.equal(
        result.validity.state,
        "invalid_record"
    )
})


// =====================================
// RELOGIO NAO REGRESSIVO
// =====================================

test("Relogio fiscal nao retrocede apos ajuste regressivo", () => {

    const initial = advanceFiscalClock(

        null,

        {
            wall: 100000,
            monotonic: 1000
        }
    )

    const advanced = advanceFiscalClock(

        initial,

        {
            wall: 160000,
            monotonic: 2000
        }
    )

    const corrected = advanceFiscalClock(

        advanced,

        {
            wall: 101000,
            monotonic: 3000
        }
    )

    assert.equal(advanced.wall, 160000)

    assert.equal(corrected.wall, 161000)

    assert.ok(corrected.wall > advanced.wall)
})

test("Suspensao seguida de ajuste do relogio nao recupera aprovacao", () => {

    const check =
        status().checks.automatic

    const initial = advanceFiscalClock(

        null,

        {
            wall: 100000,
            monotonic: 1000
        }
    )

    const resumed = advanceFiscalClock(

        initial,

        {
            wall: 100000 + 86400000,
            monotonic: 2000
        }
    )

    const corrected = advanceFiscalClock(

        resumed,

        {
            wall: 101000,
            monotonic: 3000
        }
    )

    for (const clock of [resumed, corrected]) {

        const estimatedNow =
            estimateFiscalNow(

                iso(NOW),

                initial,

                clock
            )

        const result =
            displayFiscalCheck(
                check,
                estimatedNow
            )

        assert.equal(
            result.validity.state,
            "expired"
        )

        assert.equal(
            result.validity.current,
            false
        )
    }
})

test("Nova resposta do servidor permite nova referencia temporal", () => {

    const initial = advanceFiscalClock(

        null,

        {
            wall: 100000,
            monotonic: 1000
        }
    )

    const anchor = advanceFiscalClock(

        initial,

        {
            wall: 500000,
            monotonic: 2000
        }
    )

    const current = advanceFiscalClock(

        anchor,

        {
            wall: 501000,
            monotonic: 3000
        }
    )

    assert.equal(

        estimateFiscalNow(

            iso(NOW),

            anchor,

            current
        ),

        NOW + 1000
    )
})

test("Observacao anterior a consulta nao confirma validade", () => {

    assert.equal(

        estimateFiscalNow(

            iso(NOW),

            {
                wall: 100000,
                monotonic: 2000
            },

            {
                wall: 99000,
                monotonic: 1000
            }
        ),

        null
    )
})

test("Amostra temporal inconsistente rejeitada", () => {

    const initial = advanceFiscalClock(

        null,

        {
            wall: 100000,
            monotonic: 2000
        }
    )

    for (const sample of [

        null,

        {
            wall: NaN,
            monotonic: 3000
        },

        {
            wall: 101000,
            monotonic: 1000
        }

    ]) {

        assert.equal(

            advanceFiscalClock(
                initial,
                sample
            ),

            null
        )
    }
})

// =====================================
// COERENCIA DA APROVACAO VISUAL
// =====================================

test("Aprovacao sem auditoria nao permanece vigente", () => {

    const check =
        status().checks.automatic

    check.latest = null

    const result =
        displayFiscalCheck(
            check,
            NOW
        )

    assert.equal(
        result.validity.current,
        false
    )

    assert.equal(
        result.validity.state,
        "invalid_record"
    )
})

test("Cadastro divergente bloqueia aprovacao visual", () => {

    const check =
        status().checks.automatic

    check.matchesCurrentSnapshot = false

    const result =
        displayFiscalCheck(
            check,
            NOW
        )

    assert.equal(
        result.validity.current,
        false
    )
})

test("Conferencia manual negativa nao pode aparecer vigente", () => {

    const check = {

        status: "not_confirmed",

        matchesCurrentSnapshot: true,

        latest: {

            kind: "registration_cisc",

            outcome: "not_confirmed"
        },

        validity: {

            state: "current",

            current: true,

            validUntil:
                iso(NOW + 86400000)
        }
    }

    const result =
        displayFiscalCheck(
            check,
            NOW
        )

    assert.equal(
        result.validity.current,
        false
    )

    assert.equal(
        result.validity.state,
        "invalid_record"
    )
})
