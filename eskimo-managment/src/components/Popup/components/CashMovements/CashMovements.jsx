
import {
    useEffect,
    useRef,
    useState
} from "react"

import {
    FiArrowDownCircle,
    FiArrowUpCircle,
    FiClock,
    FiRefreshCw,
    FiCheckCircle
} from "react-icons/fi"

import Popup from "../../Popup"

import cashMovementsApi from
    "../../../../utils/cashMovementsApi"

import pdvApi from "../../../../utils/pdvApi"

// =====================================
// CONFIGURAÇÕES
// =====================================

const MAX_AMOUNT = 100000000

const TABS = [
    {
        id: "withdrawal",
        label: "Sangria",
        icon: FiArrowUpCircle
    },
    {
        id: "supply",
        label: "Suprimento",
        icon: FiArrowDownCircle
    },
    {
        id: "history",
        label: "Histórico",
        icon: FiClock
    }
]

// =====================================
// FORMATAÇÃO
// =====================================

function money(cents) {
    if (!Number.isSafeInteger(cents)) {
        return "—"
    }

    return (cents / 100).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    })
}

function formatDate(value) {
    const date = new Date(value)

    return value && Number.isFinite(date.getTime())
        ? date.toLocaleString("pt-BR", {
            timeZone: "America/Sao_Paulo"
        })
        : "—"
}

// Aceitar vírgula ou ponto decimal.
// Trabalhar em centavos inteiros.

function parseAmount(value) {
    const normalized = value.trim()

    if (!/^\d{1,7}(?:[,.]\d{1,2})?$/.test(normalized)) {
        return null
    }

    const [whole, decimal = ""] =
        normalized.replace(",", ".").split(".")

    const cents =
        Number(whole) * 100 +
        Number(decimal.padEnd(2, "0"))

    return (
        Number.isSafeInteger(cents) &&
        cents > 0 &&
        cents <= MAX_AMOUNT
    )
        ? cents
        : null
}

// =====================================
// RECUPERAÇÃO DE MOVIMENTAÇÕES
// =====================================

function getJournalKey({
    userId,
    storeId,
    cashRegisterId,
    cashSessionId
}) {
    return [
        "eskimo",
        "cash-movement-v1",
        encodeURIComponent(
            pdvApi.getEnvironmentKey()
        ),
        userId,
        storeId,
        cashRegisterId,
        cashSessionId
    ].join(":")
}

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
            "O registro pendente precisa ser conferido."
        )
    }

    if (
        !payload ||
        typeof payload.requestId !== "string" ||

        !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
            .test(payload.requestId) ||

        !["supply", "withdrawal"].includes(
            payload.type
        ) ||

        !Number.isSafeInteger(payload.amount) ||
        payload.amount <= 0 ||
        payload.amount > MAX_AMOUNT ||

        typeof payload.reason !== "string" ||
        payload.reason.trim().length < 3 ||
        payload.reason.length > 500
    ) {
        throw new Error(
            "Dados da movimentação pendente inconsistentes."
        )
    }

    return payload
}

// Rejeições conhecidas que acontecem
// antes do registro de uma nova operação.

function isKnownRejection(error) {
    return (
        error.status === 409 &&
        [
            "O valor da sangria supera o saldo esperado do caixa.",
            "A sessão de caixa está encerrada ou indisponível."
        ].includes(error.message)
    )
}

// =====================================
// COMPONENTES AUXILIARES
// =====================================

function BalanceLine({ label, value }) {
    return (
        <div className="cash-movements__balance-line">
            <span>{label}</span>
            <strong>{money(value)}</strong>
        </div>
    )
}

function MovementsHistory({ data }) {
    return (
        <section className="cash-movements__section">

            <div className="cash-movements__breakdown">

                <BalanceLine
                    label="Dinheiro na abertura"
                    value={data.summary.openingCashInCents}
                />

                <BalanceLine
                    label="Vendas em dinheiro"
                    value={data.summary.cashSalesInCents}
                />

                <BalanceLine
                    label="Suprimentos"
                    value={data.summary.suppliesInCents}
                />

                <BalanceLine
                    label="Sangrias"
                    value={-data.summary.withdrawalsInCents}
                />

                <BalanceLine
                    label="Estornos em dinheiro"
                    value={-data.summary.cashRefundsInCents}
                />

            </div>

            <h3>
                Movimentações registradas
                {" "}
                ({data.summary.movementCount})
            </h3>

            {!data.movements.length && (
                <p className="cash-movements__empty">
                    Nenhuma movimentação registrada.
                </p>
            )}

            {data.movements.map(movement => {

                const isSupply =
                    movement.type === "supply"

                const Icon = isSupply
                    ? FiArrowDownCircle
                    : FiArrowUpCircle

                return (
                    <article
                        key={movement._id}
                        className="cash-movements__record"
                    >
                        <div className={
                            "cash-movements__record-icon " +
                            (
                                isSupply
                                    ? "cash-movements__positive"
                                    : "cash-movements__negative"
                            )
                        }>
                            <Icon aria-hidden="true" />
                        </div>

                        <div className="cash-movements__record-info">

                            <strong>
                                {isSupply
                                    ? "Suprimento"
                                    : "Sangria"}
                            </strong>

                            <p>{movement.reason}</p>

                            <small>
                                {movement.performedBy?.name ||
                                    "Operador não identificado"}
                            </small>

                            <small>
                                {formatDate(movement.createdAt)}
                            </small>

                            <small>
                                Saldo após registro: {
                                    money(
                                        movement.expectedCashAfter
                                    )
                                }
                            </small>

                        </div>

                        <strong
                            className={
                                isSupply
                                    ? "cash-movements__positive"
                                    : "cash-movements__negative"
                            }
                        >
                            {money(
                                isSupply
                                    ? movement.amountInCents
                                    : -movement.amountInCents
                            )}
                        </strong>

                    </article>
                )
            })}

            {data.hasMore && (
                <p className="cash-movements__notice">
                    Exibindo as últimas 50 movimentações.
                    O saldo considera todos os registros.
                </p>
            )}

            {data.summary.legacyMovementCount > 0 && (
                <p className="cash-movements__notice">
                    Existem movimentações antigas sem
                    identificação de ambiente.
                </p>
            )}

        </section>
    )
}

// =====================================
// POPUP PRINCIPAL
// =====================================

export default function CashMovements({
    userId,
    storeId,
    cashRegisterId,
    cashSessionId,
    registerName,
    onClosePopup
}) {
    const scope = {
        userId: String(userId),
        storeId: String(storeId),
        cashRegisterId: String(cashRegisterId),
        cashSessionId: String(cashSessionId)
    }

    const journalKey = getJournalKey(scope)

    const [tab, setTab] = useState("withdrawal")

    const [amount, setAmount] = useState("")
    const [reason, setReason] = useState("")

    const [data, setData] = useState(null)
    const [loading, setLoading] = useState(true)
    const [busy, setBusy] = useState(false)

    const [error, setError] = useState("")
    const [loadError, setLoadError] = useState("")
    const [success, setSuccess] = useState("")

    const [pending, setPending] = useState(null)
    const [storageError, setStorageError] = useState("")
    const [storageReady, setStorageReady] = useState(false)

    const [revision, setRevision] = useState(0)

    const busyRef = useRef(false)

    // =====================================
    // RECUPERAR REGISTRO LOCAL
    // =====================================

    useEffect(() => {
        function syncPending() {
            try {
                setPending(readPending(journalKey))
                setStorageError("")
            } catch (error) {
                setStorageError(error.message)
            } finally {
                setStorageReady(true)
            }
        }

        function handleStorage(event) {
            if (
                event.key === journalKey ||
                event.key === null
            ) {
                syncPending()
            }
        }

        syncPending()

        window.addEventListener(
            "storage",
            handleStorage
        )

        window.addEventListener(
            "focus",
            syncPending
        )

        return () => {
            window.removeEventListener(
                "storage",
                handleStorage
            )

            window.removeEventListener(
                "focus",
                syncPending
            )
        }
    }, [journalKey])

    // =====================================
    // CONSULTAR SALDO E HISTÓRICO
    // =====================================

    useEffect(() => {
        let active = true

        const controller = new AbortController()

        setLoading(true)
        setLoadError("")
        setData(null)

        cashMovementsApi.getMovements({
            storeId,
            cashRegisterId,
            cashSessionId,
            signal: controller.signal
        })
            .then(result => {
                if (active) {
                    setData(result)
                }
            })
            .catch(error => {
                if (
                    active &&
                    error.name !== "AbortError"
                ) {
                    setLoadError(
                        error.name === "TimeoutError"
                            ? "Tempo de consulta excedido."
                            : error.message
                    )
                }
            })
            .finally(() => {
                if (active) {
                    setLoading(false)
                }
            })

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

    // =====================================
    // VALIDAÇÃO DO FORMULÁRIO
    // =====================================

    const amountInCents = parseAmount(amount)

    const expectedCash =
        data?.summary.expectedCashInCents

    const sessionOpen =
        data?.cashSession.status === "open"

    const exceedsBalance =
        tab === "withdrawal" &&
        amountInCents !== null &&
        Number.isSafeInteger(expectedCash) &&
        amountInCents > expectedCash

    const projectedCash =
        amountInCents !== null &&
        Number.isSafeInteger(expectedCash)
            ? expectedCash +
                (
                    tab === "supply"
                        ? amountInCents
                        : -amountInCents
                )
            : expectedCash

    const supportsRecovery =
        Boolean(navigator.locks) &&
        typeof crypto.randomUUID === "function"

    const canSubmit =
        !busy &&
        !loading &&
        !loadError &&
        !storageError &&
        storageReady &&
        supportsRecovery &&
        !pending &&
        sessionOpen &&
        tab !== "history" &&
        amountInCents !== null &&
        reason.trim().length >= 3 &&
        reason.trim().length <= 500 &&
        !exceedsBalance

    function reload() {
        setLoading(true)
        setRevision(value => value + 1)
    }

    function changeTab(value) {
        if (busyRef.current) {
            return
        }

        setTab(value)
        setAmount("")
        setReason("")
        setError("")
        setSuccess("")
    }

    // =====================================
    // REGISTRAR OU RECUPERAR OPERAÇÃO
    // =====================================

    async function registerMovement(retry = false) {

        if (
            busyRef.current ||
            !supportsRecovery ||
            storageError ||
            !storageReady ||
            (!retry && !canSubmit) ||
            (retry && !pending)
        ) {
            return
        }

        busyRef.current = true

        setBusy(true)
        setError("")
        setSuccess("")

        try {

            // Evitar envios simultâneos por
            // duas abas deste navegador.

            await navigator.locks.request(
                journalKey,
                { ifAvailable: true },
                async lock => {

                    if (!lock) {
                        throw new Error(
                            "Outra aba está processando a movimentação."
                        )
                    }

                    let payload = readPending(journalKey)

                    if (retry) {

                        if (!payload) {
                            setPending(null)
                            reload()

                            throw new Error(
                                "O registro pendente foi atualizado em outra aba. Confira o histórico."
                            )
                        }

                    } else {

                        if (payload) {
                            setPending(payload)

                            throw new Error(
                                "Existe uma movimentação pendente. Resolva-a antes de iniciar outra."
                            )
                        }

                        payload = {
                            requestId: crypto.randomUUID(),

                            type: tab,

                            amount: amountInCents,

                            reason: reason.trim()
                        }

                        // Persistir antes de enviar.

                        localStorage.setItem(
                            journalKey,
                            JSON.stringify(payload)
                        )

                        setPending(payload)
                    }

                    let movement

                    try {

                        movement =
                            await cashMovementsApi.createMovement({
                                ...scope,
                                payload
                            })

                    } catch (error) {

                        // Uma rejeição conhecida na
                        // primeira tentativa não
                        // representa resultado incerto.

                        if (
                            !retry &&
                            isKnownRejection(error)
                        ) {
                            localStorage.removeItem(
                                journalKey
                            )

                            setPending(null)
                            reload()
                        }

                        throw error
                    }

                    // Somente remover após receber
                    // um resultado válido do servidor.

                    localStorage.removeItem(journalKey)

                    setPending(null)
                    setAmount("")
                    setReason("")

                    setSuccess(
                        movement.type === "supply"
                            ? "Suprimento registrado com sucesso."
                            : "Sangria registrada com sucesso."
                    )

                    setTab("history")
                    reload()
                }
            )

        } catch (error) {

            setError(
                error.name === "TimeoutError" ||
                error.name === "AbortError"
                    ? "O resultado não foi confirmado. Recupere a mesma operação."
                    : error.message ||
                        "Não foi possível confirmar a operação."
            )

            try {
                setPending(readPending(journalKey))
            } catch (storageError) {
                setStorageError(
                    storageError.message
                )
            }

        } finally {

            busyRef.current = false
            setBusy(false)

        }
    }

    function handleClose() {
        if (!busyRef.current) {
            onClosePopup?.()
        }
    }

    // =====================================
    // INTERFACE
    // =====================================

    return (
        <Popup
            title="Movimentações de caixa"
            disabled={busy}
            onClosePopup={handleClose}
        >

            <div className="cash-movements">

                <header className="cash-movements__heading">

                    <div>
                        <h3>{registerName}</h3>

                        <small>
                            Ambiente de testes
                        </small>
                    </div>

                    <button
                        type="button"
                        className="pdv__secondary-button cash-movements__icon-button"
                        disabled={loading || busy}
                        onClick={reload}
                        aria-label="Atualizar saldo"
                        title="Atualizar saldo"
                    >
                        <FiRefreshCw aria-hidden="true" />
                    </button>

                </header>

                {/* SALDO DO CAIXA */}

                <div className="cash-movements__balance">

                    <span>Saldo esperado em dinheiro</span>

                    <strong>
                        {loading
                            ? "Consultando..."
                            : money(expectedCash)}
                    </strong>

                    <small>
                        Saldo calculado pelo sistema.
                        Não representa uma contagem física.
                    </small>

                </div>

                {loadError && (
                    <p className="cash-movements__error" role="alert">
                        {loadError}
                    </p>
                )}

                {storageError && (
                    <p className="cash-movements__error" role="alert">
                        {storageError}
                        {" "}
                        Não exclua os registros locais.
                    </p>
                )}

                {!supportsRecovery && (
                    <p className="cash-movements__error" role="alert">
                        O navegador não oferece os
                        recursos necessários para
                        registrar movimentações com segurança.
                    </p>
                )}

                {/* OPERAÇÃO PENDENTE */}

                {pending && (
                    <div className="cash-movements__pending">

                        <h3>Movimentação pendente</h3>

                        <p>
                            {pending.type === "supply"
                                ? "Suprimento"
                                : "Sangria"}
                            {" — "}
                            {money(pending.amount)}
                        </p>

                        <p>{pending.reason}</p>

                        <p>
                            Não retire nem adicione
                            dinheiro novamente.
                            O sistema recuperará ou
                            registrará a mesma operação.
                        </p>

                        <button
                            type="button"
                            className="pdv__primary-button"
                            disabled={
                                busy ||
                                !supportsRecovery ||
                                Boolean(storageError)
                            }
                            onClick={() =>
                                registerMovement(true)
                            }
                        >
                            {busy
                                ? "Verificando..."
                                : "Recuperar registro"}
                        </button>

                    </div>
                )}

                {error && (
                    <p
                        className="cash-movements__error"
                        role="alert"
                    >
                        {error}
                    </p>
                )}

                {success && (
                    <div
                        className="cash-movements__success"
                        role="status"
                    >
                        <FiCheckCircle aria-hidden="true" />
                        <span>{success}</span>
                    </div>
                )}

                {/* ABAS */}

                <div
                    className="cash-movements__tabs"
                    role="group"
                    aria-label="Tipo de movimentação"
                >
                    {TABS.map(item => {

                        const Icon = item.icon

                        return (
                            <button
                                key={item.id}
                                type="button"
                                aria-pressed={tab === item.id}
                                disabled={busy}
                                className={
                                    "cash-movements__tab" +
                                    (
                                        tab === item.id
                                            ? " cash-movements__tab--active"
                                            : ""
                                    )
                                }
                                onClick={() =>
                                    changeTab(item.id)
                                }
                            >
                                <Icon aria-hidden="true" />
                                {item.label}
                            </button>
                        )
                    })}
                </div>

                {/* HISTÓRICO */}

                {tab === "history" && (
                    data
                        ? <MovementsHistory data={data} />
                        : (
                            <p className="cash-movements__notice">
                                {loading
                                    ? "Carregando histórico..."
                                    : "Histórico indisponível."}
                            </p>
                        )
                )}

                {/* FORMULÁRIO */}

                {tab !== "history" && !pending && (

                    <form
                        className="cash-movements__form"
                        onSubmit={event => {
                            event.preventDefault()
                            registerMovement()
                        }}
                    >

                        <label>
                            Valor da {
                                tab === "withdrawal"
                                    ? "retirada"
                                    : "entrada"
                            } (R$)

                            <input
                                type="text"
                                inputMode="decimal"
                                placeholder="0,00"
                                value={amount}
                                disabled={busy}
                                maxLength={12}
                                onChange={event =>
                                    setAmount(event.target.value)
                                }
                                required
                            />
                        </label>

                        {amount &&
                            amountInCents === null && (

                            <p className="cash-movements__error">
                                Informe um valor monetário válido.
                            </p>

                        )}

                        <label>
                            Motivo da movimentação *

                            <textarea
                                value={reason}
                                rows={3}
                                minLength={3}
                                maxLength={500}
                                disabled={busy}
                                placeholder={
                                    tab === "withdrawal"
                                        ? "Ex.: Retirada para o cofre"
                                        : "Ex.: Reposição de troco"
                                }
                                onChange={event =>
                                    setReason(event.target.value)
                                }
                                required
                            />
                        </label>

                        <small className="cash-movements__counter">
                            {reason.length}/500
                        </small>

                        <div className="cash-movements__projection">

                            <span>Saldo esperado após operação</span>

                            <strong>
                                {money(projectedCash)}
                            </strong>

                        </div>

                        {exceedsBalance && (
                            <p className="cash-movements__error">
                                O valor supera o saldo
                                esperado do caixa.
                            </p>
                        )}

                        {data && !sessionOpen && (
                            <p className="cash-movements__error">
                                A sessão de caixa está fechada.
                            </p>
                        )}

                        <p className="cash-movements__notice">
                            Registre somente movimentações
                            simuladas neste ambiente.
                            Nenhum dinheiro real deve ser movimentado.
                        </p>

                        <button
                            type="submit"
                            className="pdv__primary-button cash-movements__submit"
                            disabled={!canSubmit}
                        >
                            {busy
                                ? "Registrando..."
                                : tab === "withdrawal"
                                    ? "Registrar sangria"
                                    : "Registrar suprimento"}
                        </button>

                    </form>

                )}

                <footer className="cash-movements__footer">

                    <button
                        type="button"
                        className="pdv__secondary-button"
                        disabled={busy}
                        onClick={handleClose}
                    >
                        Fechar
                    </button>

                </footer>

            </div>

        </Popup>
    )
}
