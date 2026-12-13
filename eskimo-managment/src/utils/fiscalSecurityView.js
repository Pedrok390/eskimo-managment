import {

    validVerificationStatus,

    validVerificationHistory,

    validAutomaticAudit,

    validManualAudit

} from "./fiscalVerificationView.js"

// =====================================
// POLITICA DE SEGURANCA
// =====================================

export const SECURITY_POLICY_VERSION = 1

const SECURITY_MAX_AGE =
    24 * 60 * 60 * 1000

const TRUSTED_ROOTS = Object.freeze({

    CAA53FC6091C6951887C976E378F6EF89AA6377C55D97B6475422B71ED7E9B17:
        "v5"
})

const EVIDENCE_FIELDS = Object.freeze([

    "policyVersion",

    "chainVerified",

    "revocationVerified",

    "officialRootMatched",

    "rootVersion",

    "rootFingerprint256",

    "chainElements",

    "revocationMode",

    "checkedAt"
])

// =====================================
// VALIDAR DATA RECEBIDA DO BACKEND
// =====================================

function timestamp(value) {

    if (typeof value !== "string") {

        return null
    }

    const time = Date.parse(value)

    if (!Number.isFinite(time)) {

        return null
    }

    if (new Date(time).toISOString() !== value) {

        return null
    }

    return time
}

// =====================================
// VALIDAR EVIDENCIA
// =====================================

export function validSecurityEvidence(
    evidence,
    createdAt
) {

    if (

        !evidence ||

        typeof evidence !== "object" ||

        Array.isArray(evidence) ||

        Object.keys(evidence).length !==
            EVIDENCE_FIELDS.length ||

        !EVIDENCE_FIELDS.every(field =>

            Object.hasOwn(evidence, field)
        )

    ) {

        return false
    }

    if (

        evidence.policyVersion !==
            SECURITY_POLICY_VERSION ||

        evidence.chainVerified !== true ||

        evidence.revocationVerified !== true ||

        evidence.officialRootMatched !== true ||

        evidence.revocationMode !== "Online" ||

        !Number.isInteger(evidence.chainElements) ||

        evidence.chainElements < 2 ||

        typeof evidence.rootFingerprint256 !== "string" ||

        !/^[A-F0-9]{64}$/.test(
            evidence.rootFingerprint256
        ) ||

        !Object.hasOwn(

            TRUSTED_ROOTS,

            evidence.rootFingerprint256
        ) ||

        TRUSTED_ROOTS[evidence.rootFingerprint256] !==
            evidence.rootVersion

    ) {

        return false
    }

    const checkedTime =
        timestamp(evidence.checkedAt)

    const recordTime =
        timestamp(createdAt)

    return (

        checkedTime !== null &&

        recordTime !== null &&

        checkedTime <= recordTime
    )
}

// =====================================
// VALIDAR EVIDENCIA DE AUDITORIA
// =====================================

export function validSecurityAudit(
    record,
    requireEvidence = false
) {

    if (

        !record ||

        typeof record !== "object" ||

        Array.isArray(record)

    ) {

        return false
    }

    const evidence =
        record.securityEvidence

    // Conferencias manuais e falhas
    // nao recebem evidencias positivas.

    if (

        record.kind !== "automatic" ||

        record.outcome === "error"

    ) {

        return evidence == null
    }

    // Auditorias anteriores permanecem
    // disponiveis para consulta historica.

    if (evidence == null) {

        return !requireEvidence
    }

    return validSecurityEvidence(

        evidence,

        record.createdAt
    )
}

// =====================================
// VALIDAR SITUACAO ATUAL
// =====================================

export function validSecurityStatus(verification) {

    const checkedAt =
        timestamp(verification?.checkedAt)

    if (

        checkedAt === null ||

        !verification.checks ||

        !verification.checks.automatic

    ) {

        return false
    }

    for (

        const [kind, check] of

        Object.entries(verification.checks)

    ) {

        if (

            !check ||

            !check.validity

        ) {

            return false
        }

        const latest = check.latest

        if (!latest) {

            if (

                check.validity.current === true ||

                check.validity.state === "current"

            ) {

                return false
            }

            continue
        }

        if (latest.kind !== kind) {

            return false
        }

        if (!validSecurityAudit(latest)) {

            return false
        }

        if (kind !== "automatic") {

            continue
        }

        if (

            !["current", "expired"].includes(
                check.validity.state
            ) &&

            check.validity.current !== true

        ) {

            continue
        }

        // Uma aprovacao atual ou vencida da
        // nova politica precisa de evidencia.

        if (

            latest.outcome !== "passed" ||

            !validSecurityAudit(latest, true)

        ) {

            return false
        }

        const securityTime =
            timestamp(
                latest.securityEvidence.checkedAt
            )

        const createdAt =
            timestamp(latest.createdAt)

        const deadline =
            timestamp(check.validity.validUntil)

        if (

            securityTime === null ||

            createdAt === null ||

            deadline === null ||

            createdAt > checkedAt ||

            deadline >
                securityTime + SECURITY_MAX_AGE

        ) {

            return false
        }

        if (check.validity.state === "current") {

            if (

                check.validity.current !== true ||

                deadline <= checkedAt

            ) {

                return false
            }

        } else if (

            check.validity.current !== false ||

            deadline > checkedAt

        ) {

            return false
        }
    }

    return true
}

// =====================================
// CONTRATO COMPLETO DA SITUACAO FISCAL
// =====================================

export function validSecureVerificationStatus(
    verification,
    storeId
) {

    return (

        validVerificationStatus(

            verification,

            storeId
        ) &&

        validSecurityStatus(
            verification
        )
    )
}

// =====================================
// CONTRATO COMPLETO DO HISTORICO
// =====================================

export function validSecureVerificationHistory(
    response,
    storeId
) {

    if (

        !validVerificationHistory(

            response,

            storeId
        )

    ) {

        return false
    }

    const records =
        Array.isArray(response)

            ? response

            : response?.history

    return (

        Array.isArray(records) &&

        records.every(record =>

            validSecurityAudit(record)
        )
    )
}

// =====================================
// RESULTADO DE NOVA VERIFICACAO
// =====================================

export function validSecureAutomaticAudit(
    record,
    storeId
) {

    return (

        validAutomaticAudit(

            record,

            storeId
        ) &&

        validSecurityAudit(

            record,

            true
        )
    )
}

// =====================================
// RESULTADO DE CONFERENCIA MANUAL
// =====================================

export function validSecureManualAudit(
    record,
    storeId,
    payload
) {

    return (

        validManualAudit(

            record,

            storeId,

            payload
        ) &&

        validSecurityAudit(record)
    )
}


// =====================================
// RELOGIO DA INTERFACE FISCAL
// =====================================

// =====================================
// CONTROLE DO TEMPO DECORRIDO
// =====================================

let fiscalClockState = null

export function advanceFiscalClock(
    previous,
    sample
) {

    if (

        !sample ||

        !Number.isFinite(sample.wall) ||

        !Number.isFinite(sample.monotonic) ||

        sample.monotonic < 0

    ) {

        return null
    }

    if (!previous) {

        return {

            rawWall: sample.wall,

            wall: sample.wall,

            monotonic: sample.monotonic
        }
    }

    if (

        !Number.isFinite(previous.rawWall) ||

        !Number.isFinite(previous.wall) ||

        !Number.isFinite(previous.monotonic) ||

        sample.monotonic < previous.monotonic

    ) {

        return null
    }

    // Considerar o maior intervalo decorrido
    // entre as duas ultimas observacoes.

    const elapsed = Math.max(

        0,

        sample.wall - previous.rawWall,

        sample.monotonic - previous.monotonic
    )

    const wall =
        previous.wall + elapsed

    if (!Number.isFinite(wall)) {

        return null
    }

    return {

        rawWall: sample.wall,

        wall,

        monotonic: sample.monotonic
    }
}

// =====================================
// RELOGIO COMPARTILHADO DA INTERFACE
// =====================================

export function readFiscalClock() {

    const next = advanceFiscalClock(

        fiscalClockState,

        {

            wall: Date.now(),

            monotonic: performance.now()
        }
    )

    if (!next) {

        return null
    }

    fiscalClockState = next

    return next
}

// =====================================
// ESTIMAR HORARIO DO SERVIDOR
// =====================================

export function estimateFiscalNow(
    serverCheckedAt,
    anchor,
    clock
) {

    const serverTime =
        timestamp(serverCheckedAt)

    if (

        serverTime === null ||

        !anchor ||

        !clock ||

        !Number.isFinite(anchor.wall) ||

        !Number.isFinite(anchor.monotonic) ||

        !Number.isFinite(clock.wall) ||

        !Number.isFinite(clock.monotonic) ||

        clock.monotonic < anchor.monotonic

    ) {

        return null
    }

    // Utilizar o horario do servidor
    // como referencia.
    //
    // Considerar o maior tempo decorrido
    // para evitar prolongar aprovacoes
    // por ajustes no relogio do computador.

    const elapsed = Math.max(

        0,

        clock.wall - anchor.wall,

        clock.monotonic - anchor.monotonic
    )

    const estimated =
        serverTime + elapsed

    return Number.isFinite(estimated)

        ? estimated

        : null
}

// =====================================
// IDENTIFICAR APROVACAO HISTORICA
// =====================================

export function isLegacyAutomaticCheck(check) {

    return Boolean(

        check?.latest?.kind === "automatic" &&

        check.latest.outcome === "passed" &&

        check.latest.securityEvidence == null
    )
}

// =====================================
// EVITAR APROVACAO VISUAL VENCIDA
// =====================================

export function displayFiscalCheck(
    check,
    estimatedNow
) {

    if (!check || !check.validity) {

        return check
    }

    const validity =
        check.validity

    if (

        validity.state !== "current" &&

        validity.current !== true

    ) {

        return check
    }

    const deadline =
        timestamp(validity.validUntil)

    // Sem referencia temporal confiavel,
    // nao apresentar aprovacao vigente.

    if (

        validity.state !== "current" ||

        validity.current !== true ||

        !Number.isFinite(estimatedNow) ||

        deadline === null

    ) {

        return {

            ...check,

            validity: {

                state: "validity_unknown",

                current: false,

                validUntil: null
            }
        }
    }

    // Uma aprovacao vigente precisa corresponder
    // ao registro e ao cadastro consultados.

    const record = check.latest

    const validOutcome = Boolean(

        record &&

        (

            (
                record.kind === "automatic" &&
                record.outcome === "passed"
            ) ||

            (
                [

                    "registration_cisc",

                    "credential_homologation_ccc",

                    "credential_production_ccc"

                ].includes(record.kind) &&

                record.outcome === "confirmed"
            )
        )
    )

    if (

        !validOutcome ||

        check.matchesCurrentSnapshot !== true ||

        check.status !== record.outcome

    ) {

        return {

            ...check,

            validity: {

                state: "invalid_record",

                current: false,

                validUntil: null
            }
        }
    }

    if (

        check.latest?.kind === "automatic" &&

        (

            check.latest.outcome !== "passed" ||

            !validSecurityAudit(
                check.latest,
                true
            ) ||

            deadline >
                timestamp(
                    check.latest.securityEvidence.checkedAt
                ) + SECURITY_MAX_AGE
        )

    ) {

        return {

            ...check,

            validity: {

                state: "invalid_record",

                current: false,

                validUntil: null
            }
        }
    }

    if (estimatedNow >= deadline) {

        return {

            ...check,

            validity: {

                state: "expired",

                current: false,

                validUntil:
                    validity.validUntil
            }
        }
    }

    return check
}
