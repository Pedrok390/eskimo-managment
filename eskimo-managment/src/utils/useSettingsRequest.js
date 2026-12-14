
import {
    useCallback,
    useEffect,
    useRef,
    useState
} from "react"

import settingsApi from "./settingsApi"
import productsApi from "./productsApi"

// =====================================
// CONFIGURAÇÕES DO CACHE
// =====================================

const MAX_CACHE_ENTRIES = 100

const REQUEST_TIMEOUT = 15000

const CACHE_POLICIES = new Map()

function registerPolicy(loader, ttl) {
    if (typeof loader === "function") {
        CACHE_POLICIES.set(loader, ttl)
    }
}

// Produtos

registerPolicy(
    productsApi.getStoreProducts,
    30000
)

// Categorias, quando disponíveis na API.

registerPolicy(
    productsApi.getStoreCategories,
    60000
)

registerPolicy(
    productsApi.getCategories,
    60000
)

// Configurações

registerPolicy(
    settingsApi.getCashSettings,
    60000
)

registerPolicy(
    settingsApi.getCashRegisterSettings,
    60000
)

// Maquininhas

registerPolicy(
    settingsApi.getPaymentTerminals,
    60000
)

// Funções não registradas acima continuam
// realizando consultas sem cache.

// =====================================
// CACHE CENTRALIZADO EM MEMÓRIA
// =====================================

const cache = new Map()

let cacheToken = null

function getToken() {
    return sessionStorage.getItem("jwt")
}

function createAbortError() {
    return new DOMException(
        "Consulta cancelada",
        "AbortError"
    )
}

// =====================================
// ISOLAMENTO POR AUTENTICAÇÃO
// =====================================

function synchronizeCacheScope() {
    const token = getToken()

    if (token === cacheToken) {
        return token
    }

    for (const entries of cache.values()) {
        for (const entry of entries.values()) {

            entry.generation++

            entry.controller?.abort()

            entry.data = null

            entry.hasData = false

            entry.promise = null

            entry.controller = null
        }
    }

    cache.clear()

    cacheToken = token

    return token
}

// =====================================
// LIMPAR REGISTROS ANTIGOS
// =====================================

function pruneCache() {
    const now = Date.now()

    const inactiveEntries = []

    let count = 0

    for (const [loader, entries] of cache) {

        for (const [id, entry] of entries) {

            const inactive =
                entry.listeners.size === 0 &&
                !entry.promise

            if (
                inactive &&
                entry.expiresAt <= now
            ) {
                entries.delete(id)
                continue
            }

            count++

            if (inactive) {
                inactiveEntries.push({
                    loader,
                    id,
                    entry
                })
            }
        }

        if (entries.size === 0) {
            cache.delete(loader)
        }
    }

    inactiveEntries.sort(
        (a, b) =>
            a.entry.lastAccessed -
            b.entry.lastAccessed
    )

    while (
        count > MAX_CACHE_ENTRIES &&
        inactiveEntries.length > 0
    ) {
        const oldest = inactiveEntries.shift()

        const entries = cache.get(oldest.loader)

        entries?.delete(oldest.id)

        if (entries?.size === 0) {
            cache.delete(oldest.loader)
        }

        count--
    }
}

// =====================================
// LOCALIZAR REGISTRO DO CACHE
// =====================================

function getCacheEntry(loader, id) {
    const token = synchronizeCacheScope()

    const ttl = CACHE_POLICIES.get(loader)

    if (!token || !ttl) {
        return null
    }

    let entries = cache.get(loader)

    if (!entries) {
        entries = new Map()

        cache.set(loader, entries)
    }

    const key = String(id)

    let entry = entries.get(key)

    if (!entry) {
        entry = {
            token,

            data: null,
            hasData: false,

            expiresAt: 0,
            lastAccessed: Date.now(),

            generation: 0,

            promise: null,
            controller: null,

            listeners: new Set()
        }

        entries.set(key, entry)
    }

    entry.lastAccessed = Date.now()

    return entry
}

// =====================================
// EXECUTAR CONSULTA COM CACHE
// =====================================

function loadCachedData(loader, id, entry) {
    if (entry.token !== getToken()) {
        return Promise.reject(createAbortError())
    }

    const now = Date.now()

    entry.lastAccessed = now

    // Reutilizar dados dentro do prazo de validade.

    if (
        entry.hasData &&
        entry.expiresAt > now
    ) {
        return Promise.resolve(entry.data)
    }

    // Reutilizar uma requisição que já está em andamento.

    if (entry.promise) {
        return entry.promise
    }

    const controller = new AbortController()

    const generation = entry.generation

    const timeoutSignal = AbortSignal.timeout(
        REQUEST_TIMEOUT
    )

    const signal = AbortSignal.any([
        controller.signal,
        timeoutSignal
    ])

    entry.controller = controller

    const promise = Promise.resolve()

        .then(() => {
            return loader(id, signal)
        })

        .then(data => {

            // Não armazenar respostas de uma autenticação
            // anterior ou de uma consulta invalidada.

            if (
                controller.signal.aborted ||
                entry.generation !== generation ||
                entry.token !== getToken()
            ) {
                throw createAbortError()
            }

            if (timeoutSignal.aborted) {
                throw new Error(
                    "Tempo limite da consulta excedido."
                )
            }

            entry.data = data

            entry.hasData = true

            entry.expiresAt =
                Date.now() + CACHE_POLICIES.get(loader)

            entry.lastAccessed = Date.now()

            return data
        })

        .catch(error => {

            if (
                timeoutSignal.aborted &&
                !controller.signal.aborted
            ) {
                throw new Error(
                    "Tempo limite da consulta excedido."
                )
            }

            throw error
        })

        .finally(() => {

            if (entry.promise === promise) {
                entry.promise = null
                entry.controller = null
            }

            pruneCache()
        })

    entry.promise = promise

    return promise
}

// =====================================
// INVALIDAR REGISTRO
// =====================================

function invalidateEntry(entry) {
    entry.generation++

    entry.data = null

    entry.hasData = false

    entry.expiresAt = 0

    const controller = entry.controller

    entry.promise = null
    entry.controller = null

    controller?.abort()

    // Avisar os componentes que utilizam este recurso.

    for (const listener of entry.listeners) {
        listener()
    }
}

// =====================================
// INVALIDAR CACHE
// =====================================

export function invalidateSettingsCache(loader, id) {
    synchronizeCacheScope()

    // Invalidar um recurso específico.

    if (typeof loader === "function") {

        const entries = cache.get(loader)

        if (!entries) return

        if (id !== undefined && id !== null) {
            const entry = entries.get(String(id))

            if (entry) {
                invalidateEntry(entry)
            }

            return
        }

        for (const entry of entries.values()) {
            invalidateEntry(entry)
        }

        return
    }

    // Invalidar todos os recursos armazenados.

    for (const entries of cache.values()) {
        for (const entry of entries.values()) {
            invalidateEntry(entry)
        }
    }
}

// =====================================
// HOOK DE CONSULTA
// =====================================

export function useSettingsData(loader, id) {
    const token = getToken()

    const [revision, setRevision] = useState(0)

    const [state, setState] = useState({
        loader: null,
        id: null,
        token: null,

        data: null,
        loading: true,
        error: ""
    })

    const enabled =
        id !== undefined &&
        id !== null &&
        id !== ""

    // =====================================
    // ATUALIZAR DADOS
    // =====================================

    useEffect(() => {
        synchronizeCacheScope()

        if (!enabled) {
            setState({
                loader,
                id,
                token,

                data: null,
                loading: false,
                error: ""
            })

            return
        }

        let active = true

        const controller = new AbortController()

        const entry = getCacheEntry(loader, id)

        let subscribed = false

        function handleInvalidation() {
            if (!active) return

            setState(current => ({
                ...current,
                data: null,
                loading: true,
                error: ""
            }))

            setRevision(value => value + 1)
        }

        if (entry) {
            entry.listeners.add(handleInvalidation)

            subscribed = true

            pruneCache()
        }

        // Dados válidos já armazenados.

        if (
            entry?.hasData &&
            entry.expiresAt > Date.now()
        ) {
            setState({
                loader,
                id,
                token,

                data: entry.data,
                loading: false,
                error: ""
            })

        } else {
            setState({
                loader,
                id,
                token,

                data: null,
                loading: true,
                error: ""
            })

            async function fetchData() {
                try {
                    let data

                    if (entry) {

                        data = await loadCachedData(
                            loader,
                            id,
                            entry
                        )

                    } else {

                        // Consultas sensíveis continuam
                        // acessando diretamente o backend.

                        const timeoutSignal =
                            AbortSignal.timeout(
                                REQUEST_TIMEOUT
                            )

                        const signal = AbortSignal.any([
                            controller.signal,
                            timeoutSignal
                        ])

                        try {
                            data = await loader(
                                id,
                                signal
                            )

                            if (timeoutSignal.aborted) {
                                throw new Error(
                                    "Tempo limite da consulta excedido."
                                )
                            }

                        } catch (error) {
                            if (
                                timeoutSignal.aborted &&
                                !controller.signal.aborted
                            ) {
                                throw new Error(
                                    "Tempo limite da consulta excedido."
                                )
                            }

                            throw error
                        }
                    }

                    if (
                        !active ||
                        controller.signal.aborted ||
                        token !== getToken()
                    ) {
                        return
                    }

                    setState({
                        loader,
                        id,
                        token,

                        data,
                        loading: false,
                        error: ""
                    })

                } catch (error) {

                    if (
                        !active ||
                        controller.signal.aborted ||
                        token !== getToken() ||
                        error.name === "AbortError"
                    ) {
                        return
                    }

                    setState({
                        loader,
                        id,
                        token,

                        data: null,
                        loading: false,

                        error:
                            error.message ||
                            "Não foi possível carregar os dados."
                    })
                }
            }

            fetchData()
        }

        return () => {
            active = false

            controller.abort()

            if (subscribed) {
                entry.listeners.delete(
                    handleInvalidation
                )
            }

            // Não cancelar a requisição compartilhada.
            // Outros componentes podem estar utilizando-a.

            pruneCache()
        }

    }, [
        loader,
        id,
        token,
        enabled,
        revision
    ])

    // =====================================
    // ATUALIZAÇÃO MANUAL
    // =====================================

    const reload = useCallback(() => {

        const entry = enabled
            ? getCacheEntry(loader, id)
            : null

        if (entry) {
            invalidateEntry(entry)
        }

        setRevision(value => value + 1)

    }, [loader, id, enabled])

    // =====================================
    // ATUALIZAÇÃO LOCAL DE DADOS
    // =====================================

    const setData = useCallback(value => {

        setState(current => {
            const sameResource =
                current.loader === loader &&
                current.id === id &&
                current.token === token

            const previous = sameResource
                ? current.data
                : null

            const nextData =
                typeof value === "function"
                    ? value(previous)
                    : value

            return {
                loader,
                id,
                token,

                data: nextData,

                loading: sameResource
                    ? current.loading
                    : false,

                error: sameResource
                    ? current.error
                    : ""
            }
        })

        // setData altera somente o componente atual.
        // Não armazenar alterações otimistas como se
        // fossem respostas confirmadas pelo servidor.

    }, [loader, id, token])

    // Evitar exibir dados de outra unidade durante
    // uma troca de recurso ou de autenticação.

    const sameResource =
        state.loader === loader &&
        state.id === id &&
        state.token === token

    return {
        data: sameResource
            ? state.data
            : null,

        setData,

        loading: enabled
            ? !sameResource || state.loading
            : false,

        error: sameResource
            ? state.error
            : "",

        reload
    }
}

// =====================================
// HOOK DE MUTAÇÕES
// =====================================

export function useSettingsMutation(onBusyChange) {
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState("")
    const [success, setSuccess] = useState("")

    const runningRef = useRef(false)
    const mountedRef = useRef(false)

    const busyCallbackRef = useRef(onBusyChange)

    useEffect(() => {
        busyCallbackRef.current = onBusyChange
    }, [onBusyChange])

    useEffect(() => {
        mountedRef.current = true

        return () => {
            mountedRef.current = false
        }
    }, [])

    // =====================================
    // LIMPAR MENSAGENS
    // =====================================

    const clearMessages = useCallback(() => {
        setError("")
        setSuccess("")
    }, [])

    // =====================================
    // EXECUTAR MUTAÇÃO
    // =====================================

    const run = useCallback(async (
        action,
        successMessage
    ) => {

        if (runningRef.current) {
            return false
        }

        const operationToken = getToken()

        runningRef.current = true

        setSaving(true)
        setError("")
        setSuccess("")

        busyCallbackRef.current?.(true)

        try {
            const response = await action()

            if (operationToken !== getToken()) {
                return false
            }

            // Uma operação foi confirmada pelo servidor.
            // Invalidar os dados armazenados.

            invalidateSettingsCache()

            if (mountedRef.current) {
                setSuccess(
                    successMessage ||
                    response?.message ||
                    "Operação realizada com sucesso."
                )
            }

            return true

        } catch (error) {

            if (
                mountedRef.current &&
                operationToken === getToken()
            ) {
                setError(
                    error.message ||
                    "Não foi possível concluir a operação."
                )
            }

            return false

        } finally {

            runningRef.current = false

            if (mountedRef.current) {
                setSaving(false)
            }

            busyCallbackRef.current?.(false)
        }

    }, [])

    return {
        saving,
        error,
        success,
        run,
        clearMessages
    }
}
