import { useState } from "react"

import {
    MANUAL_VERIFICATION_KINDS,
    VERIFICATION_LABELS,
    buildManualVerificationPayload
} from "../../utils/fiscalVerificationView"

// =====================================
// CONFERENCIA FISCAL MANUAL
// =====================================

export default function FiscalManualVerification({

    issuerRevision,
    disabled,
    onSubmit

}) {

    const [kind, setKind] = useState("")

    const [outcome, setOutcome] = useState("")

    const [evidenceLocal, setEvidenceLocal] =
        useState("")

    const [attested, setAttested] =
        useState(false)

    const [error, setError] = useState("")

    function clearConfirmation() {
        setAttested(false)
        setError("")
    }

    function handleSubmit(event) {

        event.preventDefault()

        if (disabled) return

        let payload

        try {

            payload = buildManualVerificationPayload({

                kind,
                outcome,
                evidenceLocal,
                attested,
                issuerRevision
            })

        } catch (error) {

            setError(error.message)
            return
        }

        setError("")

        onSubmit(payload)
    }

    return (

        <section className="settings__card">

            <h2>Conferência fiscal manual</h2>

            <p className="settings__description">

                Registre o resultado de uma consulta
                realizada nas fontes fiscais oficiais.

            </p>

            <form
                className="equipment__form"
                onSubmit={handleSubmit}
            >

                <div className="equipment__fields">

                    <label>

                        Tipo de conferência

                        <select
                            value={kind}
                            disabled={disabled}
                            required
                            onChange={event => {

                                setKind(event.target.value)
                                setOutcome("")
                                setEvidenceLocal("")
                                clearConfirmation()
                            }}
                        >

                            <option value="">
                                Selecionar
                            </option>

                            {MANUAL_VERIFICATION_KINDS.map(
                                value => (

                                    <option
                                        key={value}
                                        value={value}
                                    >
                                        {VERIFICATION_LABELS[value]}
                                    </option>
                                )
                            )}

                        </select>

                    </label>

                    <label>

                        Resultado

                        <select
                            value={outcome}
                            disabled={disabled}
                            required
                            onChange={event => {

                                setOutcome(event.target.value)
                                clearConfirmation()
                            }}
                        >

                            <option value="">
                                Selecionar
                            </option>

                            <option value="confirmed">
                                Confirmado
                            </option>

                            <option value="not_confirmed">
                                Não confirmado
                            </option>

                        </select>

                    </label>

                    <label>

                        Data e hora da consulta

                        <input
                            type="datetime-local"
                            value={evidenceLocal}
                            disabled={disabled}
                            required
                            onChange={event => {

                                setEvidenceLocal(
                                    event.target.value
                                )

                                clearConfirmation()
                            }}
                        />

                    </label>

                </div>

                <p className="equipment__hint">

                    Informe a data e a hora reais da consulta,
                    utilizando o horário local do computador.

                </p>

                {kind === "registration_cisc" && (

                    <p className="settings__notice">

                        Confira o CNPJ, a Inscrição Estadual,
                        a situação cadastral e os dados do
                        estabelecimento no CISC da SEFAZ-RJ.

                    </p>
                )}

                {kind === "credential_homologation_ccc" && (

                    <p className="settings__notice">

                        Confirme especificamente a habilitação
                        para NFC-e no ambiente de homologação.

                    </p>
                )}

                {kind === "credential_production_ccc" && (

                    <p className="settings__notice">

                        Confirme especificamente a habilitação
                        para NFC-e no ambiente de produção.
                        Este registro não habilita a emissão.

                    </p>
                )}

                {kind && kind !== "registration_cisc" && (

                    <p className="equipment__hint">

                        Se a consulta não identificar o ambiente,
                        não registre a habilitação como confirmada.

                    </p>
                )}

                <label className="fiscal-verification__attestation">

                    <input
                        type="checkbox"
                        checked={attested}
                        disabled={disabled}
                        required
                        onChange={event => {

                            setAttested(event.target.checked)
                            setError("")
                        }}
                    />

                    <span>

                        Confirmo que conferi os dados fiscais
                        salvos na fonte oficial e que o resultado
                        informado corresponde à consulta realizada.

                    </span>

                </label>

                <p className="equipment__hint">

                    O registro ficará vinculado ao responsável,
                    à unidade e à versão atual do cadastro fiscal.

                </p>

                {error && (

                    <p className="settings__error" role="alert">
                        {error}
                    </p>
                )}

                <footer className="settings__actions">

                    <button
                        type="submit"
                        className="settings__button"
                        disabled={
                            disabled ||
                            !kind ||
                            !outcome ||
                            !evidenceLocal ||
                            !attested
                        }
                    >

                        Registrar conferência

                    </button>

                </footer>

            </form>

        </section>
    )
}
