import { money, number } from "./factoryOrderUtils"

export default function Totals({ totals, estimated = false }) {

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
