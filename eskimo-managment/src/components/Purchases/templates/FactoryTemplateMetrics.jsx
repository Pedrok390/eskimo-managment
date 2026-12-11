export default function Metrics({ summary }) {
    if (!summary) return null

    return (
        <section className="purchases__metrics">
            {[
                ["Total de produtos", summary.totalProducts],
                ["Disponíveis", summary.availableProducts],
                ["Indisponíveis", summary.unavailableProducts],
                ["Esgotados", summary.soldOutProducts]
            ].map(([label, value]) => (
                <article
                    className="purchases__metric"
                    key={label}
                >
                    <span>{label}</span>
                    <strong>{value ?? "—"}</strong>
                </article>
            ))}
        </section>
    )
}
