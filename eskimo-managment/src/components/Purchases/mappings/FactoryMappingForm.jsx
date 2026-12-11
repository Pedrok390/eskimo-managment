import { useState } from "react"
import { FiLink } from "react-icons/fi"
import Button from "../shared/PurchaseButton"
import Notice from "../shared/PurchaseNotice"
import ProductPicker from "./FactoryProductPicker"
import FactoryLinkedCostPreview from "./FactoryLinkedCostPreview"
import { issueNames, formatNumber } from "./factoryMappingUtils"

export default function MappingForm({
    item,
    catalog,
    busy,
    onSave,
    onClose,
    onCreateProduct,
    preselectedId = ""
}) {

    const product = item.factoryProduct

    const existing =
        item.mapping?.active
            ? item.mapping
            : null

    const packagingChanged =
        item.issues.includes("packaging_changed")

    const [selectedId, setSelectedId] = useState(
        preselectedId ||
        (
            existing
                ? item.internalProduct?.storeProductId || ""
                : ""
        )
    )

    const [quantity, setQuantity] = useState(
        preselectedId
            ? String(product.unitsPerCrate)
            : packagingChanged
                ? ""
                : String(
                    existing?.stockUnitsPerCrate ??
                    product.unitsPerCrate
                )
    )

    const [confirmed, setConfirmed] = useState(false)

    const selected = catalog.find(
        entry => entry.storeProductId === selectedId
    )

    const numericQuantity = Number(quantity)

    const validQuantity =
        /^\d+$/.test(quantity) &&
        Number.isSafeInteger(numericQuantity) &&
        numericQuantity >= 1 &&
        numericQuantity <= 100000

    const canSave = Boolean(
        selected &&
        validQuantity &&
        confirmed &&
        !busy
    )

    function selectProduct(id) {

        if (id !== selectedId) {
            setSelectedId(id)

            setQuantity(
                String(product.unitsPerCrate)
            )

            setConfirmed(false)
        }
    }

    return (
        <form
            className="factory-mappings__form"
            onSubmit={e => {
                e.preventDefault()

                if (!canSave) return

                onSave({
                    action: "link",

                    storeProductId: selectedId,

                    stockUnitsPerCrate:
                        numericQuantity
                })
            }}
        >

            <div className="factory-mappings__source">

                <small>
                    Produto da fábrica · {product.factoryCode}
                </small>

                <h3>{product.description}</h3>

                <p>
                    {formatNumber(product.unitsPerCrate)}
                    {" unidades por engradado"}
                </p>

            </div>

            {item.issues.length > 0 && (

                <Notice error>
                    {item.issues.map(issue => (
                        <p key={issue}>
                            {issueNames[issue] || issue}
                        </p>
                    ))}
                </Notice>

            )}

            {existing && (

                <Notice>
                    Conversão anteriormente confirmada:
                    {" "}
                    {formatNumber(existing.stockUnitsPerCrate)}
                    {" unidades de estoque por engradado."}
                </Notice>

            )}

            {item.suggestions.length > 0 && (

                <section className="factory-mappings__suggestions">

                    <h3>Sugestões do sistema</h3>

                    <small>
                        Compare o sabor, o tipo e a embalagem.
                        A pontuação indica apenas similaridade textual.
                    </small>

                    {item.suggestions.map(suggestion => (

                        <button
                            type="button"
                            key={suggestion.storeProductId}
                            disabled={busy}
                            aria-pressed={
                                selectedId === suggestion.storeProductId
                            }
                            className={
                                "factory-mappings__option" +
                                (
                                    selectedId === suggestion.storeProductId
                                        ? " is-selected"
                                        : ""
                                )
                            }
                            onClick={() =>
                                selectProduct(
                                    suggestion.storeProductId
                                )
                            }
                        >

                            <div>
                                <strong>{suggestion.name}</strong>

                                <small>
                                    {suggestion.category}
                                    {!suggestion.available
                                        ? " — Inativo na loja"
                                        : ""}
                                </small>
                            </div>

                            <span>
                                {suggestion.score}/100
                            </span>

                        </button>

                    ))}

                </section>

            )}

            <h3>Selecionar produto manualmente</h3>

            <ProductPicker
                catalog={catalog}
                selectedId={selectedId}
                onSelect={selectProduct}
                disabled={busy}
            />

            <section className="factory-mappings__create-product">

                <div>
                    <strong>Produto ainda não cadastrado?</strong>

                    <small>
                        Pesquise primeiro o catálogo para evitar
                        cadastros duplicados.
                    </small>
                </div>

                <Button
                    disabled={busy}
                    onClick={onCreateProduct}
                >
                    + Cadastrar novo produto
                </Button>

            </section>

            {selected && (

                <section className="factory-mappings__conversion">

                    <FactoryLinkedCostPreview

                        product={product}

                        quantity={quantity}

                    />



                    <small>Produto selecionado</small>

                    <h3>{selected.name}</h3>

                    <p>{selected.category}</p>

                    {!selected.available && (
                        <Notice>
                            Este produto está inativo na loja.
                            A vinculação não irá reativá-lo.
                        </Notice>
                    )}

                    <label>
                        <strong>
                            Unidades de estoque por engradado
                        </strong>

                        <input
                            type="number"
                            min="1"
                            max="100000"
                            step="1"
                            required
                            value={quantity}
                            disabled={busy}
                            onChange={e => {
                                setQuantity(e.target.value)
                                setConfirmed(false)
                            }}
                        />
                    </label>

                    <Button
                        disabled={busy}
                        onClick={() => {
                            setQuantity(
                                String(product.unitsPerCrate)
                            )

                            setConfirmed(false)
                        }}
                    >
                        Usar quantidade da fábrica
                    </Button>

                    {validQuantity && (

                        <div className="factory-mappings__equation">

                            <div>
                                <strong>1</strong>
                                <small>Engradado</small>
                            </div>

                            <FiLink />

                            <div>
                                <strong>
                                    {formatNumber(numericQuantity)}
                                </strong>
                                <small>Unidades no estoque</small>
                            </div>

                        </div>

                    )}

                    <small>
                        Informe quantas unidades do produto
                        interno correspondem a um engradado
                        da fábrica.
                    </small>

                </section>

            )}

            <label className="purchases__confirmation">

                <input
                    type="checkbox"
                    checked={confirmed}
                    disabled={
                        busy ||
                        !selected ||
                        !validQuantity
                    }
                    onChange={e =>
                        setConfirmed(e.target.checked)
                    }
                />

                Confirmo que o produto e a conversão
                de unidades estão corretos.

            </label>

            <div className="purchases__actions">

                <Button
                    disabled={busy}
                    onClick={onClose}
                >
                    Cancelar
                </Button>

                <Button
                    primary
                    type="submit"
                    disabled={!canSave}
                >
                    {busy
                        ? "Salvando..."
                        : "Confirmar vinculação"}
                </Button>

            </div>

        </form>
    )
}
