import { useEffect, useRef, useState } from "react"
import { FiRefreshCw } from "react-icons/fi"
import purchasesApi from "../../../utils/purchasesApi"
import Popup from "../../Popup/Popup"
import Button from "../shared/PurchaseButton"
import Notice from "../shared/PurchaseNotice"
import OrderDetails from "./FactoryOrderDetails"
import FactoryRepeatOrderAction from "./FactoryRepeatOrderAction"
import FactoryDispatchHistoryLabel from "../email/FactoryDispatchHistoryLabel"
import FactoryOrderEmailDispatch from "../email/FactoryOrderEmailDispatch"
import FactoryReceivingPanel from "../receiving/FactoryReceivingPanel"
import FactoryWorkbookDownload from "../workbook/FactoryWorkbookDownload"
import {
    money,
    number,
    orderDate,
    factoryOrderStatusLabel
} from "./factoryOrderUtils"

export default function OrderHistory({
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
