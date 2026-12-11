import { FiMinus, FiPlus } from "react-icons/fi"
import { MAX_CRATES } from "./factoryOrderCreationUtils"

export default function Quantity({
    value,
    onChange,
    disabled,
    name
}) {

    const current = Number(value || 0)

    return (
        <div className="factory-orders__quantity">

            <button
                type="button"
                aria-label={"Diminuir " + name}
                disabled={disabled || current <= 0}
                onClick={() =>
                    onChange(String(
                        Math.max(0, current - 1)
                    ))
                }
            >
                <FiMinus />
            </button>

            <input
                type="text"
                inputMode="numeric"
                aria-label={"Engradados de " + name}
                value={value ?? "0"}
                disabled={disabled}
                onFocus={e => e.target.select()}
                onChange={e => {
                    const text = e.target.value

                    if (
                        /^\d{0,5}$/.test(text) &&
                        Number(text) <= MAX_CRATES
                    ) {
                        onChange(text)
                    }
                }}
                onBlur={() => {
                    if (!value) {
                        onChange("0")
                    }
                }}
            />

            <button
                type="button"
                aria-label={"Aumentar " + name}
                disabled={
                    disabled ||
                    current >= MAX_CRATES
                }
                onClick={() =>
                    onChange(String(
                        Math.min(
                            MAX_CRATES,
                            current + 1
                        )
                    ))
                }
            >
                <FiPlus />
            </button>

        </div>
    )
}
