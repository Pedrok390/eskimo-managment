import FiscalSecuritySummary from "./FiscalSecuritySummary"

import {

    readFiscalClock,

    estimateFiscalNow,

    displayFiscalCheck,

    isLegacyAutomaticCheck

} from "../../utils/fiscalSecurityView"

import { useEffect, useState } from "react"

import settingsApi from "../../utils/settingsApi"
import FiscalManualVerification from "./FiscalManualVerification"

import {
    useSettingsData,
    useSettingsMutation
} from "../../utils/useSettingsRequest"

import {
    VERIFICATION_KINDS,
    VERIFICATION_LABELS,
    statusLabel,
    isPositiveStatus,
    formatVerificationDate,
    verificationDescription,
    verificationDisplayStatus,
    verificationValidityMessage as baseVerificationValidityMessage,
    nextVerificationRefreshDelay
} from "../../utils/fiscalVerificationView"

import {

    validSecureVerificationStatus as validVerificationStatus,

    validSecureVerificationHistory as validVerificationHistory,

    validSecureAutomaticAudit as validAutomaticAudit,

    validSecureManualAudit as validManualAudit

} from "../../utils/fiscalSecurityView"

// =====================================
// CONSULTAR DADOS SEM CACHE
// =====================================

async function loadVerification(storeId, signal) {

    const clockAnchor = readFiscalClock()

    const [status, history] = await Promise.all([

        settingsApi.getFiscalVerification(
            storeId,
            signal
        ),

        settingsApi.getFiscalVerificationHistory(
            storeId,
            signal
        )
    ])

    if (
        !validVerificationStatus(
            status?.verification,
            storeId
        ) ||

        !validVerificationHistory(
            history,
            storeId
        )
    ) {
        throw new Error(
            "Não foi possível validar a resposta das verificações fiscais."
        )
    }

    return {

        verification: status.verification,

        history: history.history,

        clockAnchor
    }
}

// =====================================
// INDICADOR DE SITUACAO
// =====================================

function VerificationBadge({ status }) {

    return (

        <span className={

            "settings__status" +

            (
                isPositiveStatus(status)

                    ? ""

                    : " settings__status--neutral"
            )
        }>

            {statusLabel(status)}

        </span>
    )
}

// =====================================
// RESUMO DE CADA VERIFICACAO
// =====================================

function VerificationCheckContent({

    kind,

    check

}) {

    const record = check.latest

    const displayStatus =
        verificationDisplayStatus(check)

    const validityMessage =
        verificationValidityMessage(
            kind,
            check.validity?.state
        )

    return (

        <div className="settings__rule">

            <div>

                <strong>
                    {VERIFICATION_LABELS[kind]}
                </strong>

                <p>
                    {verificationDescription(kind)}
                </p>

                {record && (

                    <>

                        <p>
                            Último registro:{" "}
                            {formatVerificationDate(
                                record.createdAt
                            )}
                        </p>

                        {kind === "automatic" &&

                            record.serviceCode !== null && (

                            <p>
                                Código SEFAZ:{" "}
                                {record.serviceCode}
                            </p>
                        )}

                        {record.evidenceAt && (

                            <p>
                                Data da conferência:{" "}
                                {formatVerificationDate(
                                    record.evidenceAt
                                )}
                            </p>
                        )}

                        {check.validity?.validUntil && (

                            <p>

                                Prazo de atualização:{" "}

                                {formatVerificationDate(
                                    check.validity.validUntil
                                )}

                            </p>
                        )}

                        {displayStatus !== check.status && (

                            <p>

                                Último resultado:{" "}

                                {statusLabel(check.status)}

                            </p>
                        )}

                        {validityMessage && (

                            <p className={

                                check.validity?.current

                                    ? "equipment__hint"

                                    : "settings__notice"
                            }>

                                {validityMessage}

                            </p>
                        )}

                    </>
                )}

            </div>

            <VerificationBadge
                status={displayStatus}
            />

        </div>
    )
}

// =====================================
// REGISTRO DO HISTORICO
// =====================================

function HistoryRecord({ record }) {

    return (

        <div className="settings__rule">

            <div>

                <strong>
                    {VERIFICATION_LABELS[record.kind]}
                </strong>

                <p>
                    {formatVerificationDate(
                        record.createdAt
                    )}
                </p>

                {record.serviceCode !== null && (

                    <p>
                        Código SEFAZ:{" "}
                        {record.serviceCode}
                    </p>
                )}

                <p>

                    {record.matchesCurrentSnapshot

                        ? "Vinculado ao cadastro atual"

                        : "Vinculado a uma versão anterior do cadastro"}

                </p>

                {record.failureCode === "snapshot_changed" && (

                    <p>
                        O cadastro foi alterado durante
                        a verificação.
                    </p>
                )}

                {record.failureCode === "execution_failed" && (

                    <p>
                        Não foi possível concluir
                        a verificação.
                    </p>
                )}

            </div>

            <VerificationBadge
                status={record.outcome}
            />

        </div>
    )
}

// =====================================
// INTERFACE PRINCIPAL
// =====================================


// =====================================
// ATUALIZAR RELOGIO DA INTERFACE
// =====================================

function useFiscalDisplayClock() {

    const [clock, setClock] =
        useState(readFiscalClock)

    useEffect(() => {

        const update = () => {

            setClock(
                readFiscalClock()
            )
        }

        const timer = window.setInterval(
            update,
            1000
        )

        window.addEventListener(
            "focus",
            update
        )

        document.addEventListener(
            "visibilitychange",
            update
        )

        return () => {

            window.clearInterval(timer)

            window.removeEventListener(
                "focus",
                update
            )

            document.removeEventListener(
                "visibilitychange",
                update
            )
        }

    }, [])

    return clock
}

// =====================================
// MENSAGENS DA POLITICA ATUAL
// =====================================

function verificationValidityMessage(check) {

    if (

        check?.validity?.state === "invalid_record" &&

        isLegacyAutomaticCheck(check)

    ) {

        return "Verificação histórica sem evidências da política de segurança atual. Execute uma nova verificação."
    }

    if (

        check?.validity?.state === "validity_unknown"

    ) {

        return "Não foi possível confirmar a validade atual. Atualize a situação fiscal."
    }

    return baseVerificationValidityMessage(
        check
    )
}

// =====================================
// VERIFICACAO COM VALIDADE LOCAL
// =====================================

function VerificationCheck({

    estimatedNow,

    ...props

}) {

    return (

        <VerificationCheckContent

            {...props}

            check={

                displayFiscalCheck(

                    props.check,

                    estimatedNow
                )
            }

        />
    )
}

export default function FiscalVerification({

    store,

    busy,

    onBusyChange

}) {

    const mutation =
        useSettingsMutation(onBusyChange)

    const {

        data,

        loading,

        error,

        reload

    } = useSettingsData(

        loadVerification,

        busy ? null : store._id
    )

    const verification = data?.verification

    const clock = useFiscalDisplayClock()

    const estimatedNow = error

        ? null

        : estimateFiscalNow(

            verification?.checkedAt,

            data?.clockAnchor,

            clock
        )

    const history = data?.history || []

    // Atualizar somente os registros do banco
    // quando algum prazo de atualizacao terminar.
    // Nunca executar uma nova consulta SEFAZ.

    useEffect(() => {

        if (
            busy ||
            loading ||
            mutation.saving ||
            !verification
        ) {
            return
        }

        const delay =
            nextVerificationRefreshDelay(
                verification
            )

        if (delay === null) {
            return
        }

        const timer = setTimeout(
            reload,
            delay
        )

        return () => clearTimeout(timer)

    }, [
        busy,
        loading,
        mutation.saving,
        verification,
        reload
    ])

    // =====================================
    // EXECUTAR VERIFICACAO AUTOMATICA
    // =====================================

    async function handleManualVerification(payload) {

        if (
            busy ||
            loading ||
            mutation.saving ||
            error ||
            !verification?.issuerConfigured
        ) {
            return
        }

        try {

            await mutation.run(async () => {

                if (
                    payload.expectedIssuerRevision !==
                        verification.issuerRevision
                ) {
                    throw new Error(
                        "Cadastro alterado. Atualize a situação fiscal."
                    )
                }

                const response =
                    await settingsApi.recordFiscalVerification(
                        store._id,
                        payload
                    )

                if (
                    !validManualAudit(
                        response?.audit,
                        store._id,
                        payload
                    )
                ) {
                    throw new Error(
                        "Não foi possível confirmar o registro. " +
                        "Consulte o histórico antes de repetir."
                    )
                }

                return response

            }, "Conferência manual registrada. Confira a situação e o histórico.")

        } finally {

            reload()
        }
    }

    async function handleAutomaticVerification() {

        if (
            busy ||
            loading ||
            mutation.saving ||
            error ||
            !verification?.issuerConfigured ||
            !verification?.certificateConfigured
        ) {
            return
        }

        try {

            await mutation.run(async () => {

                const response =
                    await settingsApi.runFiscalVerification(
                        store._id
                    )

                if (
                    !validAutomaticAudit(
                        response?.audit,
                        store._id
                    )
                ) {
                    throw new Error(
                        "Não foi possível confirmar o resultado. " +
                        "Atualize a situação antes de tentar novamente."
                    )
                }

                return response

            }, "Resultado registrado. Confira a situação e o histórico.")

        } finally {

            // Atualizar os registros sem repetir
            // automaticamente a consulta SEFAZ.

            reload()
        }
    }

    return (

        <div className="fiscal-verification">

            <section className="settings__card">

                <h2>Verificações fiscais</h2>

                {!loading && !busy && !error && verification && (

                    <FiscalSecuritySummary

                        check={
                            verification.checks.automatic
                        }

                        estimatedNow={
                            estimatedNow
                        }

                    />

                )}

                <p className="settings__description">

                    Acompanhe as verificações necessárias
                    para preparar esta unidade para a emissão
                    de NFC-e.

                </p>

                {(loading || busy) && (

                    <p className="settings__notice">

                        Consultando situação fiscal...

                    </p>
                )}

                {!loading && !busy && error && (

                    <p className="settings__error" role="alert">

                        {error}

                    </p>
                )}

                {!loading && !busy && verification && (

                    <>

                        {!verification.issuerConfigured && (

                            <p className="settings__notice">

                                Cadastre os dados fiscais
                                do estabelecimento.

                            </p>
                        )}

                        {!verification.certificateConfigured && (

                            <p className="settings__notice">

                                O certificado digital A1
                                ainda não está cadastrado.

                            </p>
                        )}

                        {VERIFICATION_KINDS.map(kind => (

                            <VerificationCheck
                                estimatedNow={estimatedNow}

                                key={kind}

                                kind={kind}

                                check={
                                    verification.checks[kind]
                                }

                            />
                        ))}

                        <div className="settings__rule">

                            <div>

                                <strong>Emissão de NFC-e</strong>

                                <p>

                                    A aprovação das verificações
                                    não habilita automaticamente
                                    a emissão de documentos fiscais.

                                </p>

                            </div>

                            <span className="settings__status settings__status--neutral">

                                Desabilitada

                            </span>

                        </div>

                        <p className="equipment__hint">

                            A validade é calculada pelo sistema
                            na última consulta dos registros.
                            Não representa uma consulta em
                            tempo real à SEFAZ.

                        </p>

                        <p className="equipment__hint">

                            Dados consultados em:{" "}

                            {formatVerificationDate(
                                verification.checkedAt
                            )}

                        </p>

                    </>
                )}

                {mutation.saving && (

                    <p className="settings__notice" role="status">

                        Operação fiscal em andamento...

                    </p>
                )}

                {mutation.error && (

                    <p className="settings__error" role="alert">

                        {mutation.error}{" "}

                        Consulte o histórico antes de repetir
                        a operação, pois ela pode ter sido
                        concluída pelo servidor.

                    </p>
                )}

                {mutation.success && (

                    <p className="settings__success" role="status">

                        {mutation.success}

                    </p>
                )}

                <footer className="settings__actions">

                    <button

                        type="button"

                        className="settings__button-secondary"

                        disabled={
                            busy ||
                            loading ||
                            mutation.saving
                        }

                        onClick={() => {

                            mutation.clearMessages()

                            reload()
                        }}

                    >

                        Atualizar situação

                    </button>

                    <button

                        type="button"

                        className="settings__button"

                        disabled={

                            busy ||

                            loading ||

                            mutation.saving ||

                            Boolean(error) ||

                            !verification?.issuerConfigured ||

                            !verification?.certificateConfigured
                        }

                        onClick={
                            handleAutomaticVerification
                        }

                    >

                        {mutation.saving

                            ? "Processando..."

                            : "Executar verificação fiscal"}

                    </button>

                </footer>

            </section>

            {!loading && !busy && verification?.issuerConfigured && (

                <FiscalManualVerification
                    key={verification.issuerRevision}
                    issuerRevision={verification.issuerRevision}
                    disabled={busy || mutation.saving}
                    onSubmit={handleManualVerification}
                />
            )}

            {!loading && !busy && verification && (

                <section className="settings__card">

                    <h2>Histórico de verificações fiscais</h2>

                    <p className="settings__description">

                        Últimos 20 registros de verificação
                        desta unidade. Os resultados históricos
                        não representam a validade atual
                        das verificações.

                    </p>

                    {!history.length && (

                        <p className="settings__notice">

                            Nenhuma verificação registrada.

                        </p>
                    )}

                    {history.map(record => (

                        <HistoryRecord

                            key={record.id}

                            record={record}

                        />
                    ))}

                </section>
            )}

        </div>
    )
}
