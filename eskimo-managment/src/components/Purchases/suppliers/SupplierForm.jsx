import { useState } from "react"
import Button from "../shared/PurchaseButton"

export default function SupplierForm({ supplier, onSave, busy }) {

    const [data, setData] = useState({
        name: supplier?.name || "",
        type: supplier?.type || "factory",
        legalName: supplier?.legalName || "",
        document: supplier?.document || "",
        contactName: supplier?.contactName || "",
        phone: supplier?.phone || "",
        email: supplier?.email || "",
        notes: supplier?.notes || "",
        active: supplier?.active ?? true
    })

    function update(field, value) {
        setData(old => ({
            ...old,
            [field]: value
        }))
    }

    return (
        <form
            className="purchases__form"
            onSubmit={e => {
                e.preventDefault()
                onSave(data)
            }}
        >
            {[
                ["name", "Nome do fornecedor", 150],
                ["legalName", "Razão social", 200],
                ["document", "CPF/CNPJ", 40],
                ["contactName", "Responsável", 150],
                ["phone", "Telefone", 40],
                ["email", "E-mail de contato", 254]
            ].map(([field, label, max]) => (
                <label key={field}>
                    <span>{label}</span>
                    <input
                        type={field === "email" ? "email" : "text"}
                        value={data[field]}
                        maxLength={max}
                        required={field === "name"}
                        disabled={busy}
                        onChange={e => update(field, e.target.value)}
                    />
                </label>
            ))}

            <label>
                <span>Tipo de fornecedor</span>
                <select
                    disabled={busy || Boolean(supplier)}
                    value={data.type}
                    onChange={e => update("type", e.target.value)}
                >
                    <option value="factory">Fábrica</option>
                    <option value="other">Outro fornecedor</option>
                </select>
            </label>

            <label>
                <span>Situação</span>
                <select
                    disabled={busy}
                    value={String(data.active)}
                    onChange={e =>
                        update("active", e.target.value === "true")
                    }
                >
                    <option value="true">Ativo</option>
                    <option value="false">Inativo</option>
                </select>
            </label>

            <label className="purchases__full">
                <span>Observações</span>
                <textarea
                    rows={3}
                    maxLength={1000}
                    disabled={busy}
                    value={data.notes}
                    onChange={e => update("notes", e.target.value)}
                />
            </label>

            <div className="purchases__actions purchases__full">
                <Button primary type="submit" disabled={busy}>
                    {busy ? "Salvando..." : "Salvar fornecedor"}
                </Button>
            </div>
        </form>
    )
}
