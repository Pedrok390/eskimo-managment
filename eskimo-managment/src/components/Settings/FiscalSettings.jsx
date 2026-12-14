import FiscalCertificate from "./FiscalCertificate"
import FiscalVerification from "./FiscalVerification"
import {
    useEffect,
    useRef,
    useState
} from "react"

import settingsApi from "../../utils/settingsApi"

import {
    useSettingsData
} from "../../utils/useSettingsRequest"

// =====================================
// REGIMES TRIBUTÁRIOS
// =====================================

const TAX_REGIMES = [
    {
        value: "1",
        title: "Simples Nacional"
    },
    {
        value: "2",
        title: "Simples Nacional — excesso de sublimite"
    },
    {
        value: "3",
        title: "Regime Normal"
    },
    {
        value: "4",
        title: "Microempreendedor Individual — MEI"
    }
]

// =====================================
// ESTRUTURA DO FORMULÁRIO
// =====================================

function buildForm(settings) {
    const issuer = settings?.issuer
    const address = issuer?.address

    return {
        legalName: issuer?.legalName || "",
        tradeName: issuer?.tradeName || "",
        cnpj: issuer?.cnpj || "",

        stateRegistration:
            issuer?.stateRegistration || "",

        taxRegime:
            issuer?.taxRegime
                ? String(issuer.taxRegime)
                : "",

        address: {
            street: address?.street || "",
            number: address?.number || "",
            complement: address?.complement || "",
            neighborhood: address?.neighborhood || "",
            city: address?.city || "",
            cityCode: address?.cityCode || "",
            state: "RJ",
            zipCode: address?.zipCode || ""
        }
    }
}

// =====================================
// NORMALIZAR CNPJ
// =====================================

function normalizeCnpj(value) {
    return value
        .toUpperCase()
        .replace(/[.\s/-]/g, "")
}

// =====================================
// PREPARAR DADOS PARA ENVIO
// =====================================

function buildPayload(form) {
    return {
        legalName: form.legalName.trim(),

        tradeName: form.tradeName.trim(),

        cnpj: normalizeCnpj(form.cnpj),

        stateRegistration:
            form.stateRegistration
                .replace(/[.\-\s]/g, ""),

        taxRegime: Number(form.taxRegime),

        address: {
            street: form.address.street.trim(),

            number: form.address.number.trim(),

            complement:
                form.address.complement.trim(),

            neighborhood:
                form.address.neighborhood.trim(),

            city: form.address.city.trim(),

            cityCode: form.address.cityCode.trim(),

            state: "RJ",

            zipCode:
                form.address.zipCode
                    .replace(/[-\s]/g, "")
        }
    }
}

// =====================================
// VALIDAR RESPOSTA
// =====================================

function isValidResponse(settings, storeId) {
    return (
        settings &&
        String(settings.storeId) === String(storeId) &&
        settings.documentModel === 65 &&
        settings.environment === "homologation" &&
        settings.emissionEnabled === false &&
        typeof settings.configured === "boolean" &&
        typeof settings.registrationVerified === "boolean" &&
        typeof settings.certificateConfigured === "boolean" &&
        (
            settings.configured
                ? Boolean(settings.issuer?.cnpj)
                : settings.issuer === null
        )
    )
}

// =====================================
// CAMPO DE FORMULÁRIO
// =====================================

function FiscalField({
    label,
    value,
    onChange,
    disabled,
    required = true,
    maxLength = 60,
    placeholder,
    inputMode = "text",
    readOnly = false
}) {
    return (
        <label>

            {label}
            {required && " *"}

            <input
                type="text"
                value={value}
                onChange={event =>
                    onChange?.(event.target.value)
                }
                disabled={disabled}
                required={required}
                readOnly={readOnly}
                maxLength={maxLength}
                placeholder={placeholder}
                inputMode={inputMode}
                autoComplete="off"
            />

        </label>
    )
}

// =====================================
// STATUS FISCAL
// =====================================

function FiscalStatus({ settings }) {
    return (
        <section className="settings__card">

            <h2>Situação fiscal</h2>

            <p className="settings__description">
                Acompanhe a preparação desta unidade
                para a emissão de documentos fiscais.
            </p>

            <div className="settings__rule">

                <div>
                    <strong>Documento fiscal</strong>

                    <p>
                        Nota Fiscal de Consumidor Eletrônica
                    </p>
                </div>

                <span className="settings__status">
                    Modelo 65
                </span>

            </div>

            <div className="settings__rule">

                <div>
                    <strong>Ambiente</strong>

                    <p>
                        Configuração destinada à futura
                        integração de testes.
                    </p>
                </div>

                <span className={
                    "settings__status " +
                    "settings__status--neutral"
                }>
                    Homologação
                </span>

            </div>

            <div className="settings__rule">

                <div>
                    <strong>Cadastro do emitente</strong>

                    <p>
                        Dados fiscais do estabelecimento.
                    </p>
                </div>

                <span className={
                    "settings__status" +
                    (
                        settings.configured
                            ? ""
                            : " settings__status--neutral"
                    )
                }>
                    {settings.configured
                        ? "Cadastrado"
                        : "Pendente"}
                </span>

            </div>

            <div className="settings__rule">

                <div>
                    <strong>Validação cadastral</strong>

                    <p>
                        Confirmação junto aos órgãos fiscais.
                    </p>
                </div>

                <span className={
                    "settings__status " +
                    "settings__status--neutral"
                }>
                    Consulte as verificações abaixo
                </span>

            </div>

            <div className="settings__rule">

                <div>
                    <strong>Certificado digital</strong>

                    <p>
                        Necessário para assinatura dos
                        documentos fiscais.
                    </p>
                </div>

                <span className={
                    "settings__status " +
                    "settings__status--neutral"
                }>
                    Consulte o cadastro abaixo
                </span>

            </div>

            <div className="settings__rule">

                <div>
                    <strong>Emissão de NFC-e</strong>

                    <p>
                        Será habilitada somente após
                        a validação da integração fiscal.
                    </p>
                </div>

                <span className={
                    "settings__status " +
                    "settings__status--neutral"
                }>
                    Desabilitada
                </span>

            </div>

        </section>
    )
}

// =====================================
// FORMULÁRIO FISCAL
// =====================================

function FiscalSettingsForm({
    store,
    settings,
    busy,
    onBusyChange,
    onSaved
}) {
    const [original, setOriginal] =
        useState(() => buildForm(settings))

    const [form, setForm] =
        useState(() => buildForm(settings))

    const [saving, setSaving] =
        useState(false)

    const [error, setError] =
        useState("")

    const [success, setSuccess] =
        useState("")

    const runningRef = useRef(false)
    const mountedRef = useRef(false)

    const disabled = busy || saving

    const hasChanges =
        JSON.stringify(form) !==
        JSON.stringify(original)

    useEffect(() => {
        mountedRef.current = true

        return () => {
            mountedRef.current = false
        }
    }, [])

    // =====================================
    // ALTERAR CAMPOS
    // =====================================

    function updateField(field, value) {
        setForm(current => ({
            ...current,
            [field]: value
        }))

        setError("")
        setSuccess("")
    }

    function updateAddress(field, value) {
        setForm(current => ({
            ...current,

            address: {
                ...current.address,
                [field]: value
            }
        }))

        setError("")
        setSuccess("")
    }

    // =====================================
    // DESCARTAR ALTERAÇÕES
    // =====================================

    function handleReset() {
        if (disabled || runningRef.current) return

        setForm(original)

        setError("")
        setSuccess("")
    }

    // =====================================
    // SALVAR CONFIGURAÇÕES
    // =====================================

    async function handleSubmit(event) {
        event.preventDefault()

        if (
            disabled ||
            runningRef.current ||
            !hasChanges
        ) {
            return
        }

        const payload = buildPayload(form)

        setError("")
        setSuccess("")

        if (
            !/^[A-Z0-9]{12}[0-9]{2}$/
                .test(payload.cnpj)
        ) {
            setError(
                "Informe um CNPJ com formato válido."
            )

            return
        }

        if (
            !/^[0-9]{8}$/
                .test(payload.stateRegistration)
        ) {
            setError(
                "A Inscrição Estadual do RJ deve conter 8 dígitos."
            )

            return
        }

        if (
            !TAX_REGIMES.some(
                regime =>
                    Number(regime.value) === payload.taxRegime
            )
        ) {
            setError(
                "Selecione o regime tributário."
            )

            return
        }

        if (
            !/^33[0-9]{5}$/
                .test(payload.address.cityCode)
        ) {
            setError(
                "Informe o código IBGE do município do RJ."
            )

            return
        }

        if (
            !/^[0-9]{8}$/
                .test(payload.address.zipCode)
        ) {
            setError(
                "O CEP deve conter 8 dígitos."
            )

            return
        }

        const operationToken =
            sessionStorage.getItem("jwt")

        runningRef.current = true

        setSaving(true)
        onBusyChange?.(true)

        try {
            const response =
                await settingsApi.updateFiscalSettings(
                    store._id,
                    payload
                )

            const saved = response?.settings

            if (
                !isValidResponse(saved, store._id) ||
                !saved.configured
            ) {
                throw new Error(
                    "Não foi possível confirmar o cadastro salvo. " +
                    "Consulte novamente as configurações."
                )
            }

            if (
                !mountedRef.current ||
                operationToken !== sessionStorage.getItem("jwt")
            ) {
                return
            }

            const normalized = buildForm(saved)

            setOriginal(normalized)
            setForm(normalized)

            onSaved(response)

            setSuccess(
                "Configurações fiscais salvas com sucesso."
            )

        } catch (error) {
            if (
                !mountedRef.current ||
                operationToken !== sessionStorage.getItem("jwt")
            ) {
                return
            }

            setError(
                error.status
                    ? error.message
                    : "Não foi possível confirmar o resultado. " +
                      "Consulte novamente o cadastro antes de salvar."
            )

        } finally {
            runningRef.current = false

            if (mountedRef.current) {
                setSaving(false)
                onBusyChange?.(false)
            }
        }
    }

    // =====================================
    // INTERFACE
    // =====================================

    return (
        <form
            className="settings__form"
            onSubmit={handleSubmit}
        >

            {/* IDENTIFICAÇÃO DO EMITENTE */}

            <section className={
                "settings__card equipment__form"
            }>

                <h2>Identificação do emitente</h2>

                <p className="settings__description">
                    Informe os dados fiscais oficiais
                    da unidade {store.name}.
                </p>

                <div className="equipment__fields">

                    <FiscalField
                        label="Razão social"
                        value={form.legalName}
                        disabled={disabled}
                        onChange={value =>
                            updateField("legalName", value)
                        }
                    />

                    <FiscalField
                        label="Nome fantasia"
                        value={form.tradeName}
                        required={false}
                        disabled={disabled}
                        onChange={value =>
                            updateField("tradeName", value)
                        }
                    />

                    <FiscalField
                        label="CNPJ"
                        value={form.cnpj}
                        maxLength={18}
                        placeholder="XX.XXX.XXX/XXXX-XX"
                        disabled={disabled}
                        onChange={value =>
                            updateField(
                                "cnpj",
                                value.toUpperCase()
                            )
                        }
                    />

                    <FiscalField
                        label="Inscrição Estadual"
                        value={form.stateRegistration}
                        maxLength={12}
                        inputMode="numeric"
                        placeholder="8 dígitos"
                        disabled={disabled}
                        onChange={value =>
                            updateField(
                                "stateRegistration",
                                value
                            )
                        }
                    />

                </div>

                <div className="settings__divider" />

                <h3 className="settings__section-title">
                    Regime tributário (CRT)
                </h3>

                <p className="settings__description">
                    Selecione o regime informado
                    pela contabilidade da empresa.
                </p>

                <div className="settings__options">

                    {TAX_REGIMES.map(regime => (

                        <label
                            key={regime.value}
                            className={
                                "settings__option" +
                                (
                                    form.taxRegime === regime.value
                                        ? " settings__option--selected"
                                        : ""
                                )
                            }
                        >

                            <input
                                type="radio"
                                name="fiscalTaxRegime"
                                value={regime.value}
                                checked={
                                    form.taxRegime === regime.value
                                }
                                disabled={disabled}
                                required
                                onChange={() =>
                                    updateField(
                                        "taxRegime",
                                        regime.value
                                    )
                                }
                            />

                            <div className={
                                "settings__option-content"
                            }>

                                <strong>
                                    CRT {regime.value}
                                </strong>

                                <p>{regime.title}</p>

                            </div>

                        </label>

                    ))}

                </div>

            </section>

            {/* ENDEREÇO FISCAL */}

            <section className={
                "settings__card equipment__form"
            }>

                <h2>Endereço fiscal</h2>

                <p className="settings__description">
                    Utilize o endereço registrado
                    no cadastro fiscal da empresa.
                </p>

                <div className="equipment__fields">

                    <FiscalField
                        label="Logradouro"
                        value={form.address.street}
                        disabled={disabled}
                        onChange={value =>
                            updateAddress("street", value)
                        }
                    />

                    <FiscalField
                        label="Número"
                        value={form.address.number}
                        disabled={disabled}
                        onChange={value =>
                            updateAddress("number", value)
                        }
                    />

                    <FiscalField
                        label="Complemento"
                        value={form.address.complement}
                        required={false}
                        disabled={disabled}
                        onChange={value =>
                            updateAddress("complement", value)
                        }
                    />

                    <FiscalField
                        label="Bairro"
                        value={form.address.neighborhood}
                        disabled={disabled}
                        onChange={value =>
                            updateAddress("neighborhood", value)
                        }
                    />

                    <FiscalField
                        label="Município"
                        value={form.address.city}
                        placeholder="Rio de Janeiro"
                        disabled={disabled}
                        onChange={value =>
                            updateAddress("city", value)
                        }
                    />

                    <FiscalField
                        label="Código IBGE do município"
                        value={form.address.cityCode}
                        maxLength={7}
                        inputMode="numeric"
                        placeholder="3304557"
                        disabled={disabled}
                        onChange={value =>
                            updateAddress(
                                "cityCode",
                                value
                                    .replace(/\D/g, "")
                                    .slice(0, 7)
                            )
                        }
                    />

                    <FiscalField
                        label="UF"
                        value={form.address.state}
                        maxLength={2}
                        readOnly
                        disabled={disabled}
                    />

                    <FiscalField
                        label="CEP"
                        value={form.address.zipCode}
                        maxLength={9}
                        inputMode="numeric"
                        placeholder="00000-000"
                        disabled={disabled}
                        onChange={value =>
                            updateAddress("zipCode", value)
                        }
                    />

                </div>

                <p className="equipment__hint">
                    * Campos obrigatórios.
                    Nesta versão, são suportados
                    estabelecimentos do estado do Rio de Janeiro.
                </p>

            </section>

            {/* SITUAÇÃO FISCAL */}

            <FiscalStatus settings={settings} />

            {/* MENSAGENS */}

            {error && (
                <p className="settings__error" role="alert">
                    {error}
                </p>
            )}

            {success && (
                <p className="settings__success" role="status">
                    {success}
                </p>
            )}

            {/* AÇÕES */}

            <footer className="settings__actions">

                <span className="settings__changes">

                    {hasChanges
                        ? "Existem alterações não salvas."
                        : "Nenhuma alteração pendente."}

                </span>

                <button
                    type="button"
                    className="settings__button-secondary"
                    disabled={disabled || !hasChanges}
                    onClick={handleReset}
                >
                    Descartar
                </button>

                <button
                    type="submit"
                    className="settings__button"
                    disabled={disabled || !hasChanges}
                >
                    {saving
                        ? "Salvando..."
                        : "Salvar configurações fiscais"}
                </button>

            </footer>

        </form>
    )
}

// =====================================
// CONSULTAR CONFIGURAÇÕES FISCAIS
// =====================================

export default function FiscalSettings({
    store,
    busy,
    onBusyChange
}) {
    const {
        data,
        setData,
        loading,
        error,
        reload
    } = useSettingsData(
        settingsApi.getFiscalSettings,
        store._id
    )

    if (loading) {
        return (
            <p className="settings__notice">
                Carregando configurações fiscais...
            </p>
        )
    }

    const settings = data?.settings

    if (
        error ||
        !isValidResponse(settings, store._id)
    ) {
        return (
            <section className="settings__card">

                <p className="settings__error" role="alert">
                    {error ||
                        "Não foi possível validar as configurações fiscais."}
                </p>

                <button
                    type="button"
                    className="settings__button"
                    disabled={busy}
                    onClick={reload}
                >
                    Tentar novamente
                </button>

            </section>
        )
    }

    return (
        <>
            <FiscalSettingsForm
                key={store._id}
                store={store}
                settings={settings}
                busy={busy}
                onBusyChange={onBusyChange}
                onSaved={setData}
            />

            <FiscalCertificate
                key={"certificate-" + store._id}
                store={store}
                issuerConfigured={settings.configured}
                busy={busy}
                onBusyChange={onBusyChange}
            />

            <FiscalVerification
                key={"verification-" + store._id}
                store={store}
                busy={busy}
                onBusyChange={onBusyChange}
            />
        </>
    )
}
