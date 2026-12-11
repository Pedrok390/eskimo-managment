import { useRef, useState } from "react"

import {
    loadFiscalCertificate,
    submitFiscalCertificate
} from "../../utils/settingsApi"

import {
    useSettingsData,
    useSettingsMutation
} from "../../utils/useSettingsRequest"

const MAX_FILE_SIZE = 64 * 1024

const STATUS_LABELS = {
    not_configured: "Não configurado",
    pending_verification: "Aguardando verificação",
    verified: "Verificado",
    revoked: "Revogado",
    disabled: "Desabilitado"
}

function formatDate(value) {
    if (!value) return "-"

    const date = new Date(value)

    return Number.isFinite(date.getTime())
        ? date.toLocaleString("pt-BR")
        : "-"
}

function validCertificate(record, storeId) {
    return Boolean(
        record &&
        String(record.storeId) === String(storeId) &&
        record.environment === "homologation" &&
        record.certificateType === "A1" &&
        typeof record.configured === "boolean" &&
        record.emissionEnabled === false &&
        (
            record.configured
                ? Number.isSafeInteger(record.revision) &&
                    record.revision >= 0 &&
                    Boolean(record.metadata)
                : record.revision === null
        )
    )
}

async function encodeCertificate(file) {
    const bytes = new Uint8Array(
        await file.arrayBuffer()
    )

    try {
        if (
            !bytes.length ||
            bytes.length > MAX_FILE_SIZE
        ) {
            throw new Error(
                "Arquivo de certificado invalido."
            )
        }

        let binary = ""

        for (const byte of bytes) {
            binary += String.fromCharCode(byte)
        }

        return btoa(binary)

    } finally {
        bytes.fill(0)
    }
}

export default function FiscalCertificate({
    store,
    issuerConfigured,
    busy,
    onBusyChange
}) {

    const {
        data,
        loading,
        error,
        reload,
        setData
    } = useSettingsData(
        loadFiscalCertificate,
        store._id
    )

    const [file, setFile] = useState(null)

    const [password, setPassword] =
        useState("")

    const [fileError, setFileError] =
        useState("")

    const fileInput = useRef(null)

    const mutation =
        useSettingsMutation(onBusyChange)

    const certificate = data?.certificate

    const valid = validCertificate(
        certificate,
        store._id
    )

    const disabled = busy || mutation.saving

    function clearCredentials() {
        setFile(null)
        setPassword("")

        if (fileInput.current) {
            fileInput.current.value = ""
        }
    }

    function handleFile(event) {
        const selected = event.target.files?.[0]

        setFile(null)
        setFileError("")
        mutation.clearMessages()

        if (!selected) return

        if (
            !/\.(pfx|p12)$/i.test(selected.name)
        ) {
            setFileError(
                "Selecione um certificado A1 no formato .pfx ou .p12."
            )

            event.target.value = ""

            return
        }

        if (
            selected.size === 0 ||
            selected.size > MAX_FILE_SIZE
        ) {
            setFileError(
                "O certificado deve possuir até 64 KB."
            )

            event.target.value = ""

            return
        }

        setFile(selected)
    }

    async function handleSubmit(event) {
        event.preventDefault()

        if (
            disabled ||
            !issuerConfigured ||
            !valid ||
            !file ||
            !password
        ) {
            return
        }

        if (
            password.includes("\0") ||
            new TextEncoder().encode(password).length > 256
        ) {
            setFileError("Senha invalida.")
            return
        }

        await mutation.run(async () => {

            let payload

            try {

                payload = {
                    pfxBase64: await encodeCertificate(file),

                    password,

                    expectedRevision:
                        certificate.configured
                            ? certificate.revision
                            : null
                }

                const response =
                    await submitFiscalCertificate(
                        store._id,
                        payload
                    )

                if (
                    !validCertificate(
                        response?.certificate,
                        store._id
                    ) ||
                    !response.certificate.configured
                ) {
                    throw new Error(
                        "Nao foi possivel confirmar o cadastro."
                    )
                }

                setData({
                    certificate: response.certificate
                })

            } finally {

                if (payload) {
                    payload.pfxBase64 = ""
                    payload.password = ""
                }

                clearCredentials()
            }

        }, "Certificado cadastrado com sucesso.")
    }

    return (
        <section className="settings__card equipment__form fiscal-certificate">

            <h2>Certificado digital A1</h2>

            <p className="settings__description">
                Certificado utilizado na assinatura dos documentos
                fiscais desta unidade.
            </p>

            <div className="settings__rule">
                <div>
                    <strong>Ambiente fiscal</strong>
                    <p>Emissão real desabilitada.</p>
                </div>

                <span className="settings__status settings__status--neutral">
                    Homologação
                </span>
            </div>

            {loading && (
                <p className="settings__notice">
                    Consultando certificado...
                </p>
            )}

            {!loading && (error || !valid) && (
                <>
                    <p className="settings__error" role="alert">
                        {error || "Resposta fiscal invalida."}
                    </p>

                    <button
                        type="button"
                        className="settings__button-secondary"
                        disabled={disabled}
                        onClick={reload}
                    >
                        Tentar novamente
                    </button>
                </>
            )}

            {!loading && !error && valid && (
                <>

                    <div className="settings__rule">
                        <div>
                            <strong>Situação do certificado</strong>

                            <p>
                                {certificate.configured
                                    ? "Certificado armazenado no sistema."
                                    : "Nenhum certificado cadastrado."}
                            </p>
                        </div>

                        <span className="settings__status settings__status--neutral">
                            {certificate.expired
                                ? "Expirado"
                                : STATUS_LABELS[certificate.status] ||
                                    "Situação desconhecida"}
                        </span>
                    </div>

                    {certificate.configured && (
                        <div className="fiscal-certificate__details">

                            <div className="settings__rule">
                                <div>
                                    <strong>Titular</strong>
                                    <p>
                                    {certificate.metadata?.subject || "-"}
                                </p>
                                </div>
                            </div>

                            <div className="settings__rule">
                                <div>
                                    <strong>Autoridade certificadora</strong>
                                    <p>
                                    {certificate.metadata?.issuer || "-"}
                                </p>
                                </div>
                            </div>

                            <div className="settings__rule">
                                <div>
                                    <strong>Início da validade</strong>
                                    <p>
                                    {formatDate(
                                        certificate.metadata?.validFrom
                                    )}
                                </p>
                                </div>
                            </div>

                            <div className="settings__rule">
                                <div>
                                    <strong>Vencimento</strong>
                                    <p>
                                    {formatDate(
                                        certificate.metadata?.validTo
                                    )}
                                </p>
                                </div>
                            </div>

                            <div className="settings__rule">
                                <div>
                                    <strong>Verificação fiscal</strong>
                                    <p>
                                    {certificate.registrationVerified
                                        ? "Verificado"
                                        : "Pendente"}
                                </p>
                                </div>
                            </div>

                            <div className="settings__rule">
                                <div>
                                    <strong>Última atualização</strong>
                                    <p>
                                    {formatDate(certificate.updatedAt)}
                                </p>
                                </div>
                            </div>

                        </div>
                    )}

                    {!issuerConfigured && (
                        <p className="settings__notice">
                            Salve os dados fiscais da empresa
                            antes de cadastrar o certificado.
                        </p>
                    )}

                    <form
                        className="equipment__form"
                        onSubmit={handleSubmit}
                    >

                        <h3 className="settings__section-title">
                            {certificate.configured
                                ? "Substituir certificado"
                                : "Cadastrar certificado"}
                        </h3>

                        <div className="equipment__fields">

                        <label>
                            Arquivo do certificado A1

                            <input
                                ref={fileInput}
                                type="file"
                                accept=".pfx,.p12"
                                onChange={handleFile}
                                disabled={disabled || !issuerConfigured}
                                required
                            />
                        </label>

                        <label>
                            Senha do certificado

                            <input
                                type="password"
                                value={password}
                                autoComplete="new-password"
                                maxLength={256}
                                required
                                disabled={disabled || !issuerConfigured}
                                onChange={event => {
                                    setPassword(event.target.value)
                                    setFileError("")
                                    mutation.clearMessages()
                                }}
                            />
                        </label>

                        </div>

                        <p className="equipment__hint">
                            O arquivo e a senha serão criptografados
                            pelo backend antes do armazenamento.
                            O certificado não será enviado à SEFAZ
                            durante este cadastro.
                        </p>

                        {certificate.configured && (
                            <p className="settings__notice">
                                O envio de um novo certificado
                                substituirá o cadastro desta unidade.
                            </p>
                        )}

                        {(fileError || mutation.error) && (
                            <p className="settings__error" role="alert">
                                {fileError || mutation.error}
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
                                disabled={disabled}
                                onClick={() => {
                                    clearCredentials()
                                    setFileError("")
                                    mutation.clearMessages()
                                    reload()
                                }}
                            >
                                Atualizar situação
                            </button>

                            <button
                                type="submit"
                                className="settings__button"
                                disabled={
                                    disabled ||
                                    !issuerConfigured ||
                                    !file ||
                                    !password
                                }
                            >
                                {mutation.saving
                                    ? "Salvando..."
                                    : certificate.configured
                                        ? "Substituir certificado"
                                        : "Cadastrar certificado"}
                            </button>

                        </footer>
                    </form>

                </>
            )}

        </section>
    )
}
