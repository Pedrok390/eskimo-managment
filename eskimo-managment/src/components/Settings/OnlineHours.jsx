
import { useState } from "react"

import {
    FiClock,
    FiCalendar,
    FiPlus,
    FiTrash2,
    FiRefreshCw,
    FiPauseCircle,
    FiPlayCircle
} from "react-icons/fi"

import settingsApi from "../../utils/settingsApi"

import {
    useSettingsData,
    useSettingsMutation
} from "../../utils/useSettingsRequest"

import {
    WEEKDAYS,
    CLOSURE_DURATIONS,
    createInitialHours,
    normalizeHoursDraft,
    validateHoursResponse,
    setDayClosed,
    calculateClosureUntil,
    formatLocalDateTime,
    getOnlineStatusLabel
} from "../../utils/onlineHoursView"

function HoursInterval({
    day,
    onChange,
    disabled,
    label
}) {

    return (
        <>
            <label className="online-hours__switch">

                <input
                    type="checkbox"
                    checked={!day.closed}
                    disabled={disabled}
                    aria-label={"Funcionamento: " + label}
                    onChange={event =>
                        onChange(
                            setDayClosed(
                                day,
                                !event.target.checked
                            )
                        )
                    }
                />

                <span>
                    {day.closed ? "Fechado" : "Aberto"}
                </span>

            </label>

            <label className="online-hours__time">

                <span>Abertura</span>

                <input
                    type="time"
                    step={60}
                    required={!day.closed}
                    disabled={disabled || day.closed}
                    value={day.opensAt || ""}
                    aria-label={"Abertura: " + label}
                    onChange={event =>
                        onChange({
                            ...day,
                            opensAt: event.target.value
                        })
                    }
                />

            </label>

            <label className="online-hours__time">

                <span>Fechamento</span>

                <input
                    type="time"
                    step={60}
                    required={!day.closed}
                    disabled={disabled || day.closed}
                    value={
                        day.closesAt === "24:00"
                            ? "00:00"
                            : day.closesAt || ""
                    }
                    aria-label={"Fechamento: " + label}
                    onChange={event =>
                        onChange({
                            ...day,

                            closesAt:
                                event.target.value === "00:00"
                                    ? "24:00"
                                    : event.target.value
                        })
                    }
                />

            </label>
        </>
    )
}

function OnlineHoursForm({
    store,
    initial,
    busy,
    onBusyChange
}) {

    const [original, setOriginal] = useState(initial)

    const [draft, setDraft] = useState(
        () => structuredClone(
            initial.settings || createInitialHours()
        )
    )

    const [duration, setDuration] = useState(60)

    const mutation = useSettingsMutation(onBusyChange)

    const disabled = busy || mutation.saving

    const hasChanges =
        JSON.stringify(draft) !==
        JSON.stringify(
            original.settings || createInitialHours()
        )

    const status = original.status

    const statusLabel = getOnlineStatusLabel(status)

    const manuallyClosed =
        status.reason === "manual_closed"

    function editDraft(callback) {

        mutation.clearMessages()

        setDraft(callback)
    }

    function updateWeekday(index, value) {

        editDraft(current => ({

            ...current,

            weekly: current.weekly.map(
                (day, position) =>
                    position === index ? value : day
            )
        }))
    }

    function updateException(index, value) {

        editDraft(current => ({

            ...current,

            exceptions: current.exceptions.map(
                (day, position) =>
                    position === index ? value : day
            )
        }))
    }

    function addException() {

        editDraft(current => ({

            ...current,

            exceptions: [
                ...current.exceptions,
                {
                    date: "",
                    closed: true,
                    opensAt: null,
                    closesAt: null
                }
            ]
        }))
    }

    function removeException(index) {

        editDraft(current => ({

            ...current,

            exceptions: current.exceptions.filter(
                (_, position) => position !== index
            )
        }))
    }

    function acceptResponse(response) {

        setOriginal(response)

        setDraft(structuredClone(
            response.settings || createInitialHours()
        ))
    }

    async function persist(settings, revision) {

        const normalized =
            normalizeHoursDraft(settings)

        const response =
            await settingsApi.updateOnlineHours(
                store._id,
                {
                    revision,
                    settings: normalized
                }
            )

        const saved = validateHoursResponse(
            response,
            store._id
        )

        if (
            saved.revision !== revision + 1 ||
            JSON.stringify(saved.settings) !==
                JSON.stringify(normalized)
        ) {

            throw new Error(
                "Nao foi possivel confirmar os horarios salvos. Atualize a consulta."
            )
        }

        acceptResponse(saved)

        return saved
    }

    async function handleSave(event) {

        event.preventDefault()

        if (disabled) return

        await mutation.run(
            () => persist(draft, original.revision),
            "Horarios salvos com sucesso."
        )
    }

    function discardChanges() {

        setDraft(structuredClone(
            original.settings || createInitialHours()
        ))

        mutation.clearMessages()
    }

    async function refresh() {

        if (disabled || hasChanges) return

        await mutation.run(async () => {

            const response =
                await settingsApi.getOnlineHours(
                    store._id,
                    AbortSignal.timeout(15000)
                )

            acceptResponse(
                validateHoursResponse(
                    response,
                    store._id
                )
            )

        }, "Situacao atualizada.")
    }

    async function changeManualClosure(close) {

        if (
            disabled ||
            hasChanges ||
            !original.settings
        ) return

        await mutation.run(async () => {

            // Consultar a hora do servidor novamente
            // antes de calcular a duracao do fechamento.

            const response =
                await settingsApi.getOnlineHours(
                    store._id,
                    AbortSignal.timeout(15000)
                )

            const current =
                validateHoursResponse(
                    response,
                    store._id
                )

            if (
                current.revision !== original.revision ||
                !current.settings
            ) {

                throw new Error(
                    "Os horarios foram alterados em outra tela. Atualize a consulta."
                )
            }

            const settings = {

                ...current.settings,

                manualClosedUntil: close
                    ? calculateClosureUntil(
                        current.status.evaluatedAt,
                        duration
                    )
                    : null
            }

            return persist(
                settings,
                current.revision
            )

        }, close

            ? "Recebimento de pedidos suspenso."

            : "Horario programado restabelecido."
        )
    }

    return (
        <div className="online-hours">

            {/* SITUACAO ATUAL */}

            <section className="settings__card">

                <div className="online-hours__section-header">

                    <div>

                        <h2>
                            Situa&ccedil;&atilde;o da loja online
                        </h2>

                        <p className="settings__description">
                            {store.name} — Hor&aacute;rio de Bras&iacute;lia
                        </p>

                    </div>

                    <button
                        type="button"
                        className="settings__button-secondary online-hours__icon-button"
                        disabled={disabled || hasChanges}
                        onClick={refresh}
                    >
                        <FiRefreshCw aria-hidden="true" />

                        Atualizar
                    </button>

                </div>

                <div className={
                    "online-hours__status online-hours__status--" +
                    statusLabel.tone
                }>

                    <span className="online-hours__status-dot" />

                    <div>

                        <strong>{statusLabel.title}</strong>

                        <p>{statusLabel.description}</p>

                        {status.opensAt && status.closesAt && (
                            <p>
                                Hor&aacute;rio programado:
                                {" "}
                                {status.opensAt}
                                {" - "}
                                {status.closesAt}
                            </p>
                        )}

                        {manuallyClosed &&
                            status.manualClosedUntil && (

                            <p>
                                Suspens&atilde;o at&eacute;:
                                {" "}
                                {formatLocalDateTime(
                                    status.manualClosedUntil
                                )}
                            </p>
                        )}

                    </div>

                </div>

                <p className="online-hours__timestamp">

                    &Uacute;ltima consulta:
                    {" "}
                    {formatLocalDateTime(status.evaluatedAt)}

                </p>

                <div className="settings__divider" />

                <h3 className="settings__section-title">

                    Fechamento tempor&aacute;rio

                </h3>

                <p className="settings__description">

                    Suspenda temporariamente o recebimento de
                    novos pedidos sem modificar os hor&aacute;rios
                    cadastrados.

                </p>

                {!original.settings && (

                    <p className="settings__notice">

                        Salve primeiro o hor&aacute;rio semanal
                        para utilizar esta funcionalidade.

                    </p>
                )}

                {hasChanges && (

                    <p className="settings__notice">

                        Salve ou descarte as altera&ccedil;&otilde;es
                        pendentes antes de mudar a suspens&atilde;o.

                    </p>
                )}

                <div className="online-hours__manual-actions">

                    <select
                        aria-label="Duracao do fechamento"
                        value={duration}
                        disabled={disabled || !original.settings}
                        onChange={event =>
                            setDuration(Number(event.target.value))
                        }
                    >

                        {CLOSURE_DURATIONS.map(([value, label]) => (

                            <option key={value} value={value}>
                                {label}
                            </option>
                        ))}

                    </select>

                    <button
                        type="button"
                        className="settings__button online-hours__icon-button"
                        disabled={
                            disabled ||
                            hasChanges ||
                            !original.settings
                        }
                        onClick={() =>
                            changeManualClosure(true)
                        }
                    >

                        <FiPauseCircle aria-hidden="true" />

                        {manuallyClosed
                            ? "Alterar suspensao"
                            : "Suspender pedidos"}

                    </button>

                    {manuallyClosed && (

                        <button
                            type="button"
                            className="settings__button-secondary online-hours__icon-button"
                            disabled={disabled || hasChanges}
                            onClick={() =>
                                changeManualClosure(false)
                            }
                        >

                            <FiPlayCircle aria-hidden="true" />

                            Retomar hor&aacute;rio programado

                        </button>
                    )}

                </div>

            </section>

            <form
                className="settings__form"
                onSubmit={handleSave}
            >

                {/* HORARIO SEMANAL */}

                <section className="settings__card">

                    <div className="online-hours__section-header">

                        <div>

                            <h2>Hor&aacute;rio semanal</h2>

                            <p className="settings__description">

                                Defina os dias e hor&aacute;rios de
                                funcionamento da loja online.

                            </p>

                        </div>

                        <FiClock
                            className="online-hours__section-icon"
                            aria-hidden="true"
                        />

                    </div>

                    {!original.settings && (

                        <p className="settings__notice">

                            Nenhum hor&aacute;rio cadastrado.
                            O preenchimento inicial representa
                            funcionamento durante todo o dia.
                            Ajuste os hor&aacute;rios antes de salvar.

                        </p>
                    )}

                    <div className="online-hours__week">

                        {draft.weekly.map((day, index) => (

                            <div
                                key={day.weekday}
                                className={
                                    "online-hours__row" +
                                    (day.closed
                                        ? " online-hours__row--closed"
                                        : "")
                                }
                            >

                                <strong className="online-hours__day">

                                    {WEEKDAYS[day.weekday - 1]}

                                </strong>

                                <HoursInterval
                                    day={day}
                                    label={
                                        WEEKDAYS[day.weekday - 1]
                                    }
                                    disabled={disabled}
                                    onChange={value =>
                                        updateWeekday(index, value)
                                    }
                                />

                            </div>
                        ))}

                    </div>

                    <p className="online-hours__help">

                        O fechamento &agrave;s 00:00 corresponde
                        ao final do dia. Hor&aacute;rios que atravessam
                        a madrugada devem ser divididos entre dois dias.

                    </p>

                </section>

                {/* HORARIOS ESPECIAIS */}

                <section className="settings__card">

                    <div className="online-hours__section-header">

                        <div>

                            <h2>Hor&aacute;rios especiais</h2>

                            <p className="settings__description">

                                Feriados e datas com funcionamento
                                diferente do hor&aacute;rio semanal.

                            </p>

                        </div>

                        <button
                            type="button"
                            className="settings__button-secondary online-hours__icon-button"
                            disabled={
                                disabled ||
                                draft.exceptions.length >= 366
                            }
                            onClick={addException}
                        >

                            <FiPlus aria-hidden="true" />

                            Adicionar data

                        </button>

                    </div>

                    {draft.exceptions.length === 0 ? (

                        <div className="online-hours__empty">

                            <FiCalendar aria-hidden="true" />

                            <strong>
                                Nenhuma data especial cadastrada
                            </strong>

                            <p>
                                O hor&aacute;rio semanal ser&aacute;
                                utilizado normalmente.
                            </p>

                        </div>

                    ) : (

                        <div className="online-hours__exceptions">

                            {draft.exceptions.map((day, index) => (

                                <div
                                    key={index}
                                    className="online-hours__exception"
                                >

                                    <label className="online-hours__date">

                                        <span>Data especial</span>

                                        <input
                                            type="date"
                                            required
                                            disabled={disabled}
                                            value={day.date}
                                            onChange={event =>
                                                updateException(index, {
                                                    ...day,
                                                    date:
                                                        event.target.value
                                                })
                                            }
                                        />

                                    </label>

                                    <HoursInterval
                                        day={day}
                                        label={
                                            day.date ||
                                            "Data especial " + (index + 1)
                                        }
                                        disabled={disabled}
                                        onChange={value =>
                                            updateException(index, value)
                                        }
                                    />

                                    <button
                                        type="button"
                                        className="online-hours__remove"
                                        aria-label="Remover data especial"
                                        disabled={disabled}
                                        onClick={() =>
                                            removeException(index)
                                        }
                                    >

                                        <FiTrash2 aria-hidden="true" />

                                    </button>

                                </div>
                            ))}

                        </div>
                    )}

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

                    <span className="settings__changes">

                        {hasChanges
                            ? "Existem alteracoes nao salvas."
                            : "Nenhuma alteracao pendente."}

                    </span>

                    <button
                        type="button"
                        className="settings__button-secondary"
                        disabled={disabled || !hasChanges}
                        onClick={discardChanges}
                    >

                        Descartar

                    </button>

                    <button
                        type="submit"
                        className="settings__button"
                        disabled={
                            disabled ||
                            (!hasChanges && Boolean(original.settings))
                        }
                    >

                        {mutation.saving

                            ? "Salvando..."

                            : "Salvar horarios"}

                    </button>

                </footer>

            </form>

        </div>
    )
}

export default function OnlineHours({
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
        settingsApi.getOnlineHours,
        store._id
    )

    if (loading) {

        return (
            <p className="settings__notice">
                Carregando hor&aacute;rios...
            </p>
        )
    }

    let initial = null

    let validationError = error

    if (!error) {

        try {

            initial = validateHoursResponse(
                data,
                store._id
            )

        } catch (error) {

            validationError = error.message
        }
    }

    if (!initial || validationError) {

        return (
            <section className="settings__card">

                <p className="settings__error" role="alert">

                    {validationError ||
                        "Nao foi possivel consultar os horarios."}

                </p>

                <button
                    type="button"
                    className="settings__button"
                    onClick={reload}
                    disabled={busy}
                >

                    Tentar novamente

                </button>

            </section>
        )
    }

    return (
        <OnlineHoursForm
            key={store._id}
            store={store}
            initial={initial}
            busy={busy}
            onBusyChange={onBusyChange}
        />
    )
}
