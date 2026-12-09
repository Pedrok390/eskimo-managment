
import {
    useEffect,
    useRef,
    useState
} from "react"

import {
    FiDollarSign,
    FiCreditCard,
    FiClipboard,
    FiCheckCircle,
    FiArrowLeft,
    FiArrowRight,
    FiRefreshCw,
    FiAlertTriangle
} from "react-icons/fi"

import Popup from "../../Popup"

import CashClosingReceipt from "./CashClosingReceipt"

import cashClosingApi from
    "../../../../utils/cashClosingApi"

import pdvApi from "../../../../utils/pdvApi"

// =====================================
// CONFIGURAÇÕES
// =====================================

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

const METHODS = [
    { id: "pix", label: "Pix" },
    { id: "credit", label: "Crédito" },
    { id: "debit", label: "Débito" },
    { id: "voucher", label: "Voucher" }
]

const STEPS = [
    {
        label: "Dinheiro",
        icon: FiDollarSign
    },
    {
        label: "Maquininhas",
        icon: FiCreditCard
    },
    {
        label: "Revisão",
        icon: FiClipboard
    }
]

// =====================================
// FORMATAÇÃO
// =====================================

function money(cents) {
    if (!Number.isSafeInteger(cents)) {
        return "—"
    }

    return (cents / 100).toLocaleString(
        "pt-BR",
        {
            style: "currency",
            currency: "BRL"
        }
    )
}

function formatDate(value) {
    const date = new Date(value)

    return value && Number.isFinite(date.getTime())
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

    const quantity = Number(value)

    return (
        Number.isSafeInteger(quantity) &&
        quantity >= 0 &&
        quantity <= 100000
    )
        ? quantity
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

function terminalKey(id) {
    return id || "without-terminal"
}

// =====================================
// REGISTROS LOCAIS
// =====================================

function getJournalKey(
    scope,
    operation = "cash-closing-v1"
) {
    return [
        "eskimo",
        operation,
        encodeURIComponent(
            pdvApi.getEnvironmentKey()
        ),
        scope.userId,
        scope.storeId,
        scope.cashRegisterId,
        scope.cashSessionId
    ].join(":")
}

function hasPendingMovement(scope) {
    return localStorage.getItem(
        getJournalKey(
            scope,
            "cash-movement-v1"
        )
    ) !== null
}

// =====================================
// VALIDAR FECHAMENTO PENDENTE
// =====================================

function readPending(key) {
    const raw = localStorage.getItem(key)

    if (raw === null) {
        return null
    }

    let payload

    try {
        payload = JSON.parse(raw)
    } catch {
        throw new Error(
            "O registro local do fechamento está inválido."
        )
    }

    if (
        !payload ||
        typeof payload.requestId !== "string" ||

        !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
            .test(payload.requestId) ||

        !Number.isSafeInteger(payload.expectedRevision) ||
        payload.expectedRevision < 0 ||

        payload.confirmed !== true ||

        !Array.isArray(payload.cashCount) ||
        payload.cashCount.length !==
            DENOMINATIONS.length ||

        !Array.isArray(payload.terminals) ||
        payload.terminals.length > 200 ||

        typeof payload.differenceReason !== "string" ||
        payload.differenceReason.length > 500 ||

        typeof payload.closingNotes !== "string" ||
        payload.closingNotes.length > 1000
    ) {
        throw new Error(
            "Dados pendentes de fechamento inconsistentes."
        )
    }

    for (const value of DENOMINATIONS) {
        const matches =
            payload.cashCount.filter(
                item => item?.value === value
            )

        if (
            matches.length !== 1 ||
            !Number.isSafeInteger(matches[0].quantity) ||
            matches[0].quantity < 0 ||
            matches[0].quantity > 100000
        ) {
            throw new Error(
                "Contagem pendente de dinheiro inválida."
            )
        }
    }

    const ids = new Set()

    for (const terminal of payload.terminals) {
        const key =
            terminalKey(terminal?.terminalId)

        if (
            !terminal ||
            ids.has(key) ||

            (
                terminal.terminalId !== null &&
                (
                    typeof terminal.terminalId !== "string" ||
                    !/^[a-f0-9]{24}$/i.test(
                        terminal.terminalId
                    )
                )
            ) ||

            !Array.isArray(terminal.methods) ||
            terminal.methods.length !== METHODS.length
        ) {
            throw new Error(
                "Conferência pendente de maquininha inválida."
            )
        }

        ids.add(key)

        for (const method of METHODS) {
            const matches =
                terminal.methods.filter(
                    item => item?.method === method.id
                )

            if (
                matches.length !== 1 ||

                !Number.isSafeInteger(
                    matches[0].countedInCents
                ) ||

                Math.abs(
                    matches[0].countedInCents
                ) > 1000000000000
            ) {
                throw new Error(
                    "Valor pendente de pagamento inválido."
                )
            }
        }
    }

    return payload
}

function removePending(key, requestId) {
    const current = readPending(key)

    if (!current) return

    if (current.requestId !== requestId) {
        throw new Error(
            "O registro local foi alterado. Confira a operação pendente."
        )
    }

    localStorage.removeItem(key)
}

function errorMessage(error) {
    if (
        error.name === "TimeoutError" ||
        error.name === "AbortError"
    ) {
        return (
            "Resultado não confirmado. " +
            "Consulte a operação pendente."
        )
    }

    return error.message ||
        "Não foi possível concluir a operação."
}

// =====================================
// COMPONENTES AUXILIARES
// =====================================

function Difference({ value }) {
    const valid =
        Number.isSafeInteger(value)

    const className = !valid
        ? ""
        : value === 0
            ? " cash-closing__positive"
            : " cash-closing__negative"

    return (
        <strong className={
            "cash-closing__difference" +
            className
        }>
            {valid && value > 0 ? "+ " : ""}
            {money(value)}
        </strong>
    )
}

function SummaryLine({ label, value }) {
    return (
        <div className="cash-closing__summary-line">
            <span>{label}</span>
            <strong>{money(value)}</strong>
        </div>
    )
}

function DifferenceLine({ label, value }) {
    return (
        <div className="cash-closing__summary-line">
            <span>{label}</span>
            <Difference value={value} />
        </div>
    )
}

// =====================================
// CONTAGEM DE DINHEIRO
// =====================================

function CountTable({
    title,
    denominations,
    counts,
    onChange,
    disabled
}) {
    const subtotal = denominations.reduce(
        (total, value) =>
            total +
            value *
                (parseQuantity(counts[value]) || 0),
        0
    )

    return (
        <section className="cash-closing__count-section">

            <div className="cash-closing__section-heading">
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
                            parseQuantity(counts[value])

                        return (
                            <tr key={value}>

                                <td>
                                    <strong>
                                        {money(value)}
                                    </strong>
                                </td>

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
                                        value={counts[value] ?? ""}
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
// CONFERÊNCIA DE MAQUININHA
// =====================================

function TerminalTable({
    terminal,
    values,
    onChange,
    onFillRemaining,
    disabled
}) {
    return (
        <section className="cash-closing__terminal">

            <div className="cash-closing__section-heading">

                <h3>
                    <FiCreditCard aria-hidden="true" />
                    {terminal.terminalName}
                </h3>

                <strong>
                    {money(terminal.netInCents)}
                </strong>

            </div>

            {terminal.operators?.length > 0 && (
                <small>
                    {terminal.operators.join(" / ")}
                </small>
            )}

            <div className="cash-closing__table-scroll">

                <table className="cash-closing__table">

                    <thead>
                        <tr>
                            <th>Pagamento</th>
                            <th>Esperado</th>
                            <th>Conferido</th>
                            <th>Diferença</th>
                        </tr>
                    </thead>

                    <tbody>

                        {METHODS.map(method => {

                            const expected =
                                terminal.methods.find(
                                    item =>
                                        item.method === method.id
                                ).netInCents

                            const value =
                                values?.[method.id] ?? ""

                            const counted =
                                parseMoney(value)

                            return (
                                <tr key={method.id}>

                                    <td>{method.label}</td>

                                    <td>{money(expected)}</td>

                                    <td>
                                        <input
                                            type="text"
                                            inputMode="decimal"
                                            autoComplete="off"
                                            placeholder="0,00"
                                            value={value}
                                            disabled={disabled}
                                            maxLength={16}
                                            aria-label={
                                                `${terminal.terminalName} — ${method.label}`
                                            }
                                            onChange={event =>
                                                onChange(
                                                    terminal.terminalId,
                                                    method.id,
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
                                                    : counted - expected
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
                onClick={() =>
                    onFillRemaining(
                        terminal.terminalId
                    )
                }
            >
                Preencher vazios com zero
            </button>

        </section>
    )
}

// =====================================
// RESULTADO DO FECHAMENTO
// =====================================

function ClosingResult({
    closing,
    registerName,
    storeName,
    onClose
}) {
    return (
        <Popup
            title="Caixa encerrado"
            onClosePopup={onClose}
        >
            <div className="cash-closing">

                <div className="cash-closing__success">

                    <FiCheckCircle aria-hidden="true" />

                    <h3>Fechamento registrado</h3>

                    <p>{registerName}</p>

                    <small>
                        {formatDate(closing.closedAt)}
                    </small>

                </div>

                <SummaryLine
                    label="Dinheiro contado"
                    value={closing.cash.countedInCents}
                />

                <DifferenceLine
                    label="Diferença em dinheiro"
                    value={closing.cash.differenceInCents}
                />

                <SummaryLine
                    label="Eletrônico conferido"
                    value={closing.electronic.countedInCents}
                />

                <DifferenceLine
                    label="Diferença eletrônica total"
                    value={closing.electronic.differenceInCents}
                />

                {closing.electronic.terminals.flatMap(
                    terminal =>
                        terminal.methods
                            .filter(method =>
                                method.differenceInCents !== 0
                            )
                            .map(method => (

                                <DifferenceLine
                                    key={
                                        `${terminalKey(terminal.terminalId)}:${method.method}`
                                    }
                                    label={
                                        `${terminal.terminalName} · ${
                                            METHODS.find(
                                                item =>
                                                    item.id === method.method
                                            )?.label || method.method
                                        }`
                                    }
                                    value={method.differenceInCents}
                                />

                            ))
                )}

                <p className="cash-closing__notice">

                    Encerrado por {
                        closing.closedBy?.name ||
                        "Operador registrado"
                    }.

                    {" "}

                    A contagem final foi registrada
                    na sessão de caixa.

                </p>

                {/* COMPROVANTE TÉRMICO */}

                <CashClosingReceipt
                    closing={closing}
                    registerName={registerName}
                    storeName={storeName}
                />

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

export default function CashClosing({
    userId,
    storeId,
    cashRegisterId,
    cashSessionId,
    registerName,
    onClosePopup,
    onClosed
}) {
    const scope = {
        userId: String(userId),
        storeId: String(storeId),
        cashRegisterId: String(cashRegisterId),
        cashSessionId: String(cashSessionId)
    }

    const journalKey = getJournalKey(scope)

    const [step, setStep] = useState(0)
    const [data, setData] = useState(null)
    const [policy, setPolicy] = useState(null)

    const [counts, setCounts] = useState({})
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

    const [pending, setPending] =
        useState(null)

    const [movementPending, setMovementPending] =
        useState(false)

    const [closing, setClosing] =
        useState(null)

    const [revision, setRevision] =
        useState(0)

    const [refreshRequired, setRefreshRequired] =
        useState(false)

    const busyRef = useRef(false)

    const supportsRecovery =
        Boolean(navigator.locks) &&
        typeof globalThis.crypto?.randomUUID ===
            "function"

    // =====================================
    // SINCRONIZAR REGISTROS LOCAIS
    // =====================================

    useEffect(() => {

        function syncPending() {
            try {
                setPending(readPending(journalKey))

                setMovementPending(
                    hasPendingMovement({
                        userId,
                        storeId,
                        cashRegisterId,
                        cashSessionId
                    })
                )

                setStorageError("")

            } catch (error) {
                setStorageError(error.message)

            } finally {
                setStorageReady(true)
            }
        }

        syncPending()

        window.addEventListener("storage", syncPending)
        window.addEventListener("focus", syncPending)

        return () => {
            window.removeEventListener(
                "storage",
                syncPending
            )

            window.removeEventListener(
                "focus",
                syncPending
            )
        }

    }, [
        journalKey,
        userId,
        storeId,
        cashRegisterId,
        cashSessionId
    ])

    // =====================================
    // CONSULTAR POLÍTICA E CONFERÊNCIA
    // =====================================

    useEffect(() => {
        let active = true

        const controller = new AbortController()

        setLoading(true)
        setLoadError("")
        setData(null)
        setPolicy(null)

        async function loadPreview() {
            try {
                const currentPolicy =
                    await cashClosingApi.getPolicy(
                        String(storeId),
                        controller.signal
                    )

                if (!active) return

                setPolicy(currentPolicy)

                if (!currentPolicy.individualAllowed) {
                    throw new Error(
                        "Esta unidade não permite fechamento individual."
                    )
                }

                const result =
                    await cashClosingApi.getPreview(
                        {
                            storeId,
                            cashRegisterId,
                            cashSessionId
                        },
                        controller.signal
                    )

                if (active) {
                    setData(result)
                }

            } catch (error) {
                if (
                    active &&
                    error.name !== "AbortError"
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

    }, [
        storeId,
        cashRegisterId,
        cashSessionId,
        revision
    ])

    const preview = data?.preview

    const terminals =
        preview?.electronic.terminals || []

    // =====================================
    // CALCULAR DINHEIRO
    // =====================================

    const cashCount =
        DENOMINATIONS.map(value => ({
            value,

            quantity:
                parseQuantity(counts[value])
        }))

    const cashComplete =
        cashCount.every(item =>
            item.quantity !== null
        )

    const countedCash =
        cashCount.reduce(
            (total, item) =>
                total +
                item.value *
                    (item.quantity || 0),
            0
        )

    const expectedCash =
        preview?.cash.expectedCashInCents

    const cashDifference =
        cashComplete &&
        Number.isSafeInteger(expectedCash)
            ? countedCash - expectedCash
            : null

    // =====================================
    // CALCULAR PAGAMENTOS ELETRÔNICOS
    // =====================================

    const countedTerminals =
        terminals.map(terminal => ({
            terminalId: terminal.terminalId,

            methods: METHODS.map(method => ({
                method: method.id,

                countedInCents: parseMoney(
                    terminalCounts[
                        terminalKey(terminal.terminalId)
                    ]?.[method.id]
                )
            }))
        }))

    const terminalsComplete =
        countedTerminals.every(
            terminal =>
                terminal.methods.every(
                    method =>
                        method.countedInCents !== null
                )
        )

    const countedElectronic =
        countedTerminals.reduce(
            (total, terminal) =>
                total +
                terminal.methods.reduce(
                    (sum, method) =>
                        sum + (method.countedInCents || 0),
                    0
                ),
            0
        )

    const expectedElectronic =
        preview?.electronic.netInCents

    const electronicDifference =
        terminalsComplete &&
        Number.isSafeInteger(expectedElectronic)
            ? countedElectronic - expectedElectronic
            : null

    const terminalDifferences =
        terminals.flatMap(
            (terminal, index) =>
                METHODS.map(method => {

                    const expected =
                        terminal.methods.find(
                            item => item.method === method.id
                        ).netInCents

                    const counted =
                        countedTerminals[index]
                            .methods.find(
                                item => item.method === method.id
                            ).countedInCents

                    return {
                        key:
                            `${terminalKey(terminal.terminalId)}:${method.id}`,

                        terminalName:
                            terminal.terminalName,

                        label: method.label,

                        difference:
                            counted === null
                                ? null
                                : counted - expected
                    }
                })
        )

    const hasDifferences =
        (
            cashDifference !== null &&
            cashDifference !== 0
        ) ||

        terminalDifferences.some(
            item =>
                item.difference !== null &&
                item.difference !== 0
        )

    const legacyBlocked =
        preview?.cash.legacyMovementCount > 0

    const canSubmit =
        step === 2 &&
        Boolean(preview) &&
        policy?.individualAllowed === true &&
        !loading &&
        !loadError &&
        !busy &&
        !pending &&
        !movementPending &&
        !closing &&
        !legacyBlocked &&
        !refreshRequired &&
        storageReady &&
        !storageError &&
        supportsRecovery &&
        cashComplete &&
        terminalsComplete &&
        confirmed &&
        Number.isSafeInteger(countedCash) &&
        Number.isSafeInteger(countedElectronic) &&
        differenceReason.trim().length <= 500 &&
        closingNotes.trim().length <= 1000

    // =====================================
    // ALTERAR CONTAGENS
    // =====================================

    function changeCount(value, quantity) {
        if (
            busyRef.current ||
            pending ||
            !/^\d{0,6}$/.test(quantity)
        ) {
            return
        }

        setCounts(current => ({
            ...current,
            [value]: quantity
        }))

        setConfirmed(false)
    }

    function fillRemainingCash() {
        if (busyRef.current || pending) return

        setCounts(current => {
            const next = { ...current }

            for (const value of DENOMINATIONS) {
                if (!next[value]) {
                    next[value] = "0"
                }
            }

            return next
        })

        setConfirmed(false)
    }

    function changeTerminal(
        terminalId,
        method,
        value
    ) {
        if (busyRef.current || pending) return

        const key = terminalKey(terminalId)

        setTerminalCounts(current => ({
            ...current,

            [key]: {
                ...current[key],
                [method]: value
            }
        }))

        setConfirmed(false)
    }

    function fillRemainingTerminal(terminalId) {
        if (busyRef.current || pending) return

        const key = terminalKey(terminalId)

        setTerminalCounts(current => {
            const next = { ...current[key] }

            for (const method of METHODS) {
                if (!next[method.id]) {
                    next[method.id] = "0,00"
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

    function resetPreview() {
        setStep(0)
        setCounts({})
        setTerminalCounts({})
        setConfirmed(false)
        setRefreshRequired(false)
        setLoading(true)
        setRevision(value => value + 1)
    }

    function reload() {
        if (busyRef.current || pending) return

        setError("")
        resetPreview()
    }

    // =====================================
    // ACEITAR FECHAMENTO CONFIRMADO
    // =====================================

    function acceptClosing(result, requestId) {
        removePending(journalKey, requestId)

        setPending(null)
        setClosing(result)
        setError("")
        setConfirmed(false)
        setRefreshRequired(false)
    }

    // =====================================
    // REGISTRAR FECHAMENTO
    // =====================================

    async function submitClosing() {
        if (!canSubmit || busyRef.current) return

        busyRef.current = true
        setBusy(true)
        setError("")

        let shouldRefresh = false

        try {
            await navigator.locks.request(
                journalKey,
                { ifAvailable: true },

                async lock => {

                    if (!lock) {
                        throw new Error(
                            "Outra aba está processando o fechamento."
                        )
                    }

                    const previous =
                        readPending(journalKey)

                    if (previous) {
                        setPending(previous)

                        throw new Error(
                            "Existe um fechamento pendente."
                        )
                    }

                    if (hasPendingMovement(scope)) {
                        setMovementPending(true)

                        throw new Error(
                            "Resolva a movimentação pendente no PDV antes de encerrar o caixa."
                        )
                    }

                    const currentPolicy =
                        await cashClosingApi.getPolicy(
                            scope.storeId
                        )

                    setPolicy(currentPolicy)

                    if (!currentPolicy.individualAllowed) {
                        setRefreshRequired(true)

                        throw new Error(
                            "A unidade não permite fechamento individual."
                        )
                    }

                    // Verificar novamente depois
                    // da consulta das configurações.

                    if (hasPendingMovement(scope)) {
                        setMovementPending(true)

                        throw new Error(
                            "Existe uma movimentação pendente no PDV."
                        )
                    }

                    const payload = {
                        requestId:
                            crypto.randomUUID(),

                        expectedRevision:
                            data.cashSession.revision,

                        cashCount,

                        terminals:
                            countedTerminals,

                        differenceReason:
                            differenceReason.trim(),

                        closingNotes:
                            closingNotes.trim(),

                        confirmed: true
                    }

                    // Persistir antes do envio.

                    localStorage.setItem(
                        journalKey,
                        JSON.stringify(payload)
                    )

                    setPending(payload)

                    let result

                    try {
                        result =
                            await cashClosingApi.closeSession(
                                scope,
                                payload
                            )

                    } catch (error) {

                        // Rejeições definitivas
                        // somente na primeira tentativa.

                        if (
                            cashClosingApi.isDefinitiveRejection(
                                error
                            )
                        ) {
                            removePending(
                                journalKey,
                                payload.requestId
                            )

                            setPending(null)
                            setConfirmed(false)

                            if (
                                cashClosingApi.requiresNewPreview(
                                    error
                                )
                            ) {
                                shouldRefresh = true

                            } else if (
                                cashClosingApi.isClosingModeError(error) ||

                                [
                                    "CASH_CLOSING_ACCESS_DENIED",
                                    "CASH_CLOSING_LEGACY_MOVEMENTS",
                                    "CASH_CLOSING_SCHEMA_ERROR"
                                ].includes(error.code)
                            ) {
                                setRefreshRequired(true)
                            }
                        }

                        // Falhas de comunicação ou
                        // resultados desconhecidos
                        // preservam o registro local.

                        throw error
                    }

                    acceptClosing(
                        result,
                        payload.requestId
                    )
                }
            )

        } catch (error) {
            setError(errorMessage(error))

            try {
                setPending(readPending(journalKey))

            } catch (storageError) {
                setStorageError(storageError.message)
            }

        } finally {
            busyRef.current = false

            setBusy(false)

            if (shouldRefresh) {
                resetPreview()

                setError(
                    "O caixa foi alterado durante a conferência. Confira novamente os valores."
                )
            }
        }
    }

    // =====================================
    // RECUPERAR FECHAMENTO PENDENTE
    // =====================================

    async function recoverClosing(retry = false) {
        if (
            busyRef.current ||
            !pending ||
            !supportsRecovery ||
            storageError
        ) {
            return
        }

        busyRef.current = true
        setBusy(true)
        setError("")

        try {
            await navigator.locks.request(
                journalKey,
                { ifAvailable: true },

                async lock => {

                    if (!lock) {
                        throw new Error(
                            "Outra aba está processando o fechamento."
                        )
                    }

                    const payload =
                        readPending(journalKey)

                    if (!payload) {
                        const result =
                            await cashClosingApi.getClosing(scope)

                        if (
                            !cashClosingApi.matchesRequest(
                                result,
                                scope,
                                pending
                            )
                        ) {
                            throw new Error(
                                "O caixa possui outro registro de fechamento."
                            )
                        }

                        acceptClosing(
                            result,
                            pending.requestId
                        )

                        return
                    }

                    let existing

                    try {
                        existing =
                            await cashClosingApi.getClosing(scope)

                    } catch (error) {
                        if (
                            error.status !== 404 ||
                            error.code !== "CASH_CLOSING_NOT_FOUND"
                        ) {
                            throw error
                        }

                        if (!retry) {
                            throw new Error(
                                "O fechamento ainda não foi localizado. Você pode reenviar a mesma operação."
                            )
                        }
                    }

                    if (existing) {
                        if (
                            !cashClosingApi.matchesRequest(
                                existing,
                                scope,
                                payload
                            )
                        ) {
                            throw new Error(
                                "A sessão foi encerrada por outra operação. Solicite a conferência do responsável."
                            )
                        }

                        acceptClosing(
                            existing,
                            payload.requestId
                        )

                        return
                    }

                    if (hasPendingMovement(scope)) {
                        setMovementPending(true)

                        throw new Error(
                            "Existe uma movimentação pendente no PDV. Resolva-a antes de reenviar."
                        )
                    }

                    // Reutilizar o identificador
                    // e os valores originais.

                    const result =
                        await cashClosingApi.closeSession(
                            scope,
                            payload
                        )

                    acceptClosing(
                        result,
                        payload.requestId
                    )
                }
            )

        } catch (error) {
            if (
                cashClosingApi.isDefinitiveRejection(
                    error
                )
            ) {
                setError(
                    `${error.message} ` +
                    "O registro pendente foi preservado. " +
                    "Solicite a conferência do responsável."
                )

            } else {
                setError(errorMessage(error))
            }

            try {
                setPending(readPending(journalKey))

            } catch (storageError) {
                setStorageError(storageError.message)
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

        if (closing) {
            onClosed?.(closing)
        }

        // Registros pendentes permanecem
        // salvos para recuperação posterior.

        onClosePopup?.()
    }

    // =====================================
    // RESULTADO E IMPRESSÃO
    // =====================================

    if (closing) {
        return (
            <ClosingResult
                closing={closing}
                registerName={registerName}
                storeName={
                    policy?.storeName ||
                    data?.store?.name ||
                    ""
                }
                onClose={handleClose}
            />
        )
    }

    // =====================================
    // INTERFACE PRINCIPAL
    // =====================================

    return (
        <Popup
            title="Fechamento de caixa"
            disabled={busy}
            onClosePopup={handleClose}
        >
            <div className="cash-closing">

                <header className="cash-closing__heading">

                    <div>
                        <h3>{registerName}</h3>
                        <small>Ambiente de testes</small>
                    </div>

                    <button
                        type="button"
                        className="cash-closing__secondary"
                        disabled={
                            loading ||
                            busy ||
                            Boolean(pending)
                        }
                        onClick={reload}
                        title="Reiniciar conferência"
                        aria-label="Reiniciar conferência"
                    >
                        <FiRefreshCw aria-hidden="true" />
                    </button>

                </header>

                {/* AVISOS */}

                {storageError && (
                    <p
                        className="cash-closing__error"
                        role="alert"
                    >
                        {storageError}
                        {" "}
                        Não exclua os registros locais.
                    </p>
                )}

                {!supportsRecovery && (
                    <p className="cash-closing__error">
                        Este navegador não oferece os
                        recursos de recuperação necessários.
                    </p>
                )}

                {movementPending && (
                    <p
                        className="cash-closing__warning"
                        role="alert"
                    >
                        Existe uma movimentação de caixa
                        pendente neste navegador.
                        Resolva-a no PDV antes de encerrar
                        a sessão.
                    </p>
                )}

                {error && (
                    <p
                        className="cash-closing__error"
                        role="alert"
                    >
                        {error}
                    </p>
                )}

                {/* RECUPERAÇÃO */}

                {pending && (
                    <section className="cash-closing__pending">

                        <FiAlertTriangle
                            size={24}
                            aria-hidden="true"
                        />

                        <h3>Fechamento pendente</h3>

                        <p>
                            O resultado ainda não foi
                            confirmado pelo sistema.
                            Não inicie outro fechamento.
                        </p>

                        <small>
                            Operação: {pending.requestId}
                        </small>

                        <button
                            type="button"
                            className="cash-closing__secondary"
                            disabled={
                                busy ||
                                !supportsRecovery ||
                                Boolean(storageError)
                            }
                            onClick={() =>
                                recoverClosing(false)
                            }
                        >
                            Consultar resultado
                        </button>

                        <button
                            type="button"
                            className="cash-closing__primary"
                            disabled={
                                busy ||
                                movementPending ||
                                !supportsRecovery ||
                                Boolean(storageError)
                            }
                            onClick={() =>
                                recoverClosing(true)
                            }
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

                        <small>
                            O registro pendente continuará
                            salvo neste navegador.
                        </small>

                    </section>
                )}

                {/* CONSULTA */}

                {!pending && loading && (
                    <p role="status">
                        Consultando configurações
                        e conferência financeira...
                    </p>
                )}

                {!pending && loadError && (
                    <>

                        <p
                            className="cash-closing__error"
                            role="alert"
                        >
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

                        <button
                            type="button"
                            className="cash-closing__secondary"
                            disabled={busy}
                            onClick={handleClose}
                        >
                            Fechar
                        </button>

                    </>
                )}

                {!pending &&
                    refreshRequired &&
                    !loading && (
                        <div className="cash-closing__warning">

                            <strong>
                                Fechamento não registrado.
                            </strong>

                            <p>
                                Resolva a restrição apresentada
                                antes de iniciar outra tentativa.
                            </p>

                            <button
                                type="button"
                                className="cash-closing__secondary"
                                disabled={busy}
                                onClick={reload}
                            >
                                Atualizar conferência
                            </button>

                            <button
                                type="button"
                                className="cash-closing__secondary"
                                disabled={busy}
                                onClick={handleClose}
                            >
                                Fechar
                            </button>

                        </div>
                    )}

                {/* CONFERÊNCIA FINANCEIRA */}

                {!pending &&
                    !loading &&
                    !loadError &&
                    !refreshRequired &&
                    policy?.individualAllowed &&
                    preview && (

                        <>

                            <nav
                                className="cash-closing__steps"
                                aria-label="Etapas do fechamento"
                            >

                                {STEPS.map((item, index) => {

                                    const Icon = item.icon

                                    return (
                                        <div
                                            key={item.label}
                                            className={
                                                "cash-closing__step" +

                                                (
                                                    index === step
                                                        ? " cash-closing__step--active"
                                                        : ""
                                                ) +

                                                (
                                                    index < step
                                                        ? " cash-closing__step--done"
                                                        : ""
                                                )
                                            }
                                            aria-current={
                                                index === step
                                                    ? "step"
                                                    : undefined
                                            }
                                        >

                                            {index < step
                                                ? <FiCheckCircle />
                                                : <Icon />}

                                            <span>
                                                {index + 1}. {item.label}
                                            </span>

                                        </div>
                                    )
                                })}

                            </nav>

                            {preview.warnings.map(warning => (
                                <p
                                    className="cash-closing__warning"
                                    key={warning}
                                >
                                    {warning}
                                </p>
                            ))}

                            {legacyBlocked && (
                                <p className="cash-closing__error">
                                    Existem movimentações antigas
                                    que precisam ser revisadas
                                    antes do encerramento.
                                </p>
                            )}

                            {/* ETAPA 1 — DINHEIRO */}

                            {step === 0 && (
                                <>

                                    <div className="cash-closing__balance">
                                        <span>
                                            Saldo esperado em dinheiro
                                        </span>

                                        <strong>
                                            {money(expectedCash)}
                                        </strong>
                                    </div>

                                    <details className="cash-closing__breakdown">

                                        <summary>
                                            Composição do saldo esperado
                                        </summary>

                                        <SummaryLine
                                            label="Abertura"
                                            value={preview.cash.openingCashInCents}
                                        />

                                        <SummaryLine
                                            label="Vendas em dinheiro"
                                            value={preview.cash.cashSalesInCents}
                                        />

                                        <SummaryLine
                                            label="Estornos em dinheiro"
                                            value={-preview.cash.cashRefundsInCents}
                                        />

                                        <SummaryLine
                                            label="Suprimentos"
                                            value={preview.cash.suppliesInCents}
                                        />

                                        <SummaryLine
                                            label="Sangrias"
                                            value={-preview.cash.withdrawalsInCents}
                                        />

                                    </details>

                                    <p className="cash-closing__notice">
                                        Informe a quantidade efetivamente
                                        encontrada na gaveta.
                                    </p>

                                    <div className="cash-closing__counts-grid">

                                        <CountTable
                                            title="Cédulas"
                                            denominations={BANKNOTES}
                                            counts={counts}
                                            onChange={changeCount}
                                            disabled={busy}
                                        />

                                        <CountTable
                                            title="Moedas"
                                            denominations={COINS}
                                            counts={counts}
                                            onChange={changeCount}
                                            disabled={busy}
                                        />

                                    </div>

                                    <button
                                        type="button"
                                        className="cash-closing__secondary"
                                        disabled={busy}
                                        onClick={fillRemainingCash}
                                    >
                                        Preencher campos vazios com zero
                                    </button>

                                    <div className="cash-closing__totals">

                                        <SummaryLine
                                            label={
                                                cashComplete
                                                    ? "Total contado"
                                                    : "Total parcial contado"
                                            }
                                            value={countedCash}
                                        />

                                        <DifferenceLine
                                            label="Diferença"
                                            value={cashDifference}
                                        />

                                    </div>

                                </>
                            )}

                            {/* ETAPA 2 — MAQUININHAS */}

                            {step === 1 && (
                                <>

                                    <div className="cash-closing__balance">

                                        <span>
                                            Total eletrônico esperado
                                        </span>

                                        <strong>
                                            {money(expectedElectronic)}
                                        </strong>

                                    </div>

                                    <p className="cash-closing__notice">
                                        Informe os valores desta sessão,
                                        descontando estornos, mas sem
                                        descontar taxas das operadoras.

                                        Se a maquininha for compartilhada,
                                        utilize apenas os valores
                                        atribuíveis a este caixa.
                                    </p>

                                    {!terminals.length && (
                                        <p className="cash-closing__notice">
                                            Nenhum pagamento eletrônico
                                            registrado nesta sessão.
                                        </p>
                                    )}

                                    {terminals.map(terminal => (

                                        <TerminalTable
                                            key={
                                                terminalKey(terminal.terminalId)
                                            }
                                            terminal={terminal}
                                            values={
                                                terminalCounts[
                                                    terminalKey(terminal.terminalId)
                                                ]
                                            }
                                            onChange={changeTerminal}
                                            onFillRemaining={fillRemainingTerminal}
                                            disabled={busy}
                                        />

                                    ))}

                                    <div className="cash-closing__totals">

                                        <SummaryLine
                                            label={
                                                terminalsComplete
                                                    ? "Total conferido"
                                                    : "Total parcial conferido"
                                            }
                                            value={countedElectronic}
                                        />

                                        <DifferenceLine
                                            label="Diferença eletrônica"
                                            value={electronicDifference}
                                        />

                                    </div>

                                </>
                            )}

                            {/* ETAPA 3 — REVISÃO */}

                            {step === 2 && (
                                <>

                                    <div className="cash-closing__review-grid">

                                        <article>
                                            <span>Dinheiro esperado</span>
                                            <strong>
                                                {money(expectedCash)}
                                            </strong>
                                        </article>

                                        <article>
                                            <span>Dinheiro contado</span>
                                            <strong>
                                                {money(countedCash)}
                                            </strong>
                                        </article>

                                        <article>
                                            <span>Eletrônico esperado</span>
                                            <strong>
                                                {money(expectedElectronic)}
                                            </strong>
                                        </article>

                                        <article>
                                            <span>Eletrônico conferido</span>
                                            <strong>
                                                {money(countedElectronic)}
                                            </strong>
                                        </article>

                                    </div>

                                    <section className="cash-closing__totals">

                                        <DifferenceLine
                                            label="Diferença em dinheiro"
                                            value={cashDifference}
                                        />

                                        <DifferenceLine
                                            label="Diferença eletrônica total"
                                            value={electronicDifference}
                                        />

                                    </section>

                                    {hasDifferences ? (
                                        <div className="cash-closing__warning">

                                            <strong>
                                                Foram identificadas diferenças.
                                            </strong>

                                            {terminalDifferences
                                                .filter(item =>
                                                    item.difference !== null &&
                                                    item.difference !== 0
                                                )
                                                .map(item => (

                                                    <DifferenceLine
                                                        key={item.key}
                                                        label={
                                                            `${item.terminalName} · ${item.label}`
                                                        }
                                                        value={item.difference}
                                                    />

                                                ))}

                                            <p>
                                                Você poderá concluir o
                                                fechamento sem informar
                                                justificativa.
                                            </p>

                                        </div>
                                    ) : (
                                        <p className="cash-closing__positive">

                                            <FiCheckCircle aria-hidden="true" />

                                            {" "}

                                            Valores conferidos sem diferenças.

                                        </p>
                                    )}

                                    <label className="cash-closing__label">

                                        Justificativa de diferenças
                                        (opcional)

                                        <textarea
                                            value={differenceReason}
                                            maxLength={500}
                                            rows={2}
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
                                            value={closingNotes}
                                            maxLength={1000}
                                            rows={3}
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
                                            e os valores eletrônicos desta
                                            sessão. Estou ciente de que
                                            o caixa será encerrado.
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
                                    {step === 0
                                        ? "Cancelar"
                                        : (
                                            <>
                                                <FiArrowLeft />
                                                Voltar
                                            </>
                                        )}
                                </button>

                                {step < 2 ? (
                                    <button
                                        type="button"
                                        className="cash-closing__primary"
                                        disabled={
                                            busy ||
                                            (
                                                step === 0
                                                    ? !cashComplete
                                                    : !terminalsComplete
                                            )
                                        }
                                        onClick={() =>
                                            setStep(value => value + 1)
                                        }
                                    >
                                        Continuar
                                        <FiArrowRight />
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        className="cash-closing__primary"
                                        disabled={!canSubmit}
                                        onClick={submitClosing}
                                    >
                                        {busy
                                            ? "Encerrando..."
                                            : "Encerrar caixa"}
                                    </button>
                                )}

                            </footer>

                            <p className="cash-closing__notice">
                                Utilize somente valores simulados neste
                                ambiente. A conferência inclui equipamentos
                                com pagamentos registrados nesta sessão.
                            </p>

                        </>
                    )}

            </div>
        </Popup>
    )
}
