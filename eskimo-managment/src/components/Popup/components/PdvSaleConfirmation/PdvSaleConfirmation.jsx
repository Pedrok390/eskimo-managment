import { useState } from "react"

import Popup from "../../Popup"

// =====================================
// FORMATAÇÃO
// =====================================

function money(cents) {
    return (cents / 100).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    })
}

function formatCpf(value) {
    return String(value)
        .replace(/\D/g, "")
        .slice(0, 11)
        .replace(/^(\d{3})(\d)/, "$1.$2")
        .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
        .replace(/\.(\d{3})(\d)/, ".$1-$2")
}

// =====================================
// VALIDAR CPF
// =====================================

function isValidCpf(cpf) {
    if (
        !/^\d{11}$/.test(cpf) ||
        /^(\d)\1{10}$/.test(cpf)
    ) {
        return false
    }

    function calculateDigit(base) {
        let total = 0

        for (let index = 0; index < base.length; index++) {
            total += Number(base[index]) *
                (base.length + 1 - index)
        }

        const remainder = total % 11

        return remainder < 2
            ? 0
            : 11 - remainder
    }

    const base = cpf.slice(0, 9)
    const first = calculateDigit(base)
    const second = calculateDigit(base + first)

    return cpf.slice(9) === `${first}${second}`
}

// =====================================
// CONFIRMAÇÃO DEFINITIVA
// =====================================

export default function PdvSaleConfirmation({
    paymentReview,
    saleType,
    verified,
    onConfirm,
    onClosePopup
}) {
    const [identification, setIdentification] =
        useState("none")

    const [cpf, setCpf] =
        useState("")

    const [error, setError] =
        useState("")

    const fiscalSale = saleType === "fiscal"

    const includeCpf =
        fiscalSale && identification === "cpf"

    const normalizedCpf =
        cpf.replace(/\D/g, "")

    const validCpf =
        isValidCpf(normalizedCpf)

    const receivedInCents =
        (paymentReview?.payments || []).reduce(
            (total, payment) =>
                total + payment.receivedInCents,
            0
        )

    // =====================================
    // ALTERAR IDENTIFICAÇÃO
    // =====================================

    function changeIdentification(value) {
        setIdentification(value)
        setError("")

        if (value === "none") {
            setCpf("")
        }
    }

    // =====================================
    // CONFIRMAR VENDA
    // =====================================

    function handleSubmit(event) {
        event.preventDefault()

        if (!verified || !paymentReview) {
            return
        }

        if (includeCpf && !validCpf) {
            setError("Informe um CPF válido.")
            return
        }

        onConfirm(
            includeCpf
                ? normalizedCpf
                : null
        )
    }

    return (
        <Popup
            title="Confirmar venda de teste"
            size="small"
            onClosePopup={onClosePopup}
        >

            <form onSubmit={handleSubmit}>

                {/* RESUMO DA VENDA */}

                <div className="confirmation__value">
                    <span>Total da compra</span>

                    <strong>
                        {money(
                            paymentReview.totalInCents
                        )}
                    </strong>
                </div>

                <div className="confirmation__value">
                    <span>Valor recebido</span>

                    <strong>
                        {money(receivedInCents)}
                    </strong>
                </div>

                <div className="confirmation__value">
                    <span>Troco</span>

                    <strong>
                        {money(
                            paymentReview.changeInCents
                        )}
                    </strong>
                </div>

                {/* IDENTIFICAÇÃO FISCAL */}

                {fiscalSale && (

                    <fieldset className="pdv-fiscal-identification">

                        <legend>
                            Identificação do consumidor
                        </legend>

                        <label className="pdv-fiscal-identification__option">

                            <input
                                type="radio"
                                name="fiscalIdentification"
                                value="none"
                                checked={
                                    identification === "none"
                                }
                                disabled={!verified}
                                onChange={() =>
                                    changeIdentification("none")
                                }
                            />

                            Consumidor não identificado

                        </label>

                        <label className="pdv-fiscal-identification__option">

                            <input
                                type="radio"
                                name="fiscalIdentification"
                                value="cpf"
                                checked={
                                    identification === "cpf"
                                }
                                disabled={!verified}
                                onChange={() =>
                                    changeIdentification("cpf")
                                }
                            />

                            Incluir CPF na nota

                        </label>

                        {includeCpf && (

                            <label className="pdv-fiscal-identification__field">

                                CPF do consumidor

                                <input
                                    type="text"
                                    inputMode="numeric"
                                    autoComplete="off"
                                    maxLength={14}
                                    placeholder="000.000.000-00"
                                    value={cpf}
                                    disabled={!verified}
                                    required
                                    aria-invalid={
                                        normalizedCpf.length === 11 &&
                                        !validCpf
                                    }
                                    onChange={event => {
                                        setCpf(
                                            formatCpf(
                                                event.target.value
                                            )
                                        )

                                        setError("")
                                    }}
                                />

                                {normalizedCpf.length === 11 && (
                                    <small className={
                                        validCpf
                                            ? "pdv-fiscal-identification__valid"
                                            : "pdv-fiscal-identification__invalid"
                                    }>
                                        {validCpf
                                            ? "Dígitos verificadores válidos."
                                            : "CPF inválido."}
                                    </small>
                                )}

                            </label>

                        )}

                    </fieldset>

                )}

                {/* AVISOS */}

                <p className="payment-form__notice">
                    Ambiente de testes. Os pagamentos e a baixa
                    de estoque serão registrados, mas nenhuma
                    cobrança real ou NFC-e será emitida.
                </p>

                {error && (
                    <p className="pdv__error" role="alert">
                        {error}
                    </p>
                )}

                {/* AÇÕES */}

                <div className="confirmation__actions">

                    <button
                        type="button"
                        className="confirmation__cancel"
                        onClick={onClosePopup}
                    >
                        Voltar à venda
                    </button>

                    <button
                        type="submit"
                        className="confirmation__submit"
                        disabled={
                            !verified ||
                            (includeCpf && !validCpf)
                        }
                    >
                        Confirmar venda de teste
                    </button>

                </div>

            </form>

        </Popup>
    )
}