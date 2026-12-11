
import {
    reviewFactoryReceivingRecord
} from "../../utils/purchasesApi"


import {
    getFactoryReceivingRecords,
    createFactoryReceivingRecord
} from "../../utils/purchasesApi"


import {
    refreshFactoryOrderEmailDelivery
} from "../../utils/purchasesApi"


import {
    getFactoryOrderEmailStatus,
    previewFactoryOrderEmail,
    sendFactoryOrderEmail
} from "../../utils/purchasesApi"


import {
    getFactoryOrderEmailSettings,
    updateFactoryOrderEmailSettings
} from "../../utils/purchasesApi"

import { downloadFactoryOrderWorkbook } from "../../utils/purchasesApi"
import {
    useContext,
    useEffect,
    useRef,
    useState
} from "react"

import {
    FiSearch,
    FiPlus,
    FiMinus,
    FiShoppingCart,
    FiRefreshCw,
    FiTrash2,
    FiCheckCircle,
    FiAlertTriangle
} from "react-icons/fi"

import CurrentUserContext from
    "../../contexts/CurrentUserContext"

import purchasesApi from
    "../../utils/purchasesApi"

import Popup from "../Popup/Popup"

const MAX_CRATES = 10000

const currency = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL"
})

function money(value) {
    return Number.isFinite(value)
        ? currency.format(value / 100)
        : "—"
}

function number(value) {
    return Number.isFinite(value)
        ? value.toLocaleString("pt-BR")
        : "—"
}

function normalize(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim()
}

function Button({ children, primary, ...props }) {
    return (
        <button
            type="button"
            {...props}
            className={
                "purchases__button" +
                (primary
                    ? " purchases__button_primary"
                    : "")
            }
        >
            {children}
        </button>
    )
}

function Notice({ error, children }) {
    return (
        <div
            role={error ? "alert" : "status"}
            className={
                "purchases__notice" +
                (error
                    ? " purchases__notice_error"
                    : "")
            }
        >
            {children}
        </div>
    )
}

// =====================================
// TOTALIZADORES
// =====================================

function Totals({ totals, estimated = false }) {

    return (
        <div className="factory-orders__totals">

            <div>
                <span>Produtos diferentes</span>
                <strong>
                    {number(totals.distinctProducts)}
                </strong>
            </div>

            <div>
                <span>Engradados</span>
                <strong>
                    {number(totals.totalCrates)}
                </strong>
            </div>

            <div>
                <span>Unidades da fábrica</span>
                <strong>
                    {number(totals.totalFactoryUnits)}
                </strong>
            </div>

            <hr />

            <div>
                <span>Valor bruto</span>
                <strong>
                    {money(totals.grossInCents)}
                </strong>
            </div>

            <div>
                <span>Desconto</span>

                <strong className="factory-orders__positive">
                    - {money(totals.discountInCents)}
                </strong>
            </div>

            <section className="factory-orders__grand-total">

                <span>
                    {estimated
                        ? "Total estimado"
                        : "Total líquido"}
                </span>

                <strong>
                    {money(totals.netInCents)}
                </strong>

            </section>

            {estimated && (
                <small>
                    O valor definitivo será calculado
                    pelo servidor na revisão.
                </small>
            )}

        </div>
    )
}

// =====================================
// CONTROLE DE QUANTIDADES
// =====================================

function Quantity({
    value,
    onChange,
    disabled,
    name
}) {

    const current = Number(value || 0)

    return (
        <div className="factory-orders__quantity">

            <button
                type="button"
                aria-label={"Diminuir " + name}
                disabled={disabled || current <= 0}
                onClick={() =>
                    onChange(String(
                        Math.max(0, current - 1)
                    ))
                }
            >
                <FiMinus />
            </button>

            <input
                type="text"
                inputMode="numeric"
                aria-label={"Engradados de " + name}
                value={value ?? "0"}
                disabled={disabled}
                onFocus={e => e.target.select()}
                onChange={e => {
                    const text = e.target.value

                    if (
                        /^\d{0,5}$/.test(text) &&
                        Number(text) <= MAX_CRATES
                    ) {
                        onChange(text)
                    }
                }}
                onBlur={() => {
                    if (!value) {
                        onChange("0")
                    }
                }}
            />

            <button
                type="button"
                aria-label={"Aumentar " + name}
                disabled={
                    disabled ||
                    current >= MAX_CRATES
                }
                onClick={() =>
                    onChange(String(
                        Math.min(
                            MAX_CRATES,
                            current + 1
                        )
                    ))
                }
            >
                <FiPlus />
            </button>

        </div>
    )
}

// =====================================
// PRODUTO DA FABRICA
// =====================================

function ProductRow({
    item,
    quantity,
    disabled,
    onChange
}) {

    const product = item.factoryProduct

    const gross =
        product.grossCratePriceInCents

    const net = Math.round(
        gross * (1 - product.discountRate)
    )

    return (
        <article className="factory-orders__product">

            <div className="factory-orders__product-info">

                <small>
                    Código {product.factoryCode}
                </small>

                <strong>{product.description}</strong>

                <small>
                    {number(product.unitsPerCrate)}
                    {" unidades por engradado"}
                </small>

                {!product.available && (
                    <span className="factory-orders__negative">
                        Indisponível na fábrica
                    </span>
                )}

                {item.status !== "linked" && (
                    <small className="factory-orders__warning">
                        {item.status === "review"
                            ? "Vinculação em revisão"
                            : "Sem vinculação"}
                    </small>
                )}

            </div>

            <div className="factory-orders__price">

                <del>{money(gross)}</del>

                <strong>{money(net)}</strong>

                <small>
                    {(product.discountRate * 100)
                        .toLocaleString("pt-BR")}
                    {"% de desconto"}
                </small>

            </div>

            <Quantity
                name={product.description}
                value={quantity}
                disabled={
                    disabled || !product.available
                }
                onChange={onChange}
            />

        </article>
    )
}

// =====================================
// REVISAO DO PEDIDO
// =====================================

function OrderReview({
    preview,
    busy,
    onConfirm,
    editing = false
}) {

    const [confirmed, setConfirmed] =
        useState(false)

    const pending =
        preview.mappingSummary.unlinkedProducts +
        preview.mappingSummary.reviewProducts

    return (
        <div className="factory-orders__review">

            <Notice>
                Valores calculados pelo servidor.
                Modelo da fábrica: versão
                {" "}
                {preview.template.version}.
            </Notice>

            {pending > 0 && (
                <Notice>
                    {pending} produto(s) possuem
                    vinculações pendentes. A compra
                    poderá ser registrada, mas a entrada
                    automática desses itens no estoque
                    dependerá da regularização.
                </Notice>
            )}

            <div className="purchases__table-scroll">

                <table className="purchases__table">

                    <thead>
                        <tr>
                            <th>Produto</th>
                            <th>Engradados</th>
                            <th>Unidades</th>
                            <th>Bruto</th>
                            <th>Desconto</th>
                            <th>Líquido</th>
                        </tr>
                    </thead>

                    <tbody>

                        {preview.items.map(item => (

                            <tr key={item.factoryCode}>

                                <td>{item.description}</td>

                                <td>{item.crates}</td>

                                <td>
                                    {number(item.factoryUnits)}
                                </td>

                                <td>
                                    {money(item.grossInCents)}
                                </td>

                                <td>
                                    {money(item.discountInCents)}
                                </td>

                                <td>
                                    {money(item.netInCents)}
                                </td>

                            </tr>

                        ))}

                    </tbody>

                </table>

            </div>

            <Totals totals={preview.totals} />

            {preview.notes && (
                <Notice>
                    Observações: {preview.notes}
                </Notice>
            )}

            <label className="purchases__confirmation">

                <input
                    type="checkbox"
                    checked={confirmed}
                    disabled={busy}
                    onChange={e =>
                        setConfirmed(e.target.checked)
                    }
                />

                Confirmo os produtos, quantidades
                e valores deste pedido.

            </label>

            <div className="purchases__actions">

                <Button
                    primary
                    disabled={!confirmed || busy}
                    onClick={onConfirm}
                >
                    {busy
                        ? "Salvando..."
                                                : editing
                            ? "Salvar alterações"
                            : "Salvar rascunho"}
                </Button>

            </div>

        </div>
    )
}

// =====================================
// RECUPERAR TENTATIVA DE CRIACAO
// =====================================

function readPending(key) {

    try {
        const value = sessionStorage.getItem(key)

        if (!value) return null

        const data = JSON.parse(value)

        if (
            typeof data.clientRequestId !== "string" ||
            typeof data.templateId !== "string" ||
            !Array.isArray(data.items)
        ) {
            return null
        }

        return data

    } catch {
        return null
    }
}

// =====================================
// PAGINA PRINCIPAL
// =====================================


function orderDate(value) {

    if (!value) return "—"

    const date = new Date(value)

    return Number.isFinite(date.getTime())

        ? date.toLocaleString("pt-BR", {
            timeZone: "America/Sao_Paulo"
        })

        : "—"
}

const orderStatusNames = {
    draft: "Rascunho",
    cancelled: "Cancelado"
}

const mappingStatusNames = {
    linked: "Vinculado",
    unlinked: "Sem vinculação",
    review: "Revisão necessária"
}

// =====================================
// DETALHES DO PEDIDO
// =====================================



// =====================================
// DOWNLOAD DA PLANILHA DA FABRICA
// =====================================

function FactoryWorkbookDownload({

    order,

    storeId,

    supplierId,

    activeTemplateId,

    busy,

    setBusy,

    lock

}) {

    const [downloading, setDownloading] =
        useState(false)

    const [error, setError] =
        useState("")

    const [message, setMessage] =
        useState("")

    const requestRef =
        useRef(null)

    const mounted =
        useRef(false)

    useEffect(() => {

        mounted.current = true

        return () => {

            mounted.current = false

            requestRef.current?.abort()
        }

    }, [])

    const validScope =

        String(order?.storeId) ===
            String(storeId) &&

        String(order?.supplierId) ===
            String(supplierId)

    const currentTemplate =

        Boolean(activeTemplateId) &&

        String(order?.templateId) ===
            String(activeTemplateId)

    const available =

        validScope &&

        currentTemplate &&

        order?.status === "draft" &&

        Number.isSafeInteger(
            order.revision
        ) &&

        order.revision > 0

    async function handleDownload() {

        if (

            !available ||

            busy ||

            downloading ||

            lock.current ||

            requestRef.current

        ) return

        const controller =
            new AbortController()

        requestRef.current = controller

        lock.current = true

        setBusy(true)

        setDownloading(true)

        setError("")

        setMessage("")

        try {

            const result =

                await downloadFactoryOrderWorkbook(

                    storeId,

                    supplierId,

                    order._id,

                    order.revision,

                    controller.signal
                )

            if (

                controller.signal.aborted ||

                !mounted.current

            ) return

            const url =
                URL.createObjectURL(
                    result.blob
                )

            const anchor =
                document.createElement("a")

            try {

                anchor.href = url

                anchor.download =
                    result.filename

                document.body.appendChild(
                    anchor
                )

                anchor.click()

            } finally {

                anchor.remove()

                setTimeout(() => {

                    URL.revokeObjectURL(url)

                }, 10000)
            }

            setMessage(

                "Download da planilha iniciado."
            )

        } catch (error) {

            if (

                !controller.signal.aborted &&

                mounted.current

            ) {

                setError(

                    error.message ||

                    "Não foi possível baixar a planilha."
                )
            }

        } finally {

            requestRef.current = null

            lock.current = false

            setBusy(false)

            if (mounted.current) {

                setDownloading(false)
            }
        }
    }

    return (

        <div className="factory-history__details">

            <strong>
                Planilha da fábrica
            </strong>

            <p>
                Baixe o modelo oficial preenchido
                com as quantidades e os valores
                deste pedido.
            </p>

            {!currentTemplate && (

                <p>
                    O pedido está vinculado a um
                    modelo que não está mais vigente.
                </p>

            )}

            {order.status !== "draft" && (

                <p>
                    Este pedido não está disponível
                    para exportação.
                </p>

            )}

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

            <button

                type="button"

                className="purchases__button purchases__button_primary"

                disabled={

                    !available ||

                    busy ||

                    downloading

                }

                onClick={handleDownload}

            >

                {downloading

                    ? "Gerando planilha..."

                    : "Baixar planilha Excel"

                }

            </button>

        </div>
    )
}




// =====================================
// ENVIO DE PEDIDOS A FABRICA
// =====================================



// =====================================
// SITUACAO DA ENTREGA DO EMAIL
// =====================================

function factoryDeliveryLabel(dispatch) {

    if (

        dispatch?.status !== "accepted" ||

        dispatch.mode !== "live" ||

        dispatch.simulated !== false ||

        dispatch.acceptedByProvider !== true

    ) {

        return null
    }

    const event =
        dispatch.delivery?.lastEvent

    if (!event) {
        return null
    }

    const events = {

        sent: {

            label: "Enviado pelo Resend",

            tone: "pending"
        },

        delivered: {

            label: "E-mail entregue",

            tone: "success"
        },

        delivery_delayed: {

            label: "Entrega atrasada",

            tone: "warning"
        },

        bounced: {

            label: "Entrega rejeitada",

            tone: "danger"
        },

        complained: {

            label: "Marcado como spam",

            tone: "danger"
        },

        suppressed: {

            label: "Envio suprimido",

            tone: "danger"
        },

        failed: {

            label: "Falha na entrega",

            tone: "danger"
        },

        opened: {

            label: "Abertura registrada",

            tone: "success"
        },

        clicked: {

            label: "Clique registrado",

            tone: "success"
        },

        queued: {

            label: "Na fila de envio",

            tone: "pending"
        },

        scheduled: {

            label: "Envio agendado",

            tone: "pending"
        },

        canceled: {

            label: "Envio cancelado pelo provedor",

            tone: "danger"
        }
    }

    return Object.hasOwn(events, event)

        ? events[event]

        : {

            label: "Evento do provedor não reconhecido",

            tone: "warning"
        }
}


function FactoryOrderEmailDispatch({

    order,
    storeId,
    supplierId,
    activeTemplateId,
    busy,
    setBusy,
    lock,
    renderDetails,
    onDispatchChange

}) {

    const [status, setStatus] =
        useState(null)

    const [preview, setPreview] =
        useState(null)

    const [confirmed, setConfirmed] =
        useState(false)

    const [operation, setOperation] =
        useState("")

    const [error, setError] =
        useState("")

    const [message, setMessage] =
        useState("")

    const [unknownResult, setUnknownResult] =
        useState(false)

    const mounted =
        useRef(false)

    const activeRequest =
        useRef(null)

    const statusNames = {

        not_sent:
            "Não enviado",

        reserved:
            "Envio reservado",

        sending:
            "Envio em andamento",

        accepted:
            "Aceito pelo provedor",

        uncertain:
            "Resultado incerto",

        rejected:
            "Envio bloqueado ou rejeitado"
    }

    function validateScope(result) {

        if (

            String(result?.storeId) !==
                String(storeId) ||

            String(result?.supplierId) !==
                String(supplierId) ||

            String(result?.orderId) !==
                String(order._id) ||

            result.revision !==
                order.revision

        ) {

            throw new Error(
                "O pedido foi alterado. Reabra seus detalhes."
            )
        }
    }

    async function readStatus(signal) {

        const result =
            await getFactoryOrderEmailStatus(

                storeId,

                supplierId,

                order._id,

                signal
            )

        validateScope(result)

        if (
            !Object.hasOwn(
                statusNames,
                result.dispatch?.status
            )
        ) {

            throw new Error(
                "Situação de envio inválida."
            )
        }

        if (
            mounted.current &&
            !signal?.aborted
        ) {

            setStatus(result.dispatch)
            onDispatchChange?.(result.dispatch)
        }

        return result.dispatch
    }

    // =====================================
    // CONSULTAR STATUS AO ABRIR PEDIDO
    // =====================================

    useEffect(() => {

        mounted.current = true

        const controller =
            new AbortController()

        setStatus(null)
        setError("")
        setMessage("")
        setPreview(null)
        setConfirmed(false)
        setUnknownResult(false)

        readStatus(controller.signal)

            .catch(error => {

                if (
                    !controller.signal.aborted &&
                    mounted.current
                ) {

                    setError(error.message)
                }
            })

        return () => {

            mounted.current = false

            controller.abort()

            activeRequest.current?.abort()
        }

    }, [
        storeId,
        supplierId,
        order._id,
        order.revision
    ])

    const validTemplate =

        Boolean(activeTemplateId) &&

        String(order.templateId) ===
            String(activeTemplateId)

    const canPrepare =

        status?.status === "not_sent" &&

        order.status === "draft" &&

        validTemplate &&

        !unknownResult

    // Se o status estiver indisponível,
    // não liberar ações comerciais.

    const dispatchBlocked =

        status?.status !== "not_sent" ||

        Boolean(preview) ||

        Boolean(operation) ||

        unknownResult

    // =====================================
    // CONTROLE DE OPERACOES
    // =====================================

    async function run(name, action) {

        if (
            busy ||
            lock.current ||
            activeRequest.current
        ) return

        const controller =
            new AbortController()

        activeRequest.current =
            controller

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

                    "Não foi possível realizar a operação."
                )
            }

        } finally {

            activeRequest.current = null

            lock.current = false

            setBusy(false)

            if (mounted.current) {

                setOperation("")
            }
        }
    }

    // =====================================
    // GERAR PREVIA DO ENVIO
    // =====================================

    function handlePreview() {

        if (

            !canPrepare ||

            preview ||

            operation ||

            busy ||

            lock.current ||

            activeRequest.current

        ) return

        setPreview(null)

        setConfirmed(false)

        run("preview", async signal => {

            const result =
                await previewFactoryOrderEmail(

                    storeId,

                    supplierId,

                    order._id,

                    order.revision,

                    signal
                )

            validateScope(result)

            if (

                !/^[a-f0-9]{64}$/
                    .test(result.previewToken || "") ||

                result.previewOnly !== true ||

                result.emailSent !== false ||

                typeof result.email?.to !== "string" ||

                !Array.isArray(result.email?.cc) ||

                typeof result.email?.subject !== "string" ||

                typeof result.email?.text !== "string" ||

                !result.attachment?.filename
                    ?.endsWith(".xlsx") ||

                result.attachment.formulasVerified !== true ||

                result.totals?.netInCents !==
                    order.totals.netInCents ||

                !["simulation", "live", "disabled"]
                    .includes(result.delivery?.mode)

            ) {

                throw new Error(
                    "A prévia retornada pelo servidor é inválida."
                )
            }

            if (
                mounted.current &&
                !signal.aborted
            ) {

                setPreview(result)
            }
        })
    }

    // =====================================
    // CONFIRMAR ENVIO
    // =====================================

    function handleSend() {

        if (

            !confirmed ||

            !preview ||

            !preview.delivery.canSend ||

            !canPrepare ||

            busy ||

            lock.current

        ) return

        const currentPreview =
            preview

        run("send", async signal => {

            // A confirmação só pode
            // ser utilizada uma vez.

            setPreview(null)

            setConfirmed(false)

            setUnknownResult(true)

            setStatus(null)

            let result

            try {

                result =
                    await sendFactoryOrderEmail(

                        storeId,

                        supplierId,

                        order._id,

                        order.revision,

                        currentPreview.previewToken,

                        signal
                    )

            } catch (error) {

                if (
                    mounted.current &&
                    !signal.aborted
                ) {

                    setError(

                        error.message +

                        " Consulte o status antes de qualquer nova ação."
                    )
                }
            }

            if (
                !mounted.current ||
                signal.aborted
            ) return

            // Consultar o MongoDB.
            // Não presumir que o envio falhou
            // quando a resposta HTTP não chega.

            const current =
                await readStatus(signal)

            if (
                current.status !== "not_sent"
            ) {

                setUnknownResult(false)
            }

            if (
                current.status === "accepted"
            ) {

                setMessage(

                    current.simulated

                        ? "Envio simulado concluído. Nenhum e-mail real foi enviado."

                        : "Pedido aceito pelo serviço de e-mail."
                )

            } else if (
                current.status === "uncertain"
            ) {

                setError(

                    "O resultado do envio é incerto. Não tente reenviar o pedido."
                )

            } else if (
                current.status === "not_sent"
            ) {

                setError(

                    "Não foi possível confirmar o início do envio. Reabra os detalhes para conferir novamente."
                )

            } else {

                setMessage(

                    result?.message ||

                    "Consulte a situação registrada do envio."
                )
            }
        })
    }

    

    function refreshStatus() {

        run("status", async signal => {

            setPreview(null)

            setConfirmed(false)

            // Consultar primeiro o estado
            // persistido no MongoDB.

            const current =
                await readStatus(signal)

            if (
                !mounted.current ||
                signal.aborted
            ) return

            if (
                current.status !== "not_sent"
            ) {

                setUnknownResult(false)
            }

            // Simulações e resultados incertos
            // nunca consultam o provedor.

            if (

                current.status !== "accepted" ||

                current.mode !== "live" ||

                current.simulated !== false ||

                current.acceptedByProvider !== true

            ) {

                setMessage(

                    current.simulated

                        ? "Situação do envio simulado conferida."

                        : "Situação do pedido atualizada."
                )

                return
            }

            try {

                const result =

                    await refreshFactoryOrderEmailDelivery(

                        storeId,

                        supplierId,

                        order._id,

                        signal
                    )

                validateScope(result)

                if (

                    result.dispatch?.status !== "accepted" ||

                    result.dispatch.mode !== "live" ||

                    result.dispatch.simulated !== false ||

                    result.dispatch.acceptedByProvider !== true

                ) {

                    throw new Error(

                        "Resposta de acompanhamento inválida."
                    )
                }

                if (

                    mounted.current &&

                    !signal.aborted

                ) {

                    setStatus(
                        result.dispatch
                    )

                    onDispatchChange?.(
                        result.dispatch
                    )

                    setMessage(

                        result.message ||

                        "Situação da entrega atualizada."
                    )
                }

            } catch (error) {

                if (signal.aborted) {
                    return
                }

                // Em caso de falha, recuperar
                // o último registro local.

                try {

                    await readStatus(signal)

                } catch {

                    // Preservar o resultado
                    // anteriormente apresentado.
                }

                throw error
            }
        })
    }



    function formatDate(value) {

        if (!value) return "-"

        const date =
            new Date(value)

        return Number.isNaN(date.getTime())

            ? "-"

            : date.toLocaleString("pt-BR")
    }

    const statusLabel =

        status?.status === "accepted" &&
        status.simulated

            ? "Envio simulado concluído"

            : statusNames[status?.status] ||
                "Consultando situação"

    // =====================================
    // INTERFACE
    // =====================================

    return (

        <>

            {renderDetails(dispatchBlocked, status?.status)}

            <section className="factory-dispatch__panel">

                <div className="factory-dispatch__header">

                    <div>

                        <strong>
                            Envio do pedido à fábrica
                        </strong>

                        <p>
                            {statusLabel}
                        </p>

                    </div>

                    <button

                        type="button"

                        className="purchases__button"

                        disabled={
                            busy || Boolean(operation)
                        }

                        onClick={refreshStatus}

                    >
                        Atualizar situação
                    </button>

                </div>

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

                {status && status.status !== "not_sent" && (

                    <div className="factory-dispatch__summary">

                        <strong>
                            {statusLabel}
                        </strong>

                        {status.simulated && (

                            <p>
                                Operação de teste.
                                Nenhum e-mail real enviado.
                            </p>

                        )}

                        {status.recipient && (

                            <p>

                                Destinatário:{" "}

                                {status.recipient}

                            </p>

                        )}

                        <p>

                            Registro:{" "}

                            {formatDate(status.reservedAt)}

                        </p>

                        {status.acceptedAt && (

                            <p>

                                Aceite:{" "}

                                {formatDate(status.acceptedAt)}

                            </p>

                        )}

                        {status.providerId && (

                            <small>

                                Identificador:{" "}

                                {status.providerId}

                            </small>

                        )}

                        {status.errorCode && (

                            <small>

                                Ocorrência:{" "}

                                {status.errorCode}

                            </small>

                        )}

                        <p>

                            A edição, o cancelamento e
                            o reenvio estão bloqueados.

                        </p>

                        

                        {status.acceptedByProvider &&
                            status.mode === "live" &&
                            !status.simulated && (

                            <div className="factory-delivery__details">

                                <strong>
                                    Acompanhamento da entrega
                                </strong>

                                <span

                                    className={

                                        "factory-history__dispatch-label " +

                                        "factory-history__dispatch-label_" +

                                        (
                                            factoryDeliveryLabel(status)
                                                ?.tone || "neutral"
                                        )
                                    }

                                >

                                    {
                                        factoryDeliveryLabel(status)
                                            ?.label ||

                                        "Aguardando consulta ao provedor"
                                    }

                                </span>

                                {status.delivery?.lastEvent && (

                                    <small>

                                        Evento:{" "}

                                        {status.delivery.lastEvent}

                                    </small>

                                )}

                                {status.delivery?.checkedAt && (

                                    <small>

                                        Última consulta confirmada:{" "}

                                        {formatDate(
                                            status.delivery.checkedAt
                                        )}

                                    </small>

                                )}

                                {status.delivery?.errorCode && (

                                    <div

                                        role="alert"

                                        className="factory-dispatch__warning"

                                    >

                                        A última consulta ao provedor
                                        não foi concluída.

                                        O resultado anterior
                                        permanece registrado.

                                    </div>

                                )}

                                <small>

                                    Os eventos do provedor não
                                    comprovam a aceitação comercial
                                    do pedido pela fábrica.

                                </small>

                            </div>

                        )}

                        {status.acceptedByProvider && (

                            <small>

                                O aceite pelo provedor não
                                confirma a entrega do e-mail.

                            </small>

                        )}

                    </div>

                )}

                {!validTemplate && order.status === "draft" && (

                    <p>

                        O modelo deste pedido
                        não está mais vigente.

                    </p>

                )}

                {canPrepare && !preview && (

                    <button

                        type="button"

                        className="purchases__button purchases__button_primary"

                        disabled={
                            busy || Boolean(operation)
                        }

                        onClick={handlePreview}

                    >

                        {operation === "preview"

                            ? "Preparando planilha..."

                            : "Preparar envio por e-mail"
                        }

                    </button>

                )}

                {preview && (

                    <div className="factory-dispatch__preview">

                        <strong>
                            Conferir dados do envio
                        </strong>

                        {preview.delivery.mode === "simulation" && (

                            <div className="factory-dispatch__warning">

                                Modo de simulação.
                                Nenhum e-mail real será enviado.

                            </div>

                        )}

                        {preview.delivery.mode === "live" && (

                            <div className="factory-dispatch__warning">

                                Atenção: esta operação enviará
                                um e-mail real ao destinatário.

                            </div>

                        )}

                        {preview.delivery.mode === "disabled" && (

                            <p>

                                O envio está desabilitado
                                neste ambiente.

                            </p>

                        )}

                        <dl>

                            <dt>Remetente</dt>

                            <dd>
                                {preview.delivery.from || "-"}
                            </dd>

                            <dt>Destinatário</dt>

                            <dd>
                                {preview.email.to}
                            </dd>

                            <dt>Cópia (CC)</dt>

                            <dd>

                                {preview.email.cc.join(", ") || "-"}

                            </dd>

                            <dt>Responder para</dt>

                            <dd>
                                {preview.email.replyTo || "-"}
                            </dd>

                            <dt>Assunto</dt>

                            <dd>
                                {preview.email.subject}
                            </dd>

                            <dt>Mensagem</dt>

                            <dd>
                                {preview.email.text}
                            </dd>

                            <dt>Anexo</dt>

                            <dd>
                                {preview.attachment.filename}
                            </dd>

                            <dt>Valor total</dt>

                            <dd>

                                <strong>

                                    {(
                                        preview.totals.netInCents / 100
                                    ).toLocaleString(

                                        "pt-BR",

                                        {
                                            style: "currency",
                                            currency: "BRL"
                                        }
                                    )}

                                </strong>

                            </dd>

                        </dl>

                        <label className="factory-dispatch__confirmation">

                            <input

                                type="checkbox"

                                checked={confirmed}

                                disabled={

                                    busy ||

                                    !preview.delivery.canSend
                                }

                                onChange={event =>

                                    setConfirmed(
                                        event.target.checked
                                    )
                                }

                            />

                            <span>

                                Conferi o destinatário,
                                o anexo e os valores do pedido.

                            </span>

                        </label>

                        <div className="factory-dispatch__actions">

                            <button

                                type="button"

                                className="purchases__button"

                                disabled={busy}

                                onClick={() => {

                                    setPreview(null)

                                    setConfirmed(false)
                                }}

                            >

                                Voltar

                            </button>

                            <button

                                type="button"

                                className="purchases__button purchases__button_primary"

                                disabled={

                                    !confirmed ||

                                    busy ||

                                    !preview.delivery.canSend ||

                                    !canPrepare
                                }

                                onClick={handleSend}

                            >

                                {preview.delivery.mode === "simulation"

                                    ? "Confirmar envio simulado"

                                    : "Confirmar envio à fábrica"
                                }

                            </button>

                        </div>

                    </div>

                )}

                {operation === "send" && (

                    <p role="status">

                        Registrando envio.
                        Não feche esta janela.

                    </p>

                )}

                {operation === "status" && (

                    <p role="status">

                        Consultando situação do envio...

                    </p>

                )}

            </section>

        </>
    )
}


function OrderDetails({
    dispatchBlocked = false,
    dispatchStatus = null,
    order,
    activeTemplateId,
    canEdit,
    canCancel,
    busy,
    onEdit,
    onCancel
}) {

    const [confirmCancel, setConfirmCancel] =
        useState(false)

    const outdated =
        order.templateId !== activeTemplateId

    const draft = order.status === "draft"

    return (
        <div className="factory-orders__review">

            <div className="factory-history__details">

                <strong>
                    Pedido #{order._id.slice(-8).toUpperCase()}
                </strong>

                <span>
                    <span className={order.displayStatus === "completed" ? "factory-order-status_completed" : undefined}>{factoryOrderStatusLabel(order)}</span>
                </span>

                <p>
                    Modelo versão {order.templateVersion}
                    {" · Revisão "}
                    {order.revision}
                </p>

                <small>
                    Criado em: {orderDate(order.createdAt)}
                </small>

                <small>
                    Atualizado em: {orderDate(order.updatedAt)}
                </small>

                {order.cancelledAt && (
                    <small>
                        Cancelado em:
                        {" "}
                        {orderDate(order.cancelledAt)}
                    </small>
                )}

            </div>

            {draft && outdated && (
                <Notice error>
                    O modelo utilizado neste pedido
                    não é o modelo vigente.
                    A edição está bloqueada.
                </Notice>
            )}

            <div className="purchases__table-scroll">

                <table className="purchases__table">

                    <thead>
                        <tr>
                            <th>Produto</th>
                            <th>Engradados</th>
                            <th>Unidades</th>
                            <th>Vinculação</th>
                            <th>Líquido</th>
                        </tr>
                    </thead>

                    <tbody>

                        {order.items.map(item => (

                            <tr key={item.factoryCode}>

                                <td>
                                    <strong>
                                        {item.description}
                                    </strong>

                                    <p>
                                        Código {item.factoryCode}
                                    </p>
                                </td>

                                <td>{item.crates}</td>

                                <td>
                                    {number(item.factoryUnits)}
                                </td>

                                <td>

                                    {mappingStatusNames[
                                        item.mappingStatus
                                    ] || item.mappingStatus}

                                    {item.mappingSnapshot && (

                                        <p>
                                            {number(
                                                item.mappingSnapshot
                                                    .stockUnitsPerCrate
                                            )}
                                            {" un. estoque/eng."}
                                        </p>

                                    )}

                                </td>

                                <td>{money(item.netInCents)}</td>

                            </tr>

                        ))}

                    </tbody>

                </table>

            </div>

            <Totals totals={order.totals} />

            {order.notes && (
                <Notice>
                    Observações: {order.notes}
                </Notice>
            )}

            {draft && !outdated && !canEdit && (
                <Notice>

            {dispatchBlocked

                ? dispatchStatus &&
                    dispatchStatus !== "not_sent"

                    ? "Este pedido possui um envio registrado. A edição e o cancelamento estão bloqueados."

                    : "A edição e o cancelamento estão temporariamente bloqueados durante a consulta ou preparação do envio."

                : (
                    <>
        
                    Salve ou limpe a seleção atual
                    antes de continuar outro pedido.
                    A unidade e o fornecedor também
                    precisam estar disponíveis.
                
                    </>
                )
            }

        </Notice>
            )}

            {draft && (

                <div className="purchases__actions">

                    <Button
                        disabled={busy || !canCancel}
                        onClick={() =>
                            setConfirmCancel(value => !value)
                        }
                    >
                        Cancelar pedido
                    </Button>

                    <Button
                        primary
                        disabled={
                            busy ||
                            !canEdit ||
                            outdated
                        }
                        onClick={() => onEdit(order)}
                    >
                        Continuar pedido
                    </Button>

                </div>

            )}

            {confirmCancel && draft && (

                <section className="factory-history__cancel">

                    <Notice error>
                        O pedido será cancelado e não
                        poderá ser editado novamente.
                        Seu histórico será preservado.
                    </Notice>

                    <div className="purchases__actions">

                        <Button
                            disabled={busy}
                            onClick={() =>
                                setConfirmCancel(false)
                            }
                        >
                            Voltar
                        </Button>

                        <Button
                            primary
                            disabled={busy || !canCancel}
                            onClick={() => onCancel(order)}
                        >
                            {busy
                                ? "Cancelando..."
                                : "Confirmar cancelamento"}
                        </Button>

                    </div>

                </section>

            )}

        </div>
    )
}

// =====================================
// LISTAGEM DE PEDIDOS SALVOS
// =====================================



function FactoryDispatchHistoryLabel({ order }) {

    if (order.status === "cancelled") {
        return null
    }

    const dispatch = order.dispatch

    const labels = {

        not_sent: [
            "Não enviado",
            "neutral"
        ],

        reserved: [
            "Envio reservado",
            "pending"
        ],

        sending: [
            "Envio em andamento",
            "pending"
        ],

        uncertain: [
            "Resultado do envio incerto",
            "warning"
        ],

        rejected: [
            "Envio bloqueado ou rejeitado",
            "danger"
        ]
    }

    let [label, tone] =

        labels[dispatch?.status] ||

        ["Situação indisponível", "neutral"]

    if (dispatch?.status === "accepted") {

        if (dispatch.simulated) {

            label = "Envio simulado concluído"
            tone = "neutral"

        } else if (dispatch.acceptedByProvider) {

            label = "Aceito pelo Resend"
            tone = "success"

        } else {

            label = "Aceite não identificado"
            tone = "warning"
        }
    }

    

    const deliveryInfo =
        factoryDeliveryLabel(dispatch)

    if (deliveryInfo) {

        label = deliveryInfo.label

        tone = deliveryInfo.tone
    }

    const date = dispatch?.acceptedAt
        ? new Date(dispatch.acceptedAt)
        : null

    return (

        <div className="factory-history__dispatch">

            <span

                className={
                    "factory-history__dispatch-label " +
                    "factory-history__dispatch-label_" +
                    tone
                }

            >
                {label}
            </span>

            {dispatch?.status === "accepted" &&
                date &&
                !Number.isNaN(date.getTime()) && (

                <small>

                    {dispatch.simulated
                        ? "Simulado em: "
                        : "Aceito em: "}

                    {date.toLocaleString("pt-BR")}

                </small>

            )}

        </div>
    )
}




// =====================================
// REPETIR PEDIDO ANTERIOR
// =====================================

function FactoryRepeatOrderAction({

    order,

    disabled,

    onRepeat

}) {

    const [error, setError] =
        useState("")

    const clicked =
        useRef(false)

    function handleRepeat() {

        if (
            disabled ||
            clicked.current
        ) return

        clicked.current = true

        setError("")

        try {

            onRepeat()

        } catch (error) {

            setError(

                error.message ||

                "Não foi possível repetir o pedido."
            )

        } finally {

            clicked.current = false
        }
    }

    return (

        <section className="factory-dispatch__panel">

            <strong>
                Repetir pedido anterior
            </strong>

            <p>

                Utilize os produtos e as quantidades
                deste pedido para montar uma nova compra.

            </p>

            <div className="factory-dispatch__warning">

                O pedido original não será alterado
                ou cancelado.

                Se estiver preparando um complemento,
                mantenha somente os produtos e
                quantidades adicionais desejadas.

            </div>

            {error && (

                <div

                    role="alert"

                    className="purchases__notice purchases__notice_error"

                >

                    {error}

                </div>

            )}

            {disabled && (

                <small>

                    Salve ou limpe o pedido atual
                    antes de iniciar uma nova compra.
                    Confira também se a unidade e
                    o fornecedor estão disponíveis.

                </small>

            )}

            <button

                type="button"

                className="purchases__button purchases__button_primary"

                disabled={disabled}

                onClick={handleRepeat}

            >

                Repetir pedido anterior

            </button>

            <small>

                Origem: pedido #
                {order._id.slice(-8).toUpperCase()}

                {" · "}

                Nenhum e-mail será enviado agora.

            </small>

        </section>
    )
}




function FactoryReceivingPanel({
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


function OrderHistory({
    onRepeat,
    storeId,
    supplierId,
    activeTemplateId,
    canEdit,
    canCancel,
    onEdit
}) {

    const [status, setStatus] = useState("all")
    const [page, setPage] = useState(1)
    const [revision, setRevision] = useState(0)

    const [result, setResult] = useState(null)
    const [loading, setLoading] = useState(true)

    const [detail, setDetail] = useState(null)
    const [busy, setBusy] = useState(false)

    const [error, setError] = useState("")
    const [message, setMessage] = useState("")

    const lock = useRef(false)

    useEffect(() => {

        const controller = new AbortController()
        let active = true

        setLoading(true)
        setResult(null)
        setError("")

        purchasesApi.getFactoryOrders(
            storeId,
            supplierId,
            {
                status,
                page,
                limit: 25,
                signal: controller.signal
            }
        )
            .then(data => {

                if (!active) return

                if (
                    String(data.storeId) !==
                        String(storeId) ||

                    String(data.supplierId) !==
                        String(supplierId) ||

                    data.page !== page ||

                    !Array.isArray(data.items)
                ) {
                    throw new Error(
                        "Resposta de pedidos inválida."
                    )
                }

                setResult(data)

            })
            .catch(error => {
                if (active) {
                    setError(error.message)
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
        supplierId,
        status,
        page,
        revision
    ])

    async function openDetails(orderId) {

        if (lock.current) return

        lock.current = true
        setBusy(true)
        setError("")

        try {

            const order =
                await purchasesApi.getFactoryOrder(
                    storeId,
                    supplierId,
                    orderId
                )

            if (
                order._id !== orderId ||

                String(order.storeId) !==
                    String(storeId) ||

                String(order.supplierId) !==
                    String(supplierId) ||

                !Array.isArray(order.items) ||

                !order.totals
            ) {
                throw new Error(
                    "Pedido incompatível com a unidade."
                )
            }

            setDetail(order)

        } catch (error) {
            setError(error.message)

        } finally {
            lock.current = false
            setBusy(false)
        }
    }

    function continueOrder(order) {

        if (
            lock.current ||
            !canEdit ||
            order.status !== "draft"
        ) return

        try {
            onEdit(order)

        } catch (error) {
            setError(error.message)
        }
    }

    async function cancelOrder(order) {

        if (
            lock.current ||
            !canCancel ||
            order.status !== "draft"
        ) return

        lock.current = true
        setBusy(true)
        setError("")
        setMessage("")

        let failure = ""

        try {

            const response =
                await purchasesApi.cancelFactoryOrder(
                    storeId,
                    supplierId,
                    order._id,
                    order.revision
                )

            if (
                response.order?._id !== order._id ||
                response.order?.status !== "cancelled"
            ) {
                throw new Error(
                    "Cancelamento não confirmado."
                )
            }

            setMessage(
                "Pedido cancelado com sucesso."
            )

        } catch (error) {

            failure =
                error.message +
                " Consulte o estado atualizado do pedido."

        } finally {

            setDetail(null)

            setRevision(value => value + 1)

            if (failure) {
                setMessage(failure)
            }

            lock.current = false
            setBusy(false)
        }
    }

    return (
        <section className="purchases__panel">

            <header className="purchases__heading">

                <div>

                    <h2>Pedidos salvos</h2>

                    <p>
                        Acompanhe seus pedidos, envios e recebimentos.
                    </p>

                </div>

                <Button
                    disabled={loading || busy}
                    onClick={() =>
                        setRevision(value => value + 1)
                    }
                >
                    <FiRefreshCw />
                    Atualizar
                </Button>

            </header>

            <select
                aria-label="Situação do pedido"
                value={status}
                disabled={busy}
                onChange={e => {
                    setStatus(e.target.value)
                    setPage(1)
                }}
            >
                <option value="all">
                    Todas as situações
                </option>

                <option value="draft">Pedidos não cancelados</option>

                <option value="cancelled">
                    Cancelados
                </option>
            </select>

            {message && (
                <Notice>{message}</Notice>
            )}

            {!detail && error && (
                <Notice error>{error}</Notice>
            )}

            {loading && (
                <Notice>Carregando pedidos...</Notice>
            )}

            {result && !loading && (

                <div className="factory-history__list">

                    {!result.items.length && (
                        <Notice>
                            Nenhum pedido encontrado.
                        </Notice>
                    )}

                    {result.items.map(order => (

                        <article
                            className="factory-history__item"
                            key={order._id}
                        >

                            <div className="factory-history__info">
<FactoryDispatchHistoryLabel order={order} />


                                <strong>
                                    Pedido #
                                    {order._id.slice(-8).toUpperCase()}
                                </strong>

                                <span className={
                                    "factory-history__status " +
                                    "factory-history__status_" +
                                    order.status
                                }>
                                    <span className={order.displayStatus === "completed" ? "factory-order-status_completed" : undefined}>{factoryOrderStatusLabel(order)}</span>
                                </span>

                                <small>
                                    {orderDate(order.createdAt)}
                                    {" · Modelo "}
                                    {order.templateVersion}
                                </small>

                                {order.notes && (
                                    <p>{order.notes}</p>
                                )}

                            </div>

                            <div className="factory-history__amount">

                                <strong>
                                    {money(
                                        order.totals.netInCents
                                    )}
                                </strong>

                                <small>
                                    {number(
                                        order.totals.totalCrates
                                    )}
                                    {" engradados"}
                                </small>

                                <small>
                                    {order.totals.distinctProducts}
                                    {" produtos diferentes"}
                                </small>

                            </div>

                            <Button
                                disabled={busy}
                                onClick={() =>
                                    openDetails(order._id)
                                }
                            >
                                {order.status === "draft"
                                    ? "Abrir pedido"
                                    : "Consultar"}
                            </Button>

                        </article>

                    ))}

                    <div className="factory-history__pagination">

                        <Button
                            disabled={page <= 1 || busy}
                            onClick={() =>
                                setPage(value => value - 1)
                            }
                        >
                            Anterior
                        </Button>

                        <small>Página {page}</small>

                        <Button
                            disabled={
                                !result.hasMore || busy
                            }
                            onClick={() =>
                                setPage(value => value + 1)
                            }
                        >
                            Próxima
                        </Button>

                    </div>

                </div>

            )}

            {detail && (

                <Popup
                    title="Detalhes do pedido"
                    disabled={busy}
                    onClosePopup={() => {

                        if (!lock.current) {
                            setDetail(null)
                            setError("")
                        }

                    }}
                >

                    <div className="purchases-dialog">

                        {error && (
                            <Notice error>{error}</Notice>
                        )}

                        

                    <FactoryOrderEmailDispatch

                        key={
                            "email-dispatch:" + detail._id + ":" + detail.revision
                        }

                        order={detail}

                        storeId={storeId}

                        supplierId={supplierId}

                        activeTemplateId={activeTemplateId}

                        busy={busy}

                        setBusy={setBusy}

                        lock={lock}

                        

                onDispatchChange={dispatch => {

                    const currentId = detail._id

                    const currentRevision =
                        detail.revision

                    setResult(previous => {

                        if (
                            !Array.isArray(previous?.items)
                        ) {
                            return previous
                        }

                        return {

                            ...previous,

                            items: previous.items.map(item =>

                                item._id === currentId &&

                                item.revision === currentRevision

                                    ? {
                                        ...item,
                                        dispatch
                                    }

                                    : item
                            )
                        }
                    })
                }}

            renderDetails={(dispatchBlocked, dispatchStatus) => (

                            

                <>

                    <>
<OrderDetails
                            key={detail._id + ":" + detail.revision}
                            order={detail}
                            activeTemplateId={activeTemplateId}
                            canEdit={canEdit && !dispatchBlocked}
 dispatchBlocked={dispatchBlocked}
 dispatchStatus={dispatchStatus}
                            canCancel={canCancel && !dispatchBlocked}
                            busy={busy}
                            onEdit={continueOrder}
                            onCancel={cancelOrder}
                        />

                {dispatchStatus === "accepted" &&
                    detail.status !== "cancelled" && (

                    <FactoryReceivingPanel

                        key={
                            "receiving:" +
                            detail._id +
                            ":" +
                            detail.revision
                        }

                        order={detail}

                        storeId={storeId}

                        supplierId={supplierId}

                        busy={busy}

                        setBusy={setBusy}

                        lock={lock}

                    

                        onReceivingChange={result => {

                            const orderId =
                                String(result.orderId)

                            const revision =
                                result.revision

                            function updateOrder(previous) {

                                if (

                                    !previous ||

                                    String(previous._id) !== orderId ||

                                    previous.revision !== revision

                                ) return previous

                                return {

                                    ...previous,

                                    displayStatus:
                                        result.displayStatus
                                }
                            }

                            setDetail(previous =>
                                updateOrder(previous)
                            )

                            setResult(previous => {

                                if (
                                    !Array.isArray(previous?.items)
                                ) return previous

                                return {

                                    ...previous,

                                    items:
                                        previous.items.map(updateOrder)
                                }
                            })
                        }}

                    />

                )}

            </>

                    {dispatchStatus === "accepted" &&
                        detail.status !== "cancelled" && (

                        <FactoryRepeatOrderAction

                            key={
                                "repeat-order:" +
                                detail._id +
                                ":" +
                                detail.revision
                            }

                            order={detail}

                            disabled={

                                busy ||

                                !canEdit
                            }

                            onRepeat={() => {

                                if (

                                    busy ||

                                    lock.current ||

                                    !canEdit

                                ) {

                                    throw new Error(

                                        "Existe outra operação em andamento."
                                    )
                                }

                                onRepeat(
                                    detail,
                                    dispatchStatus
                                )
                            }}

                        />

                    )}

                </>



                        )}

                    />



                    <FactoryWorkbookDownload

                        key={
                            "workbook-download:" + detail._id + ":" + detail.revision
                        }

                        order={detail}

                        storeId={storeId}

                        supplierId={supplierId}

                        activeTemplateId={
                            activeTemplateId
                        }

                        busy={busy}

                        setBusy={setBusy}

                        lock={lock}

                    />


                    </div>

                </Popup>

            )}

        </section>
    )
}



// =====================================
// CONFIGURACAO DE EMAIL DOS PEDIDOS
// =====================================

function FactoryOrderEmailSettings({
    storeId,
    supplierId
}) {

    const [open, setOpen] =
        useState(false)

    const [data, setData] =
        useState(null)

    const [recipient, setRecipient] =
        useState("")

    const [cc, setCc] =
        useState("")

    const [replyTo, setReplyTo] =
        useState("")

    const [loading, setLoading] =
        useState(false)

    const [saving, setSaving] =
        useState(false)

    const [error, setError] =
        useState("")

    const [message, setMessage] =
        useState("")

    const [reload, setReload] =
        useState(0)

    const saveRef =
        useRef(null)

    const mounted =
        useRef(false)

    function validateScope(result) {

        if (

            String(result?.storeId) !==
                String(storeId) ||

            String(result?.supplierId) !==
                String(supplierId) ||

            !Number.isSafeInteger(
                result?.settings?.revision
            ) ||

            result.settings.revision < 0 ||

            typeof result.settings.recipient !==
                "string" ||

            !Array.isArray(result.settings.cc) ||

            typeof result.settings.replyTo !==
                "string" ||

            typeof result.messageTemplate?.subject !==
                "string" ||

            typeof result.messageTemplate?.text !==
                "string"

        ) {

            throw new Error(
                "Configuração retornada pelo servidor é inválida."
            )
        }

        return result
    }

    function applySettings(result) {

        setData(result)

        setRecipient(
            result.settings.recipient
        )

        setCc(
            result.settings.cc.join("\n")
        )

        setReplyTo(
            result.settings.replyTo
        )
    }

    // =====================================
    // CONTROLAR CICLO DE VIDA
    // =====================================

    useEffect(() => {

        mounted.current = true

        return () => {

            mounted.current = false

            saveRef.current?.abort()
        }

    }, [])

    // =====================================
    // CARREGAR CONFIGURACAO
    // =====================================

    useEffect(() => {

        if (!open) return

        const controller =
            new AbortController()

        setLoading(true)
        setError("")
        setMessage("")
        setData(null)

        async function load() {

            try {

                const result =

                    await getFactoryOrderEmailSettings(

                        storeId,

                        supplierId,

                        controller.signal
                    )

                if (
                    controller.signal.aborted
                ) return

                applySettings(
                    validateScope(result)
                )

            } catch (error) {

                if (
                    !controller.signal.aborted
                ) {

                    setError(

                        error.message ||

                        "Não foi possível carregar a configuração."
                    )
                }

            } finally {

                if (
                    !controller.signal.aborted
                ) {

                    setLoading(false)
                }
            }
        }

        load()

        return () => {
            controller.abort()
        }

    }, [
        open,
        storeId,
        supplierId,
        reload
    ])

    // =====================================
    // VALIDAR ALTERACOES
    // =====================================

    const ccList = cc

        .split(/[\s,;]+/)

        .map(value => value.trim())

        .filter(Boolean)

    const dirty = Boolean(

        data && (

            recipient.trim() !==
                data.settings.recipient ||

            replyTo.trim() !==
                data.settings.replyTo ||

            JSON.stringify(ccList) !==
                JSON.stringify(data.settings.cc)
        )
    )

    const editable = Boolean(

        data?.supplierActive &&

        !loading &&

        !saving
    )

    const validInput = (

        ccList.length <= 5 &&

        (
            Boolean(recipient.trim()) ||

            (
                !ccList.length &&
                !replyTo.trim()
            )
        )
    )

    // =====================================
    // SALVAR CONFIGURACAO
    // =====================================

    async function handleSave(event) {

        event.preventDefault()

        if (

            !editable ||

            !dirty ||

            !validInput ||

            saveRef.current

        ) return

        const controller =
            new AbortController()

        saveRef.current = controller

        setSaving(true)
        setError("")
        setMessage("")

        try {

            const expectedRevision =
                data.settings.revision

            const result =

                await updateFactoryOrderEmailSettings(

                    storeId,

                    supplierId,

                    {

                        recipient:
                            recipient.trim(),

                        cc:
                            ccList,

                        replyTo:
                            replyTo.trim(),

                        expectedRevision
                    },

                    controller.signal
                )

            if (

                controller.signal.aborted ||

                !mounted.current

            ) return

            validateScope(result)

            if (
                result.settings.revision !==
                    expectedRevision + 1
            ) {

                throw new Error(
                    "A gravação não foi confirmada. Recarregue a configuração."
                )
            }

            applySettings(result)

            setMessage(
                "Configuração de e-mail salva com sucesso."
            )

        } catch (error) {

            if (

                !controller.signal.aborted &&

                mounted.current

            ) {

                setError(

                    error.status === 409

                        ? "A configuração mudou. Recarregue os dados antes de salvar novamente."

                        : error.message ||
                            "Não foi possível salvar. Confira os dados antes de tentar novamente."
                )
            }

        } finally {

            saveRef.current = null

            if (mounted.current) {
                setSaving(false)
            }
        }
    }

    // =====================================
    // INTERFACE
    // =====================================

    return (

        <section className="factory-email__panel">

            <div className="factory-email__header">

                <div>

                    <strong>
                        Configurações de envio por e-mail
                    </strong>

                    <p>
                        Defina quem receberá os
                        pedidos desta unidade.
                    </p>

                </div>

                <button

                    type="button"

                    className="purchases__button"

                    aria-expanded={open}

                    disabled={saving}

                    onClick={() =>
                        setOpen(value => !value)
                    }

                >

                    {open

                        ? "Fechar configurações"

                        : "Configurar e-mail"
                    }

                </button>

            </div>

            {open && (

                <div className="factory-email__content">

                    {loading && (

                        <p role="status">
                            Carregando configurações...
                        </p>

                    )}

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

                    {!loading && (

                        <button

                            type="button"

                            className="purchases__button"

                            disabled={saving}

                            onClick={() =>
                                setReload(value =>
                                    value + 1
                                )
                            }

                        >

                            {dirty

                                ? "Recarregar e descartar alterações"

                                : "Recarregar configurações"
                            }

                        </button>

                    )}

                    {data && (

                        <form

                            className="factory-email__form"

                            onSubmit={handleSave}

                        >

                            <div className="factory-email__status">

                                <strong>

                                    {data.configured

                                        ? "Destinatário configurado"

                                        : "Envio ainda não configurado"
                                    }

                                </strong>

                                <span>
                                    Revisão {data.settings.revision}
                                </span>

                            </div>

                            {!data.supplierActive && (

                                <p>
                                    O fornecedor está inativo.
                                    As configurações não podem
                                    ser alteradas.
                                </p>

                            )}

                            <label>

                                <span>
                                    Destinatário principal
                                </span>

                                <input

                                    type="email"

                                    maxLength={254}

                                    autoComplete="off"

                                    placeholder="pedidos@exemplo.com.br"

                                    value={recipient}

                                    disabled={!editable}

                                    onChange={event =>
                                        setRecipient(
                                            event.target.value
                                        )
                                    }

                                />

                            </label>

                            {data.suggestedRecipient && (

                                <div className="factory-email__suggestion">

                                    <span>

                                        Contato cadastrado:{" "}

                                        {data.suggestedRecipient}

                                    </span>

                                    <button

                                        type="button"

                                        className="purchases__button"

                                        disabled={!editable}

                                        onClick={() =>

                                            setRecipient(
                                                data.suggestedRecipient
                                            )
                                        }

                                    >

                                        Usar contato cadastrado

                                    </button>

                                </div>

                            )}

                            <label>

                                <span>
                                    Destinatários em cópia (CC)
                                </span>

                                <textarea

                                    rows={3}

                                    maxLength={1280}

                                    placeholder="Um endereço por linha"

                                    value={cc}

                                    disabled={!editable}

                                    onChange={event =>
                                        setCc(
                                            event.target.value
                                        )
                                    }

                                />

                                <small>
                                    Opcional. Até cinco endereços,
                                    separados por vírgula,
                                    ponto e vírgula ou nova linha.
                                    {" "}({ccList.length}/5)
                                </small>

                            </label>

                            <label>

                                <span>
                                    E-mail para resposta
                                </span>

                                <input

                                    type="email"

                                    maxLength={254}

                                    placeholder="Opcional"

                                    value={replyTo}

                                    disabled={!editable}

                                    onChange={event =>
                                        setReplyTo(
                                            event.target.value
                                        )
                                    }

                                />

                            </label>

                            <div className="factory-email__preview">

                                <strong>
                                    Prévia da mensagem
                                </strong>

                                <span>Assunto</span>

                                <p>
                                    {data.messageTemplate.subject}
                                </p>

                                <span>Mensagem</span>

                                <p>
                                    {data.messageTemplate.text}
                                </p>

                                <span>
                                    Anexo: planilha oficial
                                    preenchida (.xlsx)
                                </span>

                            </div>

                            {!validInput && (

                                <p role="alert">

                                    Informe o destinatário principal
                                    antes de adicionar cópias ou
                                    endereço de resposta.

                                    Respeite o limite de cinco cópias.

                                </p>

                            )}

                            <small>

                                Para desativar a configuração,
                                deixe todos os campos de e-mail
                                vazios e salve.

                            </small>

                            <div className="factory-email__actions">

                                <button

                                    type="button"

                                    className="purchases__button"

                                    disabled={

                                        !editable ||

                                        !dirty
                                    }

                                    onClick={() => {

                                        applySettings(data)

                                        setError("")

                                        setMessage("")
                                    }}

                                >

                                    Descartar alterações

                                </button>

                                <button

                                    type="submit"

                                    className="purchases__button purchases__button_primary"

                                    disabled={

                                        !editable ||

                                        !dirty ||

                                        !validInput
                                    }

                                >

                                    {saving

                                        ? "Salvando..."

                                        : "Salvar configurações"
                                    }

                                </button>

                            </div>

                            <small>
                                Salvar as configurações
                                não envia nenhum e-mail.
                            </small>

                        </form>

                    )}

                </div>

            )}

        </section>
    )
}


export default function FactoryOrders({
    storeId,
    supplier
}) {

    const supplierId = supplier._id

    const { currentUser } =
        useContext(CurrentUserContext)

    const canManageEmailSettings =
        currentUser?.role === "owner"

    const pendingKey =
        "factory-order-pending:" +
        (currentUser?._id || currentUser?.id) +
        ":" + storeId +
        ":" + supplierId

    const [data, setData] = useState(null)

    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState("")
    const [revision, setRevision] = useState(0)

    const [quantities, setQuantities] = useState({})

    const [historyOpen, setHistoryOpen] =
        useState(false)

    const [editing, setEditing] =
        useState(null)

    const [query, setQuery] = useState("")
    const [filter, setFilter] = useState("available")

    const [notes, setNotes] = useState("")

    const [review, setReview] = useState(null)
    const [busy, setBusy] = useState(false)

    const [error, setError] = useState("")
    const [saved, setSaved] = useState(null)

    const [pending, setPending] = useState(
        () => readPending(pendingKey)
    )

    const [rejected, setRejected] = useState(false)

    const lock = useRef(false)

    // =====================================
    // CARREGAR MODELO VIGENTE
    // =====================================

    useEffect(() => {

        const controller = new AbortController()

        let active = true

        setLoading(true)
        setLoadError("")

        purchasesApi.getMappings(
            storeId,
            supplierId,
            controller.signal
        )
            .then(result => {

                if (!active) return

                if (
                    String(result.storeId) !==
                        String(storeId) ||

                    String(result.supplierId) !==
                        String(supplierId) ||

                    !result.template?._id ||

                    !Array.isArray(result.items)
                ) {
                    throw new Error(
                        "Resposta de produtos inválida."
                    )
                }

                setData(result)

            })
            .catch(error => {

                if (active) {
                    setData(null)
                    setLoadError(error.message)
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

    }, [storeId, supplierId, revision])

    // =====================================
    // SELECAO DOS PRODUTOS
    // =====================================

    const catalog = data?.items || []

    const selected = catalog
        .filter(item =>
            Number(
                quantities[
                    item.factoryProduct.factoryCode
                ] || 0
            ) > 0
        )
        .map(item => ({

            ...item,

            crates: Number(
                quantities[
                    item.factoryProduct.factoryCode
                ]
            )
        }))

    const missingSelection = Object.entries(
        quantities
    ).some(([code, quantity]) =>

        Number(quantity) > 0 &&

        !catalog.some(item =>
            item.factoryProduct.factoryCode === code
        )
    )

    const invalidSelection =
        missingSelection ||

        selected.some(item =>
            !item.factoryProduct.available ||

            !Number.isSafeInteger(item.crates) ||

            item.crates < 1 ||

            item.crates > MAX_CRATES
        )

    const totals = selected.reduce(
        (sum, item) => {

            const product = item.factoryProduct

            const gross =
                item.crates *
                product.grossCratePriceInCents

            const net = Math.round(
                gross *
                (1 - product.discountRate)
            )

            sum.distinctProducts++

            sum.totalCrates += item.crates

            sum.totalFactoryUnits +=
                item.crates * product.unitsPerCrate

            sum.grossInCents += gross

            sum.netInCents += net

            sum.discountInCents += gross - net

            return sum
        },

        {
            distinctProducts: 0,
            totalCrates: 0,
            totalFactoryUnits: 0,
            grossInCents: 0,
            netInCents: 0,
            discountInCents: 0
        }
    )

    const filtered = catalog.filter(item => {

        const product = item.factoryProduct

        const matchesText = normalize(
            product.factoryCode +
            " " +
            product.description
        ).includes(normalize(query))

        const matchesFilter =
            filter === "all" ||

            (
                filter === "available" &&
                product.available
            ) ||

            (
                filter === "selected" &&
                Number(
                    quantities[product.factoryCode]
                ) > 0
            ) ||

            (
                filter === "unavailable" &&
                !product.available
            )

        return matchesText && matchesFilter
    })

    const disabled =
        busy ||
        Boolean(pending) ||
        !supplier.active ||
        loading

    function changeQuantity(code, value) {

        if (lock.current || pending) return

        setQuantities(old => ({
            ...old,
            [code]: value
        }))

        setSaved(null)
        setError("")
    }

    function clearSelection() {

        if (lock.current || pending) return

        setEditing(null)
        setQuantities({})
        setNotes("")
        setReview(null)
        setError("")
    }

    // =====================================
    // CALCULAR PEDIDO OFICIAL
    // =====================================

    function startEditing(order) {

        if (
            disabled ||
            lock.current ||
            editing ||
            selected.length ||
            missingSelection ||
            notes.trim()
        ) {
            throw new Error(
                "Salve ou limpe o pedido atual primeiro."
            )
        }

        if (
            order.status !== "draft" ||

            order.templateId !== data?.template?._id ||

            String(order.storeId) !== String(storeId) ||

            String(order.supplierId) !== String(supplierId)
        ) {
            throw new Error(
                "Pedido indisponível para edição."
            )
        }

        const next = {}

        for (const item of order.items) {

            const source = catalog.find(product =>
                product.factoryProduct.factoryCode ===
                    item.factoryCode
            )

            if (
                !source?.factoryProduct.available ||

                !Number.isSafeInteger(item.crates) ||

                item.crates < 1 ||

                item.crates > MAX_CRATES
            ) {
                throw new Error(
                    "O pedido contém produtos indisponíveis."
                )
            }

            next[item.factoryCode] =
                String(item.crates)
        }

        setEditing({
            _id: order._id,

            revision: order.revision,

            templateId: order.templateId
        })

        setQuantities(next)
        setNotes(order.notes || "")

        setHistoryOpen(false)
        setSaved(null)
        setError("")
        setReview(null)
        setQuery("")
        setFilter("available")
    }

    

    function startRepeatOrder(
        order,
        dispatchStatus
    ) {

        // Não sobrescrever outro pedido
        // que esteja sendo preparado.

        if (

            disabled ||

            busy ||

            lock.current ||

            editing ||

            pending ||

            review ||

            selected.length ||

            missingSelection ||

            notes.trim()

        ) {

            throw new Error(

                "Salve ou limpe o pedido atual antes de repetir outro."
            )
        }

        // O pedido original precisa
        // pertencer à unidade selecionada.

        if (

            dispatchStatus !== "accepted" ||

            order.status === "cancelled" ||

            String(order.storeId) !==
                String(storeId) ||

            String(order.supplierId) !==
                String(supplierId)

        ) {

            throw new Error(

                "Pedido indisponível para repetição."
            )
        }

        if (

            !data?.template?._id ||

            !supplier.active ||

            !Array.isArray(catalog)

        ) {

            throw new Error(

                "Não existe um catálogo vigente disponível."
            )
        }

        if (

            !Array.isArray(order.items) ||

            !order.items.length

        ) {

            throw new Error(

                "O pedido anterior não possui produtos."
            )
        }

        const next = {}

        const incompatible = []

        function normalizeDescription(value) {

            return String(value || "")

                .normalize("NFD")

                .replace(/[\u0300-\u036f]/g, "")

                .replace(/\s+/g, " ")

                .trim()

                .toUpperCase()
        }

        // =====================================
        // CONFERIR PRODUTOS NO MODELO VIGENTE
        // =====================================

        for (const item of order.items) {

            const code =
                String(item.factoryCode || "")

            if (

                !/^\d{1,20}$/.test(code) ||

                Object.hasOwn(next, code) ||

                !Number.isSafeInteger(item.crates) ||

                item.crates < 1 ||

                item.crates > MAX_CRATES

            ) {

                throw new Error(

                    "O pedido anterior possui quantidades ou códigos inválidos."
                )
            }

            const current =
                catalog.find(product =>

                    String(
                        product.factoryProduct.factoryCode
                    ) === code
                )?.factoryProduct

            // Não copiar produtos indisponíveis
            // ou cuja embalagem tenha mudado.

            if (

                !current?.available ||

                !Number.isSafeInteger(
                    current.unitsPerCrate
                ) ||

                current.unitsPerCrate < 1 ||

                current.unitsPerCrate !==
                    item.unitsPerCrate ||

                !normalizeDescription(
                    current.description
                ) ||

                normalizeDescription(
                    current.description
                ) !==
                    normalizeDescription(
                        item.description
                    )

            ) {

                incompatible.push(

                    code + " - " +

                    (item.description || "Produto")
                )

                continue
            }

            // Copiar somente a quantidade.
            // Preços, descontos e vinculações
            // serão recalculados normalmente.

            next[code] =
                String(item.crates)
        }

        // Nenhum produto será removido
        // silenciosamente durante a repetição.

        if (incompatible.length) {

            throw new Error(

                "O pedido contém produtos indisponíveis " +

                "ou alterados no modelo vigente: " +

                incompatible.slice(0, 5).join("; ") +

                (
                    incompatible.length > 5

                        ? " e outros " +
                            (incompatible.length - 5)

                        : ""
                ) +

                ". Monte uma nova compra utilizando o catálogo atual."
            )
        }

        if (!Object.keys(next).length) {

            throw new Error(

                "Nenhum produto disponível para repetição."
            )
        }

        // =====================================
        // ABRIR COMO NOVO PEDIDO
        // =====================================

        // Nunca utilizar o ID do pedido anterior
        // como identificador de edição.

        setEditing(null)

        setQuantities(next)

        setNotes(

            "Pedido complementar baseado no pedido #" +

            order._id.slice(-8).toUpperCase()
        )

        setHistoryOpen(false)

        setSaved(null)

        setError("")

        setReview(null)

        setQuery("")

        setFilter("available")
    }


    async function openReview() {

        if (
            disabled ||
            lock.current ||
            !data ||
            !selected.length ||
            invalidSelection
        ) return

        if (
            editing &&
            editing.templateId !== data.template._id
        ) {

            setError(
                "O modelo vigente mudou. " +
                "Este rascunho não pode ser editado."
            )

            return
        }

        lock.current = true

        setBusy(true)
        setError("")

        const input = {
            templateId: data.template._id,

            items: selected.map(item => ({
                factoryCode:
                    item.factoryProduct.factoryCode,

                crates: item.crates
            })),

            notes: notes.trim()
        }

        try {

            const preview =
                await purchasesApi.previewFactoryOrder(
                    storeId,
                    supplierId,
                    input
                )

            if (
                preview.template?._id !==
                    input.templateId ||

                !preview.totals ||

                !preview.mappingSummary ||

                !Array.isArray(preview.items) ||

                preview.items.length !==
                    input.items.length
            ) {
                throw new Error(
                    "Prévia do pedido inválida."
                )
            }

            setReview({
                input,
                preview
            })

        } catch (error) {

            setError(error.message)

            if (error.status === 409) {
                setRevision(value => value + 1)
            }

        } finally {

            lock.current = false
            setBusy(false)
        }
    }

    // =====================================
    // SALVAR COM PROTECAO CONTRA DUPLICIDADE
    // =====================================

    async function saveOrder(payload) {

        if (
            lock.current ||
            !payload
        ) return

        lock.current = true

        setBusy(true)
        setError("")
        setRejected(false)

        try {

            // Persistir o identificador ANTES
            // de realizar a requisição.

            sessionStorage.setItem(
                pendingKey,
                JSON.stringify(payload)
            )

            setPending(payload)
            setReview(null)

            const result =
                await purchasesApi.createFactoryOrder(
                    storeId,
                    supplierId,
                    payload
                )

            if (
                !result.order?._id ||

                String(result.order.storeId) !==
                    String(storeId) ||

                String(result.order.supplierId) !==
                    String(supplierId)
            ) {
                throw new Error(
                    "Resposta de criação inválida."
                )
            }

            sessionStorage.removeItem(pendingKey)

            setPending(null)
            setSaved(result.order)

            setQuantities({})
            setNotes("")

        } catch (error) {

            setError(
                error.message ||
                "Não foi possível confirmar o pedido."
            )

            // Em caso de falha de rede, manter
            // exatamente a mesma requisição.
            // Não criar outro UUID automaticamente.

            if (
                [400, 403, 404, 409].includes(
                    error.status
                )
            ) {
                setRejected(true)
            }

        } finally {

            lock.current = false
            setBusy(false)
        }
    }

    async function saveEditedOrder() {

        if (
            lock.current ||
            !review ||
            !editing ||
            pending
        ) return

        lock.current = true

        setBusy(true)
        setError("")

        const input = review.input

        const current = editing

        setReview(null)

        try {

            const result =
                await purchasesApi.updateFactoryOrder(
                    storeId,
                    supplierId,
                    current._id,
                    {
                        ...input,

                        expectedRevision:
                            current.revision
                    }
                )

            const order = result.order

            if (
                order?._id !== current._id ||

                String(order.storeId) !==
                    String(storeId) ||

                String(order.supplierId) !==
                    String(supplierId) ||

                order.status !== "draft" ||

                order.revision !==
                    current.revision + 1
            ) {
                throw new Error(
                    "Edição não confirmada pelo servidor."
                )
            }

            setSaved(order)
            setEditing(null)
            setQuantities({})
            setNotes("")

        } catch (error) {

            setError(
                error.message +
                " Consulte os pedidos salvos para " +
                "conferir a revisão atual antes de tentar novamente."
            )

            if (error.status === 409) {
                setRevision(value => value + 1)
            }

        } finally {

            lock.current = false
            setBusy(false)
        }
    }

    function confirmReview() {

        if (!review || pending || lock.current) {
            return
        }

        if (editing) {

            saveEditedOrder()

            return
        }

        if (!globalThis.crypto?.randomUUID) {

            setError(
                "Não foi possível gerar o identificador seguro."
            )

            return
        }

        saveOrder({
            ...review.input,

            clientRequestId:
                crypto.randomUUID()
        })
    }

    function clearRejectedAttempt() {

        if (
            !rejected ||
            lock.current
        ) return

        sessionStorage.removeItem(pendingKey)

        setPending(null)
        setRejected(false)
        setReview(null)

        setError(
            "Tentativa rejeitada encerrada. " +
            "Revise os dados antes de criar outro pedido."
        )

        setRevision(value => value + 1)
    }

    // =====================================
    // RENDERIZACAO
    // =====================================

    return (
        <>

            <nav className="purchases__tabs">

                <button
                    type="button"
                    disabled={busy || Boolean(review)}
                    className={
                        !historyOpen ? "is-active" : ""
                    }
                    onClick={() =>
                        setHistoryOpen(false)
                    }
                >
                    {editing
                        ? "Editar rascunho"
                        : "Novo pedido"}
                </button>

                <button
                    type="button"
                    disabled={busy || Boolean(review)}
                    className={
                        historyOpen ? "is-active" : ""
                    }
                    onClick={() =>
                        setHistoryOpen(true)
                    }
                >
                    Pedidos salvos
                </button>

            </nav>

            

            {canManageEmailSettings && (
                <FactoryOrderEmailSettings

                    key={
                        String(storeId) +
                        ":" +
                        String(supplierId)
                    }

                    storeId={storeId}

                    supplierId={supplierId}

                />
            )}

            {pending && (

                <section className="purchases__panel">

                    <Notice error>

                        <strong>
                            Existe uma criação pendente de confirmação.
                        </strong>

                        <p>
                            Reutilize o identificador da tentativa
                            anterior para evitar pedidos duplicados.
                        </p>

                    </Notice>

                    {error && (
                        <Notice error>{error}</Notice>
                    )}

                    <div className="purchases__actions">

                        <Button
                            primary
                            disabled={busy}
                            onClick={() =>
                                saveOrder(pending)
                            }
                        >
                            {busy
                                ? "Verificando..."
                                : "Repetir a mesma solicitação"}
                        </Button>

                        {rejected && (

                            <Button
                                disabled={busy}
                                onClick={clearRejectedAttempt}
                            >
                                Encerrar tentativa rejeitada
                            </Button>

                        )}

                    </div>

                </section>

            )}

            {saved && (

                <section className="purchases__panel">

                    <div className="factory-orders__saved">

                        <FiCheckCircle size={24} />

                        <div>

                            <strong>
                                {saved.status === "draft"
                                    ? "Rascunho salvo com sucesso."
                                    : "Pedido existente localizado."}
                            </strong>

                            <p>Pedido: {saved._id}</p>

                            <p>
                                Valor registrado:
                                {" "}
                                {money(saved.totals?.netInCents)}
                            </p>

                        </div>

                    </div>

                    <Notice>
                        Nenhum e-mail foi enviado.
                        Nenhuma mercadoria foi adicionada
                        ao estoque.
                    </Notice>

                </section>

            )}

            {historyOpen && (

                <OrderHistory
                    storeId={storeId}
                    supplierId={supplierId}
                    activeTemplateId={
                        data?.template?._id || ""
                    }
                    canEdit={
                        !disabled &&
                        !editing &&
                        !selected.length &&
                        !missingSelection &&
                        !notes.trim() &&
                        Boolean(data)
                    }
                    canCancel={
                        !busy &&
                        !pending &&
                        !editing
                    }
                    onEdit={startEditing}
                    onRepeat={startRepeatOrder}
                />

            )}

            {!historyOpen && (loading ? (

                <Notice>
                    Carregando produtos da fábrica...
                </Notice>

            ) : loadError ? (

                <section className="purchases__panel">

                    <Notice error>{loadError}</Notice>

                    <Button
                        disabled={busy}
                        onClick={() =>
                            setRevision(value => value + 1)
                        }
                    >
                        Tentar novamente
                    </Button>

                </section>

            ) : data && (

                <>

                    <section className="purchases__panel">

                        <header className="purchases__heading">

                            <div>

                                <h2>
                                    {editing
                                        ? "Editar pedido #" +
                                            editing._id.slice(-8).toUpperCase()
                                        : "Novo pedido à fábrica"}
                                </h2>

                                <p>
                                    {supplier.name}
                                    {" · Modelo versão "}
                                    {data.template.version}
                                </p>

                            </div>

                            <Button
                                disabled={disabled}
                                onClick={() =>
                                    setRevision(value => value + 1)
                                }
                            >
                                <FiRefreshCw /> Atualizar
                            </Button>

                        </header>

                        

                        {!editing &&

                            notes.startsWith(

                                "Pedido complementar baseado no pedido #"
                            ) && (

                            <Notice>

                                <strong>

                                    Novo pedido baseado
                                    em uma compra anterior.

                                </strong>

                                <p>

                                    Os produtos e as quantidades
                                    foram carregados para edição.

                                    Os preços serão calculados
                                    utilizando o modelo vigente.

                                </p>

                                <p>

                                    Se estiver complementando
                                    uma compra já enviada,

                                    remova os produtos e as
                                    quantidades que não deseja
                                    comprar novamente.

                                </p>

                                <small>

                                    O pedido anterior
                                    permanecerá intacto.

                                </small>

                            </Notice>

                        )}

                        {editing && (

                            <Notice>

                                Você está editando um
                                rascunho existente.

                                <p>
                                    Revisão {editing.revision}.
                                    Nenhum novo pedido será criado.
                                </p>

                                <Button
                                    disabled={busy}
                                    onClick={clearSelection}
                                >
                                    Sair da edição sem salvar
                                </Button>

                            </Notice>

                        )}

                        {!supplier.active && (
                            <Notice error>
                                Fornecedor inativo.
                            </Notice>
                        )}

                        {invalidSelection && (
                            <Notice error>
                                Existem produtos selecionados
                                que não estão mais disponíveis.
                                Revise ou limpe a seleção.
                            </Notice>
                        )}

                    </section>

                    {!pending && error && (
                        <Notice error>{error}</Notice>
                    )}

                    <div className="factory-orders__workspace">

                        {/* PRODUTOS */}

                        <section className="purchases__panel factory-orders__catalog">

                            <h2>Produtos da fábrica</h2>

                            <label className="factory-orders__search">

                                <FiSearch />

                                <input
                                    value={query}
                                    placeholder="Buscar nome ou código"
                                    onChange={e =>
                                        setQuery(e.target.value)
                                    }
                                />

                            </label>

                            <select
                                value={filter}
                                aria-label="Filtrar produtos"
                                onChange={e =>
                                    setFilter(e.target.value)
                                }
                            >
                                <option value="available">
                                    Disponíveis
                                </option>

                                <option value="all">
                                    Todos os produtos
                                </option>

                                <option value="selected">
                                    Selecionados
                                </option>

                                <option value="unavailable">
                                    Indisponíveis
                                </option>

                            </select>

                            <small>
                                {filtered.length} produtos encontrados
                            </small>

                            <div className="factory-orders__catalog-list">

                                {filtered.map(item => {

                                    const code =
                                        item.factoryProduct.factoryCode

                                    return (

                                        <ProductRow
                                            key={code}
                                            item={item}
                                            disabled={disabled}
                                            quantity={
                                                quantities[code] ?? "0"
                                            }
                                            onChange={value =>
                                                changeQuantity(
                                                    code,
                                                    value
                                                )
                                            }
                                        />

                                    )
                                })}

                                {!filtered.length && (
                                    <Notice>
                                        Nenhum produto encontrado.
                                    </Notice>
                                )}

                            </div>

                        </section>

                        {/* RESUMO */}

                        <section className="purchases__panel factory-orders__summary">

                            <header className="purchases__heading">

                                <h2>
                                    <FiShoppingCart />
                                    {" Resumo do pedido"}
                                </h2>

                                <Button
                                    disabled={
                                        busy ||
                                        Boolean(pending)
                                    }
                                    onClick={clearSelection}
                                >
                                    <FiTrash2 />
                                    Limpar
                                </Button>

                            </header>

                            <div className="factory-orders__selected">

                                {selected.map(item => {

                                    const product =
                                        item.factoryProduct

                                    const code =
                                        product.factoryCode

                                    return (

                                        <article
                                            className="factory-orders__selected-item"
                                            key={code}
                                        >

                                            <strong>
                                                {product.description}
                                            </strong>

                                            <small>
                                                {item.crates}
                                                {" eng. · "}
                                                {number(
                                                    item.crates *
                                                    product.unitsPerCrate
                                                )}
                                                {" un."}
                                            </small>

                                            <div>

                                                <strong>
                                                    {money(Math.round(
                                                        item.crates *
                                                        product.grossCratePriceInCents *
                                                        (1 - product.discountRate)
                                                    ))}
                                                </strong>

                                                <button
                                                    type="button"
                                                    disabled={disabled}
                                                    aria-label={
                                                        "Remover " +
                                                        product.description
                                                    }
                                                    onClick={() =>
                                                        changeQuantity(code, "0")
                                                    }
                                                >
                                                    <FiTrash2 />
                                                </button>

                                            </div>

                                            {item.status !== "linked" && (
                                                <small className="factory-orders__warning">
                                                    <FiAlertTriangle />
                                                    {" Vinculação pendente"}
                                                </small>
                                            )}

                                        </article>

                                    )
                                })}

                                {!selected.length && (
                                    <Notice>
                                        Selecione os produtos
                                        que deseja comprar.
                                    </Notice>
                                )}

                            </div>

                            <Totals totals={totals} estimated />

                            <label className="factory-orders__notes">

                                <strong>Observações</strong>

                                <textarea
                                    rows={3}
                                    maxLength={2000}
                                    value={notes}
                                    disabled={disabled}
                                    placeholder="Observações internas do pedido"
                                    onChange={e =>
                                        setNotes(e.target.value)
                                    }
                                />

                            </label>

                            <Button
                                primary
                                disabled={
                                    disabled ||
                                    invalidSelection ||
                                    !selected.length
                                }
                                onClick={openReview}
                            >
                                {busy
                                    ? "Processando..."
                                                                            : editing
                                            ? "Revisar alterações"
                                            : "Revisar pedido"}
                            </Button>

                        </section>

                    </div>

                </>

            ))}

            {review && (

                <Popup
                    title="Revisar pedido à fábrica"
                    disabled={busy}
                    onClosePopup={() => {
                        if (!lock.current) {
                            setReview(null)
                        }
                    }}
                >

                    <div className="purchases-dialog">

                        {error && (
                            <Notice error>{error}</Notice>
                        )}

                        <OrderReview
                            preview={review.preview}
                            busy={busy}
                            onConfirm={confirmReview}
                            editing={Boolean(editing)}
                        />

                    </div>

                </Popup>

            )}

        </>
    )
}


function factoryOrderStatusLabel(order) {

    const labels = {

        draft: "Rascunho",

        sending: "Envio em andamento",

        send_uncertain: "Envio incerto",

        send_blocked: "Envio bloqueado",

        awaiting_receiving: "Aguardando recebimento",

        partially_received: "Recebimento parcial",

        awaiting_approval: "Aguardando aprovação",

        awaiting_stock: "Aguardando entrada no estoque",

        completed: "Concluído",

        cancelled: "Cancelado",

        unknown: "Situação indisponível"
    }

    if (order.status === "cancelled") {
        return labels.cancelled
    }

    if (Object.hasOwn(labels, order.displayStatus)) {

        return labels[order.displayStatus]
    }

    return order.dispatch?.status === "accepted"

        ? "Situação do recebimento indisponível"

        : orderStatusNames[order.status] ||
            "Situação indisponível"
}

