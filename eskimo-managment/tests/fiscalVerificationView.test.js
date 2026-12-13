import test from "node:test"
import assert from "node:assert/strict"

import {

    VERIFICATION_KINDS,

    validVerificationStatus,

    validVerificationHistory,

    validAutomaticAudit,

    validVerificationValidity,

    verificationDisplayStatus,

    nextVerificationRefreshDelay,

    buildManualVerificationPayload,

    validManualAudit,

    statusLabel,

    isPositiveStatus

} from "../src/utils/fiscalVerificationView.js"

const STORE = "aaaaaaaaaaaaaaaaaaaaaaaa"

function audit() {

    return {

        id: "bbbbbbbbbbbbbbbbbbbbbbbb",

        storeId: STORE,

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

        createdAt: new Date().toISOString(),

        emissionEnabled: false
    }
}

function fixture() {

    const checks = Object.fromEntries(

        VERIFICATION_KINDS.map(kind => [

            kind,

            {

                recorded: false,

                matchesCurrentSnapshot: false,

                status: "pending",

                validity: {

                    state: "pending",

                    current: false,

                    validUntil: null
                },

                latest: null
            }
        ])
    )

    checks.automatic = {

        recorded: true,

        matchesCurrentSnapshot: true,

        status: "passed",

        validity: {

            state: "current",

            current: true,

            validUntil: new Date(
                Date.now() + 86400000
            ).toISOString()
        },

        latest: audit()
    }

    return {

        storeId: STORE,

        environment: "homologation",

        documentModel: 65,

        issuerConfigured: true,

        certificateConfigured: true,

        issuerRevision: "a".repeat(64),

        certificateRevision: "b".repeat(64),

        checkedAt: new Date().toISOString(),

        checks,

        emissionEnabled: false,

        usableForEmission: false
    }
}

test("Resposta fiscal valida", () => {

    assert.equal(

        validVerificationStatus(
            fixture(),
            STORE
        ),

        true
    )
})

test("Resposta de outra unidade rejeitada", () => {

    assert.equal(

        validVerificationStatus(

            fixture(),

            "cccccccccccccccccccccccc"
        ),

        false
    )
})

test("Ambiente de producao rejeitado", () => {

    const value = fixture()

    value.environment = "production"

    assert.equal(

        validVerificationStatus(value, STORE),

        false
    )
})

test("Emissao habilitada rejeitada", () => {

    const value = fixture()

    value.emissionEnabled = true

    assert.equal(

        validVerificationStatus(value, STORE),

        false
    )
})

test("Aprovacao sem codigo 107 rejeitada", () => {

    const value = fixture()

    value.checks.automatic.latest.serviceCode = 108

    assert.equal(

        validVerificationStatus(value, STORE),

        false
    )
})

test("Snapshot divergente rejeitado como atual", () => {

    const value = fixture()

    value.certificateRevision = "f".repeat(64)

    assert.equal(

        validVerificationStatus(value, STORE),

        false
    )
})

test("Registro antigo pode ser apresentado", () => {

    const value = fixture()

    value.certificateRevision = "f".repeat(64)

    value.checks.automatic.matchesCurrentSnapshot = false

    value.checks.automatic.status = "outdated"

    value.checks.automatic.validity = {

        state: "outdated",

        current: false,

        validUntil: null
    }

    assert.equal(

        validVerificationStatus(value, STORE),

        true
    )
})

test("Conferencias pendentes aceitas", () => {

    const value = fixture()

    assert.equal(

        value.checks.registration_cisc.status,

        "pending"
    )

    assert.equal(

        validVerificationStatus(value, STORE),

        true
    )
})

test("Historico valido aceito", () => {

    const value = {

        storeId: STORE,

        limit: 20,

        emissionEnabled: false,

        history: [

            {

                ...audit(),

                matchesCurrentSnapshot: true
            }
        ]
    }

    assert.equal(

        validVerificationHistory(value, STORE),

        true
    )
})

test("Historico superior ao limite rejeitado", () => {

    const value = {

        storeId: STORE,

        limit: 20,

        emissionEnabled: false,

        history: Array.from(

            { length: 21 },

            () => ({

                ...audit(),

                matchesCurrentSnapshot: true
            })
        )
    }

    assert.equal(

        validVerificationHistory(value, STORE),

        false
    )
})

test("Historico de outra unidade rejeitado", () => {

    const value = {

        storeId: STORE,

        limit: 20,

        emissionEnabled: false,

        history: [

            {

                ...audit(),

                storeId: "cccccccccccccccccccccccc",

                matchesCurrentSnapshot: true
            }
        ]
    }

    assert.equal(

        validVerificationHistory(value, STORE),

        false
    )
})

test("Situacoes pendentes nao aparecem aprovadas", () => {

    assert.equal(isPositiveStatus("passed"), true)

    assert.equal(isPositiveStatus("confirmed"), true)

    assert.equal(isPositiveStatus("pending"), false)

    assert.equal(isPositiveStatus("outdated"), false)

    assert.equal(isPositiveStatus("error"), false)

    assert.equal(statusLabel("unknown"), "Situação desconhecida")
})


// =====================================
// VERIFICACAO AUTOMATICA
// =====================================

test("Resultado automatico valido aceito", () => {

    assert.equal(
        validAutomaticAudit(audit(), STORE),
        true
    )
})

test("Resultado de outra unidade rejeitado", () => {

    assert.equal(

        validAutomaticAudit(

            audit(),

            "cccccccccccccccccccccccc"
        ),

        false
    )
})

test("Resultado sem identificador rejeitado", () => {

    const record = audit()

    delete record.id

    assert.equal(
        validAutomaticAudit(record, STORE),
        false
    )
})

test("Resultado com emissao habilitada rejeitado", () => {

    const record = audit()

    record.emissionEnabled = true

    assert.equal(
        validAutomaticAudit(record, STORE),
        false
    )
})

test("Falha registrada pode ser apresentada", () => {

    const record = {

        ...audit(),

        outcome: "error",

        ownershipVerified: null,

        serviceCode: null,

        failureCode: "execution_failed"
    }

    assert.equal(
        validAutomaticAudit(record, STORE),
        true
    )
})

test("Aprovacao com codigo de falha rejeitada", () => {

    const record = {

        ...audit(),

        failureCode: "execution_failed"
    }

    assert.equal(
        validAutomaticAudit(record, STORE),
        false
    )
})

test("Titularidade divergente pode ser apresentada", () => {

    const record = {

        ...audit(),

        outcome: "ownership_mismatch",

        ownershipVerified: false,

        serviceCode: null
    }

    assert.equal(
        validAutomaticAudit(record, STORE),
        true
    )
})

test("Codigo de falha desconhecido rejeitado", () => {

    const record = {

        ...audit(),

        outcome: "error",

        ownershipVerified: null,

        serviceCode: null,

        failureCode: "UNKNOWN"
    }

    assert.equal(
        validAutomaticAudit(record, STORE),
        false
    )
})


// =====================================
// CONFERENCIAS MANUAIS
// =====================================

const MANUAL_NOW =
    new Date(2026, 0, 16, 12, 0).getTime()

function manualInput(changes = {}) {

    return {

        kind: "registration_cisc",

        outcome: "confirmed",

        evidenceLocal: "2026-01-15T10:30",

        attested: true,

        issuerRevision: "a".repeat(64),

        ...changes
    }
}

function manualPayload(changes = {}) {

    return buildManualVerificationPayload(
        manualInput(changes),
        MANUAL_NOW
    )
}

function manualAudit(payload = manualPayload()) {

    return {

        ...audit(),

        performedBy: "dddddddddddddddddddddddd",

        kind: payload.kind,

        outcome: payload.outcome,

        issuerRevision:
            payload.expectedIssuerRevision,

        certificateRevision: null,

        environment:
            payload.kind === "registration_cisc"
                ? null
                : payload.kind === "credential_homologation_ccc"
                    ? "homologation"
                    : "production",

        documentModel:
            payload.kind === "registration_cisc"
                ? null
                : 65,

        ownershipVerified: null,

        serviceCode: null,

        failureCode: null,

        evidenceAt: payload.evidenceAt,

        createdAt: new Date(MANUAL_NOW).toISOString()
    }
}

test("Payload manual valido", () => {

    assert.deepEqual(

        manualPayload(),

        {

            kind: "registration_cisc",

            outcome: "confirmed",

            evidenceAt:
                new Date(2026, 0, 15, 10, 30).toISOString(),

            expectedIssuerRevision:
                "a".repeat(64)
        }
    )
})

test("Credenciamentos manuais independentes", () => {

    for (const kind of [

        "credential_homologation_ccc",
        "credential_production_ccc"

    ]) {

        const payload = manualPayload({ kind })

        assert.equal(payload.kind, kind)

        assert.equal(
            validManualAudit(
                manualAudit(payload),
                STORE,
                payload
            ),
            true
        )
    }
})

test("Tipo automatico nao permitido manualmente", () => {

    assert.throws(() =>
        manualPayload({ kind: "automatic" })
    )
})

test("Confirmacao explicita obrigatoria", () => {

    assert.throws(() =>
        manualPayload({ attested: false })
    )
})

test("Resultado obrigatorio", () => {

    assert.throws(() =>
        manualPayload({ outcome: "" })
    )
})

test("Data inexistente rejeitada", () => {

    assert.throws(() =>
        manualPayload({
            evidenceLocal: "2026-02-30T10:30"
        })
    )
})

test("Data futura rejeitada", () => {

    assert.throws(() =>
        manualPayload({
            evidenceLocal: "2026-01-17T10:30"
        })
    )
})

test("Versao cadastral obrigatoria", () => {

    assert.throws(() =>
        manualPayload({ issuerRevision: "invalid" })
    )
})

test("Resposta manual valida aceita", () => {

    assert.equal(

        validManualAudit(
            manualAudit(),
            STORE,
            manualPayload()
        ),

        true
    )
})

test("Resultado manual divergente rejeitado", () => {

    const payload = manualPayload()

    for (const changes of [

        { issuerRevision: "f".repeat(64) },

        { outcome: "not_confirmed" },

        { evidenceAt: "2026-01-14T10:30:00.000Z" }

    ]) {

        assert.equal(

            validManualAudit(
                { ...manualAudit(payload), ...changes },
                STORE,
                payload
            ),

            false
        )
    }
})

test("Ambiente manual divergente rejeitado", () => {

    const payload = manualPayload({
        kind: "credential_production_ccc"
    })

    assert.equal(

        validManualAudit(

            {
                ...manualAudit(payload),
                environment: "homologation"
            },

            STORE,

            payload
        ),

        false
    )
})

test("Resposta manual inconsistente rejeitada", () => {

    const payload = manualPayload()

    for (const changes of [

        { storeId: "cccccccccccccccccccccccc" },

        { failureCode: "execution_failed" },

        { performedBy: null },

        { id: "invalid" },

        { emissionEnabled: true }

    ]) {

        assert.equal(

            validManualAudit(
                { ...manualAudit(payload), ...changes },
                STORE,
                payload
            ),

            false
        )
    }
})

test("Resultado nao confirmado pode ser registrado", () => {

    const payload = manualPayload({
        outcome: "not_confirmed"
    })

    assert.equal(

        validManualAudit(
            manualAudit(payload),
            STORE,
            payload
        ),

        true
    )
})


// =====================================
// VALIDADE TEMPORAL
// =====================================

test("Validade atual aceita", () => {

    const value = fixture()

    assert.equal(

        validVerificationStatus(value, STORE),

        true
    )

    assert.equal(

        verificationDisplayStatus(
            value.checks.automatic
        ),

        "passed"
    )
})

test("Resposta sem validade rejeitada", () => {

    const value = fixture()

    delete value.checks.automatic.validity

    assert.equal(

        validVerificationStatus(value, STORE),

        false
    )
})

test("Validade atual inconsistente rejeitada", () => {

    const value = fixture()

    value.checks.automatic.validity.current =
        false

    assert.equal(

        validVerificationStatus(value, STORE),

        false
    )
})

test("Prazo vencido nao aparece aprovado", () => {

    const value = fixture()

    value.checks.automatic.validity = {

        state: "expired",

        current: false,

        validUntil: value.checkedAt
    }

    assert.equal(

        validVerificationStatus(value, STORE),

        true
    )

    assert.equal(

        verificationDisplayStatus(
            value.checks.automatic
        ),

        "expired"
    )

    assert.equal(

        isPositiveStatus(
            verificationDisplayStatus(
                value.checks.automatic
            )
        ),

        false
    )
})

test("Prazo passado nao pode ser atual", () => {

    const value = fixture()

    value.checks.automatic.validity.validUntil =
        value.checkedAt

    assert.equal(

        validVerificationStatus(value, STORE),

        false
    )
})

test("Prazo futuro nao pode estar vencido", () => {

    const value = fixture()

    value.checks.automatic.validity.state =
        "expired"

    value.checks.automatic.validity.current =
        false

    assert.equal(

        validVerificationStatus(value, STORE),

        false
    )
})

test("Certificado invalido nao aparece aprovado", () => {

    const value = fixture()

    value.checks.automatic.validity = {

        state: "certificate_invalid",

        current: false,

        validUntil: null
    }

    assert.equal(

        validVerificationStatus(value, STORE),

        true
    )

    assert.equal(

        verificationDisplayStatus(
            value.checks.automatic
        ),

        "certificate_invalid"
    )
})

test("Resultado negativo nao pode ter validade positiva", () => {

    const value = fixture()

    value.checks.automatic.status =
        "service_unavailable"

    value.checks.automatic.latest.outcome =
        "service_unavailable"

    value.checks.automatic.latest.serviceCode =
        108

    assert.equal(

        validVerificationStatus(value, STORE),

        false
    )
})

test("Conferencia pendente nao pode estar atual", () => {

    const value = fixture()

    const check =
        value.checks.registration_cisc

    check.validity = {

        state: "current",

        current: true,

        validUntil: new Date(
            Date.now() + 86400000
        ).toISOString()
    }

    assert.equal(

        validVerificationValidity(

            "registration_cisc",

            check,

            value.checkedAt
        ),

        false
    )
})

test("Atualizacao automatica da tela respeita prazo", () => {

    const value = fixture()

    value.checks.automatic.validity.validUntil =
        new Date(

            Date.parse(value.checkedAt) + 60000

        ).toISOString()

    assert.equal(

        nextVerificationRefreshDelay(value),

        61000
    )
})

test("Validade desconhecida nao recebe aprovacao", () => {

    assert.equal(

        verificationDisplayStatus({

            status: "passed"
        }),

        "validity_unknown"
    )

    assert.equal(

        isPositiveStatus(
            "validity_unknown"
        ),

        false
    )
})
