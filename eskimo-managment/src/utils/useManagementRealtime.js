import { API_BASE_URL } from "../config/environment.js";

import {
    useCallback,
    useEffect,
    useRef,
    useState
} from "react"

import { io } from "socket.io-client"

import settingsApi from "./settingsApi"
import productsApi from "./productsApi"

import {
    invalidateSettingsCache
} from "./useSettingsRequest"

const BASE_URL = (
    API_BASE_URL
).replace(/\/+$/, "")

const CACHE_BATCH_INTERVAL = 300

const INITIAL_STATE = {
    connected: false,
    ready: false,
    error: ""
}

const CACHE_KINDS = [
    "catalog",
    "terminals",
    "storeSettings",
    "registerSettings",
    "all"
]

// =====================================
// INVALIDAR RECURSO ESPECÍFICO
// =====================================

function invalidateLoader(loader, id) {
    if (typeof loader !== "function") {
        return
    }

    invalidateSettingsCache(loader, id)
}

function invalidateResource(kind, storeId) {
    switch (kind) {

        case "catalog":

            invalidateLoader(
                productsApi.getStoreProducts,
                storeId
            )

            invalidateLoader(
                productsApi.getStoreCategories,
                storeId
            )

            invalidateLoader(
                productsApi.getCategories
            )

            break

        case "terminals":

            invalidateLoader(
                settingsApi.getPaymentTerminals,
                storeId
            )

            break

        case "storeSettings":

            invalidateLoader(
                settingsApi.getCashSettings,
                storeId
            )

            break

        case "registerSettings":

            invalidateLoader(
                settingsApi.getCashRegisterSettings
            )

            break

        case "all":

            invalidateSettingsCache()

            break

        default:

            break
    }
}

// =====================================
// CONEXÃO CENTRALIZADA
// =====================================

export default function useManagementRealtime(enabled) {
    const [state, setState] = useState(INITIAL_STATE)

    const subscribersRef = useRef(new Set())

    const subscribe = useCallback(listener => {
        if (typeof listener !== "function") {
            throw new Error("Listener inválido")
        }

        subscribersRef.current.add(listener)

        return () => {
            subscribersRef.current.delete(listener)
        }

    }, [])

    // =====================================
    // CICLO DE VIDA DA CONEXÃO
    // =====================================

    useEffect(() => {
        if (!enabled) {
            setState(INITIAL_STATE)
            return
        }

        let active = true
        let retryTimer = null
        let cacheTimer = null
        let streamReady = false

        const pendingCacheEvents = new Map()

        const socket = io(`${BASE_URL}/management`, {
            autoConnect: false,

            transports: ["websocket"],

            reconnection: true,
            reconnectionAttempts: Infinity,
            reconnectionDelay: 1000,
            reconnectionDelayMax: 15000,

            timeout: 10000,

            auth: callback => {
                callback({
                    token: sessionStorage.getItem("jwt")
                })
            }
        })

        // =====================================
        // AGRUPAR INVALIDAÇÕES
        // =====================================

        function flushCacheEvents() {
            cacheTimer = null

            if (!active) return

            const events = [...pendingCacheEvents.values()]

            pendingCacheEvents.clear()

            // Uma invalidação geral já contempla
            // todos os recursos específicos.

            if (events.some(event => event.kind === "all")) {
                invalidateSettingsCache()
                return
            }

            const globalKinds = new Set(
                events
                    .filter(event => !event.storeId)
                    .map(event => event.kind)
            )

            for (const event of events) {

                // Se houver uma invalidação global
                // do recurso, ignorar as duplicadas.

                if (
                    event.storeId &&
                    globalKinds.has(event.kind)
                ) {
                    continue
                }

                invalidateResource(
                    event.kind,
                    event.storeId
                )
            }
        }

        function queueCacheEvent(event) {
            if (
                !active ||
                !CACHE_KINDS.includes(event?.kind)
            ) {
                return
            }

            const storeId =
                typeof event.storeId === "string" &&
                /^[a-f0-9]{24}$/i.test(event.storeId)
                    ? event.storeId
                    : undefined

            const key = `${event.kind}:${storeId || "*"}`

            pendingCacheEvents.set(key, {
                kind: event.kind,
                storeId
            })

            if (cacheTimer !== null) {
                return
            }

            cacheTimer = window.setTimeout(
                flushCacheEvents,
                CACHE_BATCH_INTERVAL
            )
        }

        // =====================================
        // RECONECTAR
        // =====================================

        function scheduleReconnect(ms) {
            window.clearTimeout(retryTimer)

            if (!active) return

            retryTimer = window.setTimeout(() => {
                if (
                    active &&
                    !socket.connected &&
                    sessionStorage.getItem("jwt")
                ) {
                    socket.connect()
                }
            }, ms)
        }

        // =====================================
        // CONEXÃO ESTABELECIDA
        // =====================================

        function handleConnect() {
            if (!active) return

            window.clearTimeout(retryTimer)

            streamReady = false

            setState({
                connected: true,
                ready: false,
                error: ""
            })
        }

        // =====================================
        // DISPONIBILIDADE DO CHANGE STREAM
        // =====================================

        function handleStatus(payload) {
            if (
                !active ||
                !socket.connected ||
                typeof payload?.ready !== "boolean"
            ) {
                return
            }

            const recovered =
                payload.ready && !streamReady

            streamReady = payload.ready

            setState({
                connected: true,
                ready: payload.ready,

                error: payload.ready
                    ? ""
                    : "Monitoramento em tempo real indisponível"
            })

            // Recuperar dados que podem ter mudado
            // enquanto a conexão estava indisponível.

            if (recovered) {
                queueCacheEvent({
                    kind: "all"
                })
            }
        }

        // =====================================
        // DESCONEXÃO
        // =====================================

        function handleDisconnect(reason) {
            if (!active) return

            streamReady = false

            setState({
                connected: false,
                ready: false,
                error: "Conexão em tempo real interrompida"
            })

            if (reason === "io server disconnect") {
                scheduleReconnect(
                    1000 + Math.random() * 2000
                )
            }
        }

        function handleConnectError(error) {
            if (!active) return

            streamReady = false

            setState({
                connected: false,
                ready: false,

                error:
                    error.message ||
                    "Falha na conexão em tempo real"
            })

            if (
                !socket.active &&
                error.data?.code !== "AUTH_DENIED"
            ) {
                scheduleReconnect(30000)
            }
        }

        // =====================================
        // DISTRIBUIR EVENTOS
        // =====================================

        function handleInvalidation(event) {
            if (!active || !event) return

            // Eventos de cache não precisam acionar
            // as consultas de pedidos ou sessões.

            if (event.resource === "cache") {
                queueCacheEvent(event)
                return
            }

            if (
                !["orders", "cash", "resync"].includes(
                    event.resource
                )
            ) {
                return
            }

            if (event.resource === "resync") {
                queueCacheEvent({
                    kind: "all"
                })
            }

            // Distribuir eventos de pedidos e caixas
            // aos componentes inscritos.

            for (const listener of subscribersRef.current) {
                try {
                    listener(event)

                } catch (error) {
                    console.error(
                        "Erro ao processar evento:",
                        error
                    )
                }
            }
        }

        // =====================================
        // RECUPERAÇÃO AO RETORNAR À ABA
        // =====================================

        function handleVisibility() {
            if (
                active &&
                !streamReady &&
                document.visibilityState === "visible"
            ) {
                queueCacheEvent({
                    kind: "all"
                })
            }
        }

        // =====================================
        // REGISTRAR LISTENERS
        // =====================================

        socket.on("connect", handleConnect)

        socket.on(
            "realtime:status",
            handleStatus
        )

        socket.on(
            "realtime:invalidate",
            handleInvalidation
        )

        socket.on(
            "disconnect",
            handleDisconnect
        )

        socket.on(
            "connect_error",
            handleConnectError
        )

        document.addEventListener(
            "visibilitychange",
            handleVisibility
        )

        socket.connect()

        // =====================================
        // LIMPAR CONEXÃO
        // =====================================

        return () => {
            active = false

            window.clearTimeout(retryTimer)
            window.clearTimeout(cacheTimer)

            pendingCacheEvents.clear()

            socket.off("connect", handleConnect)

            socket.off(
                "realtime:status",
                handleStatus
            )

            socket.off(
                "realtime:invalidate",
                handleInvalidation
            )

            socket.off(
                "disconnect",
                handleDisconnect
            )

            socket.off(
                "connect_error",
                handleConnectError
            )

            document.removeEventListener(
                "visibilitychange",
                handleVisibility
            )

            socket.disconnect()
        }

    }, [enabled])

    return {
        ...state,
        subscribe
    }
}
