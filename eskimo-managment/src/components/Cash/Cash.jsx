
import {
    useContext,
    useEffect,
    useRef,
    useState
} from "react"
import CurrentUserContext from "../../contexts/CurrentUserContext"
import settingsApi from "../../utils/settingsApi"
import cashApi from "../../utils/cashApi"
import { useSettingsData } from "../../utils/useSettingsRequest"
import Popup from "../Popup/Popup"
import Confirmation from"../Popup/components/Confirmation/Confirmation"

// =====================================
// CONSTANTES
// =====================================

const POLLING_INTERVAL = 5000
const BANKNOTES = [
    20000,
    10000,
    5000,
    2000,
    1000,
    500,
    200
]

const COINS = [
    100,
    50,
    25,
    10,
    5,
    1
]

const DENOMINATIONS = [
    ...BANKNOTES,
    ...COINS
]

// =====================================
// FORMATAÇÃO
// =====================================

function formatMoney(cents) {

    return (
        Number(cents || 0) / 100
    ).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    })
}

function formatDate(value) {

    if (!value) return "—"

    const date = new Date(value)

    return Number.isFinite(date.getTime())
        ? date.toLocaleString("pt-BR")
        : "—"
}

// =====================================
// CONSULTAR UNIDADES
// =====================================

async function loadStores(_, signal) {

    const stores =
        await settingsApi.getStores(signal)

    if (!Array.isArray(stores)) {
        throw new Error("Lista de unidades inválida")
    }

    return stores
}

// =====================================
// VALIDAR RESPOSTAS
// =====================================

function validateSession(session, register) {

    return Boolean(
        session?._id &&
        session.status === "open" &&
        session.cashRegister === register._id &&
        session.store === String(register.store) &&
        Number.isSafeInteger(
            session.openingCount?.total
        ) &&
        session.openingCount.total >= 0 &&
        Array.isArray(
            session.openingCount.denominations
        )
    )
}

function validateRegisterState(data, register) {

    if (
        data?.cashRegister?.id !== register._id ||
        data.cashRegister.store !== String(register.store)
    ) {
        throw new Error(
            "Resposta incompatível com o caixa selecionado"
        )
    }

    if (data.status === "open") {

        if (!validateSession(data.cashSession, register)) {
            throw new Error("Sessão de caixa inválida")
        }

        return data
    }

    if (
        data.status !== "closed" ||
        data.cashSession !== null
    ) {
        throw new Error("Situação do caixa inválida")
    }

    const denominations =
        data.openingPreview?.denominations

    if (
        !Array.isArray(denominations) ||
        denominations.length !== DENOMINATIONS.length
    ) {
        throw new Error("Contagem inicial indisponível")
    }

    const valid = DENOMINATIONS.every(value => {

        const matches = denominations.filter(
            item => item.value === value
        )

        return (
            matches.length === 1 &&
            Number.isSafeInteger(matches[0].quantity) &&
            matches[0].quantity >= 0 &&
            matches[0].quantity <= 100000
        )
    })

    if (!valid) {
        throw new Error("Denominações recebidas são inválidas")
    }

    return data
}

// =====================================
// TABELA DE CONTAGEM
// =====================================

function CountTable({
    title,
    denominations,
    quantities,
    onChange,
    disabled = false,
    readOnly = false
}) {

    return (

        <section className="cash__count-section">

            <h3>{title}</h3>

            <div className="equipment__table-wrapper">

                <table className="equipment__table cash__table">

                    <thead>
                        <tr>
                            <th>Denominação</th>
                            <th>Quantidade</th>
                            <th>Subtotal</th>
                        </tr>
                    </thead>

                    <tbody>

                        {denominations.map(value => {

                            const quantity =
                                quantities[value] ?? "0"

                            return (

                                <tr key={value}>

                                    <td>
                                        {formatMoney(value)}
                                    </td>

                                    <td>

                                        {readOnly ? (

                                            quantity

                                        ) : (

                                            <div className="cash__quantity">

                                                <button
                                                    type="button"
                                                    aria-label={
                                                        `Reduzir ${formatMoney(value)}`
                                                    }
                                                    disabled={
                                                        disabled ||
                                                        Number(quantity) <= 0
                                                    }
                                                    onClick={() =>
                                                        onChange(
                                                            value,
                                                            String(
                                                                Math.max(
                                                                    0,
                                                                    Number(quantity) - 1
                                                                )
                                                            )
                                                        )
                                                    }
                                                >
                                                    −
                                                </button>

                                                <input
                                                    type="number"
                                                    min="0"
                                                    max="100000"
                                                    step="1"
                                                    required
                                                    aria-label={
                                                        `Quantidade de ${formatMoney(value)}`
                                                    }
                                                    value={quantity}
                                                    disabled={disabled}
                                                    onChange={event =>
                                                        onChange(
                                                            value,
                                                            event.target.value
                                                        )
                                                    }
                                                />

                                                <button
                                                    type="button"
                                                    aria-label={
                                                        `Aumentar ${formatMoney(value)}`
                                                    }
                                                    disabled={
                                                        disabled ||
                                                        Number(quantity) >= 100000
                                                    }
                                                    onClick={() =>
                                                        onChange(
                                                            value,
                                                            String(
                                                                Number(quantity) + 1
                                                            )
                                                        )
                                                    }
                                                >
                                                    +
                                                </button>

                                            </div>

                                        )}

                                    </td>

                                    <td>
                                        {formatMoney(
                                            value *
                                            (Number(quantity) || 0)
                                        )}
                                    </td>

                                </tr>

                            )
                        })}

                    </tbody>

                </table>

            </div>

        </section>

    )
}

// =====================================
// FORMULÁRIO DE ABERTURA
// =====================================

function getSuggestedQuantities(preview) {

    return Object.fromEntries(

        DENOMINATIONS.map(value => [

            value,

            String(
                preview.denominations.find(
                    item => item.value === value
                )?.quantity ?? 0
            )

        ])

    )
}

function OpeningForm({
    register,
    preview,
    disabled,
    saving,
    onRequestOpen
}) {

    const [quantities, setQuantities] =
        useState(() =>
            getSuggestedQuantities(preview)
        )

    const valid = DENOMINATIONS.every(value => {

        const quantity = quantities[value]

        return (
            /^\d+$/.test(quantity) &&
            Number.isSafeInteger(Number(quantity)) &&
            Number(quantity) <= 100000
        )
    })

    const total = DENOMINATIONS.reduce(
        (sum, value) =>
            sum +
            value *
            (Number(quantities[value]) || 0),
        0
    )

    function handleQuantity(value, quantity) {

        if (!/^\d*$/.test(quantity)) {
            return
        }

        setQuantities(current => ({
            ...current,
            [value]: quantity
        }))
    }

    function handleReset() {

        setQuantities(
            getSuggestedQuantities(preview)
        )
    }

    function handleSubmit(event) {

        event.preventDefault()

        if (disabled || saving || !valid) {
            return
        }

        // Solicitar confirmação através
        // do Popup existente no projeto.

        onRequestOpen({

            total,

            denominations: DENOMINATIONS.map(
                value => ({
                    value,
                    quantity: Number(quantities[value])
                })
            )

        })
    }

    return (

        <form
            className="settings__card equipment__form"
            onSubmit={handleSubmit}
        >

            <header className="cash__panel-header">

                <div>

                    <h2>Abertura de caixa</h2>

                    <p className="equipment__hint">
                        {register.name} — {register.code}
                    </p>

                </div>

                <span className="cash__status cash__status--closed">
                    Fechado
                </span>

            </header>

            <p className="equipment__hint">

                Confira o dinheiro físico antes
                de iniciar a operação.

            </p>

            <div className="cash__count-grid">

                <CountTable
                    title="Notas"
                    denominations={BANKNOTES}
                    quantities={quantities}
                    onChange={handleQuantity}
                    disabled={disabled || saving}
                />

                <CountTable
                    title="Moedas"
                    denominations={COINS}
                    quantities={quantities}
                    onChange={handleQuantity}
                    disabled={disabled || saving}
                />

            </div>

            <div className="equipment__total">

                <span>Total do troco inicial</span>

                <strong>
                    {formatMoney(total)}
                </strong>

            </div>

            <footer className="settings__actions">

                <button
                    type="button"
                    className="settings__button-secondary"
                    disabled={disabled || saving}
                    onClick={handleReset}
                >
                    Restaurar sugestão
                </button>

                <button
                    type="submit"
                    className="settings__button"
                    disabled={
                        disabled ||
                        saving ||
                        !valid
                    }
                >
                    {saving
                        ? "Abrindo caixa..."
                        : "Confirmar abertura"}
                </button>

            </footer>

        </form>

    )
}

// =====================================
// SESSÃO ABERTA
// =====================================

function ActiveSession({ session, register }) {

    const [showCount, setShowCount] =
        useState(false)

    const quantities = Object.fromEntries(

        (session.openingCount?.denominations || [])
            .map(item => [
                item.value,
                item.quantity
            ])

    )

    return (

        <section className="settings__card equipment__form">

            <header className="cash__panel-header">

                <div>

                    <h2>{register.name}</h2>

                    <p className="equipment__hint">
                        {register.code} — Sessão ativa
                    </p>

                </div>

                <span className="cash__status cash__status--open">
                    Aberto
                </span>

            </header>

            <div className="cash__session-info">

                <div>

                    <span>Responsável pela abertura</span>

                    <strong>
                        {session.openedBy?.name ||
                            "Usuário indisponível"}
                    </strong>

                </div>

                <div>

                    <span>Data e horário de abertura</span>

                    <strong>
                        {formatDate(session.openedAt)}
                    </strong>

                </div>

                <div>

                    <span>Troco inicial</span>

                    <strong className="cash__amount">
                        {formatMoney(
                            session.openingCount.total
                        )}
                    </strong>

                </div>

                <div>

                    <span>Identificador da sessão</span>

                    <strong className="cash__session-id">
                        {session._id}
                    </strong>

                </div>

            </div>

            <p className="cash__shared-notice">

                Este caixa já está aberto.
                Outros computadores autorizados podem
                consultar a mesma sessão, sem realizar
                uma nova abertura.

            </p>

            <button
                type="button"
                className="settings__button-secondary"
                onClick={() =>
                    setShowCount(value => !value)
                }
            >
                {showCount
                    ? "Ocultar contagem"
                    : "Consultar contagem de abertura"}
            </button>

            {showCount && (

                <div className="cash__count-grid">

                    <CountTable
                        title="Notas"
                        denominations={BANKNOTES}
                        quantities={quantities}
                        readOnly
                    />

                    <CountTable
                        title="Moedas"
                        denominations={COINS}
                        quantities={quantities}
                        readOnly
                    />

                </div>

            )}

        </section>

    )
}

// =====================================
// MONITORAMENTO DO TERMINAL
// =====================================

function RegisterSession({
    register,
    onBusyChange
}) {

    const [data, setData] = useState(null)
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)

    const [error, setError] = useState("")
    const [actionError, setActionError] = useState("")

    const [lastUpdate, setLastUpdate] = useState(null)
    const [revision, setRevision] = useState(0)

    // Estado da confirmação de abertura.

    const [popup, setPopup] = useState(null)

    const savingRef = useRef(false)
    const mountedRef = useRef(false)

    useEffect(() => {

        mountedRef.current = true

        return () => {
            mountedRef.current = false
        }

    }, [])

    // =====================================
    // SINCRONIZAÇÃO
    // =====================================

    useEffect(() => {

        if (saving) return

        let active = true
        let timer = null
        let controller = null

        async function poll() {

            if (!active) return

            controller = new AbortController()

            try {

                const response =
                    await cashApi.getRegisterState(
                        register._id,
                        controller.signal
                    )

                if (!active || savingRef.current) {
                    return
                }

                const validated =
                    validateRegisterState(response, register)

                setData(validated)
                setLastUpdate(new Date())
                setError("")

                // Se outro computador abrir
                // o caixa, cancelar a confirmação.

                if (validated.status === "open") {
                    setPopup(null)
                }

            } catch (error) {

                if (
                    !active ||
                    savingRef.current ||
                    error.name === "AbortError"
                ) {
                    return
                }

                setPopup(null)

                setError(
                    error.message ||
                    "Não foi possível consultar o caixa"
                )

            } finally {

                if (active && !savingRef.current) {

                    setLoading(false)

                    timer = window.setTimeout(
                        poll,
                        POLLING_INTERVAL
                    )
                }
            }
        }

        poll()

        return () => {

            active = false

            controller?.abort()

            if (timer !== null) {
                window.clearTimeout(timer)
            }
        }

    }, [register, saving, revision])

    // =====================================
    // ABRIR E FECHAR POPUP
    // =====================================

    function handleOpenPopup(opening) {

        if (
            savingRef.current ||
            error ||
            data?.status !== "closed"
        ) {
            return
        }

        setActionError("")

        setPopup({
            title: "Confirmar abertura de caixa",
            total: opening.total,
            denominations: opening.denominations
        })
    }

    function handleClosePopup() {

        if (savingRef.current) return

        setPopup(null)
    }

    // =====================================
    // CONFIRMAR ABERTURA
    // =====================================

    async function handleConfirmOpening() {

        if (
            !popup ||
            savingRef.current ||
            error ||
            data?.status !== "closed"
        ) {
            return
        }

        const denominations = popup.denominations

        savingRef.current = true

        setSaving(true)
        setPopup(null)
        setActionError("")

        onBusyChange(true)

        try {

            const response =
                await cashApi.openSession(
                    register._id,
                    denominations
                )

            if (!mountedRef.current) return

            const session = response?.cashSession

            if (!validateSession(session, register)) {

                throw new Error(
                    "Não foi possível confirmar a abertura. " +
                    "A sessão será consultada novamente."
                )
            }

            setData(current => ({
                ...current,
                status: "open",
                openingPreview: null,
                cashSession: session
            }))

            setLastUpdate(new Date())
            setError("")

        } catch (error) {

            if (mountedRef.current) {

                setActionError(

                    error.status === 409

                        ? "O caixa já está aberto ou foi alterado. " +
                          "Consultando a sessão atual."

                        : error.message ||
                          "Não foi possível confirmar a abertura"

                )

                setError(
                    "Aguardando nova consulta ao servidor."
                )
            }

        } finally {

            savingRef.current = false

            if (mountedRef.current) {

                setSaving(false)
                onBusyChange(false)
                setRevision(value => value + 1)
            }
        }
    }

    // =====================================
    // RENDERIZAÇÃO
    // =====================================

    return (

        <div className="cash__workspace">

            <div className="cash__monitor">

                <span
                    className={
                        "cash__monitor-dot" +
                        (
                            error
                                ? " cash__monitor-dot--error"
                                : ""
                        )
                    }
                />

                <span>

                    {error
                        ? "Sincronização indisponível"
                        : loading
                            ? "Consultando servidor..."
                            : "Sincronização automática ativa"}

                    {lastUpdate &&
                        ` — ${lastUpdate.toLocaleTimeString("pt-BR")}`}

                </span>

                <button
                    type="button"
                    className="settings__button-secondary"
                    disabled={saving}
                    onClick={() =>
                        setRevision(value => value + 1)
                    }
                >
                    Atualizar
                </button>

            </div>

            {error && (

                <p className="settings__error" role="alert">
                    {error}
                </p>

            )}

            {actionError && (

                <p className="settings__notice" role="status">
                    {actionError}
                </p>

            )}

            {loading && !data && (

                <p className="settings__notice">
                    Consultando situação do caixa...
                </p>

            )}

            {data?.status === "closed" && (

                <OpeningForm
                    register={register}
                    preview={data.openingPreview}
                    saving={saving}
                    disabled={Boolean(error)}
                    onRequestOpen={handleOpenPopup}
                />

            )}

            {data?.status === "open" && (

                <ActiveSession
                    key={data.cashSession._id}
                    register={register}
                    session={data.cashSession}
                />

            )}

            {/* POPUP DE CONFIRMAÇÃO */}

            {popup && data?.status === "closed" && (

                <Popup
                    title={popup.title}
                    size="small"
                    onClosePopup={handleClosePopup}
                    disabled={saving}
                >

                    <Confirmation
                        message={
                            `Deseja iniciar a operação do ${register.name} ` +
                            "com o valor de troco informado?"
                        }
                        valueLabel="Troco inicial"
                        value={formatMoney(popup.total)}
                        confirmText="Abrir caixa"
                        cancelText="Cancelar"
                        disabled={saving || Boolean(error)}
                        onConfirm={handleConfirmOpening}
                        onCancel={handleClosePopup}
                    />

                </Popup>

            )}

        </div>

    )
}

// =====================================
// TERMINAIS DA UNIDADE
// =====================================

function StoreCashWorkspace({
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

    const registers = (data || []).filter(
        register => register.active === true
    )

    const selectedRegister =
        registers.find(
            register => register._id === selectedId
        ) ||
        registers[0] ||
        null

    if (loading) {

        return (

            <p className="settings__notice">
                Carregando caixas da unidade...
            </p>

        )
    }

    if (error) {

        return (

            <div className="settings__card equipment__form">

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

        )
    }

    if (!selectedRegister) {

        return (

            <p className="settings__notice">

                Nenhum terminal de caixa ativo.
                Solicite ao proprietário o cadastro
                de um terminal nas configurações.

            </p>

        )
    }

    return (

        <div className="cash__layout">

            <aside className="equipment__list">

                <h2 className="cash__list-title">
                    Terminais
                </h2>

                {registers.map(register => (

                    <button
                        key={register._id}
                        type="button"
                        disabled={busy}
                        aria-pressed={
                            selectedRegister._id === register._id
                        }
                        className={
                            "equipment__list-item" +
                            (
                                selectedRegister._id === register._id
                                    ? " equipment__list-item--selected"
                                    : ""
                            )
                        }
                        onClick={() =>
                            setSelectedId(register._id)
                        }
                    >

                        <strong>{register.name}</strong>

                        <span>
                            Código: {register.code}
                        </span>

                        <span className="equipment__active">
                            Terminal ativo
                        </span>

                    </button>

                ))}

            </aside>

            <RegisterSession
                key={selectedRegister._id}
                register={selectedRegister}
                onBusyChange={onBusyChange}
            />

        </div>

    )
}

// =====================================
// PÁGINA DE CAIXA
// =====================================

function CashPage({ userId }) {

    const {
        data,
        loading,
        error,
        reload
    } = useSettingsData(loadStores, userId)

    const [storeId, setStoreId] = useState(() => new URLSearchParams(window.location.search).get("storeId") || "")
    const [busy, setBusy] = useState(false)

    const stores = data || []

    const selectedStore =
        stores.find(store => store._id === storeId) ||
        stores[0] ||
        null

    return (

        <section className="cash-page settings-page">

            <header className="settings__header">

                <h1>Controle de caixa</h1>

                <p>
                    Abra e acompanhe os caixas da sua unidade.
                </p>

            </header>

            {loading && (

                <p className="settings__notice">
                    Carregando unidades...
                </p>

            )}

            {!loading && error && (

                <div className="settings__card equipment__form">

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

            {!loading && !error && !selectedStore && (

                <p className="settings__notice">
                    Nenhuma unidade ativa vinculada ao usuário.
                </p>

            )}

            {!loading && !error && selectedStore && (

                <>

                    <div className="settings__store-selector">

                        <label htmlFor="cash-store">
                            Unidade selecionada
                        </label>

                        <select
                            id="cash-store"
                            value={selectedStore._id}
                            disabled={busy}
                            onChange={event =>
                                setStoreId(event.target.value)
                            }
                        >

                            {stores.map(store => (

                                <option
                                    key={store._id}
                                    value={store._id}
                                >
                                    {store.name} — {store.code}
                                </option>

                            ))}

                        </select>

                    </div>

                    <StoreCashWorkspace
                        key={selectedStore._id}
                        store={selectedStore}
                        busy={busy}
                        onBusyChange={setBusy}
                    />

                </>

            )}

        </section>

    )
}

// =====================================
// EXPORTAR PÁGINA
// =====================================

export default function Cash() {

    const { currentUser } =
        useContext(CurrentUserContext)

    if (
        !["owner", "employee"].includes(currentUser?.role)
    ) {

        return (

            <p className="settings__error">
                Você não possui acesso ao controle de caixa.
            </p>

        )
    }

    const userId = currentUser._id || currentUser.id

    return (

        <CashPage
            key={userId}
            userId={userId}
        />

    )
}
