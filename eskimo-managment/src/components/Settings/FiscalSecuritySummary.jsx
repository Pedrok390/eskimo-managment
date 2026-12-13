import {

    formatVerificationDate

} from "../../utils/fiscalVerificationView"

import {

    displayFiscalCheck,

    isLegacyAutomaticCheck,

    validSecurityEvidence

} from "../../utils/fiscalSecurityView"

// =====================================
// ITEM DE INFORMACAO
// =====================================

function SecurityItem({
    label,
    value
}) {

    return (

        <div className="fiscal-security-summary__item">

            <dt>{label}</dt>

            <dd>{value}</dd>

        </div>
    )
}

// =====================================
// DETALHES DA SEGURANCA FISCAL
// =====================================

export default function FiscalSecuritySummary({

    check,

    estimatedNow

}) {

    const displayed =
        displayFiscalCheck(
            check,
            estimatedNow
        )

    const record =
        displayed?.latest

    const evidence =
        record?.securityEvidence

    const current =

        displayed?.validity?.state === "current" &&

        displayed.validity.current === true

    const evidenceValid =

        validSecurityEvidence(

            evidence,

            record?.createdAt
        )

    let message

    if (!record) {

        message =
            "Nenhuma verificação automática foi registrada."

    } else if (isLegacyAutomaticCheck(displayed)) {

        message =
            "A verificação anterior foi realizada antes da política de segurança atual. Execute uma nova verificação fiscal."

    } else if (!evidenceValid) {

        message =
            "Não há evidência de segurança válida para esta verificação. Consulte o resultado registrado abaixo."

    } else if (!current) {

        message =
            "Os dados abaixo são históricos e não representam uma aprovação vigente."

    } else {

        message =
            "A última verificação atende à política de segurança fiscal em homologação."
    }

    const serviceStatus =

        record?.serviceCode === 107

            ? "Operacional (107)"

            : Number.isInteger(
                record?.serviceCode
            )

                ? "Não operacional (" +
                    record.serviceCode + ")"

                : "Não confirmada"

    const ownershipStatus =

        record?.ownershipVerified === true

            ? "Confirmada"

            : record?.ownershipVerified === false

                ? "Divergente"

                : "Não confirmada"

    return (

        <section

            className="fiscal-security-summary"

            aria-label="Segurança do certificado digital"

        >

            <header className="fiscal-security-summary__header">

                <h3>Segurança do certificado digital</h3>

                <span

                    className={

                        "fiscal-security-summary__badge" +

                        (

                            current && evidenceValid

                                ? " fiscal-security-summary__badge--valid"

                                : ""
                        )
                    }

                >

                    {current && evidenceValid

                        ? "Verificação vigente"

                        : "Sem aprovação vigente"}

                </span>

            </header>

            <p className="fiscal-security-summary__message">

                {message}

            </p>

            {evidenceValid && (

                <dl className="fiscal-security-summary__grid">

                    <SecurityItem
                        label="Titularidade"
                        value={ownershipStatus}
                    />

                    <SecurityItem
                        label="Cadeia de certificação"
                        value="Válida na última verificação"
                    />

                    <SecurityItem
                        label="Revogação"
                        value="Nenhum erro reportado"
                    />

                    <SecurityItem
                        label="Autoridade raiz"
                        value={
                            "ICP-Brasil " +
                            evidence.rootVersion
                        }
                    />

                    <SecurityItem
                        label="Comunicação SEFAZ"
                        value={serviceStatus}
                    />

                    <SecurityItem
                        label="Certificados na cadeia"
                        value={evidence.chainElements}
                    />

                    <SecurityItem
                        label="Política de segurança"
                        value={
                            "Versão " +
                            evidence.policyVersion
                        }
                    />

                    <SecurityItem
                        label="Ambiente"
                        value="Homologação"
                    />

                    <SecurityItem
                        label="Última validação de segurança"
                        value={
                            formatVerificationDate(
                                evidence.checkedAt
                            )
                        }
                    />

                    <SecurityItem
                        label="Prazo da verificação"
                        value={

                            displayed.validity?.validUntil

                                ? formatVerificationDate(
                                    displayed.validity.validUntil
                                )

                                : "Não vigente"
                        }
                    />

                </dl>

            )}

            <p className="fiscal-security-summary__notice">

                A verificação da revogação utiliza o mecanismo de validação do Windows, que pode reutilizar informações válidas em cache. Este resultado não habilita a emissão fiscal.

            </p>

        </section>
    )
}
