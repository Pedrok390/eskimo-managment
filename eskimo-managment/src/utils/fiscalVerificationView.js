export const VERIFICATION_KINDS = Object.freeze([

    "automatic",

    "registration_cisc",

    "credential_homologation_ccc",

    "credential_production_ccc"
])

export const VERIFICATION_LABELS = Object.freeze({

    automatic:
        "Titularidade e comunicação com a SEFAZ",

    registration_cisc:
        "Situação cadastral — CISC",

    credential_homologation_ccc:
        "Credenciamento em homologação",

    credential_production_ccc:
        "Credenciamento em produção"
})

const STATUS_LABELS = Object.freeze({

    pending: "Pendente",

    passed: "Aprovada",

    confirmed: "Confirmado",

    not_confirmed: "Não confirmado",

    outdated: "Desatualizado",

    expired: "Prazo vencido",

    certificate_invalid: "Certificado inválido",

    invalid_record: "Registro inválido",

    invalid_timestamp: "Data inconsistente",

    validity_unknown: "Validade não confirmada",

    ownership_mismatch: "Titularidade divergente",

    service_unavailable: "SEFAZ indisponível",

    error: "Falha na verificação"
})

const AUTOMATIC_OUTCOMES = [

    "passed",

    "ownership_mismatch",

    "service_unavailable",

    "error"
]

const MANUAL_OUTCOMES = [

    "confirmed",

    "not_confirmed"
]

// =====================================
// VALIDAR DADOS RECEBIDOS
// =====================================

function validRevision(value) {

    return typeof value === "string" &&
        /^[a-f0-9]{64}$/.test(value)
}

function validDate(value) {

    return typeof value === "string" &&
        Number.isFinite(new Date(value).getTime())
}

function validAudit(record, storeId, kind) {

    if (
        !record ||

        String(record.storeId) !== String(storeId) ||

        record.kind !== kind ||

        !VERIFICATION_KINDS.includes(kind) ||

        record.emissionEnabled !== false ||

        !validRevision(record.issuerRevision) ||

        !validDate(record.createdAt)
    ) {
        return false
    }

    if (kind === "automatic") {

        if (
            record.environment !== "homologation" ||

            record.documentModel !== 65 ||

            !validRevision(
                record.certificateRevision
            ) ||

            !AUTOMATIC_OUTCOMES.includes(
                record.outcome
            )
        ) {
            return false
        }

        switch (record.outcome) {

            case "passed":

                return record.ownershipVerified === true &&
                    record.serviceCode === 107

            case "ownership_mismatch":

                return record.ownershipVerified === false &&
                    record.serviceCode === null

            case "service_unavailable":

                return record.ownershipVerified === true &&
                    Number.isInteger(record.serviceCode) &&
                    record.serviceCode >= 100 &&
                    record.serviceCode <= 999 &&
                    record.serviceCode !== 107

            case "error":

                return record.ownershipVerified === null &&
                    record.serviceCode === null

            default:

                return false
        }
    }

    if (
        !MANUAL_OUTCOMES.includes(record.outcome) ||

        record.certificateRevision !== null ||

        record.ownershipVerified !== null ||

        record.serviceCode !== null ||

        !validDate(record.evidenceAt)
    ) {
        return false
    }

    switch (kind) {

        case "registration_cisc":

            return record.environment === null &&
                record.documentModel === null

        case "credential_homologation_ccc":

            return record.environment === "homologation" &&
                record.documentModel === 65

        case "credential_production_ccc":

            return record.environment === "production" &&
                record.documentModel === 65

        default:

            return false
    }
}

// =====================================
// VALIDAR SITUACAO FISCAL
// =====================================

export function validVerificationStatus(
    verification,
    storeId
) {

    if (
        !verification ||

        String(verification.storeId) !== String(storeId) ||

        verification.environment !== "homologation" ||

        verification.documentModel !== 65 ||

        verification.emissionEnabled !== false ||

        verification.usableForEmission !== false ||

        typeof verification.issuerConfigured !== "boolean" ||

        typeof verification.certificateConfigured !== "boolean" ||

        !validDate(verification.checkedAt) ||

        !verification.checks
    ) {
        return false
    }

    if (
        verification.issuerConfigured
            ? !validRevision(verification.issuerRevision)
            : verification.issuerRevision !== null
    ) {
        return false
    }

    if (
        verification.certificateConfigured
            ? !validRevision(verification.certificateRevision)
            : verification.certificateRevision !== null
    ) {
        return false
    }

    if (
        verification.certificateConfigured &&
        !verification.issuerConfigured
    ) {
        return false
    }

    return VERIFICATION_KINDS.every(kind => {

        const check = verification.checks[kind]

        if (
            !check ||

            typeof check.recorded !== "boolean" ||

            typeof check.matchesCurrentSnapshot !== "boolean"
        ) {
            return false
        }

        if (
            !validVerificationValidity(
                kind,
                check,
                verification.checkedAt
            )
        ) {
            return false
        }

        if (!check.recorded) {

            return check.status === "pending" &&
                check.latest === null &&
                check.matchesCurrentSnapshot === false
        }

        if (
            !validAudit(
                check.latest,
                storeId,
                kind
            )
        ) {
            return false
        }

        if (!check.matchesCurrentSnapshot) {

            return check.status === "outdated"
        }

        if (
            check.latest.issuerRevision !==
                verification.issuerRevision
        ) {
            return false
        }

        if (
            kind === "automatic" &&

            check.latest.certificateRevision !==
                verification.certificateRevision
        ) {
            return false
        }

        return check.status === check.latest.outcome
    })
}

// =====================================
// VALIDAR HISTORICO
// =====================================

export function validVerificationHistory(
    response,
    storeId
) {

    return Boolean(

        response &&

        String(response.storeId) === String(storeId) &&

        response.emissionEnabled === false &&

        response.limit === 20 &&

        Array.isArray(response.history) &&

        response.history.length <= 20 &&

        response.history.every(record =>

            validAudit(
                record,
                storeId,
                record?.kind
            ) &&

            typeof record.matchesCurrentSnapshot === "boolean"
        )
    )
}

// =====================================
// FORMATAR INFORMACOES
// =====================================

export function statusLabel(status) {

    return STATUS_LABELS[status] ||
        "Situação desconhecida"
}

export function isPositiveStatus(status) {

    return ["passed", "confirmed"].includes(status)
}

export function formatVerificationDate(value) {

    if (!value) return "-"

    const date = new Date(value)

    return Number.isFinite(date.getTime())

        ? date.toLocaleString("pt-BR")

        : "-"
}

export function verificationDescription(kind) {

    switch (kind) {

        case "automatic":

            return "Último resultado da verificação do certificado e da comunicação com a SEFAZ."

        case "registration_cisc":

            return "Conferência manual do cadastro de contribuintes do ICMS."

        case "credential_homologation_ccc":

            return "Confirmação manual da habilitação para NFC-e no ambiente de testes."

        case "credential_production_ccc":

            return "Confirmação manual da habilitação para NFC-e no ambiente de produção."

        default:

            return ""
    }
}


// =====================================
// VALIDAR RESULTADO AUTOMATICO
// =====================================

export function validAutomaticAudit(record, storeId) {

    if (
        !validAudit(
            record,
            storeId,
            "automatic"
        ) ||

        typeof record.id !== "string" ||

        !/^[a-f0-9]{24}$/i.test(record.id) ||

        record.evidenceAt !== null
    ) {
        return false
    }

    if (record.outcome === "error") {

        return [

            "execution_failed",

            "snapshot_changed"

        ].includes(record.failureCode)
    }

    return record.failureCode === null
}


// =====================================
// CONFERENCIAS MANUAIS
// =====================================

export const MANUAL_VERIFICATION_KINDS = Object.freeze([
    "registration_cisc",
    "credential_homologation_ccc",
    "credential_production_ccc"
])

export function buildManualVerificationPayload({

    kind,
    outcome,
    evidenceLocal,
    attested,
    issuerRevision

}, now = Date.now()) {

    if (!MANUAL_VERIFICATION_KINDS.includes(kind)) {
        throw new Error(
            "Selecione o tipo de conferência."
        )
    }

    if (!MANUAL_OUTCOMES.includes(outcome)) {
        throw new Error(
            "Selecione o resultado da conferência."
        )
    }

    if (attested !== true) {
        throw new Error(
            "Confirme que realizou a conferência na fonte oficial."
        )
    }

    if (!validRevision(issuerRevision)) {
        throw new Error(
            "Atualize a situação fiscal antes de continuar."
        )
    }

    if (
        typeof evidenceLocal !== "string" ||

        !/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$/
            .test(evidenceLocal)
    ) {
        throw new Error(
            "Informe a data e a hora da conferência."
        )
    }

    const date = new Date(evidenceLocal)

    if (!Number.isFinite(date.getTime())) {
        throw new Error(
            "Data da conferência inválida."
        )
    }

    // Impedir datas inexistentes normalizadas
    // automaticamente pelo JavaScript.

    const pad = value =>
        String(value).padStart(2, "0")

    const reconstructed =
        String(date.getFullYear()).padStart(4, "0") +
        "-" + pad(date.getMonth() + 1) +
        "-" + pad(date.getDate()) +
        "T" + pad(date.getHours()) +
        ":" + pad(date.getMinutes())

    if (reconstructed !== evidenceLocal) {
        throw new Error(
            "Data da conferência inválida."
        )
    }

    if (
        !Number.isFinite(now) ||
        date.getTime() > now
    ) {
        throw new Error(
            "A data da conferência não pode estar no futuro."
        )
    }

    return {

        kind,

        outcome,

        evidenceAt: date.toISOString(),

        expectedIssuerRevision:
            issuerRevision
    }
}

// =====================================
// VALIDAR REGISTRO RETORNADO PELO BACKEND
// =====================================

export function validManualAudit(
    record,
    storeId,
    payload
) {

    if (
        !payload ||

        !MANUAL_VERIFICATION_KINDS.includes(
            payload.kind
        ) ||

        !validAudit(
            record,
            storeId,
            payload.kind
        )
    ) {
        return false
    }

    return (

        typeof record.id === "string" &&

        /^[a-f0-9]{24}$/i.test(record.id) &&

        typeof record.performedBy === "string" &&

        /^[a-f0-9]{24}$/i.test(record.performedBy) &&

        record.outcome === payload.outcome &&

        record.issuerRevision ===
            payload.expectedIssuerRevision &&

        record.evidenceAt === payload.evidenceAt &&

        record.failureCode === null &&

        new Date(record.evidenceAt).getTime() <=
            new Date(record.createdAt).getTime()
    )
}


// =====================================
// VALIDADE TEMPORAL DAS VERIFICACOES
// =====================================

const VALIDITY_STATES = Object.freeze([

    "current",

    "pending",

    "expired",

    "outdated",

    "not_approved",

    "certificate_invalid",

    "invalid_record",

    "invalid_timestamp"
])

export function validVerificationValidity(
    kind,
    check,
    checkedAt
) {

    if (
        !VERIFICATION_KINDS.includes(kind) ||
        !check ||
        !validDate(checkedAt)
    ) {
        return false
    }

    const validity = check.validity

    if (
        !validity ||

        !VALIDITY_STATES.includes(
            validity.state
        ) ||

        typeof validity.current !== "boolean" ||

        validity.current !==
            (validity.state === "current")
    ) {
        return false
    }

    const state = validity.state

    const positive =
        kind === "automatic"
            ? check.status === "passed"
            : check.status === "confirmed"

    // ---------------------------------
    // RESULTADOS AINDA NAO REGISTRADOS
    // ---------------------------------

    if (!check.recorded) {

        return state === "pending" &&

            validity.validUntil === null &&

            check.matchesCurrentSnapshot === false
    }

    // ---------------------------------
    // CADASTROS ALTERADOS
    // ---------------------------------

    if (!check.matchesCurrentSnapshot) {

        return state === "outdated" &&

            validity.validUntil === null
    }

    if (
        state === "pending" ||
        state === "outdated"
    ) {
        return false
    }

    // ---------------------------------
    // PRAZO DE ATUALIZACAO
    // ---------------------------------

    if (
        state === "current" ||
        state === "expired"
    ) {

        if (
            !positive ||
            !validDate(validity.validUntil)
        ) {
            return false
        }

        const deadline =
            Date.parse(validity.validUntil)

        const consultedAt =
            Date.parse(checkedAt)

        if (state === "current") {

            return deadline > consultedAt
        }

        return deadline <= consultedAt
    }

    // ---------------------------------
    // DEMAIS RESULTADOS
    // ---------------------------------

    if (validity.validUntil !== null) {
        return false
    }

    if (state === "certificate_invalid") {

        return kind === "automatic" &&
            positive
    }

    if (state === "not_approved") {

        return !positive
    }

    return [

        "invalid_record",

        "invalid_timestamp"

    ].includes(state)
}

// =====================================
// DEFINIR INDICADOR VISUAL ATUAL
// =====================================

export function verificationDisplayStatus(check) {

    const state = check?.validity?.state

    if (!VALIDITY_STATES.includes(state)) {

        return "validity_unknown"
    }

    if (state === "current") {

        return check.validity.current === true

            ? check.status

            : "validity_unknown"
    }

    if (state === "not_approved") {

        return isPositiveStatus(check.status)

            ? "validity_unknown"

            : check.status
    }

    return state
}

// =====================================
// ORIENTACOES PARA NOVA VERIFICACAO
// =====================================

export function verificationValidityMessage(
    kind,
    state
) {

    switch (state) {

        case "expired":

            return kind === "automatic"

                ? "O prazo de atualização terminou. Execute uma nova verificação fiscal."

                : "O prazo de atualização terminou. Realize uma nova consulta na fonte oficial."

        case "outdated":

            return "O cadastro fiscal ou o certificado foi alterado. É necessária uma nova verificação."

        case "certificate_invalid":

            return "Confira a validade e a situação do certificado digital cadastrado."

        case "invalid_record":
        case "invalid_timestamp":

            return "Não foi possível confirmar a validade deste registro."

        case "current":

            return "Verificação dentro do prazo interno de atualização."

        default:

            return ""
    }
}

// =====================================
// CALCULAR PROXIMA ATUALIZACAO DA TELA
// =====================================

export function nextVerificationRefreshDelay(
    verification
) {

    if (!validDate(verification?.checkedAt)) {
        return null
    }

    const consultedAt =
        Date.parse(verification.checkedAt)

    const deadlines = Object.values(
        verification.checks || {}
    )

        .filter(check =>

            check?.validity?.current === true &&

            validDate(
                check.validity.validUntil
            )
        )

        .map(check =>

            Date.parse(
                check.validity.validUntil
            ) - consultedAt
        )

        .filter(delay => delay > 0)

    if (!deadlines.length) {
        return null
    }

    // Limitar o temporizador a 24 horas.
    // Acrescentar pequena margem na virada
    // do prazo para evitar consultas antecipadas.

    return Math.min(

        24 * 60 * 60 * 1000,

        Math.min(...deadlines) + 1000
    )
}
