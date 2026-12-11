import {
    useContext,
    useEffect,
    useRef,
    useState
} from "react"

import CurrentUserContext from
    "../../../contexts/CurrentUserContext"

import {
    getFactoryReceivingRecords,
    createFactoryReceivingRecord,
    reviewFactoryReceivingRecord
} from "../../../utils/purchasesApi"

export default function FactoryReceivingPanel({
    onReceivingChange,

    order,
    storeId,
    supplierId,
    busy,
    setBusy,
    lock

}) {

    const context = useContext(CurrentUserContext)

    const userId = String(

        context?.currentUser?._id ||

        context?.currentUser?.id ||

        context?._id ||

        ""
    )

    const storageKey =

        "factory-receiving:" +

        userId + ":" +

        storeId + ":" +

        supplierId + ":" +

        order._id

    const [open, setOpen] = useState(false)

    const [data, setData] = useState(null)

    const [fields, setFields] = useState({})

    const [notes, setNotes] = useState("")

    const [confirmed, setConfirmed] = useState(false)

    const [excessConfirmed, setExcessConfirmed] =
        useState(false)


    const [pending, setPending] = useState(null)

    

    const [reviewChoice, setReviewChoice] =
        useState(null)

    const [operation, setOperation] = useState("")

    const [error, setError] = useState("")

    const [message, setMessage] = useState("")

    const mounted = useRef(false)

    const requestRef = useRef(null)

    useEffect(() => {

        mounted.current = true

        return () => {

            mounted.current = false

            requestRef.current?.abort()
        }

    }, [])

    // =====================================
    // VALIDAR RESPOSTA DA API
    // =====================================

    function validateResult(result) {

        if (

            String(result?.storeId) !==
                String(storeId) ||

            String(result?.supplierId) !==
                String(supplierId) ||

            String(result?.orderId) !==
                String(order._id) ||

            result.revision !== order.revision ||

            !Number.isSafeInteger(
                result.receiving?.revision
            ) ||

            result.receiving.revision < 0 ||

            !Array.isArray(result.receiving.items) ||

            !Array.isArray(result.records) ||

            typeof result.stockPostingEnabled !== "boolean" ||

            typeof result.displayStatus !== "string"

        ) {

            throw new Error(
                "Resposta de recebimento inválida."
            )
        }

        const codes = new Set()

        for (const item of result.receiving.items) {

            if (

                typeof item.factoryCode !== "string" ||

                codes.has(item.factoryCode) ||

                ![

                    item.expectedUnits,

                    item.goodUnits,

                    item.damagedUnits,

                    item.pendingUnits

                ].every(value =>

                    Number.isSafeInteger(value) &&
                    value >= 0
                ) ||

                item.pendingUnits !== Math.max(
                    0,
                    item.expectedUnits - item.goodUnits
                )

            ) {

                throw new Error(
                    "Quantidades do recebimento inconsistentes."
                )
            }

            codes.add(item.factoryCode)
        }

        return result
    }

    // =====================================
    // CONTROLE DE OPERACOES
    // =====================================

    async function run(name, action) {

        if (
            busy ||
            lock.current ||
            requestRef.current
        ) return

        const controller = new AbortController()

        requestRef.current = controller

        lock.current = true

        setBusy(true)
        setOperation(name)
        setError("")
        setMessage("")

        try {

            await action(controller.signal)

        } catch (error) {

            if (
                mounted.current &&
                !controller.signal.aborted
            ) {

                setError(
                    error.message ||
                    "Não foi possível concluir a operação."
                )
            }

        } finally {

            requestRef.current = null

            lock.current = false

            setBusy(false)

            if (mounted.current) {
                setOperation("")
            }
        }
    }

    function readPending() {

        if (
            !/^[a-f0-9]{24}$/i.test(userId)
        ) {

            throw new Error(
                "Não foi possível identificar o usuário."
            )
        }

        const stored =
            sessionStorage.getItem(storageKey)

        if (!stored) return null

        const input = JSON.parse(stored)

        if (

            typeof input.clientRequestId !== "string" ||

            input.expectedRevision !== order.revision ||

            !Number.isSafeInteger(
                input.expectedReceivingRevision
            ) ||

            !Array.isArray(input.items)

        ) {

            throw new Error(
                "Existe uma gravação pendente que precisa ser conferida."
            )
        }

        return input
    }

    function clearFields() {

        setFields({})
        setNotes("")
        setConfirmed(false)
        setExcessConfirmed(false)
    }

    function resolvePending(result, input) {

        if (!input) {

            setPending(null)
            return
        }

        const recorded = result.records.find(

            record =>
                record.clientRequestId ===
                    input.clientRequestId
        )

        if (recorded) {

            sessionStorage.removeItem(storageKey)

            setPending(null)

            clearFields()

            setMessage(
                recorded.status === "posted"

                    ? "Recebimento lançado no estoque e confirmado no histórico."

                    : "Recebimento anterior localizado no histórico."
            )

            return
        }

        // Uma revisão mais recente impede
        // a gravação da solicitação antiga.

        if (

            result.receiving.revision >
                input.expectedReceivingRevision

        ) {

            sessionStorage.removeItem(storageKey)

            setPending(null)

            clearFields()

            setMessage(

                "A conferência mudou. Revise o histórico " +
                "antes de registrar novas quantidades."
            )

            return
        }

        setPending(input)

        setMessage(

            "Existe uma gravação não confirmada. " +
            "Repita a mesma solicitação para verificar o resultado."
        )
    }

    async function load(signal) {

        setReviewChoice(null)


        const input = readPending()

        const result = validateResult(

            await getFactoryReceivingRecords(

                storeId,

                supplierId,

                order._id,

                signal
            )
        )

        if (
            !mounted.current ||
            signal.aborted
        ) return

        setData(result)
            onReceivingChange?.(result)

        clearFields()

        resolvePending(result, input)
    }

    function openReceiving() {

        setOpen(true)

        run("load", load)
    }

    const receiving = data?.receiving

    const rows = receiving?.items || []

    const disabled =

        busy ||
        Boolean(reviewChoice) ||

        Boolean(operation) ||

        Boolean(pending) ||

        !data

    // =====================================
    // PREENCHIMENTO AUTOMATICO
    // =====================================

    function fillCompleteReceiving() {

        if (
            disabled ||
            lock.current
        ) return

        const next = {}

        for (const item of rows) {

            // Preencher somente o saldo
            // pendente da compra.

            if (item.pendingUnits > 0) {

                next[item.factoryCode] = {

                    good: String(item.pendingUnits),

                    damaged: "0"
                }
            }
        }

        setFields(next)

        setConfirmed(false)
        setExcessConfirmed(false)

        setError("")

        setMessage(

            "Quantidades pendentes preenchidas. " +
            "Confira as mercadorias antes de registrar."
        )
    }

    function updateField(code, name, value) {

        if (
            disabled ||
            !/^\d{0,10}$/.test(value)
        ) return

        setFields(previous => ({

            ...previous,

            [code]: {

                good: "",

                damaged: "",

                ...previous[code],

                [name]: value
            }
        }))

        setConfirmed(false)
        setExcessConfirmed(false)
    }

    // =====================================
    // VALIDAR CONFERENCIA ATUAL
    // =====================================

    const items = rows.flatMap(item => {

        const field =
            fields[item.factoryCode]

        if (

            !field ||

            (
                field.good === "" &&
                field.damaged === ""
            )

        ) return []

        return [{

            factoryCode:
                item.factoryCode,

            goodUnits:
                Number(field.good || 0),

            damagedUnits:
                Number(field.damaged || 0)
        }]
    })

    const quantitiesValid = items.every(item =>

        Number.isSafeInteger(item.goodUnits) &&

        Number.isSafeInteger(item.damagedUnits) &&

        item.goodUnits >= 0 &&

        item.damagedUnits >= 0 &&

        item.goodUnits + item.damagedUnits <=
            1000000000
    )

    const goodTotal = items.reduce(

        (sum, item) =>
            sum + item.goodUnits,

        0
    )

    const damagedTotal = items.reduce(

        (sum, item) =>
            sum + item.damagedUnits,

        0
    )

    const excess = items.some(item => {

        const row = rows.find(
            value =>
                value.factoryCode ===
                    item.factoryCode
        )

        return item.goodUnits > row.pendingUnits
    })

    // =====================================
    // REGISTRAR RECEBIMENTO
    // =====================================

    async function submitRecord(input, signal) {

        // Preservar a mesma chave em caso
        // de falha de internet ou resposta.

        sessionStorage.setItem(
            storageKey,
            JSON.stringify(input)
        )

        setPending(input)

        try {

            const result = validateResult(

                await createFactoryReceivingRecord(

                    storeId,

                    supplierId,

                    order._id,

                    input,

                    signal
                )
            )

            if (
                !mounted.current ||
                signal.aborted
            ) return

            const saved = result.records.find(

                record =>
                    record.clientRequestId ===
                        input.clientRequestId
            )

            if (

                !saved ||

                saved.status !== "posted" ||

                !saved.postedAt ||

                !saved.postedBy

            ) {

                throw new Error(
                    "O registro não foi confirmado."
                )
            }

            setData(result)
            onReceivingChange?.(result)

            resolvePending(result, input)

            setMessage(

                "Recebimento registrado e lançado no estoque."
            )

        } catch (error) {

            if (signal.aborted) return

            // Consultar o histórico antes
            // de considerar a gravação perdida.

            try {

                const current = validateResult(

                    await getFactoryReceivingRecords(

                        storeId,

                        supplierId,

                        order._id,

                        signal
                    )
                )

                if (

                    mounted.current &&

                    !signal.aborted

                ) {

                    setData(current)
                    onReceivingChange?.(current)

                    resolvePending(current, input)

                    if (current.records.some(

                        record =>
                            record.clientRequestId ===
                                input.clientRequestId

                    )) return
                }

            } catch {

                // Manter a solicitação pendente.
            }

            throw error
        }
    }

    function handleSave() {

        if (

            !data?.stockPostingEnabled ||

            (excess && !excessConfirmed)

        ) return


        if (

            disabled ||

            lock.current ||

            !confirmed ||

            !items.length ||

            !quantitiesValid ||

            !userId

        ) return

        run("save", async signal => {

            if (readPending()) {

                throw new Error(

                    "Existe uma gravação pendente. " +

                    "Atualize a conferência."
                )
            }

            const input = {

                expectedRevision:
                    order.revision,

                expectedReceivingRevision:
                    receiving.revision,

                clientRequestId:
                    crypto.randomUUID(),

                confirmed: true,

                acknowledgeExcess:

                    excess && excessConfirmed,


                items,

                notes:
                    notes.trim()
            }

            await submitRecord(input, signal)
        })
    }

    function retryPending() {

        if (
            busy ||
            lock.current ||
            !pending
        ) return

        run("save", async signal => {

            const input = readPending()

            if (!input) {

                await load(signal)
                return
            }

            await submitRecord(input, signal)
        })
    }

    function formatDate(value) {

        const date = new Date(value)

        return Number.isNaN(date.getTime())

            ? "-"

            : date.toLocaleString("pt-BR")
    }

    

    // A confirmação é independente
    // da conferência atualmente digitada.

    const canReviewReceiving =

        Boolean(data) &&

        !busy &&

        !operation &&

        !pending &&

        items.length === 0 &&

        !notes.trim()

    function getReceivingExcess(record) {

        const approvedUnits = new Map()

        for (const previous of data.records) {

            if (previous._id === record._id) {
                continue
            }


            if (

                !["approved", "posted"]
                    .includes(previous.status)

            ) continue

            for (const item of previous.items) {

                approvedUnits.set(

                    item.factoryCode,

                    (approvedUnits.get(
                        item.factoryCode
                    ) || 0) +

                    item.goodUnits
                )
            }
        }

        const excessItems = []

        for (const item of record.items) {

            const original = rows.find(

                row =>
                    row.factoryCode ===
                        item.factoryCode
            )

            if (!original) {

                throw new Error(
                    "Produto da conferência não encontrado."
                )
            }

            const remaining = Math.max(

                0,

                original.expectedUnits -

                (approvedUnits.get(
                    item.factoryCode
                ) || 0)
            )

            const excess = Math.max(

                0,

                item.goodUnits - remaining
            )

            if (excess > 0) {

                excessItems.push({

                    factoryCode:
                        item.factoryCode,

                    description:
                        original.description,

                    excessUnits:
                        excess
                })
            }
        }

        return excessItems
    }

    function openReceivingReview(record, decision) {

        if (

            !canReviewReceiving ||

            reviewChoice ||

            lock.current ||

            (
                record.status !== "pending_review" &&
                !(
                    record.status === "approved" &&
                    decision === "approve"
                )
            ) ||

            (
                decision === "approve" &&
                !data?.stockPostingEnabled
            )) return

        try {

            const excessItems =

                decision === "approve"

                    ? getReceivingExcess(record)

                    : []

            setError("")
            setMessage("")

            setReviewChoice({

                recordId:
                    record._id,

                revision:
                    receiving.revision,

                decision,

                confirmed: false,

                acknowledgeExcess: false,

                excessItems,

                notes: ""
            })

        } catch (error) {

            setError(error.message)
        }
    }

    function updateReceivingReview(values) {

        setReviewChoice(previous =>

            previous

                ? {
                    ...previous,
                    ...values
                }

                : null
        )
    }

    function handleReceivingReview() {

        if (

            !canReviewReceiving ||

            lock.current ||

            !reviewChoice?.confirmed ||

            (
                reviewChoice.decision === "approve" &&
                !data?.stockPostingEnabled
            ) ||


            reviewChoice.revision !==
                receiving.revision ||

            (

                reviewChoice.excessItems.length > 0 &&

                !reviewChoice.acknowledgeExcess

            )

        ) return

        const selected = reviewChoice

        run("review", async signal => {

            try {

                const result = validateResult(

                    await reviewFactoryReceivingRecord(

                        storeId,

                        supplierId,

                        order._id,

                        selected.recordId,

                        {

                            expectedRevision:
                                order.revision,

                            expectedReceivingRevision:
                                selected.revision,

                            decision:
                                selected.decision,

                            confirmed: true,

                            acknowledgeExcess:
                                selected.acknowledgeExcess,

                            notes:
                                selected.notes.trim()
                        },

                        signal
                    )
                )

                if (

                    !mounted.current ||

                    signal.aborted

                ) return

                const record = result.records.find(

                    value =>
                        value._id ===
                            selected.recordId
                )

                const expectedStatus =

                    selected.decision === "approve"

                        ? "posted"

                        : "rejected"

                if (

                    record?.status !==
                        expectedStatus ||

                    !record.reviewedBy ||

                    !record.reviewedAt ||

                    (
                        selected.decision === "approve" &&
                        (!record.postedAt || !record.postedBy)
                    ) ||


                    result.receiving.revision !==
                        selected.revision + 1 ||

                    result.stockUpdated !== (selected.decision === "approve")

                ) {

                    throw new Error(
                        "Resultado da aprovação não confirmado."
                    )
                }

                setData(result)
            onReceivingChange?.(result)

                setReviewChoice(null)

                setMessage(

                    selected.decision === "approve"

                        ? "Recebimento aprovado e lançado no estoque."

                        : "Conferência rejeitada. O saldo pendente foi atualizado."
                )

            } catch (error) {

                if (

                    !mounted.current ||

                    signal.aborted

                ) return

                // Não repetir automaticamente.
                // Consultar o estado atual antes
                // de liberar uma nova operação.

                setReviewChoice(null)

                setData(null)

                try {

                    await load(signal)

                } catch {

                    // Manter ações bloqueadas
                    // até uma atualização manual.
                }

                throw new Error(

                    error.message +

                    " Confira o histórico antes de tentar novamente."
                )
            }
        })
    }

    // =====================================
    // INTERFACE DE APROVACAO
    // =====================================

    function renderReceivingReview(record) {

        if (

            record.status !== "pending_review" &&

            !(
                record.status === "approved" &&
                data?.stockPostingEnabled
            )
        ) {

            return (

                <>

                    

                    {record.status === "posted" && (

                        <div className="purchases__notice">

                            <strong>
                                Mercadorias lançadas no estoque.
                            </strong>

                            {record.postedAt && (

                                <p>
                                    Lançado em:{" "}
                                    {formatDate(record.postedAt)}
                                </p>
                            )}

                            {record.postedBy && (

                                <small>
                                    Responsável pelo lançamento:{" "}
                                    {record.postedBy}
                                </small>
                            )}

                        </div>
                    )}

                    {record.reviewedAt && (

                        <small>

                            {record.status === "rejected"

                                ? "Rejeitado em: "

                                : "Aprovado em: "
                            }

                            {formatDate(
                                record.reviewedAt
                            )}

                        </small>
                    )}

                    {record.reviewedBy && (

                        <small>

                            Responsável pela revisão:{" "}

                            {record.reviewedBy}

                        </small>
                    )}

                    {record.reviewNotes && (

                        <small>

                            Observação da revisão:{" "}

                            {record.reviewNotes}

                        </small>
                    )}

                    {record.excessAcknowledged && (

                        <small>

                            Mercadoria excedente confirmada.

                        </small>
                    )}

                    {record.status === "approved" && (

                        <div className="purchases__notice">

                            Recebimento aprovado.
                            Aguardando lançamento no estoque.

                        </div>
                    )}

                </>
            )
        }

        const selected =

            reviewChoice?.recordId === record._id

                ? reviewChoice

                : null

        return (

            <>

                <div className="factory-receiving__actions">

                    {record.status === "pending_review" && (
<button

                        type="button"

                        className="purchases__button"

                        disabled={

                            !canReviewReceiving ||

                            Boolean(reviewChoice)
                        }

                        onClick={() =>

                            openReceivingReview(
                                record,
                                "reject"
                            )
                        }

                    >

                        Rejeitar conferência

                    </button>
)}

                    <button

                        type="button"

                        className="purchases__button purchases__button_primary"

                        disabled={

                            !canReviewReceiving ||
                            !data?.stockPostingEnabled ||

                            Boolean(reviewChoice)
                        }

                        onClick={() =>

                            openReceivingReview(
                                record,
                                "approve"
                            )
                        }

                    >

                        {record.status === "approved"

                            ? "Concluir lançamento pendente"

                            : "Aprovar recebimento"
                        }

                    </button>

                </div>

                {(items.length > 0 || notes.trim()) && (

                    <small>

                        Salve ou limpe a conferência atual
                        antes de aprovar outra entrega.

                    </small>
                )}

                

                {record.status === "approved" && (

                    <div className="factory-dispatch__warning">

                        Este recebimento foi aprovado antes
                        da integração automática com o estoque.

                        Conclua o lançamento somente se as
                        mercadorias ainda não tiverem sido
                        adicionadas manualmente.

                    </div>
                )}

                {!data?.stockPostingEnabled &&
                    record.status === "pending_review" && (

                    <small>
                        O lançamento automático ainda está
                        desabilitado neste ambiente.
                    </small>
                )}

                {selected && (

                    <div className="factory-dispatch__summary">

                        <strong>

                            {selected.decision === "approve"

                                ? "Confirmar aprovação"

                                : "Confirmar rejeição"
                            }

                        </strong>

                        {selected.decision === "reject" && (

                            <div className="factory-dispatch__warning">

                                Esta conferência será invalidada.

                                As quantidades serão retiradas
                                do recebimento acumulado.

                                O histórico será preservado.

                            </div>
                        )}

                        {selected.excessItems.length > 0 && (

                            <div className="factory-dispatch__warning">

                                <strong>

                                    Mercadorias excedentes

                                </strong>

                                {selected.excessItems.map(item => (

                                    <p

                                        key={
                                            "review-excess:" +
                                            item.factoryCode
                                        }

                                    >

                                        {item.description}

                                        {": "}

                                        {item.excessUnits}

                                        {" unidades excedentes"}

                                    </p>
                                ))}

                                <label className="factory-dispatch__confirmation">

                                    <input

                                        type="checkbox"

                                        checked={
                                            selected.acknowledgeExcess
                                        }

                                        disabled={busy}

                                        onChange={event =>

                                            updateReceivingReview({

                                                acknowledgeExcess:
                                                    event.target.checked
                                            })
                                        }

                                    />

                                    <span>

                                        Confirmo o recebimento
                                        das unidades excedentes.

                                    </span>

                                </label>

                            </div>
                        )}

                        <label className="factory-receiving__notes">

                            Observação (opcional)

                            <textarea

                                rows={2}

                                maxLength={500}

                                disabled={busy}

                                value={selected.notes}

                                onChange={event =>

                                    updateReceivingReview({

                                        notes:
                                            event.target.value
                                    })
                                }

                            />

                        </label>

                        <label className="factory-dispatch__confirmation">

                            <input

                                type="checkbox"

                                checked={selected.confirmed}

                                disabled={busy}

                                onChange={event =>

                                    updateReceivingReview({

                                        confirmed:
                                            event.target.checked
                                    })
                                }

                            />

                            <span>

                                {selected.decision === "approve"

                                    ? "Confirmo as quantidades e autorizo a entrada no estoque."

                                    : "Confirmo que esta conferência deve ser rejeitada."
                                }

                            </span>

                        </label>

                        <div className="factory-receiving__actions">

                            <button

                                type="button"

                                className="purchases__button"

                                disabled={busy}

                                onClick={() =>

                                    setReviewChoice(null)
                                }

                            >

                                Voltar

                            </button>

                            <button

                                type="button"

                                className="purchases__button purchases__button_primary"

                                disabled={

                                    !canReviewReceiving ||

                                    !selected.confirmed ||

                                    (

                                        selected.excessItems.length > 0 &&

                                        !selected.acknowledgeExcess
                                    )
                                }

                                onClick={handleReceivingReview}

                            >

                                {busy

                                    ? "Registrando..."

                                    : selected.decision === "approve"

                                        ? "Confirmar aprovação"

                                        : "Confirmar rejeição"
                                }

                            </button>

                        </div>

                    </div>
                )}

            </>
        )
    }


    const recordLabels = {

        pending_review:
            "Aguardando aprovação",

        approved:
            "Aprovado",

        rejected:
            "Rejeitado",

        posted:
            "Lançado no estoque"
    }

    // =====================================
    // INTERFACE
    // =====================================

    return (

        <section className="factory-receiving__panel">

            <div className="factory-receiving__header">

                <div>

                    <strong>
                        Recebimento de mercadorias
                    </strong>

                    <p>
                        Confira os produtos entregues pela fábrica.
                    </p>

                </div>

                {!open && (

                    <button

                        type="button"

                        className="purchases__button purchases__button_primary"

                        disabled={busy}

                        onClick={openReceiving}

                    >

                        Receber mercadorias

                    </button>
                )}

                {open && (

                    <button

                        type="button"

                        className="purchases__button"

                        disabled={busy}

                        onClick={() => setOpen(false)}

                    >

                        Fechar conferência

                    </button>
                )}

            </div>

            {open && (

                <>

                    {error && (

                        <div

                            role="alert"

                            className="purchases__notice purchases__notice_error"

                        >

                            {error}

                        </div>
                    )}

                    {message && (

                        <div

                            role="status"

                            className="purchases__notice"

                        >

                            {message}

                        </div>
                    )}

                    {operation === "load" && (

                        <p role="status">

                            Carregando recebimentos...

                        </p>
                    )}

                    <button

                        type="button"

                        className="purchases__button"

                        disabled={busy}

                        onClick={() => run("load", load)}

                    >

                        Atualizar conferência e limpar campos

                    </button>

                    {pending && (

                        <div className="factory-dispatch__warning">

                            Existe uma solicitação de
                            recebimento não confirmada.

                            Não registre outra entrega
                            antes de verificar esta.

                            <button

                                type="button"

                                className="purchases__button"

                                disabled={busy}

                                onClick={retryPending}

                            >

                                Repetir gravação pendente

                            </button>

                        </div>
                    )}

                    {receiving && (

                        <>

                            <div className="factory-receiving__totals">

                                <div>

                                    <small>Solicitado</small>

                                    <strong>

                                        {receiving.totals.expectedUnits}

                                    </strong>

                                </div>

                                <div>

                                    <small>Já registrado</small>

                                    <strong>

                                        {receiving.totals.goodUnits}

                                    </strong>

                                </div>

                                <div>

                                    <small>Pendente</small>

                                    <strong>

                                        {receiving.totals.pendingUnits}

                                    </strong>

                                </div>

                                <div>

                                    <small>Avariados registrados</small>

                                    <strong>

                                        {receiving.totals.damagedUnits}

                                    </strong>

                                </div>

                            </div>

                            <small>

                                Os novos recebimentos entram automaticamente no estoque.
                                Registros antigos aguardando lançamento são identificados no histórico.

                            </small>

                            <div className="factory-receiving__actions">

                                <button

                                    type="button"

                                    className="purchases__button purchases__button_primary"

                                    disabled={

                                        disabled ||

                                        !rows.some(
                                            item => item.pendingUnits > 0
                                        )
                                    }

                                    onClick={fillCompleteReceiving}

                                >

                                    Preencher recebimento completo

                                </button>

                                <button

                                    type="button"

                                    className="purchases__button"

                                    disabled={disabled}

                                    onClick={clearFields}

                                >

                                    Limpar preenchimento

                                </button>

                            </div>

                            <small>

                                O preenchimento completo substitui os
                                valores digitados pelo saldo pendente,
                                sem avarias.

                                Revise antes de salvar.

                            </small>

                            <div className="factory-receiving__list">

                                {rows.map(item => (

                                    <div

                                        key={
                                            "receiving-item:" +
                                            item.factoryCode
                                        }

                                        className="factory-receiving__item"

                                    >

                                        <strong>
                                            {item.description}
                                        </strong>

                                        <small>

                                            Código: {item.factoryCode}

                                        </small>

                                        <p>

                                            Solicitado: {item.expectedUnits}

                                            {" · "}

                                            Registrado: {item.goodUnits}

                                            {" · "}

                                            Pendente: {item.pendingUnits}

                                        </p>

                                        <div className="factory-receiving__inputs">

                                            <label>

                                                Em bom estado

                                                <input

                                                    type="text"

                                                    inputMode="numeric"

                                                    maxLength={10}

                                                    value={

                                                        fields[item.factoryCode]
                                                            ?.good ?? ""
                                                    }

                                                    placeholder="Não conferido"

                                                    disabled={disabled}

                                                    onChange={event =>

                                                        updateField(

                                                            item.factoryCode,

                                                            "good",

                                                            event.target.value
                                                        )
                                                    }

                                                />

                                            </label>

                                            <label>

                                                Avariados

                                                <input

                                                    type="text"

                                                    inputMode="numeric"

                                                    maxLength={10}

                                                    value={

                                                        fields[item.factoryCode]
                                                            ?.damaged ?? ""
                                                    }

                                                    placeholder="Não conferido"

                                                    disabled={disabled}

                                                    onChange={event =>

                                                        updateField(

                                                            item.factoryCode,

                                                            "damaged",

                                                            event.target.value
                                                        )
                                                    }

                                                />

                                            </label>

                                        </div>

                                        {Number(
                                            fields[item.factoryCode]?.good || 0
                                        ) > item.pendingUnits && (

                                            <small className="factory-dispatch__warning">

                                                Quantidade superior ao saldo pendente.

                                            </small>
                                        )}

                                    </div>
                                ))}

                            </div>

                            <label className="factory-receiving__notes">

                                Observações da entrega (opcional)

                                <textarea

                                    rows={3}

                                    maxLength={1000}

                                    value={notes}

                                    disabled={disabled}

                                    onChange={event => {

                                        setNotes(event.target.value)

                                        setConfirmed(false)
        setExcessConfirmed(false)
                                    }}

                                />

                            </label>

                            <div className="factory-receiving__totals">

                                <div>

                                    <small>Recebimento atual</small>

                                    <strong>{goodTotal}</strong>

                                </div>

                                <div>

                                    <small>Avariados nesta entrega</small>

                                    <strong>{damagedTotal}</strong>

                                </div>

                            </div>

                            {excess && (

                                <div className="factory-dispatch__warning">

                                    Existem quantidades excedentes.
                                    Confirme os excedentes antes de registrar.

                                </div>
                            )}

                            

                            {excess && (

                                <label className="factory-dispatch__confirmation">

                                    <input

                                        type="checkbox"

                                        checked={excessConfirmed}

                                        disabled={disabled}

                                        onChange={event => {

                                            setExcessConfirmed(
                                                event.target.checked
                                            )

                                            setConfirmed(false)
                                        }}

                                    />

                                    <span>

                                        Confirmo o recebimento
                                        das quantidades excedentes.

                                    </span>

                                </label>
                            )}

                            {!data.stockPostingEnabled && (

                                <div className="factory-dispatch__warning">

                                    O lançamento automático está
                                    desabilitado neste ambiente.

                                </div>
                            )}

                            {!quantitiesValid && (

                                <p role="alert">
                                    Existem quantidades inválidas.
                                </p>
                            )}

                            <label className="factory-dispatch__confirmation">

                                <input

                                    type="checkbox"

                                    checked={confirmed}

                                    disabled={

                                        disabled ||

                                        !items.length ||

                                        !quantitiesValid
                                    }

                                    onChange={event =>

                                        setConfirmed(event.target.checked)
                                    }

                                />

                                <span>

                                    Confirmo que conferi fisicamente
                                    as quantidades informadas.

                                </span>

                            </label>

                            <button

                                type="button"

                                className="purchases__button purchases__button_primary"

                                disabled={

                                    disabled ||

                                    !data?.stockPostingEnabled ||

                                    (excess && !excessConfirmed) ||


                                    !confirmed ||

                                    !items.length ||

                                    !quantitiesValid
                                }

                                onClick={handleSave}

                            >

                                {operation === "save"

                                    ? "Registrando recebimento..."

                                    : "Registrar recebimento"
                                }

                            </button>

                            <small>

                                As mercadorias serão adicionadas ao estoque ao registrar o recebimento.

                            </small>

                            <div className="factory-receiving__history">

                                <strong>
                                    Histórico de entregas
                                </strong>

                                {!data.records.length && (

                                    <p>
                                        Nenhum recebimento registrado.
                                    </p>
                                )}

                                {[...data.records]
                                    .reverse()
                                    .map(record => (

                                    <div

                                        key={"receiving-record:" + record._id}

                                        className="factory-receiving__item"

                                    >

                                        <strong>

                                            {recordLabels[record.status] ||
                                                record.status}

                                        </strong>

                                        <small>

                                            {formatDate(record.countedAt)}

                                        </small>

                                        {record.items.map(item => (

                                            <p

                                                key={item.factoryCode}

                                            >

                                                {rows.find(

                                                    row =>
                                                        row.factoryCode ===
                                                            item.factoryCode

                                                )?.description ||
                                                    item.factoryCode}

                                                {": "}

                                                {item.goodUnits}

                                                {" em bom estado · "}

                                                {item.damagedUnits}

                                                {" avariados"}

                                            </p>
                                        ))}

                                        

                                        {renderReceivingReview(record)}

                                        {record.notes && (

                                            <small>
                                                Observação: {record.notes}
                                            </small>
                                        )}

                                    </div>
                                ))}

                            </div>

                        </>
                    )}

                </>
            )}

        </section>
    )
}
