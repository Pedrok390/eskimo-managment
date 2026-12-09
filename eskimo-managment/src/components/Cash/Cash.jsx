
import {
    useContext,
    useEffect,
    useRef,
    useState
} from "react"

import {
    FiLock,
    FiRefreshCw,
    FiClock,
    FiDollarSign,
    FiLayers,
    FiAlertTriangle
} from "react-icons/fi"

import CurrentUserContext from
    "../../contexts/CurrentUserContext"

import settingsApi from "../../utils/settingsApi"
import cashApi from "../../utils/cashApi"
import cashClosingApi, {
    groupApi as cashGroupClosingApi
} from "../../utils/cashClosingApi"
import pdvApi, {
    PDV_TEST_ENABLED
} from "../../utils/pdvApi"

import { useSettingsData } from
    "../../utils/useSettingsRequest"

import Popup from "../Popup/Popup"

import Confirmation from
    "../Popup/components/Confirmation/Confirmation"

import CashClosing from
    "../Popup/components/CashClosing/CashClosing"

import CashGroupClosing from
    "../Popup/components/CashGroupClosing/CashGroupClosing"

import CashClosingHistory from "./CashClosingHistory"

// =====================================
// CONSTANTES
// =====================================

const POLLING_INTERVAL = 5000

const BANKNOTES = [
    20000, 10000, 5000, 2000,
    1000, 500, 200
]

const COINS = [
    100, 50, 25, 10, 5, 1
]

const DENOMINATIONS = [
    ...BANKNOTES,
    ...COINS
]

// =====================================
// FORMATAÇÃO
// =====================================

function formatMoney(cents) {
    return Number.isSafeInteger(cents)
        ? (cents / 100).toLocaleString("pt-BR", {
            style: "currency",
            currency: "BRL"
        })
        : "—"
}

function formatDate(value) {
    if (!value) return "—"

    const date = new Date(value)

    return Number.isFinite(date.getTime())
        ? date.toLocaleString("pt-BR", {
            timeZone: "America/Sao_Paulo"
        })
        : "—"
}

// =====================================
// CONSULTAR UNIDADES
// =====================================

async function loadStores(_, signal) {
    const stores =
        await settingsApi.getStores(signal)

    if (!Array.isArray(stores)) {
        throw new Error(
            "Lista de unidades inválida."
        )
    }

    return stores
}

// =====================================
// OPERAÇÕES INDIVIDUAIS PENDENTES
// =====================================

function getJournalPrefix({
    operation,
    userId,
    storeId,
    cashRegisterId
}) {
    return [
        "eskimo",
        operation,
        encodeURIComponent(
            pdvApi.getEnvironmentKey()
        ),
        userId,
        storeId,
        cashRegisterId
    ].join(":") + ":"
}

function findPendingSessions(prefix) {
    const sessions = new Set()

    for (
        let index = 0;
        index < localStorage.length;
        index++
    ) {
        const key = localStorage.key(index)

        if (!key || !key.startsWith(prefix)) {
            continue
        }

        const sessionId =
            key.slice(prefix.length)

        if (!/^[a-f0-9]{24}$/i.test(sessionId)) {
            throw new Error(
                "Existe um registro local com sessão inválida."
            )
        }

        if (localStorage.getItem(key) !== null) {
            sessions.add(sessionId)
        }
    }

    return [...sessions]
}

function readLocalOperations(userId, register) {
    if (!PDV_TEST_ENABLED) {
        return {
            closings: [],
            movements: [],
            error: ""
        }
    }

    try {
        const scope = {
            userId: String(userId),
            storeId: String(register.store),
            cashRegisterId: String(register._id)
        }

        return {
            closings: findPendingSessions(
                getJournalPrefix({
                    ...scope,
                    operation: "cash-closing-v1"
                })
            ),

            movements: findPendingSessions(
                getJournalPrefix({
                    ...scope,
                    operation: "cash-movement-v1"
                })
            ),

            error: ""
        }

    } catch (error) {
        return {
            closings: [],
            movements: [],

            error:
                error.message ||
                "Não foi possível consultar operações locais."
        }
    }
}

// =====================================
// OPERAÇÕES EM GRUPO PENDENTES
// =====================================

function readGroupState(storeId) {
    const id = String(storeId || "")

    if (!PDV_TEST_ENABLED || !id) {
        return {
            storeId: id,
            pending: null,
            individualPending: false,
            error: "",
            ready: true
        }
    }

    try {
        return {
            storeId: id,

            pending:
                cashGroupClosingApi.readPending(id),

            individualPending:
                cashGroupClosingApi.hasIndividualPending(id),

            error: "",
            ready: true
        }

    } catch (error) {
        return {
            storeId: id,
            pending: null,
            individualPending: false,

            error:
                error.message ||
                "Não foi possível consultar o fechamento em grupo.",

            ready: true
        }
    }
}

// =====================================
// MONITORAR REGISTRO LOCAL DO GRUPO
// =====================================

function useGroupState(storeId) {
    const id = String(storeId || "")

    const [state, setState] =
        useState(() => readGroupState(id))

    useEffect(() => {
        function sync() {
            setState(readGroupState(id))
        }

        sync()

        if (!PDV_TEST_ENABLED || !id) {
            return
        }

        window.addEventListener(
            "storage",
            sync
        )

        window.addEventListener(
            "focus",
            sync
        )

        // Verificar alterações realizadas
        // na mesma aba do navegador.

        const timer = window.setInterval(
            sync,
            POLLING_INTERVAL
        )

        return () => {
            window.removeEventListener(
                "storage",
                sync
            )

            window.removeEventListener(
                "focus",
                sync
            )

            window.clearInterval(timer)
        }

    }, [id])

    function reload() {
        const current = readGroupState(id)

        setState(current)

        return current
    }

    // Não reutilizar os registros
    // de outra unidade durante a troca.

    const current =
        state.storeId === id

            ? state

            : {
                storeId: id,
                pending: null,
                individualPending: false,
                error: "",
                ready: false
            }

    return {
        ...current,
        reload
    }
}

// =====================================
// POLÍTICA DE FECHAMENTO
// =====================================

function useClosingPolicy(storeId, userId) {
    const [policy, setPolicy] =
        useState(null)

    const [loading, setLoading] =
        useState(PDV_TEST_ENABLED)

    const [error, setError] =
        useState("")

    const [revision, setRevision] =
        useState(0)

    useEffect(() => {
        if (!PDV_TEST_ENABLED || !storeId) {
            setPolicy(null)
            setLoading(false)
            setError("")

            return
        }

        let active = true
        let controller = null

        async function loadPolicy() {
            controller?.abort()

            const currentController =
                new AbortController()

            controller = currentController

            setLoading(true)
            setPolicy(null)
            setError("")

            try {
                const result =
                    await cashClosingApi.getPolicy(
                        String(storeId),
                        currentController.signal
                    )

                if (
                    !active ||
                    currentController.signal.aborted
                ) {
                    return
                }

                setPolicy(result)

            } catch (error) {
                if (
                    !active ||
                    currentController.signal.aborted
                ) {
                    return
                }

                setPolicy(null)

                setError(
                    error.message ||
                    "Não foi possível consultar as configurações."
                )

            } finally {
                if (
                    active &&
                    !currentController.signal.aborted
                ) {
                    setLoading(false)
                }
            }
        }

        loadPolicy()

        window.addEventListener(
            "focus",
            loadPolicy
        )

        return () => {
            active = false
            controller?.abort()

            window.removeEventListener(
                "focus",
                loadPolicy
            )
        }

    }, [
        storeId,
        userId,
        revision
    ])

    function reload() {
        setPolicy(null)

        setLoading(
            PDV_TEST_ENABLED && Boolean(storeId)
        )

        setRevision(value => value + 1)
    }

    return {
        policy:
            policy?.storeId === String(storeId)
                ? policy
                : null,

        loading,
        error,
        reload
    }
}

// =====================================
// VALIDAR RESPOSTA DA SESSÃO
// =====================================

function validateSession(session, register) {
    return Boolean(
        session?._id &&

        session.status === "open" &&

        session.cashRegister ===
            String(register._id) &&

        session.store ===
            String(register.store) &&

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
        data?.cashRegister?.id !==
            String(register._id) ||

        data.cashRegister.store !==
            String(register.store)
    ) {
        throw new Error(
            "Resposta incompatível com o caixa selecionado."
        )
    }

    if (data.status === "open") {
        if (!validateSession(
            data.cashSession,
            register
        )) {
            throw new Error(
                "Sessão de caixa inválida."
            )
        }

        return data
    }

    if (
        data.status !== "closed" ||
        data.cashSession !== null
    ) {
        throw new Error(
            "Situação do caixa inválida."
        )
    }

    const denominations =
        data.openingPreview?.denominations

    if (
        !Array.isArray(denominations) ||

        denominations.length !==
            DENOMINATIONS.length
    ) {
        throw new Error(
            "Contagem inicial indisponível."
        )
    }

    const valid = DENOMINATIONS.every(value => {
        const matches = denominations.filter(
            item => item?.value === value
        )

        return (
            matches.length === 1 &&

            Number.isSafeInteger(
                matches[0].quantity
            ) &&

            matches[0].quantity >= 0 &&

            matches[0].quantity <= 100000
        )
    })

    if (!valid) {
        throw new Error(
            "Denominações recebidas são inválidas."
        )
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

                                    <td>{formatMoney(value)}</td>

                                    <td>

                                        {readOnly ? quantity : (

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
// ABERTURA DE CAIXA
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

            Number.isSafeInteger(
                Number(quantity)
            ) &&

            Number(quantity) <= 100000
        )
    })

    const total = DENOMINATIONS.reduce(
        (sum, value) =>
            sum +
            value * (Number(quantities[value]) || 0),
        0
    )

    function handleQuantity(value, quantity) {
        if (
            disabled ||
            saving ||
            !/^\d{0,6}$/.test(quantity)
        ) {
            return
        }

        setQuantities(current => ({
            ...current,
            [value]: quantity
        }))
    }

    function handleReset() {
        if (disabled || saving) return

        setQuantities(
            getSuggestedQuantities(preview)
        )
    }

    function handleSubmit(event) {
        event.preventDefault()

        if (
            disabled ||
            saving ||
            !valid
        ) {
            return
        }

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

                <strong>{formatMoney(total)}</strong>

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

function ActiveSession({
    session,
    register,
    canClose,
    closingRestriction,
    onRequestClose
}) {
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
                        {formatMoney(session.openingCount.total)}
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

            {closingRestriction && (

                <p className="equipment__hint">
                    {closingRestriction}
                </p>

            )}

            <footer className="settings__actions">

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

                <button
                    type="button"
                    className="settings__button"
                    disabled={!canClose}
                    title={
                        closingRestriction ||
                        "Realizar fechamento individual"
                    }
                    onClick={onRequestClose}
                >

                    <FiLock aria-hidden="true" />

                    {" "}Fechar caixa

                </button>

            </footer>

        </section>
    )
}

// =====================================
// MONITORAMENTO DO TERMINAL
// =====================================

function RegisterSession({
    userId,
    store,
    register,
    closingPolicy,
    groupState,
    onBusyChange
}) {
    const [data, setData] = useState(null)
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState("")
    const [actionError, setActionError] = useState("")
    const [success, setSuccess] = useState("")
    const [lastUpdate, setLastUpdate] = useState(null)
    const [revision, setRevision] = useState(0)
    const [popup, setPopup] = useState(null)

    const [closingDialog, setClosingDialog] =
        useState(null)

    const [localOperations, setLocalOperations] =
        useState(() =>
            readLocalOperations(userId, register)
        )

    const savingRef = useRef(false)
    const mountedRef = useRef(false)
    const closingRef = useRef(false)

    // A política agora é compartilhada
    // com o controle de fechamento em grupo.

    const {
        policy,
        loading: policyLoading,
        error: policyError,
        reload: reloadPolicy
    } = closingPolicy

    // =====================================
    // CICLO DE VIDA
    // =====================================

    useEffect(() => {
        mountedRef.current = true

        return () => {
            mountedRef.current = false

            onBusyChange(false)
        }

    }, [onBusyChange])

    useEffect(() => {
        onBusyChange(
            Boolean(
                saving ||
                popup ||
                closingDialog
            )
        )

    }, [
        saving,
        popup,
        closingDialog,
        onBusyChange
    ])

    // =====================================
    // SINCRONIZAR REGISTROS LOCAIS
    // =====================================

    useEffect(() => {
        function syncLocalOperations() {
            setLocalOperations(
                readLocalOperations(
                    userId,
                    register
                )
            )
        }

        syncLocalOperations()

        window.addEventListener(
            "storage",
            syncLocalOperations
        )

        window.addEventListener(
            "focus",
            syncLocalOperations
        )

        return () => {
            window.removeEventListener(
                "storage",
                syncLocalOperations
            )

            window.removeEventListener(
                "focus",
                syncLocalOperations
            )
        }

    }, [userId, register])

    // =====================================
    // SINCRONIZAÇÃO COM O SERVIDOR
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

                if (
                    !active ||
                    savingRef.current
                ) {
                    return
                }

                const validated =
                    validateRegisterState(
                        response,
                        register
                    )

                setData(validated)
                setLastUpdate(new Date())
                setError("")

                if (validated.status === "open") {
                    setPopup(null)
                }

                // Preservar o popup de fechamento
                // até o operador conferir o resultado.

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
                    "Não foi possível consultar o caixa."
                )

            } finally {
                if (
                    active &&
                    !savingRef.current
                ) {
                    setLocalOperations(
                        readLocalOperations(
                            userId,
                            register
                        )
                    )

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

    }, [
        register,
        userId,
        saving,
        revision
    ])

    // =====================================
    // RESTRIÇÕES
    // =====================================

    const hasPendingClosing =
        localOperations.closings.length > 0

    const hasPendingMovement =
        Boolean(data?.cashSession?._id) &&

        localOperations.movements.includes(
            String(data.cashSession._id)
        )

    const groupBlocked =
        PDV_TEST_ENABLED && (
            !groupState.ready ||
            Boolean(groupState.pending) ||
            Boolean(groupState.error)
        )

    const individualClosingAllowed =
        policy?.individualAllowed === true &&

        ["individual", "both"].includes(
            policy.closingMode
        )

    let closingRestriction = ""

    if (!PDV_TEST_ENABLED) {
        closingRestriction =
            "Fechamento de teste desabilitado."

    } else if (groupBlocked) {
        closingRestriction =
            "Verifique o fechamento em grupo antes de iniciar outra operação."

    } else if (localOperations.error) {
        closingRestriction =
            "Não foi possível verificar os registros locais."

    } else if (hasPendingClosing) {
        closingRestriction =
            "Recupere o fechamento pendente antes de iniciar outro."

    } else if (hasPendingMovement) {
        closingRestriction =
            "Existe uma movimentação pendente. Resolva-a no PDV."

    } else if (error) {
        closingRestriction =
            "Aguardando confirmação da situação do caixa."

    } else if (policyLoading) {
        closingRestriction =
            "Consultando configuração de fechamento..."

    } else if (policyError || !policy) {
        closingRestriction =
            "Configuração de fechamento indisponível."

    } else if (!individualClosingAllowed) {
        closingRestriction =
            "Esta unidade não permite fechamento individual."
    }

    const canClose =
        PDV_TEST_ENABLED &&
        individualClosingAllowed &&
        data?.status === "open" &&
        Boolean(data.cashSession?._id) &&
        !loading &&
        !saving &&
        !popup &&
        !closingDialog &&
        !closingRestriction

    // Um erro na consulta da política não
    // impede a abertura. Um fechamento em
    // grupo pendente, entretanto, impede.

    const openingBlocked =
        loading ||
        Boolean(error) ||
        Boolean(closingDialog) ||
        hasPendingClosing ||
        Boolean(localOperations.error) ||
        groupBlocked

    // =====================================
    // ATUALIZAR REGISTROS PENDENTES
    // =====================================

    function refreshLocalOperations() {
        const result =
            readLocalOperations(
                userId,
                register
            )

        setLocalOperations(result)

        return result
    }

    function verifyGroupAvailable() {
        const current =
            groupState.reload()

        if (
            current.pending ||
            current.error ||
            !current.ready
        ) {
            setActionError(
                current.error ||

                "Existe um fechamento em grupo pendente. Confira o resultado antes de continuar."
            )

            return false
        }

        return true
    }

    // =====================================
    // CONFIRMAÇÃO DE ABERTURA
    // =====================================

    function handleOpenPopup(opening) {
        if (
            savingRef.current ||
            closingRef.current ||
            loading ||
            error ||
            data?.status !== "closed"
        ) {
            return
        }

        if (!verifyGroupAvailable()) {
            return
        }

        const operations =
            refreshLocalOperations()

        if (
            operations.error ||
            operations.closings.length
        ) {
            setActionError(
                "Resolva os registros pendentes antes de abrir outro caixa."
            )

            return
        }

        setSuccess("")
        setActionError("")

        onBusyChange(true)

        setPopup({
            title: "Confirmar abertura de caixa",

            total: opening.total,

            denominations:
                opening.denominations
        })
    }

    function handleClosePopup() {
        if (savingRef.current) return

        setPopup(null)

        onBusyChange(false)
    }

    // =====================================
    // ABRIR CAIXA
    // =====================================

    async function handleConfirmOpening() {
        if (
            !popup ||
            savingRef.current ||
            closingRef.current ||
            loading ||
            error ||
            data?.status !== "closed"
        ) {
            return
        }

        // Conferir novamente imediatamente
        // antes da abertura da sessão.

        if (!verifyGroupAvailable()) {
            setPopup(null)

            return
        }

        const operations =
            refreshLocalOperations()

        if (
            operations.error ||
            operations.closings.length
        ) {
            setPopup(null)

            setActionError(
                "Existe um fechamento pendente. A abertura foi bloqueada."
            )

            return
        }

        const denominations =
            popup.denominations

        savingRef.current = true

        setSaving(true)
        setPopup(null)
        setActionError("")
        setSuccess("")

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

            setSuccess(
                "Caixa aberto com sucesso."
            )

        } catch (error) {
            if (mountedRef.current) {
                setActionError(
                    error.status === 409

                        ? "O caixa já está aberto ou foi alterado. Consultando a sessão atual."

                        : error.message ||
                            "Não foi possível confirmar a abertura."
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

                reloadPolicy()
            }
        }
    }

    // =====================================
    // INICIAR FECHAMENTO INDIVIDUAL
    // =====================================

    function handleRequestClosing() {
        if (
            !canClose ||
            savingRef.current ||
            closingRef.current
        ) {
            return
        }

        if (!verifyGroupAvailable()) {
            return
        }

        const operations =
            refreshLocalOperations()

        const sessionId =
            String(data.cashSession._id)

        if (
            operations.error ||

            operations.closings.length ||

            operations.movements.includes(
                sessionId
            )
        ) {
            setActionError(
                "Existe uma operação pendente que precisa ser conferida."
            )

            return
        }

        closingRef.current = true

        onBusyChange(true)

        setPopup(null)
        setActionError("")
        setSuccess("")

        setClosingDialog({
            sessionId,

            registerId:
                String(register._id),

            storeId:
                String(register.store),

            registerName:
                register.name
        })
    }

    // =====================================
    // RECUPERAR FECHAMENTO INDIVIDUAL
    // =====================================

    function handleRecoverClosing(sessionId) {
        if (
            !PDV_TEST_ENABLED ||
            savingRef.current ||
            closingRef.current ||
            popup
        ) {
            return
        }

        const operations =
            refreshLocalOperations()

        if (
            operations.error ||

            !operations.closings.includes(
                sessionId
            )
        ) {
            setActionError(
                "O fechamento pendente não foi localizado neste navegador."
            )

            setRevision(value => value + 1)

            return
        }

        // Permitir recuperar uma operação
        // individual anteriormente enviada.
        //
        // Não criar outro fechamento.
        // Isso evita impedir a resolução
        // de registros pendentes coexistentes.

        closingRef.current = true

        onBusyChange(true)

        setActionError("")
        setSuccess("")

        setClosingDialog({
            sessionId,

            registerId:
                String(register._id),

            storeId:
                String(register.store),

            registerName:
                register.name
        })
    }

    // =====================================
    // RESULTADO INDIVIDUAL
    // =====================================

    function handleClosingCompleted(closing) {
        if (
            !closingDialog ||

            closing?.status !== "closed" ||

            closing.cashSessionId !==
                closingDialog.sessionId ||

            closing.cashRegisterId !==
                closingDialog.registerId ||

            closing.storeId !==
                closingDialog.storeId
        ) {
            setActionError(
                "Não foi possível identificar o resultado do fechamento."
            )

            return
        }

        setActionError("")

        setSuccess(
            `${register.name} encerrado com sucesso. ` +

            `Dinheiro contado: ${
                formatMoney(
                    closing.cash.countedInCents
                )
            }. ` +

            `Diferença: ${
                formatMoney(
                    closing.cash.differenceInCents
                )
            }.`
        )
    }

    function handleCloseClosing() {
        closingRef.current = false

        setClosingDialog(null)

        onBusyChange(false)

        refreshLocalOperations()

        groupState.reload()

        // Recarregar a situação do caixa
        // e a sugestão das moedas.

        setData(null)
        setLoading(true)

        setRevision(value => value + 1)

        reloadPolicy()
    }

    // =====================================
    // ATUALIZAÇÃO MANUAL
    // =====================================

    function handleRefresh() {
        if (
            savingRef.current ||
            closingRef.current
        ) {
            return
        }

        setLoading(true)
        setPopup(null)

        refreshLocalOperations()

        groupState.reload()

        setRevision(value => value + 1)

        reloadPolicy()
    }

    // =====================================
    // INTERFACE
    // =====================================

    return (
        <div className="cash__workspace">

            {/* SINCRONIZAÇÃO */}

            <div className="cash__monitor">

                <span className={
                    "cash__monitor-dot" +

                    (
                        error
                            ? " cash__monitor-dot--error"
                            : ""
                    )
                } />

                <span>

                    {error
                        ? "Sincronização indisponível"

                        : loading
                            ? "Consultando servidor..."

                            : "Sincronização automática ativa"}

                    {lastUpdate &&
                        ` — ${lastUpdate.toLocaleTimeString(
                            "pt-BR",
                            {
                                timeZone:
                                    "America/Sao_Paulo"
                            }
                        )}`}

                </span>

                <button
                    type="button"
                    className="settings__button-secondary"
                    disabled={
                        saving ||
                        Boolean(popup) ||
                        Boolean(closingDialog)
                    }
                    onClick={handleRefresh}
                >
                    <FiRefreshCw aria-hidden="true" />

                    {" "}Atualizar
                </button>

            </div>

            {error && (
                <p
                    className="settings__error"
                    role="alert"
                >
                    {error}
                </p>
            )}

            {actionError && (
                <p
                    className="settings__notice"
                    role="status"
                >
                    {actionError}
                </p>
            )}

            {success && (
                <p
                    className="settings__notice"
                    role="status"
                >
                    {success}
                </p>
            )}

            {localOperations.error && (
                <p
                    className="settings__error"
                    role="alert"
                >
                    {localOperations.error}

                    {" "}

                    Não exclua os registros locais
                    sem conferir as operações.
                </p>
            )}

            {/* BLOQUEIO DE ABERTURA */}

            {groupBlocked &&
                data?.status === "closed" && (

                    <p
                        className="settings__notice"
                        role="status"
                    >
                        A abertura está temporariamente
                        bloqueada até a conferência do
                        fechamento em grupo.
                    </p>

                )}

            {/* FECHAMENTOS INDIVIDUAIS PENDENTES */}

            {hasPendingClosing &&
                !closingDialog && (

                    <section className="settings__card equipment__form">

                        <h3>Fechamento individual pendente</h3>

                        <p className="equipment__hint">
                            Existe um fechamento cujo resultado
                            precisa ser confirmado.
                            Recupere a operação original.
                        </p>

                        {localOperations.closings.map(
                            sessionId => (

                                <div
                                    key={sessionId}
                                    className="settings__actions"
                                >

                                    <span className="equipment__hint">
                                        Sessão: {
                                            sessionId
                                                .slice(-8)
                                                .toUpperCase()
                                        }
                                    </span>

                                    <button
                                        type="button"
                                        className="settings__button"
                                        disabled={
                                            saving ||
                                            Boolean(popup) ||
                                            !PDV_TEST_ENABLED
                                        }
                                        onClick={() =>
                                            handleRecoverClosing(
                                                sessionId
                                            )
                                        }
                                    >
                                        Recuperar fechamento
                                    </button>

                                </div>
                            )
                        )}

                    </section>

                )}

            {loading && !data && (
                <p className="settings__notice">
                    Consultando situação do caixa...
                </p>
            )}

            {/* CAIXA FECHADO */}

            {data?.status === "closed" &&
                !closingDialog && (

                    <OpeningForm
                        register={register}
                        preview={data.openingPreview}
                        saving={saving}
                        disabled={openingBlocked}
                        onRequestOpen={handleOpenPopup}
                    />

                )}

            {/* CAIXA ABERTO */}

            {data?.status === "open" && (

                <ActiveSession
                    key={data.cashSession._id}
                    register={register}
                    session={data.cashSession}
                    canClose={canClose}
                    closingRestriction={closingRestriction}
                    onRequestClose={handleRequestClosing}
                />

            )}

            {/* CONFIRMAR ABERTURA */}

            {popup &&
                !closingDialog &&
                data?.status === "closed" && (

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
                            disabled={
                                saving ||
                                openingBlocked
                            }
                            onConfirm={handleConfirmOpening}
                            onCancel={handleClosePopup}
                        />

                    </Popup>

                )}

            {/* FECHAMENTO INDIVIDUAL */}

            {closingDialog && (

                <CashClosing
                    key={
                        `${closingDialog.registerId}:${closingDialog.sessionId}`
                    }
                    userId={userId}
                    storeId={closingDialog.storeId}
                    cashRegisterId={closingDialog.registerId}
                    cashSessionId={closingDialog.sessionId}
                    registerName={closingDialog.registerName}
                    onClosed={handleClosingCompleted}
                    onClosePopup={handleCloseClosing}
                />

            )}

        </div>
    )
}

// =====================================
// TERMINAIS DA UNIDADE
// =====================================

function StoreCashWorkspace({
    userId,
    store,
    busy,
    closingPolicy,
    groupState,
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

    const [selectedId, setSelectedId] =
        useState(() =>
            new URLSearchParams(
                window.location.search
            ).get("cashRegisterId") || ""
        )

    const registers = (data || []).filter(
        register => register.active === true
    )

    const selectedRegister =
        registers.find(
            register => register._id === selectedId
        ) ||

        registers[0] ||

        null

    if (loading && !data) {
        return (
            <p className="settings__notice">
                Carregando caixas da unidade...
            </p>
        )
    }

    if (error && !data) {
        return (
            <div className="settings__card equipment__form">

                <p
                    className="settings__error"
                    role="alert"
                >
                    {error}
                </p>

                <button
                    type="button"
                    className="settings__button"
                    onClick={reload}
                    disabled={busy}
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

    function handleSelectRegister(registerId) {
        if (busy) return

        setSelectedId(registerId)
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
                            selectedRegister._id ===
                                register._id
                        }
                        className={
                            "equipment__list-item" +

                            (
                                selectedRegister._id ===
                                    register._id

                                    ? " equipment__list-item--selected"

                                    : ""
                            )
                        }
                        onClick={() =>
                            handleSelectRegister(
                                register._id
                            )
                        }
                    >

                        <strong>{register.name}</strong>

                        <span>Código: {register.code}</span>

                        <span className="equipment__active">
                            Terminal ativo
                        </span>

                    </button>

                ))}

            </aside>

            <RegisterSession
                key={selectedRegister._id}
                userId={userId}
                store={store}
                register={selectedRegister}
                closingPolicy={closingPolicy}
                groupState={groupState}
                onBusyChange={onBusyChange}
            />

        </div>
    )
}

// =====================================
// PAINEL DE FECHAMENTO EM GRUPO
// =====================================

function GroupClosingPanel({
    userId,
    closingPolicy,
    groupState,
    busy,
    onOpen,
    onRecover
}) {
    if (!PDV_TEST_ENABLED) {
        return null
    }

    const {
        policy,
        loading,
        error,
        reload
    } = closingPolicy

    const pending = groupState.pending

    const otherOperator =
        Boolean(pending) &&

        pending.userId !== String(userId)

    const groupAllowed =
        policy?.groupAllowed === true &&

        ["group", "both"].includes(
            policy.closingMode
        )

    let restriction = ""

    if (!groupState.ready) {
        restriction =
            "Consultando operações pendentes..."

    } else if (groupState.error) {
        restriction =
            "Não foi possível verificar os registros locais."

    } else if (groupState.individualPending) {
        restriction =
            "Resolva os fechamentos e movimentações individuais pendentes."

    } else if (loading) {
        restriction =
            "Consultando configuração de fechamento..."

    } else if (error || !policy) {
        restriction =
            "Configuração de fechamento indisponível."

    } else if (!groupAllowed) {
        restriction =
            "Esta unidade não permite fechamento em grupo."
    }

    const canStart =
        !busy &&
        !pending &&
        !restriction

    return (
        <section className="settings__card cash__group-panel">

            <div className="cash__group-panel-header">

                <div className="cash__group-panel-title">

                    <span className="cash__group-panel-icon">

                        <FiLayers aria-hidden="true" />

                    </span>

                    <div>

                        <h2>Fechamento em grupo</h2>

                        <p className="equipment__hint">
                            Confira todas as gavetas e
                            maquininhas compartilhadas da unidade.
                        </p>

                    </div>

                </div>

                <button
                    type="button"
                    className="settings__button-secondary"
                    disabled={busy || loading}
                    onClick={() => {
                        groupState.reload()

                        reload()
                    }}
                    aria-label="Atualizar configurações de caixa"
                    title="Atualizar configurações de caixa"
                >
                    <FiRefreshCw aria-hidden="true" />
                </button>

            </div>

            {/* CONFIGURAÇÕES */}

            {policy && (

                <div className="cash__group-policy">

                    <span>Modalidade configurada:</span>

                    <strong>
                        {
                            {
                                individual: "Individual",
                                group: "Em grupo",
                                both: "Individual e em grupo"
                            }[policy.closingMode] ||
                            "Indisponível"
                        }
                    </strong>

                </div>

            )}

            {error && (

                <p
                    className="settings__error"
                    role="alert"
                >
                    {error}
                </p>

            )}

            {groupState.error && (

                <div className="cash__group-warning">

                    <FiAlertTriangle aria-hidden="true" />

                    <div>

                        <strong>
                            Erro ao consultar operações pendentes
                        </strong>

                        <p>
                            {groupState.error}
                        </p>

                        <p>
                            Não exclua os registros locais
                            antes de conferir as operações.
                        </p>

                    </div>

                </div>

            )}

            {/* FECHAMENTO EM GRUPO PENDENTE */}

            {pending && (

                <div className="cash__group-warning">

                    <FiAlertTriangle aria-hidden="true" />

                    <div>

                        <strong>
                            Fechamento em grupo pendente
                        </strong>

                        <p>
                            O resultado da operação ainda
                            precisa ser confirmado.
                        </p>

                        <small>
                            Operação: {
                                pending.payload.requestId
                            }
                        </small>

                        <p>
                            Novas aberturas e fechamentos
                            individuais estão bloqueados
                            neste controle de caixa.
                        </p>

                        {otherOperator && (

                            <p>
                                Esta operação pertence
                                a outro operador.
                                Utilize a conta original
                                para recuperá-la.
                            </p>

                        )}

                    </div>

                </div>

            )}

            {/* AÇÕES */}

            <div className="cash__group-panel-actions">

                {pending ? (

                    <button
                        type="button"
                        className="settings__button"
                        disabled={
                            busy ||
                            Boolean(groupState.error)
                        }
                        onClick={onRecover}
                    >

                        <FiRefreshCw aria-hidden="true" />

                        Recuperar fechamento em grupo

                    </button>

                ) : (

                    <>

                        {restriction && (

                            <p className="equipment__hint">
                                {restriction}
                            </p>

                        )}

                        <button
                            type="button"
                            className="settings__button"
                            disabled={!canStart}
                            title={
                                restriction ||
                                "Iniciar conferência conjunta dos caixas"
                            }
                            onClick={onOpen}
                        >

                            <FiLock aria-hidden="true" />

                            Fechar caixas em grupo

                        </button>

                    </>

                )}

            </div>

        </section>
    )
}

// =====================================
// PÁGINA DE CONTROLE DE CAIXA
// =====================================

function CashPage({ userId }) {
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
        useState(() =>
            new URLSearchParams(
                window.location.search
            ).get("storeId") || ""
        )

    const [operationBusy, setOperationBusy] =
        useState(false)

    const [activeTab, setActiveTab] =
        useState("operation")

    const [groupDialog, setGroupDialog] =
        useState(null)

    const [groupMessage, setGroupMessage] =
        useState("")

    const [groupError, setGroupError] =
        useState("")

    const stores = data || []

    const selectedStore =
        stores.find(
            store => store._id === storeId
        ) ||

        stores[0] ||

        null

    const selectedStoreId =
        String(selectedStore?._id || "")

    const closingPolicy =
        useClosingPolicy(
            selectedStoreId,
            userId
        )

    const groupState =
        useGroupState(
            selectedStoreId
        )

    const busy =
        operationBusy ||
        Boolean(groupDialog)

    // =====================================
    // TROCAR UNIDADE
    // =====================================

    function handleChangeStore(value) {
        if (busy) return

        setGroupMessage("")
        setGroupError("")

        setStoreId(value)
    }

    // =====================================
    // TROCAR ABA
    // =====================================

    function handleChangeTab(value) {
        if (busy) return

        if (
            value === "history" &&
            !PDV_TEST_ENABLED
        ) {
            return
        }

        setActiveTab(value)
    }

    // =====================================
    // ABRIR FECHAMENTO EM GRUPO
    // =====================================

    function handleOpenGroup() {
        if (
            busy ||
            !PDV_TEST_ENABLED ||
            !selectedStore
        ) {
            return
        }

        setGroupError("")
        setGroupMessage("")

        const current =
            groupState.reload()

        if (current.error || !current.ready) {
            setGroupError(
                current.error ||
                "Não foi possível verificar os registros locais."
            )

            return
        }

        if (current.pending) {
            setGroupError(
                "Já existe um fechamento em grupo pendente."
            )

            return
        }

        if (current.individualPending) {
            setGroupError(
                "Resolva as operações individuais pendentes antes do fechamento em grupo."
            )

            return
        }

        const policy =
            closingPolicy.policy

        if (
            closingPolicy.loading ||

            closingPolicy.error ||

            !policy ||

            policy.storeId !== selectedStoreId ||

            !policy.groupAllowed ||

            !["group", "both"].includes(
                policy.closingMode
            )
        ) {
            setGroupError(
                "Não foi possível confirmar a autorização para fechamento em grupo."
            )

            return
        }

        // Manter o escopo da unidade fixo
        // durante todo o popup.

        setGroupDialog({
            storeId:
                selectedStoreId,

            storeName:
                selectedStore.name
        })
    }

    // =====================================
    // RECUPERAR FECHAMENTO EM GRUPO
    // =====================================

    function handleRecoverGroup() {
        if (
            busy ||
            !PDV_TEST_ENABLED ||
            !selectedStore
        ) {
            return
        }

        const current =
            groupState.reload()

        if (current.error) {
            setGroupError(current.error)

            return
        }

        if (!current.pending) {
            setGroupError(
                "O fechamento pendente não foi localizado neste navegador."
            )

            return
        }

        setGroupError("")
        setGroupMessage("")

        // Não exigir que a unidade ainda
        // permita fechar caixas em grupo.
        //
        // O popup identificará a operação
        // e o operador original.

        setGroupDialog({
            storeId:
                selectedStoreId,

            storeName:
                selectedStore.name
        })
    }

    // =====================================
    // GRUPO ENCERRADO
    // =====================================

    function handleGroupCompleted(result) {
        if (
            !groupDialog ||

            result?.status !== "closed" ||

            result.closingMode !== "group" ||

            result.environment !== "test" ||

            result.storeId !== groupDialog.storeId ||

            result.closedBy?._id !== String(userId) ||

            !Number.isSafeInteger(result.sessionCount) ||

            result.sessionCount < 1 ||

            !Array.isArray(result.sessions) ||

            result.sessions.length !== result.sessionCount ||

            !Number.isSafeInteger(
                result.cash?.differenceInCents
            ) ||

            !Number.isSafeInteger(
                result.electronic?.differenceInCents
            )
        ) {
            setGroupError(
                "Não foi possível confirmar o resultado do fechamento em grupo."
            )

            return
        }

        setGroupError("")

        setGroupMessage(
            `${result.sessionCount} caixa(s) encerrado(s) com sucesso. ` +

            `Diferença em dinheiro: ${
                formatMoney(
                    result.cash.differenceInCents
                )
            }. ` +

            `Diferença eletrônica: ${
                formatMoney(
                    result.electronic.differenceInCents
                )
            }. ` +

            (
                result.hasDifferences

                    ? "Foram registradas diferenças individuais ou eletrônicas."

                    : "Valores conferidos sem diferenças."
            )
        )
    }

    // =====================================
    // SAIR DO FECHAMENTO EM GRUPO
    // =====================================

    function handleCloseGroup() {
        setGroupDialog(null)

        setOperationBusy(false)

        groupState.reload()

        closingPolicy.reload()

        // StoreCashWorkspace será montado
        // novamente e consultará os estados
        // atualizados de cada caixa.

        // Isso também recarrega a sugestão
        // de notas e moedas da abertura.
    }

    // =====================================
    // INTERFACE
    // =====================================

    return (
        <section className="cash-page settings-page">

            <header className="settings__header">

                <h1>Controle de caixa</h1>

                <p>
                    Abra, acompanhe e encerre
                    os caixas da sua unidade.
                </p>

            </header>

            {loading && !selectedStore && (

                <p className="settings__notice">
                    Carregando unidades...
                </p>

            )}

            {!loading && error && (

                <div className="settings__card equipment__form">

                    <p
                        className="settings__error"
                        role="alert"
                    >
                        {error}
                    </p>

                    <button
                        type="button"
                        className="settings__button"
                        disabled={busy}
                        onClick={reload}
                    >
                        Tentar novamente
                    </button>

                </div>

            )}

            {!loading &&
                !error &&
                !selectedStore && (

                    <p className="settings__notice">
                        Nenhuma unidade ativa
                        vinculada ao usuário.
                    </p>

                )}

            {selectedStore &&
                (!error || busy) && (

                    <>

                        {/* UNIDADE */}

                        <div className="settings__store-selector">

                            <label htmlFor="cash-store">
                                Unidade selecionada
                            </label>

                            <select
                                id="cash-store"
                                value={selectedStore._id}
                                disabled={busy}
                                onChange={event =>
                                    handleChangeStore(
                                        event.target.value
                                    )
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

                        {/* NAVEGAÇÃO */}

                        <nav
                            className="cash__navigation"
                            aria-label="Seções do controle de caixa"
                        >

                            <button
                                type="button"
                                className={
                                    "cash__navigation-button" +

                                    (
                                        activeTab === "operation"
                                            ? " cash__navigation-button--active"
                                            : ""
                                    )
                                }
                                aria-pressed={
                                    activeTab === "operation"
                                }
                                disabled={busy}
                                onClick={() =>
                                    handleChangeTab(
                                        "operation"
                                    )
                                }
                            >

                                <FiDollarSign aria-hidden="true" />

                                Operação de caixa

                            </button>

                            <button
                                type="button"
                                className={
                                    "cash__navigation-button" +

                                    (
                                        activeTab === "history"
                                            ? " cash__navigation-button--active"
                                            : ""
                                    )
                                }
                                aria-pressed={
                                    activeTab === "history"
                                }
                                disabled={
                                    busy ||
                                    !PDV_TEST_ENABLED
                                }
                                onClick={() =>
                                    handleChangeTab(
                                        "history"
                                    )
                                }
                            >

                                <FiClock aria-hidden="true" />

                                Histórico de fechamentos

                            </button>

                        </nav>

                        {/* MENSAGENS DO GRUPO */}

                        {groupError && (

                            <p
                                className="settings__error"
                                role="alert"
                            >
                                {groupError}
                            </p>

                        )}

                        {groupMessage && (

                            <p
                                className="settings__notice"
                                role="status"
                            >
                                {groupMessage}
                            </p>

                        )}

                        {/* OPERAÇÃO DE CAIXA */}

                        {activeTab === "operation" && (

                            <>

                                <GroupClosingPanel
                                    userId={userId}
                                    closingPolicy={closingPolicy}
                                    groupState={groupState}
                                    busy={busy}
                                    onOpen={handleOpenGroup}
                                    onRecover={handleRecoverGroup}
                                />

                                {!groupDialog && (

                                    <StoreCashWorkspace
                                        key={selectedStore._id}
                                        userId={userId}
                                        store={selectedStore}
                                        busy={busy}
                                        closingPolicy={closingPolicy}
                                        groupState={groupState}
                                        onBusyChange={setOperationBusy}
                                    />

                                )}

                            </>

                        )}

                        {/* HISTÓRICO */}

                        {activeTab === "history" && (

                            <CashClosingHistory
                                key={selectedStore._id}
                                store={selectedStore}
                            />

                        )}

                    </>

                )}

            {/* POPUP DE FECHAMENTO EM GRUPO */}

            {groupDialog && (

                <CashGroupClosing
                    key={groupDialog.storeId}
                    userId={userId}
                    storeId={groupDialog.storeId}
                    storeName={groupDialog.storeName}
                    onClosed={handleGroupCompleted}
                    onClosePopup={handleCloseGroup}
                />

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
        !["owner", "employee"].includes(
            currentUser?.role
        )
    ) {
        return (
            <p className="settings__error">
                Você não possui acesso ao controle de caixa.
            </p>
        )
    }

    const userId = String(
        currentUser._id ||
        currentUser.id ||
        ""
    )

    if (!userId) {
        return (
            <p className="settings__error">
                Não foi possível identificar o operador.
            </p>
        )
    }

    return (
        <CashPage
            key={userId}
            userId={userId}
        />
    )
}
