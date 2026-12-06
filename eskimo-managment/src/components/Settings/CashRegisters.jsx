import { useContext, useRef, useState } from "react"

import CurrentUserContext from "../../contexts/CurrentUserContext"

import Popup from "../Popup/Popup"
import Confirmation from "../Popup/components/Confirmation/Confirmation"

import settingsApi from "../../utils/settingsApi"
import cashApi from "../../utils/cashApi"

import { useSettingsData } from "../../utils/useSettingsRequest"

const BANKNOTES = [5000, 2000, 1000, 500, 200]

// =====================================
// FUNÇÕES AUXILIARES
// =====================================

function money(cents) {
    return (Number(cents) / 100).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    })
}

function TrashIcon() {
    return (
        <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="M3 6h18M8 6V3h8v3M5 6l1 15h12l1-15" />
            <path d="M10 10v7M14 10v7" />
        </svg>
    )
}

// =====================================
// CONFIGURAÇÕES DE TROCO
// =====================================

function BanknoteForm({ settings, busy, onSave }) {
    const [quantities, setQuantities] = useState(() =>
        Object.fromEntries(
            BANKNOTES.map(value => [
                value,
                String(
                    settings.defaultBanknotes.find(
                        item => item.value === value
                    )?.quantity ?? 0
                )
            ])
        )
    )

    const [error, setError] = useState("")

    const total = BANKNOTES.reduce(
        (sum, value) =>
            sum + value * Number(quantities[value] || 0),
        0
    )

    function changeQuantity(value, quantity) {
        if (!/^\d*$/.test(quantity)) return

        if (Number(quantity) > 100000) return

        setQuantities(current => ({
            ...current,
            [value]: quantity
        }))

        setError("")
    }

    function handleSubmit(event) {
        event.preventDefault()

        if (busy) return

        const defaultBanknotes = BANKNOTES.map(value => ({
            value,
            quantity: Number(quantities[value] || 0)
        }))

        const valid = defaultBanknotes.every(item =>
            Number.isSafeInteger(item.quantity) &&
            item.quantity >= 0 &&
            item.quantity <= 100000
        )

        if (!valid) {
            setError("Confira a quantidade de notas.")
            return
        }

        setError("")
        onSave({ defaultBanknotes })
    }

    return (
        <form
            className="register-settings__banknotes"
            onSubmit={handleSubmit}
        >
            <div className="register-settings__section-title">

                <h3>Troco inicial padrão</h3>

                <p>
                    Quantidade de notas sugerida na abertura do caixa.
                </p>

            </div>

            <div className="register-settings__table-wrapper">

                <table className="register-settings__table">

                    <thead>
                        <tr>
                            <th>Nota</th>
                            <th>Quantidade</th>
                            <th>Subtotal</th>
                        </tr>
                    </thead>

                    <tbody>
                        {BANKNOTES.map(value => (
                            <tr key={value}>

                                <td>{money(value)}</td>

                                <td>
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        aria-label={`Quantidade de notas de ${money(value)}`}
                                        disabled={busy}
                                        value={quantities[value]}
                                        onChange={event =>
                                            changeQuantity(
                                                value,
                                                event.target.value
                                            )
                                        }
                                    />
                                </td>

                                <td>
                                    {money(
                                        value *
                                        Number(quantities[value] || 0)
                                    )}
                                </td>

                            </tr>
                        ))}
                    </tbody>

                </table>

            </div>

            <div className="register-settings__total">

                <span>Troco inicial em notas</span>

                <strong>{money(total)}</strong>

            </div>

            <div className="register-settings__information">

                <div>
                    <span>Moedas</span>

                    <strong>
                        {settings.coinOpeningMode === "zero"
                            ? "Iniciar zeradas"
                            : "Utilizar fechamento anterior"}
                    </strong>
                </div>

                <div>
                    <span>Ajustes na abertura</span>

                    <strong>
                        {settings.allowOpeningAdjustments
                            ? "Permitidos"
                            : "Não permitidos"}
                    </strong>
                </div>

            </div>

            {error && (
                <p className="register-settings__error" role="alert">
                    {error}
                </p>
            )}

            <div className="register-settings__footer">

                <button
                    type="submit"
                    className="register-settings__button register-settings__button--primary"
                    disabled={busy}
                >
                    Salvar configurações
                </button>

            </div>

        </form>
    )
}

// =====================================
// DETALHES DO CAIXA SELECIONADO
// =====================================

function RegisterDetails({
    register,
    busy,
    onSave,
    onDelete
}) {
    const settingsRequest = useSettingsData(
        settingsApi.getCashRegisterSettings,
        register._id
    )

    const stateRequest = useSettingsData(
        cashApi.getRegisterState,
        register._id
    )

    const settings = settingsRequest.data?.settings
    const status = stateRequest.data?.status

    const verified =
        !stateRequest.loading &&
        !stateRequest.error &&
        ["open", "closed"].includes(status)

    const isOpen = verified && status === "open"

    const canDelete =
        verified &&
        status === "closed" &&
        !busy

    const validSettings =
        settings &&
        String(settings.cashRegisterId) ===
            String(register._id) &&
        Array.isArray(settings.defaultBanknotes)

    const statusLabel = stateRequest.loading
        ? "Verificando..."
        : !verified
            ? "Não verificado"
            : isOpen
                ? "Caixa aberto"
                : "Caixa fechado"

    async function handleSave(payload) {
        const saved = await onSave(register._id, payload)

        if (saved) {
            settingsRequest.reload()
        }
    }

    return (
        <div className="register-settings__details">

            {/* IDENTIFICAÇÃO */}

            <header className="register-settings__details-header">

                <div className="register-settings__identity">

                    <h2>{register.name}</h2>

                    <p>Código: {register.code}</p>

                </div>

                <div className="register-settings__status-actions">

                    <span
                        className={
                            "register-settings__status" +
                            (
                                isOpen
                                    ? " register-settings__status--open"
                                    : verified
                                        ? " register-settings__status--closed"
                                        : ""
                            )
                        }
                    >
                        <span className="register-settings__status-dot" />

                        {statusLabel}
                    </span>

                    <button
                        type="button"
                        className="register-settings__button"
                        disabled={busy || stateRequest.loading}
                        onClick={stateRequest.reload}
                    >
                        Atualizar estado
                    </button>

                </div>

            </header>

            {stateRequest.error && (
                <p className="register-settings__error" role="alert">
                    {stateRequest.error}.
                    Não foi possível verificar o estado do caixa.
                </p>
            )}

            {!stateRequest.loading &&
                !stateRequest.error &&
                !verified && (
                    <p className="register-settings__error" role="alert">
                        Estado do caixa inválido.
                    </p>
                )}

            {/* CONFIGURAÇÕES */}

            {settingsRequest.loading && (
                <p className="register-settings__hint">
                    Carregando configurações...
                </p>
            )}

            {settingsRequest.error && (
                <div className="register-settings__error">

                    <p>{settingsRequest.error}</p>

                    <button
                        type="button"
                        className="register-settings__button"
                        disabled={busy}
                        onClick={settingsRequest.reload}
                    >
                        Tentar novamente
                    </button>

                </div>
            )}

            {!settingsRequest.loading &&
                !settingsRequest.error &&
                !validSettings && (
                    <p className="register-settings__error" role="alert">
                        Configurações do caixa inválidas.
                    </p>
                )}

            {!settingsRequest.loading &&
                !settingsRequest.error &&
                validSettings && (

                    <BanknoteForm
                        key={`${register._id}-${settings.updatedAt || "default"}`}
                        settings={settings}
                        busy={busy}
                        onSave={handleSave}
                    />

                )}

            {/* EXCLUSÃO DO CAIXA */}

            <section className="register-settings__danger-zone">

                <div>

                    <h3>Excluir caixa</h3>

                    <p>
                        {!verified
                            ? "Verifique o estado do caixa antes de excluí-lo."
                            : isOpen
                                ? "Feche o caixa antes de excluí-lo."
                                : "Remove o caixa da operação, preservando o histórico."}
                    </p>

                </div>

                <button
                    type="button"
                    className="register-settings__button register-settings__button--danger"
                    disabled={!canDelete}
                    onClick={() => onDelete(register)}
                >
                    <TrashIcon />

                    Excluir caixa
                </button>

            </section>

        </div>
    )
}

// =====================================
// GERENCIAMENTO DOS CAIXAS
// =====================================

function CashRegistersWorkspace({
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
        settingsApi.getCashRegisters,
        store._id
    )

    const [selectedId, setSelectedId] = useState("")

    const [name, setName] = useState("")
    const [code, setCode] = useState("")

    const [popup, setPopup] = useState(null)

    const [saving, setSaving] = useState(false)
    const [actionError, setActionError] = useState("")
    const [success, setSuccess] = useState("")

    const mutationRef = useRef(false)

    const blocked = busy || saving

    const registers = (data || []).filter(
        register => register.active !== false
    )

    const selected =
        registers.find(item => item._id === selectedId) ||
        registers[0] ||
        null

    // =====================================
    // EXECUTAR OPERAÇÕES
    // =====================================

    async function runMutation(action, onSuccess) {
        if (blocked || mutationRef.current) {
            return false
        }

        mutationRef.current = true

        setSaving(true)
        onBusyChange?.(true)

        setActionError("")
        setSuccess("")

        try {
            const response = await action()

            onSuccess?.(response)

            setSuccess(
                response?.message ||
                "Operação realizada com sucesso."
            )

            return true

        } catch (error) {
            setActionError(
                error.message ||
                "Não foi possível concluir a operação."
            )

            return false

        } finally {
            mutationRef.current = false

            setSaving(false)
            onBusyChange?.(false)
        }
    }

    // =====================================
    // CADASTRAR CAIXA
    // =====================================

    function handleCreate(event) {
        event.preventDefault()

        if (blocked || popup) return

        if (!name.trim() || !code.trim()) {
            setActionError("Informe o nome e o código do caixa.")
            return
        }

        return runMutation(
            () => settingsApi.createCashRegister(
                store._id,
                {
                    name: name.trim(),
                    code: code.trim().toUpperCase()
                }
            ),

            response => {
                setName("")
                setCode("")

                setSelectedId(
                    response?.cashRegister?._id || ""
                )

                reload()
            }
        )
    }

    // =====================================
    // SALVAR CONFIGURAÇÕES
    // =====================================

    function handleSaveSettings(registerId, payload) {
        if (popup) return false

        return runMutation(
            () => settingsApi.updateCashRegisterSettings(
                registerId,
                payload
            )
        )
    }

    // =====================================
    // EXCLUIR CAIXA
    // =====================================

    function handleRequestDelete(register) {
        if (blocked || popup) return

        setActionError("")
        setSuccess("")

        setPopup({
            type: "delete",
            register: {
                _id: register._id,
                name: register.name,
                code: register.code
            }
        })
    }

    function handleClosePopup() {
        if (blocked || mutationRef.current) return

        setPopup(null)
        setActionError("")
    }

    function handleConfirmDelete() {
        if (
            popup?.type !== "delete" ||
            blocked ||
            mutationRef.current
        ) {
            return
        }

        return runMutation(
            () => settingsApi.deleteCashRegister(
                popup.register._id
            ),

            () => {
                setPopup(null)
                setSelectedId("")
                reload()
            }
        )
    }

    // =====================================
    // INTERFACE
    // =====================================

    return (
        <div className="cash-register-settings">

            {/* CADASTRAR NOVO CAIXA */}

            <section className="register-settings__card">

                <div className="register-settings__section-title">

                    <h2>Cadastrar novo caixa</h2>

                    <p>
                        Adicione um caixa para utilizar nas operações da loja.
                    </p>

                </div>

                <form
                    className="register-settings__create-form"
                    onSubmit={handleCreate}
                >

                    <label>
                        Nome do caixa

                        <input
                            type="text"
                            value={name}
                            placeholder="Ex.: Caixa 03"
                            disabled={blocked || Boolean(popup)}
                            onChange={event =>
                                setName(event.target.value)
                            }
                        />
                    </label>

                    <label>
                        Código

                        <input
                            type="text"
                            value={code}
                            placeholder="Ex.: CX03"
                            disabled={blocked || Boolean(popup)}
                            onChange={event =>
                                setCode(event.target.value.toUpperCase())
                            }
                        />
                    </label>

                    <button
                        type="submit"
                        className="register-settings__button register-settings__button--primary"
                        disabled={blocked || Boolean(popup)}
                    >
                        + Cadastrar caixa
                    </button>

                </form>

            </section>

            {/* MENSAGENS */}

            {success && (
                <p className="register-settings__success" role="status">
                    {success}
                </p>
            )}

            {actionError && !popup && (
                <p className="register-settings__error" role="alert">
                    {actionError}
                </p>
            )}

            {/* CAIXAS CADASTRADOS */}

            <section className="register-settings__card register-settings__management">

                <header className="register-settings__header">

                    <div>

                        <h2>Caixas cadastrados</h2>

                        <p>
                            {registers.length} caixa(s) cadastrado(s)
                        </p>

                    </div>

                    <button
                        type="button"
                        className="register-settings__button"
                        disabled={blocked || loading || Boolean(popup)}
                        onClick={reload}
                    >
                        Atualizar lista
                    </button>

                </header>

                {loading && (
                    <p className="register-settings__hint">
                        Carregando caixas...
                    </p>
                )}

                {error && (
                    <p className="register-settings__error" role="alert">
                        {error}
                    </p>
                )}

                {!loading && !error && !registers.length && (
                    <div className="register-settings__empty">

                        <h3>Nenhum caixa cadastrado</h3>

                        <p>
                            Utilize o formulário acima para cadastrar um caixa.
                        </p>

                    </div>
                )}

                {!loading && !error && registers.length > 0 && (

                    <div className="register-settings__layout">

                        {/* LISTA LATERAL */}

                        <aside className="register-settings__list">

                            <h3>Selecione um caixa</h3>

                            {registers.map(register => {

                                const active =
                                    selected?._id === register._id

                                return (
                                    <button
                                        key={register._id}
                                        type="button"
                                        aria-pressed={active}
                                        className={
                                            "register-settings__list-item" +
                                            (
                                                active
                                                    ? " register-settings__list-item--active"
                                                    : ""
                                            )
                                        }
                                        disabled={blocked || Boolean(popup)}
                                        onClick={() => {
                                            setSelectedId(register._id)
                                            setActionError("")
                                            setSuccess("")
                                        }}
                                    >

                                        <div>
                                            <strong>{register.name}</strong>
                                            <span>{register.code}</span>
                                        </div>

                                        {active && (
                                            <span
                                                className="register-settings__selected-icon"
                                                aria-hidden="true"
                                            >
                                                ✓
                                            </span>
                                        )}

                                    </button>
                                )
                            })}

                        </aside>

                        {/* CONFIGURAÇÕES */}

                        {selected && (
                            <RegisterDetails
                                key={selected._id}
                                register={selected}
                                busy={blocked || Boolean(popup)}
                                onSave={handleSaveSettings}
                                onDelete={handleRequestDelete}
                            />
                        )}

                    </div>

                )}

            </section>

            {/* POPUP DE EXCLUSÃO */}

            {popup?.type === "delete" && (

                <Popup
                    title="Excluir caixa"
                    size="small"
                    disabled={blocked}
                    onClosePopup={handleClosePopup}
                >

                    {actionError && (
                        <p className="register-settings__error" role="alert">
                            {actionError}
                        </p>
                    )}

                    <Confirmation
                        message={
                            "Deseja excluir este caixa? " +
                            "Ele ficará indisponível para novas vendas. " +
                            "Todo o histórico será preservado."
                        }
                        valueLabel="Caixa selecionado"
                        value={`${popup.register.name} — ${popup.register.code}`}
                        confirmText={
                            saving ? "Excluindo..." : "Excluir caixa"
                        }
                        cancelText="Cancelar"
                        disabled={blocked}
                        onConfirm={handleConfirmDelete}
                        onCancel={handleClosePopup}
                    />

                </Popup>

            )}

        </div>
    )
}

// =====================================
// PERMISSÃO DE PROPRIETÁRIO
// =====================================

export default function CashRegisters(props) {
    const { currentUser } = useContext(CurrentUserContext)

    if (currentUser?.role !== "owner") {
        return (
            <p className="settings__error">
                Somente proprietários podem gerenciar caixas.
            </p>
        )
    }

    return (
        <CashRegistersWorkspace
            key={props.store._id}
            {...props}
        />
    )
}