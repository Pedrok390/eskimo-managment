import { useState } from "react"
import Button from "../shared/PurchaseButton"
import Notice from "../shared/PurchaseNotice"

export default function UnlinkForm({
    item,
    busy,
    onSave,
    onClose
}) {

    const [confirmed, setConfirmed] = useState(false)

    return (
        <div className="factory-mappings__form">

            <Notice>
                A vinculação do produto abaixo será
                desativada. Nenhum produto do catálogo
                será excluído e o estoque permanecerá
                inalterado.
            </Notice>

            <h3>{item.factoryProduct.description}</h3>

            <p>
                Produto interno:
                {" "}
                {item.internalProduct?.name ||
                    "Cadastro não encontrado"}
            </p>

            <label className="purchases__confirmation">

                <input
                    type="checkbox"
                    checked={confirmed}
                    disabled={busy}
                    onChange={e =>
                        setConfirmed(e.target.checked)
                    }
                />

                Confirmo a desativação da vinculação.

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
                    disabled={busy || !confirmed}
                    onClick={() =>
                        onSave({ action: "unlink" })
                    }
                >
                    {busy
                        ? "Salvando..."
                        : "Desativar vinculação"}
                </Button>

            </div>
        </div>
    )
}
