import { previewFactoryLinkedCost } from "./factoryMappingUtils"

export default function FactoryLinkedCostPreview({

    product,
    quantity

}) {

    const result =
        previewFactoryLinkedCost(
            product,
            quantity
        )

    function format(value) {

        return value.toLocaleString("pt-BR", {

            style: "currency",

            currency: "BRL"
        })
    }

    if (!result) {

        return (

            <div className="factory-linked-cost">

                <strong>
                    Custo unitário
                </strong>

                <small>
                    Informe uma quantidade de unidades válida
                    para calcular o custo.
                </small>

            </div>
        )
    }

    return (

        <div className="factory-linked-cost">

            <strong>
                Custo automático pela fábrica
            </strong>

            <div className="factory-linked-cost__line">

                <span>Preço bruto do engradado</span>

                <strong>
                    {format(result.gross)}
                </strong>

            </div>

            <div className="factory-linked-cost__line">

                <span>Desconto da fábrica</span>

                <strong>

                    {(result.rate * 100)
                        .toLocaleString("pt-BR")}%

                </strong>

            </div>

            <div className="factory-linked-cost__line">

                <span>Preço líquido do engradado</span>

                <strong>
                    {format(result.net)}
                </strong>

            </div>

            <div className="factory-linked-cost__line">

                <span>Unidades internas</span>

                <strong>
                    {result.units.toLocaleString("pt-BR")}
                </strong>

            </div>

            <div className="factory-linked-cost__result">

                <small>
                    Custo unitário calculado
                </small>

                <strong>
                    {format(result.cost)}
                </strong>

            </div>

            <small>

                O custo individual será atualizado ao
                confirmar a vinculação.

                O preço de venda e o estoque permanecerão
                inalterados.

            </small>

        </div>
    )
}
