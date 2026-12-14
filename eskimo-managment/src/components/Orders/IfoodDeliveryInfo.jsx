import { useEffect, useRef, useState } from "react"

import api from "../../utils/api"

// =====================================
// STATUS DA SOLICITAÇÃO
// =====================================

const attemptLabels = {

    not_requested: "Nenhuma entrega iFood solicitada",

    dispatching: "Solicitação em processamento",

    accepted: "Solicitação aceita pelo iFood",

    needs_review: "Solicitação precisa de revisão"
}

const eventLabels = {

    placed: "Pedido registrado",

    confirmed: "Pedido confirmado",

    assigned: "Entregador atribuído",

    dispatched: "Entrega despachada",

    delivered: "Entrega concluída",

    cancelled: "Entrega cancelada",

    canceled: "Entrega cancelada"
}

function formatFee(cents) {

    return (cents / 100).toLocaleString(

        "pt-BR",

        {
            style: "currency",
            currency: "BRL"
        }
    )
}

// =====================================
// CONSULTA ADMINISTRATIVA
// =====================================

export default function IfoodDeliveryInfo({

    orderId

}) {

    const [result, setResult] =
        useState(null)

    const [loading, setLoading] =
        useState(false)

    const [error, setError] =
        useState("")

    const requestRef =
        useRef(null)

    useEffect(() => {

        return () => {

            requestRef.current?.abort()
        }

    }, [])

    async function refresh() {

        if (requestRef.current) {

            return
        }

        const controller =
            new AbortController()

        requestRef.current =
            controller

        setLoading(true)

        setError("")

        setResult(null)

        try {

            const data =
                await api.getIfoodManagementStatus(

                    orderId,

                    controller.signal
                )

            if (controller.signal.aborted) {

                return
            }

            if (

                data?.orderId !== String(orderId) ||

                data.provider !== "ifood" ||

                data.environment !== "test" ||

                data.dispatchEnabled !== false ||

                data.cancellationEnabled !== false

            ) {

                throw new Error(
                    "Resposta incompatível com a homologação."
                )
            }

            setResult(data)

        } catch {

            if (!controller.signal.aborted) {

                setError(

                    "Consulta iFood indisponível. " +

                    "Verifique o ambiente de homologação."
                )
            }

        } finally {

            if (!controller.signal.aborted) {

                setLoading(false)
            }

            if (requestRef.current === controller) {

                requestRef.current = null
            }
        }
    }

    return (

        <section className="order-workspace__section online-order__section">

            <h3>iFood Sob Demanda</h3>

            <p>Homologação — somente consulta</p>

            <button

                type="button"

                className="online-orders__refresh"

                disabled={loading}

                onClick={refresh}

            >

                {loading

                    ? "Consultando..."

                    : "Consultar situação iFood"}

            </button>

            {error && (

                <p role="alert">

                    {error}

                </p>
            )}

            {result && (

                <div aria-live="polite">

                    <p>

                        <strong>Situação: </strong>

                        {Object.hasOwn(
                            attemptLabels,
                            result.status
                        )

                            ? attemptLabels[result.status]

                            : "Situação não reconhecida"}

                    </p>

                    {Number.isSafeInteger(
                        result.feeInCents
                    ) && (

                        <p>

                            <strong>Frete registrado: </strong>

                            {formatFee(
                                result.feeInCents
                            )}

                        </p>
                    )}

                    {result.projection && (

                        <p>

                            <strong>Estado da entrega: </strong>

                            {Object.hasOwn(
                                eventLabels,
                                result.projection.status
                            )

                                ? eventLabels[
                                    result.projection.status
                                ]

                                : "Estado não reconhecido"}

                        </p>
                    )}

                    {result.status === "accepted" &&
                        !result.projection && (

                        <p>

                            Aguardando eventos do iFood.

                        </p>
                    )}

                    {result.reviewRequired && (

                        <p role="alert">

                            Entrega precisa de revisão.

                            Não solicite outro entregador.

                        </p>
                    )}

                </div>
            )}

            <p>

                Contratação e cancelamento bloqueados.

            </p>

        </section>
    )
}