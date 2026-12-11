import Quantity from "./FactoryOrderQuantity"
import { money, number } from "./factoryOrderUtils"

export default function ProductRow({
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
