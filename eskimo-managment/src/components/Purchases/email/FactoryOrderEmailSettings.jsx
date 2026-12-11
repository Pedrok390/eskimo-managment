import {
    useEffect,
    useRef,
    useState
} from "react"

import {
    getFactoryOrderEmailSettings,
    updateFactoryOrderEmailSettings
} from "../../../utils/purchasesApi"

export default function FactoryOrderEmailSettings({
    storeId,
    supplierId
}) {

    const [open, setOpen] =
        useState(false)

    const [data, setData] =
        useState(null)

    const [recipient, setRecipient] =
        useState("")

    const [cc, setCc] =
        useState("")

    const [replyTo, setReplyTo] =
        useState("")

    const [loading, setLoading] =
        useState(false)

    const [saving, setSaving] =
        useState(false)

    const [error, setError] =
        useState("")

    const [message, setMessage] =
        useState("")

    const [reload, setReload] =
        useState(0)

    const saveRef =
        useRef(null)

    const mounted =
        useRef(false)

    function validateScope(result) {

        if (

            String(result?.storeId) !==
                String(storeId) ||

            String(result?.supplierId) !==
                String(supplierId) ||

            !Number.isSafeInteger(
                result?.settings?.revision
            ) ||

            result.settings.revision < 0 ||

            typeof result.settings.recipient !==
                "string" ||

            !Array.isArray(result.settings.cc) ||

            typeof result.settings.replyTo !==
                "string" ||

            typeof result.messageTemplate?.subject !==
                "string" ||

            typeof result.messageTemplate?.text !==
                "string"

        ) {

            throw new Error(
                "Configuração retornada pelo servidor é inválida."
            )
        }

        return result
    }

    function applySettings(result) {

        setData(result)

        setRecipient(
            result.settings.recipient
        )

        setCc(
            result.settings.cc.join("\n")
        )

        setReplyTo(
            result.settings.replyTo
        )
    }

    // =====================================
    // CONTROLAR CICLO DE VIDA
    // =====================================

    useEffect(() => {

        mounted.current = true

        return () => {

            mounted.current = false

            saveRef.current?.abort()
        }

    }, [])

    // =====================================
    // CARREGAR CONFIGURACAO
    // =====================================

    useEffect(() => {

        if (!open) return

        const controller =
            new AbortController()

        setLoading(true)
        setError("")
        setMessage("")
        setData(null)

        async function load() {

            try {

                const result =

                    await getFactoryOrderEmailSettings(

                        storeId,

                        supplierId,

                        controller.signal
                    )

                if (
                    controller.signal.aborted
                ) return

                applySettings(
                    validateScope(result)
                )

            } catch (error) {

                if (
                    !controller.signal.aborted
                ) {

                    setError(

                        error.message ||

                        "Não foi possível carregar a configuração."
                    )
                }

            } finally {

                if (
                    !controller.signal.aborted
                ) {

                    setLoading(false)
                }
            }
        }

        load()

        return () => {
            controller.abort()
        }

    }, [
        open,
        storeId,
        supplierId,
        reload
    ])

    // =====================================
    // VALIDAR ALTERACOES
    // =====================================

    const ccList = cc

        .split(/[\s,;]+/)

        .map(value => value.trim())

        .filter(Boolean)

    const dirty = Boolean(

        data && (

            recipient.trim() !==
                data.settings.recipient ||

            replyTo.trim() !==
                data.settings.replyTo ||

            JSON.stringify(ccList) !==
                JSON.stringify(data.settings.cc)
        )
    )

    const editable = Boolean(

        data?.supplierActive &&

        !loading &&

        !saving
    )

    const validInput = (

        ccList.length <= 5 &&

        (
            Boolean(recipient.trim()) ||

            (
                !ccList.length &&
                !replyTo.trim()
            )
        )
    )

    // =====================================
    // SALVAR CONFIGURACAO
    // =====================================

    async function handleSave(event) {

        event.preventDefault()

        if (

            !editable ||

            !dirty ||

            !validInput ||

            saveRef.current

        ) return

        const controller =
            new AbortController()

        saveRef.current = controller

        setSaving(true)
        setError("")
        setMessage("")

        try {

            const expectedRevision =
                data.settings.revision

            const result =

                await updateFactoryOrderEmailSettings(

                    storeId,

                    supplierId,

                    {

                        recipient:
                            recipient.trim(),

                        cc:
                            ccList,

                        replyTo:
                            replyTo.trim(),

                        expectedRevision
                    },

                    controller.signal
                )

            if (

                controller.signal.aborted ||

                !mounted.current

            ) return

            validateScope(result)

            if (
                result.settings.revision !==
                    expectedRevision + 1
            ) {

                throw new Error(
                    "A gravação não foi confirmada. Recarregue a configuração."
                )
            }

            applySettings(result)

            setMessage(
                "Configuração de e-mail salva com sucesso."
            )

        } catch (error) {

            if (

                !controller.signal.aborted &&

                mounted.current

            ) {

                setError(

                    error.status === 409

                        ? "A configuração mudou. Recarregue os dados antes de salvar novamente."

                        : error.message ||
                            "Não foi possível salvar. Confira os dados antes de tentar novamente."
                )
            }

        } finally {

            saveRef.current = null

            if (mounted.current) {
                setSaving(false)
            }
        }
    }

    // =====================================
    // INTERFACE
    // =====================================

    return (

        <section className="factory-email__panel">

            <div className="factory-email__header">

                <div>

                    <strong>
                        Configurações de envio por e-mail
                    </strong>

                    <p>
                        Defina quem receberá os
                        pedidos desta unidade.
                    </p>

                </div>

                <button

                    type="button"

                    className="purchases__button"

                    aria-expanded={open}

                    disabled={saving}

                    onClick={() =>
                        setOpen(value => !value)
                    }

                >

                    {open

                        ? "Fechar configurações"

                        : "Configurar e-mail"
                    }

                </button>

            </div>

            {open && (

                <div className="factory-email__content">

                    {loading && (

                        <p role="status">
                            Carregando configurações...
                        </p>

                    )}

                    {error && (

                        <div
                            role="alert"
                            className="purchases__notice purchases__notice_error"
                        >
                            {error}
                        </div>

                    )}

                    {message && (

                        <div
                            role="status"
                            className="purchases__notice"
                        >
                            {message}
                        </div>

                    )}

                    {!loading && (

                        <button

                            type="button"

                            className="purchases__button"

                            disabled={saving}

                            onClick={() =>
                                setReload(value =>
                                    value + 1
                                )
                            }

                        >

                            {dirty

                                ? "Recarregar e descartar alterações"

                                : "Recarregar configurações"
                            }

                        </button>

                    )}

                    {data && (

                        <form

                            className="factory-email__form"

                            onSubmit={handleSave}

                        >

                            <div className="factory-email__status">

                                <strong>

                                    {data.configured

                                        ? "Destinatário configurado"

                                        : "Envio ainda não configurado"
                                    }

                                </strong>

                                <span>
                                    Revisão {data.settings.revision}
                                </span>

                            </div>

                            {!data.supplierActive && (

                                <p>
                                    O fornecedor está inativo.
                                    As configurações não podem
                                    ser alteradas.
                                </p>

                            )}

                            <label>

                                <span>
                                    Destinatário principal
                                </span>

                                <input

                                    type="email"

                                    maxLength={254}

                                    autoComplete="off"

                                    placeholder="pedidos@exemplo.com.br"

                                    value={recipient}

                                    disabled={!editable}

                                    onChange={event =>
                                        setRecipient(
                                            event.target.value
                                        )
                                    }

                                />

                            </label>

                            {data.suggestedRecipient && (

                                <div className="factory-email__suggestion">

                                    <span>

                                        Contato cadastrado:{" "}

                                        {data.suggestedRecipient}

                                    </span>

                                    <button

                                        type="button"

                                        className="purchases__button"

                                        disabled={!editable}

                                        onClick={() =>

                                            setRecipient(
                                                data.suggestedRecipient
                                            )
                                        }

                                    >

                                        Usar contato cadastrado

                                    </button>

                                </div>

                            )}

                            <label>

                                <span>
                                    Destinatários em cópia (CC)
                                </span>

                                <textarea

                                    rows={3}

                                    maxLength={1280}

                                    placeholder="Um endereço por linha"

                                    value={cc}

                                    disabled={!editable}

                                    onChange={event =>
                                        setCc(
                                            event.target.value
                                        )
                                    }

                                />

                                <small>
                                    Opcional. Até cinco endereços,
                                    separados por vírgula,
                                    ponto e vírgula ou nova linha.
                                    {" "}({ccList.length}/5)
                                </small>

                            </label>

                            <label>

                                <span>
                                    E-mail para resposta
                                </span>

                                <input

                                    type="email"

                                    maxLength={254}

                                    placeholder="Opcional"

                                    value={replyTo}

                                    disabled={!editable}

                                    onChange={event =>
                                        setReplyTo(
                                            event.target.value
                                        )
                                    }

                                />

                            </label>

                            <div className="factory-email__preview">

                                <strong>
                                    Prévia da mensagem
                                </strong>

                                <span>Assunto</span>

                                <p>
                                    {data.messageTemplate.subject}
                                </p>

                                <span>Mensagem</span>

                                <p>
                                    {data.messageTemplate.text}
                                </p>

                                <span>
                                    Anexo: planilha oficial
                                    preenchida (.xlsx)
                                </span>

                            </div>

                            {!validInput && (

                                <p role="alert">

                                    Informe o destinatário principal
                                    antes de adicionar cópias ou
                                    endereço de resposta.

                                    Respeite o limite de cinco cópias.

                                </p>

                            )}

                            <small>

                                Para desativar a configuração,
                                deixe todos os campos de e-mail
                                vazios e salve.

                            </small>

                            <div className="factory-email__actions">

                                <button

                                    type="button"

                                    className="purchases__button"

                                    disabled={

                                        !editable ||

                                        !dirty
                                    }

                                    onClick={() => {

                                        applySettings(data)

                                        setError("")

                                        setMessage("")
                                    }}

                                >

                                    Descartar alterações

                                </button>

                                <button

                                    type="submit"

                                    className="purchases__button purchases__button_primary"

                                    disabled={

                                        !editable ||

                                        !dirty ||

                                        !validInput
                                    }

                                >

                                    {saving

                                        ? "Salvando..."

                                        : "Salvar configurações"
                                    }

                                </button>

                            </div>

                            <small>
                                Salvar as configurações
                                não envia nenhum e-mail.
                            </small>

                        </form>

                    )}

                </div>

            )}

        </section>
    )
}
