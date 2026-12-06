
import { useEffect, useState } from "react"

import cashApi from "./cashApi"

import { useOrderMonitor } from
    "../components/Orders/OrderMonitor"

const SAFETY_INTERVAL = 60000
const FALLBACK_INTERVAL = 5000
const ERROR_INTERVAL = 15000
const REQUEST_TIMEOUT = 10000
const EVENT_BATCH_INTERVAL = 150

// =====================================
// CONSULTAR E VALIDAR ESTADO DO CAIXA
// =====================================

export async function checkRegister(registerId, signal) {
    const timeoutSignal = AbortSignal.timeout(
        REQUEST_TIMEOUT
    )

    const requestSignal = signal
        ? AbortSignal.any([signal, timeoutSignal])
        : timeoutSignal

    let response

    try {
        response = await cashApi.getRegisterState(
            registerId,
            requestSignal
        )

    } catch (error) {
        if (timeoutSignal.aborted && !signal?.aborted) {
            throw new Error(
                "Tempo limite de consulta do caixa excedido."
            )
        }

        throw error
    }

    if (!["open", "closed"].includes(response?.status)) {
        throw new Error("Estado do caixa inválido")
    }

    if (
        response.cashRegister?.id &&
        String(response.cashRegister.id) !== String(registerId)
    ) {
        throw new Error("Caixa retornado incorretamente")
    }

    if (response.status === "open") {
        if (
            !response.cashSession?._id ||
            response.cashSession.status !== "open" ||
            String(response.cashSession.cashRegister) !==
                String(registerId)
        ) {
            throw new Error("Sessão de caixa inválida")
        }

        return {
            status: "open",
            session: response.cashSession,
            openingPreview: null,
            cashRegister: response.cashRegister
        }
    }

    return {
        status: "closed",
        session: null,
        openingPreview: response.openingPreview,
        cashRegister: response.cashRegister
    }
}

// =====================================
// MONITORAMENTO EM TEMPO REAL
// =====================================

export default function useCashSession(registerId, storeId) {
    const { realtime } = useOrderMonitor()

    const realtimeReady = Boolean(realtime?.ready)
    const subscribe = realtime?.subscribe

    const [state, setState] = useState({
        status: "checking",
        session: null,
        openingPreview: null,
        error: "",
        lastUpdate: null
    })

    const [revision, setRevision] = useState(0)

    useEffect(() => {
        setState({
            status: "checking",
            session: null,
            openingPreview: null,
            error: "",
            lastUpdate: null
        })
    }, [registerId, storeId])

    useEffect(() => {
        if (!registerId) return

        let active = true
        let timer = null
        let running = false

        // Incrementado quando chega uma alteração.
        // Impede aceitar respostas desatualizadas.

        let eventRevision = 0

        const controller = new AbortController()

        function schedule(ms) {
            window.clearTimeout(timer)

            if (!active) return

            timer = window.setTimeout(refresh, ms)
        }

        // =====================================
        // ATUALIZAR ESTADO
        // =====================================

        async function refresh() {
            if (!active || running) return

            window.clearTimeout(timer)

            running = true

            const currentRevision = eventRevision

            let success = false

            try {
                const result = await checkRegister(
                    registerId,
                    controller.signal
                )

                if (!active) return

                if (currentRevision !== eventRevision) {
                    return
                }

                if (
                    result.session &&
                    storeId &&
                    String(result.session.store) !== String(storeId)
                ) {
                    throw new Error(
                        "Sessão pertence a outra unidade."
                    )
                }

                setState({
                    ...result,
                    error: "",
                    lastUpdate: new Date()
                })

                success = true

            } catch (error) {
                if (!active || controller.signal.aborted) {
                    return
                }

                if (currentRevision !== eventRevision) {
                    return
                }

                // Preservar a sessão anterior somente para
                // exibição. Não autorizar novas operações.

                setState(current => ({
                    ...current,
                    status: "unknown",
                    error:
                        error.message ||
                        "Não foi possível verificar o caixa."
                }))

            } finally {
                running = false

                if (active) {
                    if (currentRevision !== eventRevision) {
                        // Um evento chegou durante a consulta.
                        // Consultar novamente sem perder a alteração.

                        schedule(EVENT_BATCH_INTERVAL)

                    } else {
                        schedule(
                            !success
                                ? ERROR_INTERVAL
                                : realtimeReady
                                    ? SAFETY_INTERVAL
                                    : FALLBACK_INTERVAL
                        )
                    }
                }
            }
        }

        // =====================================
        // EVENTO RECEBIDO PELO SOCKET.IO
        // =====================================

        function handleInvalidation(event) {
            if (!active || !event) return

            if (event.resource !== "resync") {
                if (event.resource !== "cash") {
                    return
                }

                if (
                    String(event.cashRegisterId) !==
                    String(registerId)
                ) {
                    return
                }

                if (
                    storeId &&
                    String(event.storeId) !== String(storeId)
                ) {
                    return
                }
            }

            eventRevision++

            // Bloquear operações enquanto o novo estado
            // ainda não foi confirmado pelo backend.

            setState(current => ({
                ...current,
                status: current.session
                    ? "unknown"
                    : "checking",
                error: ""
            }))

            if (!running) {
                schedule(EVENT_BATCH_INTERVAL)
            }
        }

        function handleOnline() {
            if (active && !running) {
                schedule(0)
            }
        }

        function handleVisibility() {
            if (
                active &&
                !running &&
                document.visibilityState === "visible"
            ) {
                schedule(0)
            }
        }

        // Reutilizar a conexão global existente.

        const unsubscribe = typeof subscribe === "function"
            ? subscribe(handleInvalidation)
            : null

        window.addEventListener(
            "online",
            handleOnline
        )

        document.addEventListener(
            "visibilitychange",
            handleVisibility
        )

        // Consulta inicial e nova consulta sempre que
        // a disponibilidade do WebSocket mudar.

        refresh()

        return () => {
            active = false

            window.clearTimeout(timer)

            controller.abort()

            unsubscribe?.()

            window.removeEventListener(
                "online",
                handleOnline
            )

            document.removeEventListener(
                "visibilitychange",
                handleVisibility
            )
        }

    }, [
        registerId,
        storeId,
        realtimeReady,
        subscribe,
        revision
    ])

    return {
        ...state,

        verified: ["open", "closed"].includes(state.status),

        realtimeReady,

        reload() {
            setRevision(value => value + 1)
        }
    }
}
