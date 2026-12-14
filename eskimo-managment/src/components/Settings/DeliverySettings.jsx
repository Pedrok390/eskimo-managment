import { useState } from "react"

import settingsApi from "../../utils/settingsApi"

import {

    useSettingsData,

    useSettingsMutation

} from "../../utils/useSettingsRequest"

function DeliverySettingsForm({

    store,

    settings,

    busy,

    onBusyChange,

    reload

}) {

    const [saved, setSaved] =
        useState(settings)

    const [provider, setProvider] =
        useState(settings.provider)

    const [enabled, setEnabled] =
        useState(settings.enabled)

    const mutation =
        useSettingsMutation(onBusyChange)

    const disabled =
        busy || mutation.saving

    const pendingActivation =
        provider !== "uber_direct"

    const hasChanges =

        provider !== saved.provider ||

        enabled !== saved.enabled

    function selectProvider(value) {

        setProvider(value)

        if (value !== "uber_direct") {

            setEnabled(false)
        }

        mutation.clearMessages()
    }

    async function handleSubmit(event) {

        event.preventDefault()

        if (disabled || !hasChanges) return

        await mutation.run(async () => {

            const response =
                await settingsApi.updateDeliverySettings(

                    store._id,

                    {

                        provider,

                        enabled: pendingActivation
                            ? false
                            : enabled,

                        revision: saved.revision
                    }
                )

            const result = response?.settings

            if (

                result?.storeId !== store._id ||

                result.provider !== provider ||

                result.enabled !== enabled ||

                result.revision !== saved.revision + 1

            ) {

                throw new Error(

                    "Nao foi possivel confirmar as configuracoes."
                )
            }

            setSaved(result)

            setProvider(result.provider)

            setEnabled(result.enabled)

        }, "Configuracoes logisticas salvas.")
    }

    return (

        <form

            className="settings__form"

            onSubmit={handleSubmit}
        >

            <section className="settings__card">

                <h2>Logistica de entregas</h2>

                <p className="settings__description">

                    Configure o prestador utilizado nos
                    novos pedidos do catalogo online.

                </p>

                <h3 className="settings__section-title">

                    Prestador de entrega

                </h3>

                <div className="settings__options">

                    {[

                        {

                            value: "uber_direct",

                            title: "Uber Direct",

                            description:
                                "Integracao existente da loja."
                        },

                        {

                            value: "ifood",

                            title: "iFood Sob Demanda",

                            description:

                                "API validada em testes. " +

                                "Ativacao comercial pendente."
                        }

                        ,

                        {

                            value: "lalamove",

                            title: "Lalamove",

                            description:

                                "LalaGo com bolsa termica. " +

                                "Homologacao operacional Sandbox aprovada."
                        }

                    ].map(option => (

                        <label

                            key={option.value}

                            className={

                                "settings__option" +

                                (provider === option.value

                                    ? " settings__option--selected"

                                    : "")
                            }
                        >

                            <input

                                type="radio"

                                name="delivery-provider"

                                value={option.value}

                                checked={provider === option.value}

                                disabled={disabled}

                                onChange={() =>

                                    selectProvider(option.value)
                                }
                            />

                            <div className="settings__option-content">

                                <strong>{option.title}</strong>

                                <p>{option.description}</p>

                            </div>

                        </label>

                    ))}

                </div>

                <div className="settings__divider" />

                <h3 className="settings__section-title">

                    Recebimento de novas entregas

                </h3>

                <label className="settings__rule">

                    <span>

                        Permitir novos pedidos com entrega

                    </span>

                    <input

                        type="checkbox"

                        checked={enabled && !pendingActivation}

                        disabled={disabled || pendingActivation}

                        onChange={event =>

                            setEnabled(event.target.checked)
                        }
                    />

                </label>

                {pendingActivation && (

                    <p className="settings__notice">

                        {provider === "lalamove"

                            ? "A Lalamove ainda esta em homologacao."

                            : "O iFood ainda esta em homologacao."}

                        Ao salvar esta selecao, as novas entregas

                        ficarao desabilitadas ate a liberacao da

                        integracao.

                    </p>

                )}

            </section>

            <section className="settings__card">

                <h2>Situacao atual</h2>

                {provider === "lalamove" && (

                    <>

                        <div className="settings__rule">

                            <span>Veiculo</span>

                            <strong>LalaGo</strong>

                        </div>

                        <div className="settings__rule">

                            <span>Bolsa termica</span>

                            <strong>Obrigatoria</strong>

                        </div>

                        <div className="settings__rule">

                            <span>Ambiente</span>

                            <strong>Sandbox</strong>

                        </div>

                        <div className="settings__rule">

                            <span>Troca automatica de prestador</span>

                            <strong>Desabilitada</strong>

                        </div>

                        <div className="settings__rule">

                            <span>Prioridade automatica</span>

                            <strong>Desabilitada</strong>

                        </div>

                    </>
                )}

                <div className="settings__rule">

                    <span>Prestador salvo</span>

                    <strong>

                        {saved.provider === "lalamove"

                            ? "Lalamove"

                            : saved.provider === "ifood"

                                ? "iFood Sob Demanda"

                                : "Uber Direct"}

                    </strong>

                </div>

                <div className="settings__rule">

                    <span>Novas entregas</span>

                    <span className="settings__status">

                        {saved.effectiveEnabled

                            ? "Permitidas pela configuracao"

                            : "Desabilitadas"}

                    </span>

                </div>

                <p className="settings__description">

                    Alteracoes nesta tela nao modificam o prestador

                    dos pedidos anteriores. As contratacoes continuam

                    sujeitas as validacoes do ambiente.

                </p>

            </section>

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

            <footer className="settings__actions">

                <button

                    type="button"

                    className="settings__button-secondary"

                    disabled={disabled}

                    onClick={reload}
                >

                    Atualizar

                </button>

                <button

                    type="button"

                    className="settings__button-secondary"

                    disabled={disabled || !hasChanges}

                    onClick={() => {

                        setProvider(saved.provider)

                        setEnabled(saved.enabled)

                        mutation.clearMessages()
                    }}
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

                        : "Salvar configuracoes"}

                </button>

            </footer>

        </form>
    )
}

export default function DeliverySettings({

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

        settingsApi.getDeliverySettings,

        store._id
    )

    if (loading) {

        return (

            <p className="settings__notice">

                Carregando configuracoes logisticas...

            </p>
        )
    }

    const settings = data?.settings

    const valid =

        settings?.storeId === store._id &&

        ["uber_direct", "ifood", "lalamove"].includes(
            settings.provider
        ) &&

        typeof settings.enabled === "boolean" &&

        typeof settings.effectiveEnabled === "boolean" &&

        Number.isSafeInteger(settings.revision)

    if (error || !valid) {

        return (

            <section className="settings__card">

                <p className="settings__error">

                    {error || "Configuracoes invalidas."}

                </p>

                <button

                    type="button"

                    className="settings__button"

                    onClick={reload}
                >

                    Tentar novamente

                </button>

            </section>
        )
    }

    return (

        <DeliverySettingsForm

            key={store._id + ":" + settings.revision}

            store={store}

            settings={settings}

            busy={busy}

            onBusyChange={onBusyChange}

            reload={reload}

        />
    )
}
