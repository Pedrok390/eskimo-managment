import {
    useEffect,
    useRef,
    useState
} from "react"

import {
    getFactoryOrderEmailStatus,
    previewFactoryOrderEmail,
    sendFactoryOrderEmail,
    refreshFactoryOrderEmailDelivery
} from "../../../utils/purchasesApi"

import { factoryDeliveryLabel } from "./factoryDeliveryUtils"

export default function FactoryOrderEmailDispatch({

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
