import OrderActionPortal from "./OrderActionPortal"
import { useEffect, useRef, useState } from "react"

import api from "../../utils/api"

const statusLabels = {

    ASSIGNING_DRIVER:
        "Procurando entregador",

    ON_GOING:
        "Entregador encontrado",

    PICKED_UP:
        "Pedido coletado",

    COMPLETED:
        "Entrega concluída",

    CANCELED:
        "Entrega cancelada",

    REJECTED:
        "Entrega rejeitada",

    EXPIRED:
        "Busca expirada"
}

function formatMoney(cents) {

    if (!Number.isSafeInteger(cents)) {

        return "—"
    }

    return (cents / 100).toLocaleString(

        "pt-BR",

        {

            style: "currency",

            currency: "BRL"
        }
    )
}

export default function LalamoveDeliveryInfo({ actionTarget, deliveryInTransit,

    orderId

}) {

    const [data, setData] = useState(null)

    const [busy, setBusy] = useState(false)

    const [error, setError] = useState("")

    const [localStale, setLocalStale] = useState(false)

    const [clock, setClock] = useState(Date.now())

    const locked = useRef(false)

    const mounted = useRef(false)

    async function execute(dispatch = false) {

        if (locked.current) return

        locked.current = true

        setBusy(true)

        setError("")

        try {

            const result = dispatch === "cancel"

                ? await api.cancelLalamoveManagementDelivery(
                    orderId
                )

                : dispatch === "sync"

                ? await api.refreshLalamoveManagementDelivery(
                    orderId
                )

                : dispatch

                ? await api.requestLalamoveManagementDelivery(
                    orderId
                )

                : await api.getLalamoveManagementDelivery(
                    orderId
                )

            if (mounted.current) {

                setData(result)

                setLocalStale(false)

                // Atualizar permissoes apos
                // contratacao ou sincronizacao.

                if (dispatch === true || dispatch === "sync") {

                    const current =
                        await api.getLalamoveManagementDelivery(
                            orderId
                        )

                    if (mounted.current) {

                        setData(current)
                    }
                }
            }

        } catch (failure) {

            if (mounted.current) {

                setData(null)

                setError(

                    dispatch === "cancel"

                        ? "Cancelamento não confirmado. " +
                          "Consulte a situação. " +
                          "Não solicite outro entregador."

                        : dispatch === true

                        ? "Não foi possível confirmar a contratação. " +
                          "Consulte a situação antes de tentar novamente."

                        : failure.message ||
                          "Consulta Lalamove indisponível."
                )
            }

        } finally {

            locked.current = false

            if (mounted.current) {

                setBusy(false)
            }
        }
    }

    useEffect(() => {

        mounted.current = true

        execute()

        return () => {

            mounted.current = false
        }

    }, [orderId])

    function requestCancellation() {

        if (

            busy ||

            locked.current ||

            !data?.canCancel ||

            data.delivery?.cancellationState

        ) {

            return
        }

        if (window.confirm(

            "Deseja cancelar a entrega Lalamove? " +

            "O pagamento do cliente não será estornado. " +

            "O pedido ficará aguardando revisão."

        )) {

            execute("cancel")
        }
    }

    function requestDelivery() {

        if (

            busy ||

            locked.current ||

            !data?.canDispatch

        ) {

            return
        }

        if (window.confirm(

            "Os produtos estão prontos para coleta? " +

            "Deseja solicitar uma entrega Lalamove no Sandbox?"

        )) {

            execute(true)
        }
    }

    useEffect(() => {

        const timer = setInterval(

            () => setClock(Date.now()),

            15000
        )

        return () => clearInterval(timer)

    }, [])

    const delivery = data?.delivery

    const startedAt = delivery?.dispatchStartedAt

        ? new Date(
            delivery.dispatchStartedAt
        ).getTime()

        : NaN

    const waitingMinutes =

        delivery?.providerStatus ===
            "ASSIGNING_DRIVER" &&

        delivery.status === "registered" &&

        Number.isFinite(startedAt) &&

        clock >= startedAt

            ? Math.floor(
                (clock - startedAt) / 60000
            )

            : null

    const canSync = Boolean(

        delivery?.providerDeliveryId &&

        delivery.status !== "dispatching"
    )

    const terminal = [

        "COMPLETED",

        "CANCELED",

        "REJECTED",

        "EXPIRED"

    ].includes(delivery?.providerStatus)

    const shouldPoll = Boolean(

        data && !terminal
    )

    // Consultar somente o registro local.
    // O navegador nao consulta diretamente a Lalamove.

    useEffect(() => {

        if (!shouldPoll) return

        let active = true

        async function refreshLocal() {

            if (

                !active ||

                !mounted.current ||

                locked.current

            ) {

                return
            }

            locked.current = true

            try {

                const current =
                    await api.getLalamoveManagementDelivery(
                        orderId
                    )

                if (active && mounted.current) {

                    setData(current)

                    setLocalStale(false)
                }

            } catch {

                if (active && mounted.current) {

                    // Preservar a ultima informacao conhecida.
                    // Desabilitar novas operacoes ate confirmar.

                    setLocalStale(true)

                    setData(previous => previous

                        ? {

                            ...previous,

                            canDispatch: false,

                            canCancel: false
                        }

                        : previous
                    )
                }

            } finally {

                locked.current = false
            }
        }

        const timer = setInterval(

            refreshLocal,

            15000
        )

        return () => {

            active = false

            clearInterval(timer)
        }

    }, [orderId, shouldPoll])

    const lastProviderSync =

        delivery?.lastSyncedAt

            ? new Date(
                delivery.lastSyncedAt
            ).getTime()

            : NaN

    const providerStale = Boolean(

        delivery?.providerDeliveryId &&

        !terminal &&

        (

            !Number.isFinite(lastProviderSync) ||

            clock - lastProviderSync >= 90000
        )
    )

    return (

        <section className="order-workspace__section">

            <h3>Lalamove</h3>

            <p className="online-order__notice">

                Ambiente de teste · LalaGo · Bolsa térmica

            </p>

            {(localStale || providerStale) && (

                <p

                    role="status"

                    className="online-order__warning"

                >

                    {localStale

                        ? "Não foi possível atualizar o registro local. "

                        : "A última consulta à transportadora está desatualizada. "}

                    A situação exibida pode não ser a atual.

                </p>
            )}

            {error && (

                <p role="alert"
                    className="online-order__warning">

                    {error}

                </p>
            )}

            {delivery && (

                <>

                    <p>

                        <strong>Situação: </strong>

                        {delivery.status === "needs_review"

                            ? "Contratação exige revisão"

                            : delivery.status === "dispatching"

                                ? "Contratação em processamento"

                                : statusLabels[delivery.providerStatus] ||
                                  delivery.providerStatus ||
                                  "Aguardando atualização"}

                    </p>

                    {["ON_GOING", "PICKED_UP"]
                        .includes(delivery.providerStatus) &&

                        delivery.status === "registered" && (

                            <div className="online-order__notice online-order__lalamove-courier">

                                <h4>Entregador</h4>

                                <p>

                                    <strong>Nome: </strong>

                                    {delivery.courier?.name ||

                                        "Aguardando informação"}

                                </p>

                                <p>

                                    <strong>Placa: </strong>

                                    {delivery.courier?.vehicleLicensePlate ||

                                        "Ainda não disponibilizada"}

                                </p>

                                {delivery.courier?.observedAt && (

                                    <p>

                                        Atualizado em:{" "}

                                        {new Date(

                                            delivery.courier.observedAt

                                        ).toLocaleString("pt-BR")}

                                    </p>
                                )}

                            </div>
                        )}

                    {waitingMinutes !== null && (

                        <div

                            className={

                                waitingMinutes >= 5

                                    ? "online-order__warning"

                                    : "online-order__notice"
                            }

                            role="status"

                        >

                            <strong>

                                {waitingMinutes >= 10

                                    ? "Atenção: demora crítica"

                                    : waitingMinutes >= 5

                                        ? "Atenção: busca demorada"

                                        : "Aguardando entregador"}

                            </strong>

                            <p>

                                Tempo desde a solicitação:{" "}

                                {waitingMinutes} min.

                            </p>

                            {waitingMinutes >= 5 && (

                                <p>

                                    Consulte a situação na Lalamove.

                                    Não solicite outro entregador

                                    sem confirmar o estado atual.

                                </p>
                            )}

                        </div>
                    )}

                    {delivery.lastSyncedAt && (

                        <p className="online-order__notice">

                            Última consulta à transportadora:{" "}

                            {new Date(
                                delivery.lastSyncedAt
                            ).toLocaleString("pt-BR")}

                        </p>
                    )}

                    {canSync && (

                        <OrderActionPortal target={actionTarget} completionCheck={deliveryInTransit}>
<button

                            type="button"

                            className="online-order__button"

                            disabled={busy}

                            onClick={() => execute("sync")}

                        >

                            {busy

                                ? "Consultando..."

                                : "Atualizar situação na Lalamove"}

                        </button>
</OrderActionPortal>
                    )}

                    {delivery.cancellationState ===
                        "confirmed" && (

                        <p className="online-order__warning"
                            role="status">

                            Cancelamento confirmado pela Lalamove.

                            O pagamento permanece registrado.

                            Verifique o atendimento do cliente.

                        </p>
                    )}

                    {delivery.cancellationState ===
                        "pending_review" && (

                        <p className="online-order__warning"
                            role="alert">

                            Cancelamento aguardando confirmação.

                            Consulte a situação na transportadora.

                            Não solicite outro entregador.

                        </p>
                    )}

                    {data?.canCancel &&
                        !delivery.cancellationState && (

                            <button

                                type="button"

                                className="online-order__secondary"

                                disabled={busy}

                                onClick={requestCancellation}

                            >

                                Cancelar entrega Lalamove

                            </button>
                        )}



                    {delivery.providerDeliveryId && (

                        <p>

                            <strong>Identificador: </strong>

                            {delivery.providerDeliveryId}

                        </p>
                    )}





                    {(delivery.status === "needs_review" ||

                      delivery.status === "dispatching") && (

                        <p className="online-order__warning">

                            Não solicite outro entregador enquanto

                            a contratação não for esclarecida.

                        </p>
                    )}

                </>
            )}

            {data && !delivery && !data.canDispatch && (

                <p className="online-order__notice">

                    Solicitação de entrega indisponível.

                </p>
            )}

            {data?.canDispatch && !delivery && (

                <OrderActionPortal target={actionTarget}>
<button

                    type="button"

                    className="online-order__button"

                    disabled={busy}

                    onClick={requestDelivery}

                >

                    {busy

                        ? "Solicitando..."

                        : "Solicitar entregador — Lalamove"}

                </button>
</OrderActionPortal>
            )}

            <button

                type="button"

                className="online-order__secondary"

                disabled={busy}

                onClick={() => execute(false)}

            >

                {busy

                    ? "Consultando..."

                    : "Consultar registro da entrega"}

            </button>

        </section>
    )
}
