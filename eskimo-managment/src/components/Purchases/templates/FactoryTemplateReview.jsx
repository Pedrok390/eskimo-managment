import { useState } from "react"
import Button from "../shared/PurchaseButton"
import Notice from "../shared/PurchaseNotice"
import Metrics from "./FactoryTemplateMetrics"
import ProductTable from "./FactoryTemplateProductTable"
import { fieldNames, valueLabel } from "./factoryTemplateUtils"

export default function Review({ review, busy, onActivate }) {

    const [confirmed, setConfirmed] = useState(false)
    const [tab, setTab] = useState("added")

    const comparison = review.comparison
    const summary = comparison.summary

    const sections = [
        ["added", "Novos", summary.addedProducts],
        ["removed", "Removidos", summary.removedProducts],
        ["changed", "Alterados", summary.changedProducts],
        ["relocated", "Deslocados", summary.relocatedProducts],
        ["technical", "Técnicos", summary.technicalChanges]
    ]

    return (
        <div className="purchases__review">

            <Notice>
                {review.firstActivation
                    ? "Primeiro modelo da fábrica. Revise os produtos antes de ativar."
                    : "Comparação da versão " +
                        review.previous?.version +
                        " com a versão " +
                        review.candidate.version + "."}
            </Notice>

            <Metrics summary={review.candidate.summary} />

            <div className="purchases__metrics">
                {sections.map(([key, label, count]) => (
                    <article
                        key={key}
                        className="purchases__metric"
                    >
                        <span>{label}</span>
                        <strong>{count}</strong>
                    </article>
                ))}
            </div>

            {comparison.templateChanges?.protectionChanged && (
                <Notice>Os intervalos protegidos foram alterados.</Notice>
            )}

            {comparison.templateChanges?.discountStructureChanged && (
                <Notice>A estrutura de descontos foi alterada.</Notice>
            )}

            <nav className="purchases__tabs">
                {sections.map(([key, label, count]) => (
                    <button
                        type="button"
                        key={key}
                        disabled={busy}
                        className={tab === key ? "is-active" : ""}
                        onClick={() => setTab(key)}
                    >
                        {label} ({count})
                    </button>
                ))}
            </nav>

            {["added", "removed"].includes(tab) && (
                <ProductTable
                    key={tab}
                    products={comparison[tab]}
                />
            )}

            {tab === "changed" && (
                <div className="purchases__change-list">
                    {comparison.changed.map(product => (
                        <article
                            key={product.factoryCode}
                            className="purchases__change"
                        >
                            <strong>
                                {product.factoryCode} — {product.description}
                            </strong>

                            {product.changes.map(change => (
                                <div key={change.field}>
                                    <span>
                                        {fieldNames[change.field] || change.field}
                                    </span>
                                    <del>
                                        {valueLabel(change.field, change.before)}
                                    </del>
                                    <strong>
                                        {valueLabel(change.field, change.after)}
                                    </strong>
                                </div>
                            ))}
                        </article>
                    ))}

                    {!comparison.changed.length && (
                        <p>Nenhuma alteração comercial.</p>
                    )}
                </div>
            )}

            {tab === "relocated" && (
                <div className="purchases__change-list">
                    {comparison.relocated.map(product => (
                        <article
                            className="purchases__change"
                            key={product.factoryCode}
                        >
                            <strong>
                                {product.factoryCode} — {product.description}
                            </strong>
                            <p>{product.before} → {product.after}</p>
                        </article>
                    ))}
                    {!comparison.relocated.length && (
                        <p>Nenhum produto deslocado.</p>
                    )}
                </div>
            )}

            {tab === "technical" && (
                <div className="purchases__change-list">
                    {comparison.technical.map(product => (
                        <article
                            className="purchases__change"
                            key={product.factoryCode}
                        >
                            <strong>Código {product.factoryCode}</strong>
                            <p>
                                {product.fields.map(field =>
                                    fieldNames[field] || field
                                ).join(", ")}
                            </p>
                        </article>
                    ))}

                    {!comparison.technical.length && (
                        <p>Nenhuma alteração técnica.</p>
                    )}
                </div>
            )}

            {review.canActivate ? (
                <>
                    <label className="purchases__confirmation">
                        <input
                            type="checkbox"
                            disabled={busy}
                            checked={confirmed}
                            onChange={e => setConfirmed(e.target.checked)}
                        />
                        Revisei o modelo e confirmo sua ativação.
                    </label>

                    <small>
                        A ativação não altera o estoque nem o
                        preço de venda dos produtos.
                    </small>

                    <div className="purchases__actions">
                        <Button
                            primary
                            disabled={!confirmed || busy}
                            onClick={onActivate}
                        >
                            {busy ? "Ativando..." : "Ativar modelo"}
                        </Button>
                    </div>
                </>
            ) : (
                <Notice>
                    Este modelo não está disponível para ativação.
                </Notice>
            )}
        </div>
    )
}
