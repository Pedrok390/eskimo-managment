import { useState } from "react"
import { FiSearch, FiCheckCircle, FiPackage } from "react-icons/fi"
import Button from "../shared/PurchaseButton"
import Notice from "../shared/PurchaseNotice"
import { normalize } from "./factoryMappingUtils"

export default function ProductPicker({
    catalog,
    selectedId,
    onSelect,
    disabled
}) {
    const [query, setQuery] = useState("")
    const [page, setPage] = useState(0)

    const search = normalize(query)

    const filtered = catalog.filter(item =>
        normalize(
            item.name + " " + item.category
        ).includes(search)
    )

    const size = 30

    const lastPage = Math.max(
        0,
        Math.ceil(filtered.length / size) - 1
    )

    const currentPage = Math.min(page, lastPage)

    const visible = filtered.slice(
        currentPage * size,
        (currentPage + 1) * size
    )

    return (
        <section className="factory-mappings__picker">

            <label className="purchases__search">

                <FiSearch />

                <input
                    value={query}
                    disabled={disabled}
                    placeholder="Buscar nome ou categoria"
                    aria-label="Buscar produto interno"
                    onChange={e => {
                        setQuery(e.target.value)
                        setPage(0)
                    }}
                />

            </label>

            <small>
                {filtered.length} produtos encontrados
            </small>

            <div className="factory-mappings__picker-list">

                {visible.map(item => (

                    <button
                        type="button"
                        key={item.storeProductId}
                        disabled={disabled}
                        aria-pressed={
                            selectedId === item.storeProductId
                        }
                        className={
                            "factory-mappings__option" +
                            (
                                selectedId === item.storeProductId
                                    ? " is-selected"
                                    : ""
                            )
                        }
                        onClick={() =>
                            onSelect(item.storeProductId)
                        }
                    >

                        <div>
                            <strong>{item.name}</strong>

                            <small>
                                {item.category}
                                {!item.available
                                    ? " — Inativo na loja"
                                    : ""}
                            </small>
                        </div>

                        {selectedId === item.storeProductId
                            ? <FiCheckCircle />
                            : <FiPackage />}

                    </button>

                ))}

                {!visible.length && (
                    <Notice>
                        Nenhum produto interno encontrado.
                    </Notice>
                )}

            </div>

            {filtered.length > size && (

                <div className="factory-mappings__pagination">

                    <Button
                        disabled={
                            disabled ||
                            currentPage === 0
                        }
                        onClick={() =>
                            setPage(currentPage - 1)
                        }
                    >
                        Anterior
                    </Button>

                    <small>
                        Página {currentPage + 1}
                        {" de "}
                        {lastPage + 1}
                    </small>

                    <Button
                        disabled={
                            disabled ||
                            currentPage === lastPage
                        }
                        onClick={() =>
                            setPage(currentPage + 1)
                        }
                    >
                        Próxima
                    </Button>

                </div>

            )}

        </section>
    )
}
