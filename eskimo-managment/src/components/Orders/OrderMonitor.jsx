
import {
    createContext,
    useContext,
    useEffect,
    useCallback,
    useRef,
    useState
} from "react"

import { Link } from "react-router-dom"

import api from "../../utils/api"

const POLLING_INTERVAL = 5000
const ERROR_INTERVAL = 15000

const OrderMonitorContext = createContext(null)

const INITIAL_DATA = {
    store: null,
    orders: [],
    reviewOrders: [],
    canPrepare: false,
    canDispatch: false,
    canRecover: false
}

// =====================================
// HOOK PARA ACESSAR OS PEDIDOS
// =====================================

export function useOrderMonitor() {
    const context = useContext(OrderMonitorContext)

    if (!context) {
        throw new Error(
            "OrderMonitor não configurado"
        )
    }

    return context
}

// =====================================
// GERAR ALERTA SONORO
// =====================================

function playOrderSound(context) {
    if (!context || context.state !== "running") {
        return false
    }

    const start = context.currentTime

    const frequencies = [880, 1100, 1320]

    frequencies.forEach((frequency, index) => {
        const oscillator = context.createOscillator()
        const gain = context.createGain()

        const noteStart = start + index * 0.24
        const noteEnd = noteStart + 0.20

        oscillator.type = "sine"
        oscillator.frequency.value = frequency

        gain.gain.setValueAtTime(0.001, noteStart)

        gain.gain.exponentialRampToValueAtTime(
            0.20,
            noteStart + 0.025
        )

        gain.gain.exponentialRampToValueAtTime(
            0.001,
            noteEnd
        )

        oscillator.connect(gain)
        gain.connect(context.destination)

        oscillator.onended = () => {
            oscillator.disconnect()
            gain.disconnect()
        }

        oscillator.start(noteStart)
        oscillator.stop(noteEnd)
    })

    return true
}

// =====================================
// MONITOR GLOBAL
// =====================================

export default function OrderMonitor({
    enabled,
    children
}) {
    const [data, setData] =
        useState(INITIAL_DATA)

    const [loading, setLoading] =
        useState(Boolean(enabled))

    const [error, setError] =
        useState("")

    const [lastUpdate, setLastUpdate] =
        useState(null)

    const [soundEnabled, setSoundEnabled] =
        useState(false)

    const [soundError, setSoundError] =
        useState("")

    const [refreshing, setRefreshing] =
        useState(false)

    const [notificationPermission, setNotificationPermission] =
        useState(
            typeof Notification !== "undefined"
                ? Notification.permission
                : "unsupported"
        )

    const seenOrdersRef = useRef(new Set())
    const seenReviewsRef = useRef(new Set())
    const storeRef = useRef(null)

    const audioRef = useRef(null)
    const soundEnabledRef = useRef(false)

    const requestRef = useRef(null)
    const mountedRef = useRef(false)

    // =====================================
    // CICLO DE VIDA
    // =====================================

    useEffect(() => {
        mountedRef.current = true

        return () => {
            mountedRef.current = false

            requestRef.current?.controller.abort()

            const audio = audioRef.current

            audioRef.current = null
            soundEnabledRef.current = false

            if (audio && audio.state !== "closed") {
                audio.close().catch(() => {})
            }
        }
    }, [])

    // =====================================
    // ATIVAR SOM
    // =====================================

    async function handleToggleSound() {
        if (soundEnabledRef.current) {
            soundEnabledRef.current = false
            setSoundEnabled(false)
            return
        }

        try {
            const AudioContextClass =
                window.AudioContext ||
                window.webkitAudioContext

            if (!AudioContextClass) {
                throw new Error(
                    "Áudio indisponível neste navegador."
                )
            }

            if (
                !audioRef.current ||
                audioRef.current.state === "closed"
            ) {
                audioRef.current = new AudioContextClass()
            }

            const audio = audioRef.current

            await audio.resume()

            if (
                !mountedRef.current ||
                audioRef.current !== audio
            ) {
                return
            }

            if (!playOrderSound(audio)) {
                throw new Error(
                    "Não foi possível iniciar o áudio."
                )
            }

            soundEnabledRef.current = true

            setSoundEnabled(true)
            setSoundError("")

        } catch (error) {
            if (!mountedRef.current) return

            soundEnabledRef.current = false

            setSoundEnabled(false)

            setSoundError(
                error.message ||
                "Não foi possível ativar o som."
            )
        }
    }

    // =====================================
    // NOTIFICAÇÕES DO COMPUTADOR
    // =====================================

    async function handleEnableNotifications() {
        if (
            typeof Notification === "undefined" ||
            !window.isSecureContext
        ) {
            return
        }

        try {
            const permission =
                await Notification.requestPermission()

            if (mountedRef.current) {
                setNotificationPermission(permission)
            }

        } catch {
            // O alerta visual continuará funcionando.
        }
    }

    // =====================================
    // IDENTIFICAR NOVOS PEDIDOS
    // =====================================

    const notifyNewOrders = useCallback(response => {
        const storeId =
            response.store?._id || null

        if (storeRef.current !== storeId) {
            storeRef.current = storeId
            seenOrdersRef.current.clear()
            seenReviewsRef.current.clear()
        }

        const confirmedOrders =
            response.orders.filter(order =>
                order.status === "confirmed" &&
                order.paymentStatus === "paid" &&
                order.stockReservationStatus === "consumed"
            )

        const newOrders = []

        for (const order of confirmedOrders) {
            if (
                !seenOrdersRef.current.has(order._id)
            ) {
                seenOrdersRef.current.add(order._id)
                newOrders.push(order)
            }
        }

        const newReviews = []

        for (const order of response.reviewOrders) {
            if (
                !seenReviewsRef.current.has(order._id)
            ) {
                seenReviewsRef.current.add(order._id)
                newReviews.push(order)
            }
        }

        if (
            newOrders.length === 0 &&
            newReviews.length === 0
        ) {
            return
        }

        // Um único som por lote de novos pedidos.

        if (soundEnabledRef.current) {
            try {
                const played =
                    playOrderSound(audioRef.current)

                if (!played) {
                    soundEnabledRef.current = false

                    setSoundEnabled(false)

                    setSoundError(
                        "Clique para reativar o som."
                    )
                }

            } catch {
                soundEnabledRef.current = false

                setSoundEnabled(false)

                setSoundError(
                    "Não foi possível reproduzir o alerta."
                )
            }
        }

        // Notificação opcional do sistema operacional.
        // Nenhum dado pessoal do cliente é exibido.

        if (
            typeof Notification !== "undefined" &&
            Notification.permission === "granted"
        ) {
            try {
                const notification = new Notification(
                    "Eskimó Management",
                    {
                        body: [
                            newOrders.length
                                ? `${newOrders.length} novo(s) pedido(s) confirmado(s).`
                                : "",
                            newReviews.length
                                ? `${newReviews.length} pedido(s) precisam de análise.`
                                : ""
                        ].filter(Boolean).join(" "),

                        tag: "eskimo-online-orders",
                        silent: true
                    }
                )

                notification.onclick = () => {
                    window.focus()
                    notification.close()
                }

            } catch {
                // Alguns navegadores não suportam
                // notificações diretamente pela página.
            }
        }
    }, [])

    // =====================================
    // CONSULTA CENTRALIZADA
    // =====================================

    const refresh = useCallback(
        (force = false) => {
            if (!enabled) {
                return Promise.resolve(false)
            }

            // Reutilizar uma consulta em andamento.

            if (requestRef.current && !force) {
                return requestRef.current.promise
            }

            // Uma atualização manual pode substituir
            // uma consulta anterior.

            requestRef.current?.controller.abort()

            const controller =
                new AbortController()

            const request = {
                controller,
                promise: null
            }

            requestRef.current = request

            setRefreshing(true)

            request.promise = (async () => {
                try {
                    const response =
                        await api.getOnlineOrders(
                            controller.signal
                        )

                    if (
                        controller.signal.aborted ||
                        !mountedRef.current ||
                        requestRef.current !== request
                    ) {
                        return false
                    }

                    if (
                        !Array.isArray(response?.orders) ||
                        !Array.isArray(response?.reviewOrders)
                    ) {
                        throw new Error(
                            "Resposta inválida ao consultar pedidos."
                        )
                    }

                    setData(response)
                    setError("")
                    setLastUpdate(new Date())

                    notifyNewOrders(response)

                    return true

                } catch (error) {
                    if (
                        controller.signal.aborted ||
                        !mountedRef.current ||
                        requestRef.current !== request
                    ) {
                        return false
                    }

                    setError(
                        error.message ||
                        "Falha ao atualizar os pedidos."
                    )

                    if (
                        [401, 403, 404].includes(error.status)
                    ) {
                        setData(INITIAL_DATA)
                    }

                    return false

                } finally {
                    if (
                        mountedRef.current &&
                        requestRef.current === request
                    ) {
                        requestRef.current = null

                        setLoading(false)
                        setRefreshing(false)
                    }
                }
            })()

            return request.promise
        },
        [enabled, notifyNewOrders]
    )

    // =====================================
    // POLLING GLOBAL
    // =====================================

    useEffect(() => {
        if (!enabled) {
            setData(INITIAL_DATA)
            setLoading(false)
            setLastUpdate(null)
            setError("")

            seenOrdersRef.current.clear()
            seenReviewsRef.current.clear()
            storeRef.current = null

            return
        }

        let active = true
        let timeout

        async function poll() {
            if (!active) return

            const success = await refresh()

            if (!active) return

            timeout = window.setTimeout(
                poll,
                success
                    ? POLLING_INTERVAL
                    : ERROR_INTERVAL
            )
        }

        function handleVisibility() {
            if (
                active &&
                document.visibilityState === "visible"
            ) {
                refresh()
            }
        }

        function handleOnline() {
            if (active) refresh()
        }

        document.addEventListener(
            "visibilitychange",
            handleVisibility
        )

        window.addEventListener(
            "online",
            handleOnline
        )

        poll()

        return () => {
            active = false

            window.clearTimeout(timeout)

            requestRef.current?.controller.abort()
            requestRef.current = null

            document.removeEventListener(
                "visibilitychange",
                handleVisibility
            )

            window.removeEventListener(
                "online",
                handleOnline
            )
        }
    }, [enabled, refresh])

    // =====================================
    // INDICADORES
    // =====================================

    const newOrdersCount = data.orders.filter(
        order =>
            order.status === "confirmed" &&
            order.paymentStatus === "paid" &&
            order.stockReservationStatus === "consumed"
    ).length

    const reviewCount =
        data.reviewOrders.length

    const hasAttention =
        newOrdersCount > 0 ||
        reviewCount > 0

    // =====================================
    // DISPONIBILIZAR DADOS AO MANAGEMENT
    // =====================================

    return (
        <OrderMonitorContext.Provider
            value={{
                data,
                loading,
                refreshing,
                error,
                lastUpdate,
                refresh
            }}
        >
            {children}

            {enabled && (
                <aside
                    className={
                        "order-monitor" +
                        (
                            hasAttention && !error
                                ? " order-monitor--attention"
                                : ""
                        )
                    }
                    aria-label="Monitor de pedidos online"
                >
                    <div className="order-monitor__header">
                        <span
                            className={
                                "order-monitor__indicator" +
                                (
                                    error || loading
                                        ? " order-monitor__indicator--offline"
                                        : ""
                                )
                            }
                        />

                        <strong>
                            Monitor de pedidos
                        </strong>
                    </div>

                    <div
                        className="order-monitor__messages"
                        role="status"
                        aria-live="polite"
                    >
                        {loading ? (
                            <p>Conectando ao servidor...</p>
                        ) : error ? (
                            <p className="order-monitor__error">
                                Monitor desconectado.
                                Tentando reconectar.
                            </p>
                        ) : (
                            <>
                                <p>
                                    Monitoramento ativo
                                </p>

                                {newOrdersCount > 0 && (
                                    <strong className="order-monitor__new">
                                        {newOrdersCount === 1
                                            ? "1 novo pedido"
                                            : `${newOrdersCount} novos pedidos`}
                                    </strong>
                                )}

                                {reviewCount > 0 && (
                                    <p className="order-monitor__review">
                                        {reviewCount} pedido(s)
                                        em análise
                                    </p>
                                )}

                                {!hasAttention && (
                                    <p>
                                        Aguardando novos pedidos...
                                    </p>
                                )}
                            </>
                        )}
                    </div>

                    <Link
                        className="order-monitor__link"
                        to="/orders"
                    >
                        Abrir pedidos

                        {!error && hasAttention && (
                            <span className="order-monitor__count">
                                {newOrdersCount + reviewCount}
                            </span>
                        )}
                    </Link>

                    <button
                        className="order-monitor__sound"
                        type="button"
                        onClick={handleToggleSound}
                        aria-pressed={soundEnabled}
                    >
                        {soundEnabled
                            ? "Silenciar alerta"
                            : "Ativar e testar som"}
                    </button>

                    {soundError && (
                        <p className="order-monitor__error">
                            {soundError}
                        </p>
                    )}

                    {notificationPermission === "default" &&
                        window.isSecureContext && (
                            <button
                                className="order-monitor__sound"
                                type="button"
                                onClick={handleEnableNotifications}
                            >
                                Ativar avisos do computador
                            </button>
                        )}

                    {lastUpdate && (
                        <small>
                            Última consulta:{" "}
                            {lastUpdate.toLocaleTimeString("pt-BR")}
                        </small>
                    )}
                </aside>
            )}
        </OrderMonitorContext.Provider>
    )
}
