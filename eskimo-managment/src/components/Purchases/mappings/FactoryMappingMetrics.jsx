import { formatNumber } from "./factoryMappingUtils"

export default function MappingMetrics({ summary }) {
    return (
        <section className="purchases__metrics">

            {[
                ["Produtos da fábrica",
                    summary.totalProducts],

                ["Vinculados",
                    summary.linkedProducts],

                ["Sem vinculação",
                    summary.unlinkedProducts],

                ["Em revisão",
                    summary.reviewProducts]
            ].map(([label, value]) => (

                <article
                    className="purchases__metric"
                    key={label}
                >
                    <span>{label}</span>

                    <strong>
                        {formatNumber(value)}
                    </strong>
                </article>

            ))}
        </section>
    )
}
