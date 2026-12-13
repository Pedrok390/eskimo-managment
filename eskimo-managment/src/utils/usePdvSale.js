import {
    useCallback,
    useEffect,
    useRef,
    useState
} from "react"

import pdvApi, {
    PDV_TEST_ENABLED
} from "./pdvApi"

import {
    getJournalKey,
    readSaleJournal,
    notifyPdvStorage,
    hasUnresolvedSale,
    verifyPdvDraft,
    removeConfirmedDraft
} from "./usePdvCart"

// =====================================
// IDENTIFICAR REJEIÇÃO DEFINITIVA
// =====================================

function isDefinitiveRejection(error) {
    return (
        [400, 401, 403, 404, 409]
            .includes(error.status) &&
        typeof error.data?.message === "string" &&
        !/identificador já utilizado/i
            .test(error.data.message)
    )
}

// =====================================
// REMOVER DADOS PESSOAIS
// =====================================

function sanitizePayload(payload) {
    const {
        fiscalCpf,
        ...remaining
    } = payload

    return remaining
}

// =====================================
// HOOK DE REGISTRO DE VENDAS
// =====================================

export default function usePdvSale(userId) {
    const key = getJournalKey(userId)

    const busyRef = useRef(false)

    const [record, setRecord] =
        useState(null)

    const [lastConfirmed, setLastConfirmed] =
        useState(null)

    const [initializing, setInitializing] =
        useState(true)

    const [busy, setBusy] =
        useState(false)

    const [error, setError] =
        useState("")

    const [storageError, setStorageError] =
        useState("")

    // =====================================
    // PUBLICAR ESTADO
    // =====================================

    const publish = useCallback(next => {
        setRecord(next)

        if (next?.phase === "confirmed") {
            setLastConfirmed(next.sale)
        }
    }, [])

    // =====================================
    // RECUPERAR OPERAÇÃO LOCAL
    // =====================================

    const sync = useCallback(() => {
        try {
            const current =
                readSaleJournal(userId)

            publish(current)

            setStorageError("")

        } catch {
            setStorageError(
                "Não foi possível recuperar o registro local. " +
                "As vendas permanecerão bloqueadas."
            )

        } finally {
            setInitializing(false)
        }

    }, [userId, publish])

    useEffect(() => {
        sync()

        function handleStorage(event) {
            if (
                event.key === key ||
                event.key === null
            ) {
                sync()
            }
        }

        window.addEventListener(
            "storage",
            handleStorage
        )

        window.addEventListener(
            "focus",
            sync
        )

        return () => {
            window.removeEventListener(
                "storage",
                handleStorage
            )

            window.removeEventListener(
                "focus",
                sync
            )
        }

    }, [key, sync])

    // =====================================
    // PERSISTIR OPERAÇÃO
    // =====================================

    function writeJournal(next) {
        // Preservar os dados originais somente
        // enquanto o resultado for indefinido.

        const safeRecord =
            next.phase === "pending"
                ? next
                : {
                    ...next,
                    payload: sanitizePayload(
                        next.payload
                    )
                }

        localStorage.setItem(
            key,
            JSON.stringify(safeRecord)
        )

        publish(safeRecord)

        notifyPdvStorage(key)

        return safeRecord
    }

    // =====================================
    // BLOQUEIO ENTRE ABAS
    // =====================================

    async function runExclusive(action) {
        if (busyRef.current) return

        busyRef.current = true

        setBusy(true)
        setError("")

        try {
            if (!userId) {
                throw new Error(
                    "Usuário não identificado."
                )
            }

            if (!navigator.locks) {
                throw new Error(
                    "O navegador não oferece o controle " +
                    "necessário para finalizar vendas."
                )
            }

            await navigator.locks.request(
                key,

                {
                    mode: "exclusive",
                    ifAvailable: true
                },

                async lock => {
                    if (!lock) {
                        sync()

                        throw new Error(
                            "Existe outra operação em andamento. " +
                            "Tente novamente."
                        )
                    }

                    await action()
                }
            )

        } catch (error) {
            setError(
                error.message ||
                "Não foi possível concluir a operação."
            )

            sync()

        } finally {
            busyRef.current = false

            setBusy(false)
        }
    }

    // =====================================
    // CONFIRMAR RESULTADO DA VENDA
    // =====================================

    function confirmSale(current, sale) {
        // Registrar primeiro o resultado definitivo
        // sem guardar o CPF no navegador.

        writeJournal({
            ...current,

            phase: "confirmed",

            sale,

            acknowledged: false,

            confirmedAt:
                new Date().toISOString()
        })

        // Remover somente o carrinho correspondente
        // à venda efetivamente registrada.

        removeConfirmedDraft(
            userId,
            current.payload
        )
    }

    // =====================================
    // ENVIAR VENDA
    // =====================================

    async function sendSale(
        current,
        firstAttempt
    ) {
        let sale

        try {
            sale = await pdvApi.createSale(
                current.payload
            )

        } catch (error) {

            if (
                firstAttempt &&
                isDefinitiveRejection(error)
            ) {
                writeJournal({
                    ...current,

                    phase: "rejected",

                    message: error.message
                })
            }

            // Se houver resultado indefinido,
            // manter a requisição original completa.

            throw error
        }

        confirmSale(
            current,
            sale
        )
    }

    // =====================================
    // INICIAR VENDA
    // =====================================

    async function start(payload) {
        return runExclusive(async () => {
            if (!PDV_TEST_ENABLED) {
                throw new Error(
                    "Registro de vendas de teste desabilitado."
                )
            }

            const existing =
                readSaleJournal(userId)

            if (hasUnresolvedSale(existing)) {
                publish(existing)

                throw new Error(
                    "Resolva a operação anterior primeiro."
                )
            }

            verifyPdvDraft(
                userId,
                payload
            )

            const current = writeJournal({
                phase: "pending",

                payload,

                startedAt:
                    new Date().toISOString()
            })

            await sendSale(
                current,
                true
            )
        })
    }

    // =====================================
    // CONSULTAR VENDA PENDENTE
    // =====================================

    async function lookup() {
        return runExclusive(async () => {
            const current =
                readSaleJournal(userId)

            if (current?.phase !== "pending") {
                publish(current)

                return
            }

            let sale

            try {
                sale =
                    await pdvApi.getSaleByRequestId(
                        current.payload
                    )

            } catch (error) {

                if (error.status === 404) {
                    throw new Error(
                        "A venda ainda não foi localizada. " +
                        "Isso não confirma seu cancelamento. " +
                        "Tente novamente com o mesmo identificador."
                    )
                }

                throw error
            }

            confirmSale(
                current,
                sale
            )
        })
    }

    // =====================================
    // REPETIR A MESMA OPERAÇÃO
    // =====================================

    async function retry() {
        return runExclusive(async () => {
            const current =
                readSaleJournal(userId)

            if (current?.phase !== "pending") {
                publish(current)

                return
            }

            // Reutilizar os mesmos itens, pagamentos,
            // CPF e identificador da operação.

            await sendSale(
                current,
                false
            )
        })
    }

    // =====================================
    // LIBERAR PRÓXIMO ATENDIMENTO
    // =====================================

    async function recoverFiscal() {

        const requestId = record?.payload?.requestId

        return runExclusive(async () => {

            const current = readSaleJournal(userId)

            if (

                current?.phase !== "confirmed" ||

                current.acknowledged ||

                current.payload.requestId !== requestId ||

                current.sale?.fiscalRequested !== true

            ) {

                publish(current)

                return
            }

            const sale = await pdvApi.recoverFiscalPreview(
                current.payload
            )

            if (

                sale.orderId !== current.sale.orderId ||

                sale._id !== current.sale._id

            ) {

                throw new Error(
                    "Documento incompatível com a venda original."
                )
            }

            // Atualizar somente a situacao fiscal.
            // Nao recriar venda nem modificar carrinho.

            writeJournal({

                ...current,

                sale
            })
        })
    }

    async function acknowledge() {
        const requestId =
            record?.payload?.requestId

        return runExclusive(async () => {
            const current =
                readSaleJournal(userId)

            if (
                current?.phase !== "confirmed" ||
                current.payload.requestId !== requestId
            ) {
                publish(current)

                return
            }

            removeConfirmedDraft(
                userId,
                current.payload
            )

            writeJournal({
                ...current,

                acknowledged: true
            })
        })
    }

    // =====================================
    // ESTADO DA OPERAÇÃO
    // =====================================

    const pending =
        record?.phase === "pending"

    const confirmed =
        record?.phase === "confirmed" &&
        !record.acknowledged

    const blocked =
        initializing ||
        busy ||
        pending ||
        confirmed ||
        Boolean(storageError)

    return {
        userId,

        record,
        lastConfirmed,

        initializing,
        busy,
        pending,
        confirmed,
        blocked,

        error,
        storageError,

        start,
        lookup,
        retry,
        recoverFiscal,
        acknowledge,
        sync
    }
}