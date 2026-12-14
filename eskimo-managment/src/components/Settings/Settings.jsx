import {
    useContext,
    useState
} from "react"

import CurrentUserContext from
    "../../contexts/CurrentUserContext"

import settingsApi from "../../utils/settingsApi"

import {
    useSettingsData,
    useSettingsMutation
} from "../../utils/useSettingsRequest"

import CashRegisters from "./CashRegisters"
import PaymentTerminals from "./PaymentTerminals"
import FiscalSettings from "./FiscalSettings"
import FiscalProducts from "./FiscalProducts"

import OnlineHours from "./OnlineHours"
import DeliverySettings from "./DeliverySettings"

// =====================================
// ABAS
// =====================================

const TABS = [
    {
        id: "general",
        label: "Geral"
    },
    {
        id: "registers",
        label: "Terminais de caixa"
    },
    {
        id: "machines",
        label: "Maquininhas"
    },
    {
        id: "onlineHours",
        label: "Horarios da loja online"
    },
    {
        id: "deliverySettings",
        label: "Logística"
    },
    {
        id: "fiscal",
        label: "Fiscal"
    },
    {
        id: "fiscalProducts",
        label: "Tributacao dos produtos"
    }
]

// =====================================
// MODELOS DE OPERAÇÃO
// =====================================

const operationModes = [
    {
        value: "shared",

        title: "Caixa compartilhado",

        description:
            "Vários computadores utilizam a mesma sessão de caixa."
    },
    {
        value: "individual",

        title: "Caixas independentes",

        description:
            "Cada terminal possui sua própria abertura e movimentação."
    },
    {
        value: "mixed",

        title: "Modelo misto",

        description:
            "Permite caixas compartilhados e independentes."
    }
]

// =====================================
// MODELOS DE FECHAMENTO
// =====================================

const closingModes = [
    {
        value: "individual",

        title: "Individual",

        description:
            "Cada caixa é conferido e fechado separadamente."
    },
    {
        value: "group",

        title: "Conjunto",

        description:
            "Permite fechar vários caixas em uma única operação."
    },
    {
        value: "both",

        title: "Ambos",

        description:
            "Permite escolher entre fechamento individual ou conjunto."
    }
]

// =====================================
// COMPONENTE DE OPÇÕES
// =====================================

function SettingsOptions({
    name,
    options,
    value,
    onChange,
    disabled
}) {
    return (
        <div className="settings__options">

            {options.map(option => (

                <label
                    key={option.value}
                    className={
                        "settings__option" +
                        (
                            value === option.value
                                ? " settings__option--selected"
                                : ""
                        )
                    }
                >

                    <input
                        type="radio"
                        name={name}
                        value={option.value}
                        checked={value === option.value}
                        disabled={disabled}
                        onChange={() =>
                            onChange(option.value)
                        }
                    />

                    <div className="settings__option-content">

                        <strong>
                            {option.title}
                        </strong>

                        <p>
                            {option.description}
                        </p>

                    </div>

                </label>

            ))}

        </div>
    )
}

// =====================================
// FORMULÁRIO GERAL
// =====================================

function GeneralSettingsForm({
    store,
    settings,
    busy,
    onBusyChange
}) {
    const [original, setOriginal] =
        useState(settings)

    const [operationMode, setOperationMode] =
        useState(settings.operationMode)

    const [closingMode, setClosingMode] =
        useState(settings.closingMode)

    const mutation =
        useSettingsMutation(onBusyChange)

    const disabled =
        busy || mutation.saving

    const hasChanges =
        operationMode !== original.operationMode ||
        closingMode !== original.closingMode

    // =====================================
    // SALVAR CONFIGURAÇÕES GERAIS
    // =====================================

    async function handleSubmit(event) {
        event.preventDefault()

        if (disabled || !hasChanges) return

        await mutation.run(async () => {

            const response =
                await settingsApi.updateCashSettings(
                    store._id,
                    {
                        operationMode,
                        closingMode
                    }
                )

            const saved = response?.settings

            if (
                saved?.storeId !== store._id ||
                saved.operationMode !== operationMode ||
                saved.closingMode !== closingMode
            ) {
                throw new Error(
                    "Não foi possível confirmar as configurações salvas"
                )
            }

            setOriginal(saved)
            setOperationMode(saved.operationMode)
            setClosingMode(saved.closingMode)

        }, "Configurações salvas com sucesso.")
    }

    // =====================================
    // DESCARTAR ALTERAÇÕES
    // =====================================

    function handleReset() {
        setOperationMode(original.operationMode)
        setClosingMode(original.closingMode)

        mutation.clearMessages()
    }

    return (
        <form
            className="settings__form"
            onSubmit={handleSubmit}
        >

            {/* OPERAÇÃO DE CAIXA */}

            <section className="settings__card">

                <h2>Operação de caixa</h2>

                <p className="settings__description">
                    Defina como os terminais serão
                    organizados nesta unidade.
                </p>

                <h3 className="settings__section-title">
                    Modelo de operação
                </h3>

                <SettingsOptions
                    name="operationMode"
                    options={operationModes}
                    value={operationMode}
                    disabled={disabled}
                    onChange={value => {
                        setOperationMode(value)
                        mutation.clearMessages()
                    }}
                />

                <div className="settings__divider" />

                <h3 className="settings__section-title">
                    Modelo de fechamento
                </h3>

                <SettingsOptions
                    name="closingMode"
                    options={closingModes}
                    value={closingMode}
                    disabled={disabled}
                    onChange={value => {
                        setClosingMode(value)
                        mutation.clearMessages()
                    }}
                />

            </section>

            {/* REGRAS FIXAS */}

            <section className="settings__card">

                <h2>Regras de fechamento</h2>

                <p className="settings__description">
                    Regras da conferência financeira.
                </p>

                <div className="settings__rule">

                    <div>

                        <strong>Notas e moedas</strong>

                        <p>
                            Contagem individual das denominações.
                        </p>

                    </div>

                    <span className="settings__status">
                        Obrigatório
                    </span>

                </div>

                <div className="settings__rule">

                    <div>

                        <strong>Maquininhas</strong>

                        <p>
                            Conferência por equipamento
                            e modalidade de recebimento.
                        </p>

                    </div>

                    <span className="settings__status">
                        Obrigatório
                    </span>

                </div>

                <div className="settings__rule">

                    <div>

                        <strong>
                            Justificativa de divergência
                        </strong>

                        <p>
                            Diferenças serão registradas
                            sem exigir justificativa.
                        </p>

                    </div>

                    <span className={
                        "settings__status " +
                        "settings__status--neutral"
                    }>
                        Opcional
                    </span>

                </div>

            </section>

            {/* MENSAGENS */}

            {mutation.error && (
                <p className="settings__error" role="alert">
                    {mutation.error}
                </p>
            )}

            {mutation.success && (
                <p className="settings__success" role="status">
                    {mutation.success}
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
                    {mutation.saving
                        ? "Salvando..."
                        : "Salvar configurações"}
                </button>

            </footer>

        </form>
    )
}

// =====================================
// CONSULTAR CONFIGURAÇÕES GERAIS
// =====================================

function GeneralSettings({
    store,
    busy,
    onBusyChange
}) {
    const {
        data,
        loading,
        error,
        reload
    } = useSettingsData(
        settingsApi.getCashSettings,
        store._id
    )

    if (loading) {
        return (
            <p className="settings__notice">
                Carregando configurações...
            </p>
        )
    }

    const settings = data?.settings

    const valid =
        settings?.storeId === store._id &&
        operationModes.some(
            option => option.value === settings.operationMode
        ) &&
        closingModes.some(
            option => option.value === settings.closingMode
        )

    if (error || !valid) {
        return (
            <div className="settings__card">

                <p className="settings__error" role="alert">
                    {error || "Configurações inválidas"}
                </p>

                <button
                    type="button"
                    className="settings__button"
                    onClick={reload}
                >
                    Tentar novamente
                </button>

            </div>
        )
    }

    return (
        <GeneralSettingsForm
            store={store}
            settings={settings}
            busy={busy}
            onBusyChange={onBusyChange}
        />
    )
}

// =====================================
// CONSULTAR LOJAS
// =====================================

async function loadStores(_, signal) {
    const response =
        await settingsApi.getStores(signal)

    if (!Array.isArray(response)) {
        throw new Error(
            "Lista de unidades inválida"
        )
    }

    return response
}

// =====================================
// ÁREA ADMINISTRATIVA
// =====================================

function SettingsWorkspace({ userId }) {
    const {
        data,
        loading,
        error,
        reload
    } = useSettingsData(
        loadStores,
        userId
    )

    const [storeId, setStoreId] =
        useState("")

    const [activeTab, setActiveTab] =
        useState("general")

    const [busy, setBusy] =
        useState(false)

    const stores = data || []

    const store =
        stores.find(item => item._id === storeId) ||
        stores[0] ||
        null

    return (
        <section className="settings-page">

            <header className="settings__header">

                <h1>Configurações</h1>

                <p>
                    Gerencie as regras de operação
                    e as configurações fiscais
                    das suas unidades.
                </p>

            </header>

            {loading && (
                <p className="settings__notice">
                    Carregando unidades...
                </p>
            )}

            {!loading && error && (
                <div className="settings__card">

                    <p className="settings__error" role="alert">
                        {error}
                    </p>

                    <button
                        type="button"
                        className="settings__button"
                        onClick={reload}
                    >
                        Tentar novamente
                    </button>

                </div>
            )}

            {!loading && !error && !store && (
                <p className="settings__notice">
                    Nenhuma unidade ativa vinculada ao usuário.
                </p>
            )}

            {!loading && !error && store && (
                <>

                    {/* SELETOR DE UNIDADE */}

                    <div className="settings__store-selector">

                        <label htmlFor="settings-store">
                            Unidade selecionada
                        </label>

                        <select
                            id="settings-store"
                            value={store._id}
                            disabled={busy}
                            onChange={event =>
                                setStoreId(event.target.value)
                            }
                        >

                            {stores.map(item => (

                                <option
                                    key={item._id}
                                    value={item._id}
                                >
                                    {item.name} — {item.code}
                                </option>

                            ))}

                        </select>

                    </div>

                    {/* NAVEGAÇÃO */}

                    <nav
                        className="equipment__tabs"
                        aria-label="Seções de configurações"
                    >

                        {TABS.map(tab => (

                            <button
                                key={tab.id}
                                type="button"
                                disabled={busy}
                                aria-pressed={
                                    activeTab === tab.id
                                }
                                className={
                                    "equipment__tab" +
                                    (
                                        activeTab === tab.id
                                            ? " equipment__tab--active"
                                            : ""
                                    )
                                }
                                onClick={() =>
                                    setActiveTab(tab.id)
                                }
                            >
                                {tab.label}
                            </button>

                        ))}

                    </nav>

                    {/* CONFIGURAÇÕES GERAIS */}

                    {activeTab === "general" && (

                        <GeneralSettings
                            key={store._id}
                            store={store}
                            busy={busy}
                            onBusyChange={setBusy}
                        />

                    )}

                    {/* TERMINAIS DE CAIXA */}

                    {activeTab === "registers" && (

                        <CashRegisters
                            key={store._id}
                            store={store}
                            busy={busy}
                            onBusyChange={setBusy}
                        />

                    )}

                    {/* MAQUININHAS */}

                    {activeTab === "machines" && (

                        <PaymentTerminals
                            key={store._id}
                            store={store}
                            busy={busy}
                            onBusyChange={setBusy}
                        />

                    )}

                    {/* CONFIGURAÇÕES FISCAIS */}

                    {activeTab === "onlineHours" && (

                        <OnlineHours
                            key={store._id}
                            store={store}
                            busy={busy}
                            onBusyChange={setBusy}
                        />

                    )}


                    {activeTab === "deliverySettings" && (

                        <DeliverySettings

                            key={store._id}

                            store={store}

                            busy={busy}

                            onBusyChange={setBusy}

                        />

                    )}

                    {activeTab === "fiscalProducts" && (
    <FiscalProducts
        key={store._id}
        store={store}
        busy={busy}
        onBusyChange={setBusy}
    />
)}

{activeTab === "fiscal" && (

                        <FiscalSettings
                            key={store._id}
                            store={store}
                            busy={busy}
                            onBusyChange={setBusy}
                        />

                    )}

                </>
            )}

        </section>
    )
}

// =====================================
// PROTEÇÃO ADMINISTRATIVA
// =====================================

export default function Settings() {
    const { currentUser } = useContext(
        CurrentUserContext
    )

    if (currentUser?.role !== "owner") {
        return (
            <section className="settings-page">

                <h1>Configurações</h1>

                <p className="settings__error">
                    Você não possui permissão
                    para acessar esta página.
                </p>

            </section>
        )
    }

    return (
        <SettingsWorkspace
            key={currentUser._id}
            userId={currentUser._id}
        />
    )
}
