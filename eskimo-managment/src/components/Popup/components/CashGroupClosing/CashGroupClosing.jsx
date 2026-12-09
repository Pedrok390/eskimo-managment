
import {
    useEffect,
    useRef,
    useState
} from "react"

import {
    FiMonitor,
    FiDollarSign,
    FiCreditCard,
    FiClipboard,
    FiCheckCircle,
    FiAlertTriangle,
    FiArrowLeft,
    FiArrowRight,
    FiRefreshCw
} from "react-icons/fi"

import Popup from "../../Popup"
import {
    groupApi as cashGroupClosingApi,
    DENOMINATIONS,
    METHODS,
    terminalKey
} from "../../../../utils/cashClosingApi"

// =====================================
// CONFIGURAÇÕES
// =====================================

const BANKNOTES = DENOMINATIONS.slice(0, 7)

const COINS = DENOMINATIONS.slice(7)

const METHOD_LABELS = {
    pix: "Pix",
    credit: "Crédito",
    debit: "Débito",
    voucher: "Voucher"
}

const STEPS = [
    { label: "Caixas", icon: FiMonitor },
    { label: "Dinheiro", icon: FiDollarSign },
    { label: "Maquininhas", icon: FiCreditCard },
    { label: "Revisão", icon: FiClipboard }
]

// =====================================
// FORMATAÇÃO
// =====================================

function money(value) {
    return Number.isSafeInteger(value)
        ? (value / 100).toLocaleString("pt-BR", {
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

function parseQuantity(value) {
    if (
        typeof value !== "string" ||
        !/^\d{1,6}$/.test(value)
    ) {
        return null
    }

    const number = Number(value)

    return (
        Number.isSafeInteger(number) &&
        number >= 0 &&
        number <= 100000
    )
        ? number
        : null
}

function parseMoney(value) {
    if (typeof value !== "string") {
        return null
    }

    const normalized =
        value.trim().replace(",", ".")

    if (
        !/^-?\d{1,11}(?:\.\d{1,2})?$/
            .test(normalized)
    ) {
        return null
    }

    const negative =
        normalized.startsWith("-")

    const unsigned =
        negative
            ? normalized.slice(1)
            : normalized

    const [whole, decimal = ""] =
        unsigned.split(".")

    const cents =
        Number(whole) * 100 +
        Number(decimal.padEnd(2, "0"))

    if (
        !Number.isSafeInteger(cents) ||
        cents > 1000000000000
    ) {
        return null
    }

    return negative && cents !== 0
        ? -cents
        : cents
}

function errorMessage(error) {
    if (
        error.name === "TimeoutError" ||
        error.name === "AbortError"
    ) {
        return (
            "A comunicação foi interrompida. " +
            "Confira o resultado antes de iniciar outra operação."
        )
    }

    return error.message ||
        "Não foi possível realizar a operação."
}

// =====================================
// COMPONENTES AUXILIARES
// =====================================

function Difference({ value }) {
    return (
        <strong className={
            Number.isSafeInteger(value)
                ? value === 0
                    ? "cash-closing__positive"
                    : "cash-closing__negative"
                : ""
        }>
            {value > 0 ? "+ " : ""}
            {money(value)}
        </strong>
    )
}

function Summary({
    label,
    value,
    difference = false
}) {
    return (
        <div className="cash-closing__summary-line">

            <span>{label}</span>

            {difference
                ? <Difference value={value} />
                : <strong>{money(value)}</strong>}

        </div>
    )
}

function Steps({ current }) {
    return (
        <nav
            className="cash-group__steps"
            aria-label="Etapas do fechamento em grupo"
        >

            {STEPS.map((step, index) => {
                const Icon = index < current
                    ? FiCheckCircle
                    : step.icon

                return (
                    <div
                        key={step.label}

                        className={
                            "cash-group__step" +

                            (
                                index === current
                                    ? " cash-group__step--active"
                                    : ""
                            ) +

                            (
                                index < current
                                    ? " cash-group__step--done"
                                    : ""
                            )
                        }

                        aria-current={
                            index === current
                                ? "step"
                                : undefined
                        }
                    >

                        <Icon aria-hidden="true" />

                        <span>
                            {index + 1}. {step.label}
                        </span>

                    </div>
                )
            })}

        </nav>
    )
}

// =====================================
// CONTAGEM DE CÉDULAS E MOEDAS
// =====================================

function CountTable({
    title,
    denominations,
    values,
    disabled,
    onChange
}) {
    const subtotal = denominations.reduce(
        (sum, value) =>
            sum +
            value *
                (parseQuantity(values[value]) || 0),
        0
    )

    return (
        <section className="cash-group__section">

            <div className="cash-group__section-header">

                <h3>{title}</h3>

                <strong>{money(subtotal)}</strong>

            </div>

            <table className="cash-closing__table">

                <thead>
                    <tr>
                        <th>Valor</th>
                        <th>Quantidade</th>
                        <th>Subtotal</th>
                    </tr>
                </thead>

                <tbody>

                    {denominations.map(value => {
                        const quantity =
                            parseQuantity(values[value])

                        return (
                            <tr key={value}>

                                <td>{money(value)}</td>

                                <td>
                                    <input
                                        className="cash-closing__quantity"
                                        type="text"
                                        inputMode="numeric"
                                        autoComplete="off"
                                        maxLength={6}
                                        placeholder="—"
                                        aria-label={
                                            `Quantidade de ${money(value)}`
                                        }
                                        value={values[value] ?? ""}
                                        disabled={disabled}
                                        onChange={event =>
                                            onChange(
                                                value,
                                                event.target.value
                                            )
                                        }
                                    />
                                </td>

                                <td>
                                    {quantity === null
                                        ? "—"
                                        : money(value * quantity)}
                                </td>

                            </tr>
                        )
                    })}

                </tbody>

            </table>

        </section>
    )
}

// =====================================
// MAQUININHA CONSOLIDADA
// =====================================

function TerminalCount({
    terminal,
    values,
    disabled,
    onChange,
    onFill
}) {
    return (
        <section className="cash-group__section">

            <div className="cash-group__section-header">

                <div>

                    <h3>
                        {terminal.terminalName ||
                            "Pagamentos sem maquininha"}
                    </h3>

                    <small>
                        {terminal.shared
                            ? `Compartilhada por ${terminal.sessionCount} caixas`
                            : "Conferência consolidada"}
                    </small>

                </div>

                <strong>
                    {money(terminal.netInCents)}
                </strong>

            </div>

            <details className="cash-group__sources">

                <summary>
                    Origem dos pagamentos
                </summary>

                {terminal.sources.map(source => (
                    <Summary
                        key={source.cashSessionId}
                        label={source.cashRegisterName}
                        value={source.netInCents}
                    />
                ))}

            </details>

            <div className="cash-group__table-wrapper">

                <table className="cash-closing__table">

                    <thead>
                        <tr>
                            <th>Forma</th>
                            <th>Esperado</th>
                            <th>Conferido</th>
                            <th>Diferença</th>
                        </tr>
                    </thead>

                    <tbody>

                        {terminal.methods.map(method => {
                            const counted =
                                parseMoney(
                                    values[method.method]
                                )

                            return (
                                <tr key={method.method}>

                                    <td>
                                        {METHOD_LABELS[method.method]}
                                    </td>

                                    <td>
                                        {money(method.netInCents)}
                                    </td>

                                    <td>
                                        <input
                                            type="text"
                                            inputMode="decimal"
                                            autoComplete="off"
                                            maxLength={16}
                                            placeholder="—"
                                            aria-label={
                                                `${terminal.terminalName} ${METHOD_LABELS[method.method]}`
                                            }
                                            value={
                                                values[method.method] ?? ""
                                            }
                                            disabled={disabled}
                                            onChange={event =>
                                                onChange(
                                                    method.method,
                                                    event.target.value
                                                )
                                            }
                                        />
                                    </td>

                                    <td>
                                        <Difference
                                            value={
                                                counted === null
                                                    ? null
                                                    : counted -
                                                        method.netInCents
                                            }
                                        />
                                    </td>

                                </tr>
                            )
                        })}

                    </tbody>

                </table>

            </div>

            <button
                type="button"
                className="cash-closing__secondary"
                disabled={disabled}
                onClick={onFill}
            >
                Preencher campos vazios com zero
            </button>

        </section>
    )
}

// =====================================
// RESULTADO DEFINITIVO
// =====================================

function ClosingResult({ result, onClose }) {
    return (
        <Popup
            title="Fechamento em grupo concluído"
            onClosePopup={onClose}
        >
            <div className="cash-group cash-closing">

                <div className="cash-closing__success">

                    <FiCheckCircle aria-hidden="true" />

                    <h3>
                        {result.sessionCount} caixa(s) encerrado(s)
                    </h3>

                    <p>{result.storeName}</p>

                    <small>
                        {formatDate(result.closedAt)}
                    </small>

                </div>

                <section className="cash-group__section">

                    <h3>Dinheiro por caixa</h3>

                    {result.sessions.map(item => (
                        <div
                            key={item.cashSessionId}
                            className="cash-group__review-item"
                        >

                            <strong>
                                {item.cashRegisterName}
                            </strong>

                            <Summary
                                label="Esperado"
                                value={item.cash.expectedInCents}
                            />

                            <Summary
                                label="Contado"
                                value={item.cash.countedInCents}
                            />

                            <Summary
                                label="Diferença"
                                value={item.cash.differenceInCents}
                                difference
                            />

                        </div>
                    ))}

                </section>

                <section className="cash-group__section">

                    <h3>Conferência eletrônica</h3>

                    {result.electronic.terminals.map(
                        terminal => (
                            <div
                                key={
                                    terminalKey(terminal.terminalId)
                                }
                                className="cash-group__review-item"
                            >

                                <strong>
                                    {terminal.terminalName}
                                </strong>

                                <Summary
                                    label="Total esperado"
                                    value={terminal.expectedInCents}
                                />

                                <Summary
                                    label="Total conferido"
                                    value={terminal.countedInCents}
                                />

                                {terminal.methods.map(method => (
                                    <Summary
                                        key={method.method}
                                        label={
                                            `Diferença em ${METHOD_LABELS[method.method]}`
                                        }
                                        value={
                                            method.differenceInCents
                                        }
                                        difference
                                    />
                                ))}

                            </div>
                        )
                    )}

                    {!result.electronic.terminals.length && (
                        <p>Nenhum pagamento eletrônico registrado.</p>
                    )}

                </section>

                <section className="cash-group__section">

                    <h3>Resultado consolidado</h3>

                    <Summary
                        label="Diferença em dinheiro"
                        value={result.cash.differenceInCents}
                        difference
                    />

                    <Summary
                        label="Diferença eletrônica"
                        value={result.electronic.differenceInCents}
                        difference
                    />

                    <p className={
                        result.hasDifferences
                            ? "cash-closing__warning"
                            : "cash-closing__positive"
                    }>
                        {result.hasDifferences
                            ? "Fechamento registrado com diferenças."
                            : "Valores conferidos sem diferenças."}
                    </p>

                </section>

                <small className="cash-group__identifier">
                    Registro: {result.groupClosingId}
                </small>

                <button
                    type="button"
                    className="cash-closing__primary"
                    onClick={onClose}
                >
                    Concluir
                </button>

            </div>
        </Popup>
    )
}

// =====================================
// POPUP PRINCIPAL
// =====================================

export default function CashGroupClosing({
    storeId,
    userId,
    storeName,
    onClosePopup,
    onClosed
}) {
    storeId = String(storeId)
    userId = String(userId)

    const [data, setData] = useState(null)
    const [step, setStep] = useState(0)
    const [selectedId, setSelectedId] = useState("")

    const [cashCounts, setCashCounts] =
        useState({})

    const [terminalCounts, setTerminalCounts] =
        useState({})

    const [differenceReason, setDifferenceReason] =
        useState("")

    const [closingNotes, setClosingNotes] =
        useState("")

    const [confirmed, setConfirmed] =
        useState(false)

    const [loading, setLoading] =
        useState(true)

    const [busy, setBusy] =
        useState(false)

    const [error, setError] =
        useState("")

    const [loadError, setLoadError] =
        useState("")

    const [storageError, setStorageError] =
        useState("")

    const [storageReady, setStorageReady] =
        useState(false)

    const [individualPending, setIndividualPending] =
        useState(false)

    const [pending, setPending] =
        useState(null)

    const [result, setResult] =
        useState(null)

    const [refreshRequired, setRefreshRequired] =
        useState(false)

    const [revision, setRevision] =
        useState(0)

    const busyRef = useRef(false)

    const supportsRecovery =
        Boolean(navigator.locks) &&

        typeof globalThis.crypto?.randomUUID ===
            "function"

    // =====================================
    // SINCRONIZAR OPERAÇÕES LOCAIS
    // =====================================

    useEffect(() => {
        function syncStorage() {
            try {
                setPending(
                    cashGroupClosingApi.readPending(storeId)
                )

                setIndividualPending(
                    cashGroupClosingApi.hasIndividualPending(
                        storeId
                    )
                )

                setStorageError("")

            } catch (error) {
                setStorageError(error.message)

            } finally {
                setStorageReady(true)
            }
        }

        syncStorage()

        window.addEventListener(
            "storage",
            syncStorage
        )

        window.addEventListener(
            "focus",
            syncStorage
        )

        return () => {
            window.removeEventListener(
                "storage",
                syncStorage
            )

            window.removeEventListener(
                "focus",
                syncStorage
            )
        }

    }, [storeId])

    // =====================================
    // CONSULTAR PRÉVIA
    // =====================================

    useEffect(() => {
        let active = true

        const controller =
            new AbortController()

        setLoading(true)
        setLoadError("")
        setData(null)

        async function loadPreview() {
            try {
                // Uma operação pendente pode existir
                // mesmo se todos os caixas já estiverem
                // encerrados.

                if (
                    cashGroupClosingApi.readPending(storeId)
                ) {
                    return
                }

                const response =
                    await cashGroupClosingApi.getPreview(
                        storeId,
                        controller.signal
                    )

                if (
                    response.operator._id !== userId
                ) {
                    throw new Error(
                        "O operador retornado não corresponde ao usuário autenticado."
                    )
                }

                if (!active) return

                setData(response)

                setSelectedId(
                    response.preview.sessions[0]
                        ?.cashSessionId || ""
                )

            } catch (error) {
                if (
                    active &&
                    !controller.signal.aborted
                ) {
                    setLoadError(error.message)
                }

            } finally {
                if (active) {
                    setLoading(false)
                }
            }
        }

        loadPreview()

        return () => {
            active = false
            controller.abort()
        }

    }, [storeId, userId, revision])

    // =====================================
    // CONFERÊNCIA DE DINHEIRO
    // =====================================

    const preview = data?.preview

    const sessions = preview?.sessions || []

    const terminals =
        preview?.totals.electronic.terminals || []

    const cashEntries = sessions.map(item => {
        const counts =
            cashCounts[item.cashSessionId] || {}

        const denominations =
            DENOMINATIONS.map(value => ({
                value,
                quantity: parseQuantity(counts[value])
            }))

        const complete = denominations.every(
            count => count.quantity !== null
        )

        const counted = denominations.reduce(
            (sum, count) =>
                sum +
                count.value * (count.quantity || 0),
            0
        )

        const expected =
            item.preview.cash.expectedCashInCents

        return {
            ...item,
            denominations,
            complete,
            counted,
            expected,

            difference: complete
                ? counted - expected
                : null
        }
    })

    const selected =
        cashEntries.find(
            item => item.cashSessionId === selectedId
        ) ||

        cashEntries[0] ||

        null

    const cashComplete =
        cashEntries.length > 0 &&

        cashEntries.every(item => item.complete)

    const countedCash = cashEntries.reduce(
        (sum, item) => sum + item.counted,
        0
    )

    const expectedCash =
        preview?.totals.cash.expectedCashInCents

    // =====================================
    // CONFERÊNCIA ELETRÔNICA
    // =====================================

    const electronicEntries =
        terminals.map(terminal => {
            const values =
                terminalCounts[
                    terminalKey(terminal.terminalId)
                ] || {}

            const methods =
                terminal.methods.map(method => {
                    const counted =
                        parseMoney(values[method.method])

                    return {
                        method: method.method,

                        expected:
                            method.netInCents,

                        counted,

                        difference:
                            counted === null
                                ? null
                                : counted - method.netInCents
                    }
                })

            return {
                ...terminal,

                methods,

                complete:
                    methods.every(
                        method => method.counted !== null
                    ),

                counted:
                    methods.reduce(
                        (sum, method) =>
                            sum + (method.counted || 0),
                        0
                    )
            }
        })

    const electronicComplete =
        electronicEntries.every(
            item => item.complete
        )

    const countedElectronic =
        electronicEntries.reduce(
            (sum, item) => sum + item.counted,
            0
        )

    const expectedElectronic =
        preview?.totals.electronic.netInCents

    const cashDifference =
        cashComplete &&
        Number.isSafeInteger(expectedCash)
            ? countedCash - expectedCash
            : null

    const electronicDifference =
        electronicComplete &&
        Number.isSafeInteger(expectedElectronic)
            ? countedElectronic - expectedElectronic
            : null

    const hasDifferences =
        cashEntries.some(
            item =>
                item.difference !== null &&
                item.difference !== 0
        ) ||

        electronicEntries.some(item =>
            item.methods.some(
                method =>
                    method.difference !== null &&
                    method.difference !== 0
            )
        )

    const blocked =
        Boolean(storageError) ||

        individualPending ||

        !supportsRecovery ||

        !storageReady ||

        !preview?.canProceed ||

        refreshRequired

    const canSubmit =
        step === 3 &&

        !blocked &&

        !loading &&

        !loadError &&

        !busy &&

        !pending &&

        !result &&

        confirmed &&

        cashComplete &&

        electronicComplete &&

        Number.isSafeInteger(countedCash) &&

        Number.isSafeInteger(countedElectronic) &&

        differenceReason.trim().length <= 500 &&

        closingNotes.trim().length <= 1000

    // =====================================
    // ALTERAR DINHEIRO DE CADA CAIXA
    // =====================================

    function changeCash(sessionId, value, quantity) {
        if (
            busyRef.current ||
            pending ||
            !/^\d{0,6}$/.test(quantity)
        ) {
            return
        }

        setCashCounts(current => ({
            ...current,

            [sessionId]: {
                ...current[sessionId],
                [value]: quantity
            }
        }))

        setConfirmed(false)
    }

    function fillCash(sessionId) {
        if (busyRef.current || pending) return

        setCashCounts(current => {
            const next = {
                ...current[sessionId]
            }

            for (const value of DENOMINATIONS) {
                if (!next[value]) {
                    next[value] = "0"
                }
            }

            return {
                ...current,
                [sessionId]: next
            }
        })

        setConfirmed(false)
    }

    // =====================================
    // ALTERAR MAQUININHAS
    // =====================================

    function changeTerminal(id, method, value) {
        if (busyRef.current || pending) return

        const key = terminalKey(id)

        setTerminalCounts(current => ({
            ...current,

            [key]: {
                ...current[key],
                [method]: value
            }
        }))

        setConfirmed(false)
    }

    function fillTerminal(id) {
        if (busyRef.current || pending) return

        const key = terminalKey(id)

        setTerminalCounts(current => {
            const next = {
                ...current[key]
            }

            for (const method of METHODS) {
                if (!next[method]) {
                    next[method] = "0,00"
                }
            }

            return {
                ...current,
                [key]: next
            }
        })

        setConfirmed(false)
    }

    // =====================================
    // REINICIAR CONFERÊNCIA
    // =====================================

    function reload() {
        if (busyRef.current || pending) return

        setData(null)
        setStep(0)
        setSelectedId("")
        setCashCounts({})
        setTerminalCounts({})
        setConfirmed(false)
        setError("")
        setRefreshRequired(false)
        setLoading(true)

        setRevision(value => value + 1)
    }

    // =====================================
    // ACEITAR RESULTADO DEFINITIVO
    // =====================================

    function acceptClosing(closing, payload) {
        if (
            !cashGroupClosingApi.matchesRequest(
                closing,
                storeId,
                userId,
                payload
            )
        ) {
            throw new Error(
                "O fechamento recuperado não corresponde à operação original."
            )
        }

        cashGroupClosingApi.removePending(
            storeId,
            userId,
            payload.requestId
        )

        setPending(null)
        setResult(closing)
        setError("")
        setConfirmed(false)
    }

    // =====================================
    // ATUALIZAR ESTADO DO REGISTRO LOCAL
    // =====================================

    function refreshPending() {
        try {
            const current =
                cashGroupClosingApi.readPending(storeId)

            setPending(current)

            return current

        } catch (error) {
            setStorageError(error.message)

            throw error
        }
    }

    // =====================================
    // REGISTRAR FECHAMENTO DO GRUPO
    // =====================================

    async function submit() {
        if (!canSubmit || busyRef.current) {
            return
        }

        busyRef.current = true

        setBusy(true)
        setError("")

        try {
            await navigator.locks.request(
                cashGroupClosingApi.getJournalKey(storeId),

                { ifAvailable: true },

                async lock => {
                    if (!lock) {
                        throw new Error(
                            "Outra aba está processando o fechamento."
                        )
                    }

                    if (refreshPending()) {
                        throw new Error(
                            "Já existe um fechamento em grupo pendente."
                        )
                    }

                    if (
                        cashGroupClosingApi.hasIndividualPending(
                            storeId
                        )
                    ) {
                        setIndividualPending(true)

                        throw new Error(
                            "Resolva as movimentações e os fechamentos individuais pendentes."
                        )
                    }

                    const payload = {
                        requestId:
                            crypto.randomUUID(),

                        sessions:
                            cashEntries.map(item => ({
                                cashSessionId:
                                    item.cashSessionId,

                                cashRegisterId:
                                    item.cashRegisterId,

                                expectedRevision:
                                    item.revision,

                                cashCount:
                                    item.denominations
                            })),

                        terminals:
                            electronicEntries.map(item => ({
                                terminalId:
                                    item.terminalId,

                                methods:
                                    item.methods.map(method => ({
                                        method:
                                            method.method,

                                        countedInCents:
                                            method.counted
                                    }))
                            })),

                        differenceReason:
                            differenceReason.trim(),

                        closingNotes:
                            closingNotes.trim(),

                        confirmed: true
                    }

                    // Persistir os dados ANTES
                    // de realizar a requisição.

                    cashGroupClosingApi.savePending(
                        storeId,
                        userId,
                        payload
                    )

                    refreshPending()

                    let closing

                    try {
                        closing =
                            await cashGroupClosingApi.closeGroup(
                                storeId,
                                userId,
                                payload
                            )

                    } catch (error) {

                        // Remover somente rejeições explícitas
                        // de uma primeira tentativa.
                        //
                        // Resultados desconhecidos permanecem
                        // armazenados para recuperação.

                        if (
                            cashGroupClosingApi.isDefinitiveRejection(
                                error
                            )
                        ) {
                            cashGroupClosingApi.removePending(
                                storeId,
                                userId,
                                payload.requestId
                            )

                            setPending(null)
                            setConfirmed(false)
                            setRefreshRequired(true)
                        }

                        throw error
                    }

                    acceptClosing(closing, payload)
                }
            )

        } catch (error) {
            setError(errorMessage(error))

            try {
                refreshPending()
            } catch {
                // A inconsistência local já
                // foi registrada em storageError.
            }

        } finally {
            busyRef.current = false
            setBusy(false)
        }
    }

    // =====================================
    // RECUPERAR OPERAÇÃO PENDENTE
    // =====================================

    async function recover(retry = false) {
        if (
            busyRef.current ||

            !pending ||

            pending.userId !== userId ||

            storageError ||

            !supportsRecovery
        ) {
            return
        }

        busyRef.current = true

        setBusy(true)
        setError("")

        try {
            await navigator.locks.request(
                cashGroupClosingApi.getJournalKey(storeId),

                { ifAvailable: true },

                async lock => {
                    if (!lock) {
                        throw new Error(
                            "Outra aba está processando a operação."
                        )
                    }

                    const current =
                        cashGroupClosingApi.readPending(storeId)

                    const operation =
                        current || pending

                    if (operation.userId !== userId) {
                        throw new Error(
                            "A operação pertence a outro operador."
                        )
                    }

                    const payload =
                        operation.payload

                    let closing

                    try {
                        closing =
                            await cashGroupClosingApi.getClosing(
                                storeId,
                                payload.requestId
                            )

                    } catch (error) {
                        if (
                            error.status !== 404 ||

                            error.code !== "CASH_GROUP_NOT_FOUND"
                        ) {
                            throw error
                        }

                        if (!retry || !current) {
                            throw new Error(
                                "O fechamento ainda não foi localizado. Consulte novamente antes de reenviar."
                            )
                        }
                    }

                    if (closing) {
                        acceptClosing(closing, payload)

                        return
                    }

                    if (
                        cashGroupClosingApi.hasIndividualPending(
                            storeId
                        )
                    ) {
                        setIndividualPending(true)

                        throw new Error(
                            "Existem operações individuais pendentes."
                        )
                    }

                    // Não gerar outro identificador.
                    // Não alterar os valores enviados.

                    closing =
                        await cashGroupClosingApi.closeGroup(
                            storeId,
                            userId,
                            payload
                        )

                    acceptClosing(closing, payload)
                }
            )

        } catch (error) {

            // Não remover uma operação antiga
            // que já teve resultado incerto.

            setError(
                cashGroupClosingApi.isDefinitiveRejection(error)
                    ? `${error.message} O registro pendente foi preservado. Solicite a conferência do responsável.`
                    : errorMessage(error)
            )

            try {
                refreshPending()
            } catch {
                // Manter o erro de armazenamento.
            }

        } finally {
            busyRef.current = false
            setBusy(false)
        }
    }

    // =====================================
    // FECHAR POPUP
    // =====================================

    function handleClose() {
        if (busyRef.current) return

        if (result) {
            onClosed?.(result)
        }

        onClosePopup?.()
    }

    // =====================================
    // NAVEGAÇÃO
    // =====================================

    function nextStep() {
        if (
            busyRef.current ||
            pending ||
            blocked
        ) {
            return
        }

        if (step === 1 && !cashComplete) {
            const next =
                cashEntries.find(item => !item.complete)

            if (next) {
                setSelectedId(next.cashSessionId)
            }

            return
        }

        if (step === 2 && !electronicComplete) {
            return
        }

        setStep(value => Math.min(3, value + 1))
    }

    // =====================================
    // RESULTADO
    // =====================================

    if (result) {
        return (
            <ClosingResult
                result={result}
                onClose={handleClose}
            />
        )
    }

    const otherOperator =
        pending && pending.userId !== userId

    return (
        <Popup
            title="Fechamento de caixas em grupo"
            disabled={busy}
            onClosePopup={handleClose}
        >
            <div className="cash-group cash-closing">

                <header className="cash-group__header">

                    <div>
                        <h3>{storeName}</h3>

                        <small>Ambiente de testes</small>
                    </div>

                    <button
                        type="button"
                        className="cash-closing__secondary"
                        disabled={busy || loading || Boolean(pending)}
                        onClick={reload}
                        aria-label="Atualizar conferência"
                        title="Atualizar conferência"
                    >
                        <FiRefreshCw aria-hidden="true" />
                    </button>

                </header>

                {/* AVISOS */}

                {error && (
                    <p
                        className="cash-closing__error"
                        role="alert"
                    >
                        {error}
                    </p>
                )}

                {storageError && (
                    <p className="cash-closing__error">
                        {storageError}
                        {" "}
                        Não exclua os registros locais.
                    </p>
                )}

                {!supportsRecovery && (
                    <p className="cash-closing__error">
                        O navegador não suporta os recursos
                        necessários para recuperar operações.
                    </p>
                )}

                {individualPending && (
                    <p className="cash-closing__warning">
                        Existem movimentações ou fechamentos
                        individuais pendentes nesta unidade,
                        neste navegador.
                    </p>
                )}

                {/* OPERAÇÃO PENDENTE */}

                {pending && (
                    <section className="cash-closing__pending">

                        <FiAlertTriangle size={24} />

                        <h3>Fechamento em grupo pendente</h3>

                        <p>
                            Não inicie outro fechamento nem abra
                            novas sessões até conferir o resultado.
                        </p>

                        <small className="cash-group__identifier">
                            Operação: {pending.payload.requestId}
                        </small>

                        {otherOperator && (
                            <p className="cash-closing__warning">
                                Este fechamento pertence a outro
                                operador. A recuperação deve ser
                                realizada pela conta original.
                            </p>
                        )}

                        <button
                            type="button"
                            className="cash-closing__secondary"
                            disabled={
                                busy ||
                                otherOperator ||
                                !supportsRecovery ||
                                Boolean(storageError)
                            }
                            onClick={() => recover(false)}
                        >
                            Consultar resultado
                        </button>

                        <button
                            type="button"
                            className="cash-closing__primary"
                            disabled={
                                busy ||
                                otherOperator ||
                                individualPending ||
                                !supportsRecovery ||
                                Boolean(storageError)
                            }
                            onClick={() => recover(true)}
                        >
                            {busy
                                ? "Verificando..."
                                : "Reenviar mesmo fechamento"}
                        </button>

                        <button
                            type="button"
                            className="cash-closing__secondary"
                            disabled={busy}
                            onClick={handleClose}
                        >
                            Fechar e resolver depois
                        </button>

                    </section>
                )}

                {/* CARREGAMENTO */}

                {!pending && loading && (
                    <p role="status">
                        Consultando caixas e maquininhas...
                    </p>
                )}

                {!pending && loadError && (
                    <>
                        <p className="cash-closing__error">
                            {loadError}
                        </p>

                        <button
                            type="button"
                            className="cash-closing__secondary"
                            disabled={busy || loading}
                            onClick={reload}
                        >
                            Tentar novamente
                        </button>
                    </>
                )}

                {!pending && refreshRequired && (
                    <section className="cash-closing__warning">

                        <strong>
                            A operação não foi registrada.
                        </strong>

                        <p>
                            Atualize a conferência para realizar
                            uma nova tentativa.
                        </p>

                        <button
                            type="button"
                            className="cash-closing__secondary"
                            disabled={busy}
                            onClick={reload}
                        >
                            Atualizar conferência
                        </button>

                    </section>
                )}

                {!pending &&
                    !loading &&
                    !data &&
                    !loadError &&
                    !refreshRequired &&
                    !storageError && (
                        <button
                            type="button"
                            className="cash-closing__secondary"
                            onClick={reload}
                        >
                            Consultar caixas abertos
                        </button>
                    )}

                {/* CONFERÊNCIA */}

                {!pending &&
                    !loading &&
                    !loadError &&
                    !refreshRequired &&
                    preview && (

                        <>

                            <Steps current={step} />

                            {preview.blockers.map((item, index) => (
                                <p
                                    className="cash-closing__error"
                                    key={index}
                                >
                                    {item.cashRegisterName
                                        ? `${item.cashRegisterName}: `
                                        : ""}

                                    {item.message}
                                </p>
                            ))}

                            {preview.warnings.map((item, index) => (
                                <p
                                    className="cash-closing__warning"
                                    key={index}
                                >
                                    {item.cashRegisterName}: {item.message}
                                </p>
                            ))}

                            {/* ETAPA 1 — CAIXAS */}

                            {step === 0 && (
                                <>

                                    <div className="cash-group__summary-grid">

                                        <article>

                                            <span>Caixas abertos</span>

                                            <strong>
                                                {preview.sessionCount}
                                            </strong>

                                        </article>

                                        <article>

                                            <span>Dinheiro esperado</span>

                                            <strong>
                                                {money(expectedCash)}
                                            </strong>

                                        </article>

                                        <article>

                                            <span>Eletrônico esperado</span>

                                            <strong>
                                                {money(expectedElectronic)}
                                            </strong>

                                        </article>

                                        <article>

                                            <span>Vendas após estornos</span>

                                            <strong>
                                                {money(
                                                    preview.totals.sales.netInCents
                                                )}
                                            </strong>

                                        </article>

                                    </div>

                                    <section className="cash-group__section">

                                        <h3>Caixas participantes</h3>

                                        {cashEntries.map(item => (
                                            <div
                                                key={item.cashSessionId}
                                                className="cash-group__review-item"
                                            >

                                                <strong>
                                                    {item.cashRegisterName}
                                                </strong>

                                                <small>
                                                    Aberto em {
                                                        formatDate(item.openedAt)
                                                    }
                                                </small>

                                                <Summary
                                                    label="Dinheiro esperado"
                                                    value={item.expected}
                                                />

                                                <Summary
                                                    label="Eletrônico registrado"
                                                    value={
                                                        item.preview.electronic.netInCents
                                                    }
                                                />

                                            </div>
                                        ))}

                                    </section>

                                    <p className="cash-closing__notice">
                                        Todos os caixas atualmente abertos
                                        participarão do encerramento.
                                        Interrompa as vendas e movimentações
                                        antes de iniciar a contagem.
                                    </p>

                                </>
                            )}

                            {/* ETAPA 2 — DINHEIRO */}

                            {step === 1 && selected && (
                                <>

                                    <div className="cash-group__registers">

                                        {cashEntries.map(item => (
                                            <button
                                                type="button"
                                                key={item.cashSessionId}
                                                disabled={busy}
                                                className={
                                                    "cash-group__register" +

                                                    (
                                                        selected.cashSessionId ===
                                                        item.cashSessionId

                                                            ? " cash-group__register--active"
                                                            : ""
                                                    )
                                                }
                                                aria-pressed={
                                                    selected.cashSessionId ===
                                                    item.cashSessionId
                                                }
                                                onClick={() =>
                                                    setSelectedId(
                                                        item.cashSessionId
                                                    )
                                                }
                                            >

                                                <strong>
                                                    {item.cashRegisterName}
                                                </strong>

                                                <small>
                                                    {item.complete
                                                        ? "Contagem concluída"
                                                        : "Aguardando contagem"}
                                                </small>

                                                <span>
                                                    {money(item.expected)}
                                                </span>

                                            </button>
                                        ))}

                                    </div>

                                    <div className="cash-closing__balance">

                                        <span>
                                            {selected.cashRegisterName}
                                            {" — "}
                                            Saldo esperado
                                        </span>

                                        <strong>
                                            {money(selected.expected)}
                                        </strong>

                                    </div>

                                    <details className="cash-group__sources">

                                        <summary>
                                            Composição do saldo
                                        </summary>

                                        <Summary
                                            label="Troco inicial"
                                            value={
                                                selected.preview.cash.openingCashInCents
                                            }
                                        />

                                        <Summary
                                            label="Vendas em dinheiro"
                                            value={
                                                selected.preview.cash.cashSalesInCents
                                            }
                                        />

                                        <Summary
                                            label="Estornos"
                                            value={
                                                -selected.preview.cash.cashRefundsInCents
                                            }
                                        />

                                        <Summary
                                            label="Suprimentos"
                                            value={
                                                selected.preview.cash.suppliesInCents
                                            }
                                        />

                                        <Summary
                                            label="Sangrias"
                                            value={
                                                -selected.preview.cash.withdrawalsInCents
                                            }
                                        />

                                    </details>

                                    <div className="cash-group__count-grid">

                                        {[
                                            ["Cédulas", BANKNOTES],
                                            ["Moedas", COINS]
                                        ].map(([title, denominations]) => (
                                            <CountTable
                                                key={title}
                                                title={title}
                                                denominations={denominations}
                                                values={
                                                    cashCounts[
                                                        selected.cashSessionId
                                                    ] || {}
                                                }
                                                disabled={busy}
                                                onChange={(value, quantity) =>
                                                    changeCash(
                                                        selected.cashSessionId,
                                                        value,
                                                        quantity
                                                    )
                                                }
                                            />
                                        ))}

                                    </div>

                                    <button
                                        type="button"
                                        className="cash-closing__secondary"
                                        disabled={busy}
                                        onClick={() =>
                                            fillCash(selected.cashSessionId)
                                        }
                                    >
                                        Preencher vazios deste caixa com zero
                                    </button>

                                    <section className="cash-group__section">

                                        <Summary
                                            label="Dinheiro contado neste caixa"
                                            value={selected.counted}
                                        />

                                        <Summary
                                            label="Diferença neste caixa"
                                            value={selected.difference}
                                            difference
                                        />

                                    </section>

                                    <small>
                                        {cashEntries.filter(
                                            item => item.complete
                                        ).length}
                                        {" de "}
                                        {cashEntries.length}
                                        {" caixas conferidos"}
                                    </small>

                                </>
                            )}

                            {/* ETAPA 3 — MAQUININHAS */}

                            {step === 2 && (
                                <>

                                    <div className="cash-closing__balance">

                                        <span>
                                            Eletrônico esperado no grupo
                                        </span>

                                        <strong>
                                            {money(expectedElectronic)}
                                        </strong>

                                    </div>

                                    <p className="cash-closing__notice">
                                        Confira cada maquininha somente
                                        uma vez, considerando os valores
                                        atribuíveis às sessões deste grupo,
                                        após estornos e antes das taxas.
                                    </p>

                                    {!terminals.length && (
                                        <p>
                                            Nenhum pagamento eletrônico
                                            registrado nos caixas participantes.
                                        </p>
                                    )}

                                    {terminals.map(terminal => (
                                        <TerminalCount
                                            key={
                                                terminalKey(terminal.terminalId)
                                            }
                                            terminal={terminal}
                                            values={
                                                terminalCounts[
                                                    terminalKey(terminal.terminalId)
                                                ] || {}
                                            }
                                            disabled={busy}
                                            onChange={(method, value) =>
                                                changeTerminal(
                                                    terminal.terminalId,
                                                    method,
                                                    value
                                                )
                                            }
                                            onFill={() =>
                                                fillTerminal(
                                                    terminal.terminalId
                                                )
                                            }
                                        />
                                    ))}

                                    <section className="cash-group__section">

                                        <Summary
                                            label="Eletrônico conferido"
                                            value={countedElectronic}
                                        />

                                        <Summary
                                            label="Diferença eletrônica"
                                            value={electronicDifference}
                                            difference
                                        />

                                    </section>

                                </>
                            )}

                            {/* ETAPA 4 — REVISÃO */}

                            {step === 3 && (
                                <>

                                    <section className="cash-group__section">

                                        <h3>Dinheiro por caixa</h3>

                                        {cashEntries.map(item => (
                                            <div
                                                key={item.cashSessionId}
                                                className="cash-group__review-item"
                                            >

                                                <strong>
                                                    {item.cashRegisterName}
                                                </strong>

                                                <Summary
                                                    label="Esperado"
                                                    value={item.expected}
                                                />

                                                <Summary
                                                    label="Contado"
                                                    value={item.counted}
                                                />

                                                <Summary
                                                    label="Diferença"
                                                    value={item.difference}
                                                    difference
                                                />

                                            </div>
                                        ))}

                                    </section>

                                    <section className="cash-group__section">

                                        <h3>Maquininhas consolidadas</h3>

                                        {electronicEntries.map(item => (
                                            <div
                                                key={
                                                    terminalKey(item.terminalId)
                                                }
                                                className="cash-group__review-item"
                                            >

                                                <strong>
                                                    {item.terminalName}
                                                </strong>

                                                <Summary
                                                    label="Esperado"
                                                    value={item.netInCents}
                                                />

                                                <Summary
                                                    label="Conferido"
                                                    value={item.counted}
                                                />

                                                {item.methods.map(method => (
                                                    <Summary
                                                        key={method.method}
                                                        label={
                                                            `Diferença em ${METHOD_LABELS[method.method]}`
                                                        }
                                                        value={method.difference}
                                                        difference
                                                    />
                                                ))}

                                            </div>
                                        ))}

                                        {!electronicEntries.length && (
                                            <p>
                                                Nenhum pagamento eletrônico.
                                            </p>
                                        )}

                                    </section>

                                    <section className="cash-group__section">

                                        <h3>Resultado consolidado</h3>

                                        <Summary
                                            label="Dinheiro esperado"
                                            value={expectedCash}
                                        />

                                        <Summary
                                            label="Dinheiro contado"
                                            value={countedCash}
                                        />

                                        <Summary
                                            label="Diferença em dinheiro"
                                            value={cashDifference}
                                            difference
                                        />

                                        <Summary
                                            label="Eletrônico esperado"
                                            value={expectedElectronic}
                                        />

                                        <Summary
                                            label="Eletrônico conferido"
                                            value={countedElectronic}
                                        />

                                        <Summary
                                            label="Diferença eletrônica"
                                            value={electronicDifference}
                                            difference
                                        />

                                    </section>

                                    <p className={
                                        hasDifferences
                                            ? "cash-closing__warning"
                                            : "cash-closing__positive"
                                    }>
                                        {hasDifferences
                                            ? "Existem diferenças individuais ou eletrônicas. Você poderá encerrar sem justificativa obrigatória."
                                            : "Valores conferidos sem diferenças."}
                                    </p>

                                    <label className="cash-closing__label">

                                        Justificativa das diferenças
                                        (opcional)

                                        <textarea
                                            rows={2}
                                            maxLength={500}
                                            value={differenceReason}
                                            disabled={busy}
                                            onChange={event => {
                                                setDifferenceReason(
                                                    event.target.value
                                                )

                                                setConfirmed(false)
                                            }}
                                        />

                                    </label>

                                    <label className="cash-closing__label">

                                        Observações do fechamento
                                        (opcional)

                                        <textarea
                                            rows={3}
                                            maxLength={1000}
                                            value={closingNotes}
                                            disabled={busy}
                                            onChange={event => {
                                                setClosingNotes(
                                                    event.target.value
                                                )

                                                setConfirmed(false)
                                            }}
                                        />

                                    </label>

                                    <label className="cash-closing__confirmation">

                                        <input
                                            type="checkbox"
                                            checked={confirmed}
                                            disabled={busy}
                                            onChange={event =>
                                                setConfirmed(
                                                    event.target.checked
                                                )
                                            }
                                        />

                                        <span>
                                            Confirmo que conferi o dinheiro
                                            de todas as gavetas e os valores
                                            eletrônicos do grupo. Estou
                                            ciente de que todos os caixas
                                            apresentados serão encerrados.
                                        </span>

                                    </label>

                                </>
                            )}

                            {/* NAVEGAÇÃO */}

                            <footer className="cash-closing__footer">

                                <button
                                    type="button"
                                    className="cash-closing__secondary"
                                    disabled={busy}
                                    onClick={() => {
                                        if (step === 0) {
                                            handleClose()
                                            return
                                        }

                                        setConfirmed(false)

                                        setStep(value => value - 1)
                                    }}
                                >

                                    {step === 0 ? "Cancelar" : (
                                        <>
                                            <FiArrowLeft />
                                            Voltar
                                        </>
                                    )}

                                </button>

                                {step < 3 ? (

                                    <button
                                        type="button"
                                        className="cash-closing__primary"
                                        disabled={
                                            busy ||

                                            blocked ||

                                            (
                                                step === 2 &&
                                                !electronicComplete
                                            )
                                        }
                                        onClick={nextStep}
                                    >

                                        {step === 1 && !cashComplete
                                            ? "Localizar caixa incompleto"
                                            : "Continuar"}

                                        <FiArrowRight />

                                    </button>

                                ) : (

                                    <button
                                        type="button"
                                        className="cash-closing__primary"
                                        disabled={!canSubmit}
                                        onClick={submit}
                                    >
                                        {busy
                                            ? "Encerrando grupo..."
                                            : `Encerrar ${sessions.length} caixa(s)`}
                                    </button>

                                )}

                            </footer>

                        </>
                    )}

            </div>
        </Popup>
    )
}
