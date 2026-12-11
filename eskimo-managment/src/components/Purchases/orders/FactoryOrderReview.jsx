import { useState } from "react"
import Button from "../shared/PurchaseButton"
import Notice from "../shared/PurchaseNotice"
import Totals from "./FactoryOrderTotals"
import { money, number } from "./factoryOrderUtils"

export default function OrderReview({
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
