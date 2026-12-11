import { useState } from "react"
import { FiSearch } from "react-icons/fi"
import { money, percent, normalize } from "./factoryTemplateUtils"

export default function ProductTable({ products = [] }) {
    const [query, setQuery] = useState("")

    const search = normalize(query)

    const filtered = products.filter(product =>
        normalize(
            product.factoryCode + " " + product.description
        ).includes(search)
    )

    return (
        <div className="purchases__product-list">
            <label className="purchases__search">
                <FiSearch />
                <input
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder="Buscar nome ou código"
                />
            </label>

            <small>
                {filtered.length} de {products.length} produtos
            </small>

            <div className="purchases__table-scroll">
                <table className="purchases__table">
                    <thead>
                        <tr>
                            <th>Código</th>
                            <th>Produto</th>
                            <th>Un./eng.</th>
                            <th>Valor bruto</th>
                            <th>Desconto</th>
                            <th>Situação</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filtered.map(product => (
                            <tr key={product.factoryCode}>
                                <td>{product.factoryCode}</td>
                                <td>{product.description}</td>
                                <td>{product.unitsPerCrate}</td>
                                <td>
                                    {money(product.grossCratePriceInCents)}
                                </td>
                                <td>{percent(product.discountRate)}</td>
                                <td>
                                    {product.available
                                        ? "Disponível"
                                        : "Indisponível"}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>

                {!filtered.length && (
                    <p className="purchases__empty">
                        Nenhum produto encontrado.
                    </p>
                )}
            </div>
        </div>
    )
}
