import { useState } from "react"
import Button from "../shared/PurchaseButton"
import Notice from "../shared/PurchaseNotice"
import Totals from "./FactoryOrderTotals"
import {
    money,
    number,
    orderDate,
    mappingStatusNames,
    factoryOrderStatusLabel
} from "./factoryOrderUtils"

export default function OrderDetails({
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
