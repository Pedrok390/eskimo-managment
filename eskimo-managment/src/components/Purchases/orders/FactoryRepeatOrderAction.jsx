import { useRef, useState } from "react"

export default function FactoryRepeatOrderAction({

    order,

    disabled,

    onRepeat

}) {

    const [error, setError] =
        useState("")

    const clicked =
        useRef(false)

    function handleRepeat() {

        if (
            disabled ||
            clicked.current
        ) return

        clicked.current = true

        setError("")

        try {

            onRepeat()

        } catch (error) {

            setError(

                error.message ||

                "Não foi possível repetir o pedido."
            )

        } finally {

            clicked.current = false
        }
    }

    return (

        <section className="factory-dispatch__panel">

            <strong>
                Repetir pedido anterior
            </strong>

            <p>

                Utilize os produtos e as quantidades
                deste pedido para montar uma nova compra.

            </p>

            <div className="factory-dispatch__warning">

                O pedido original não será alterado
                ou cancelado.

                Se estiver preparando um complemento,
                mantenha somente os produtos e
                quantidades adicionais desejadas.

            </div>

            {error && (

                <div

                    role="alert"

                    className="purchases__notice purchases__notice_error"

                >

                    {error}

                </div>

            )}

            {disabled && (

                <small>

                    Salve ou limpe o pedido atual
                    antes de iniciar uma nova compra.
                    Confira também se a unidade e
                    o fornecedor estão disponíveis.

                </small>

            )}

            <button

                type="button"

                className="purchases__button purchases__button_primary"

                disabled={disabled}

                onClick={handleRepeat}

            >

                Repetir pedido anterior

            </button>

            <small>

                Origem: pedido #
                {order._id.slice(-8).toUpperCase()}

                {" · "}

                Nenhum e-mail será enviado agora.

            </small>

        </section>
    )
}
