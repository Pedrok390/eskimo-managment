
import {
    useRef,
    useState
} from "react"

import {
    useNavigate
} from "react-router-dom"

import {
    FiEye,
    FiEyeOff,
    FiLock,
    FiMail,
    FiArrowLeft,
    FiCheckCircle
} from "react-icons/fi"

import eskimoLogo from
    "../../images/eskimo-logo.png"

import storefront from
    "../../images/storefront.jpeg"

import {
    validateNewPassword
} from "../../utils/managementLogin"

import api from "../../utils/api"

function PasswordField({
    id,
    label,
    value,
    onChange,
    disabled,
    autoComplete
}) {
    const [visible, setVisible] = useState(false)

    return (
        <div className="management-auth__field">

            <label htmlFor={id}>
                {label}
            </label>

            <div className="management-auth__input">

                <FiLock aria-hidden="true" />

                <input
                    id={id}
                    type={visible ? "text" : "password"}
                    value={value}
                    onChange={event =>
                        onChange(event.target.value)
                    }
                    autoComplete={autoComplete}
                    required
                    disabled={disabled}
                />

                <button
                    type="button"
                    className="management-auth__visibility"
                    aria-label={
                        visible
                            ? "Ocultar senha"
                            : "Mostrar senha"
                    }
                    aria-pressed={visible}
                    onClick={() =>
                        setVisible(current => !current)
                    }
                    disabled={disabled}
                >
                    {visible
                        ? <FiEyeOff />
                        : <FiEye />}
                </button>

            </div>
        </div>
    )
}

export default function Login({
    handleLogin,
    handleChangeTemporaryPassword
}) {
    const navigate = useNavigate()

    const running = useRef(false)

    const [email, setEmail] = useState("")
    const [password, setPassword] = useState("")

    const [challengeToken, setChallengeToken] =
        useState(null)

    const [newPassword, setNewPassword] =
        useState("")

    const [confirmation, setConfirmation] =
        useState("")

    const [busy, setBusy] = useState(false)
    const [error, setError] = useState("")

    const [recoveryMode, setRecoveryMode] =
        useState(null)

    const [recoveryCode, setRecoveryCode] =
        useState("")

    const [recoveryNotice, setRecoveryNotice] =
        useState("")

    const firstAccess = Boolean(challengeToken)

    const recovering =
        !firstAccess && Boolean(recoveryMode)

    function returnToLogin(message = "") {

        setChallengeToken(null)
        setRecoveryMode(null)
        setRecoveryCode("")
        setRecoveryNotice("")
        setPassword("")
        setNewPassword("")
        setConfirmation("")
        setError(message)
    }

    function openRecovery() {

        if (running.current) return

        setPassword("")
        setError("")
        setRecoveryCode("")
        setRecoveryNotice("")
        setRecoveryMode("email")
    }

    async function submitRecoveryRequest(event) {

        event.preventDefault()

        if (running.current) return

        running.current = true
        setBusy(true)
        setError("")

        try {

            await api.requestPasswordRecovery(
                email.trim().toLowerCase()
            )

            setRecoveryNotice(
                "Se o e-mail estiver cadastrado, voce recebera um codigo de seis digitos."
            )

            setRecoveryMode("code")
            setRecoveryCode("")

        } catch (error) {

            setError(
                error.message ||
                "Nao foi possivel solicitar a recuperacao."
            )

        } finally {

            running.current = false
            setBusy(false)
        }
    }

    async function submitRecoveryCode(event) {

        event.preventDefault()

        if (
            running.current ||
            !/^\d{6}$/.test(recoveryCode)
        ) return

        running.current = true
        setBusy(true)
        setError("")

        try {

            const result =
                await api.verifyPasswordRecovery(
                    email.trim().toLowerCase(),
                    recoveryCode
                )

            if (
                result?.mustChangePassword !== true ||
                typeof result.token !== "string" ||
                !result.token
            ) {

                throw new Error(
                    "Resposta de recuperacao invalida."
                )
            }

            // Reutilizar o formulario de primeiro acesso.
            // O token permanece exclusivamente em memoria.

            api.logout()

            setRecoveryMode(null)
            setRecoveryCode("")
            setRecoveryNotice("")
            setChallengeToken(result.token)
            setNewPassword("")
            setConfirmation("")

        } catch (error) {

            setError(
                error.message ||
                "Codigo invalido ou expirado."
            )

        } finally {

            running.current = false
            setBusy(false)
        }
    }

    async function submitLogin(event) {

        event.preventDefault()

        if (running.current) return

        running.current = true
        setBusy(true)
        setError("")

        try {

            const result = await handleLogin(
                email.trim(),
                password
            )

            setPassword("")

            if (result.mustChangePassword) {

                setChallengeToken(result.token)

                return
            }

            navigate("/", { replace: true })

        } catch (error) {

            setError(
                error.message ||
                "Nao foi possivel entrar."
            )

        } finally {

            running.current = false
            setBusy(false)
        }
    }

    async function submitNewPassword(event) {

        event.preventDefault()

        if (running.current || !challengeToken) {
            return
        }

        const validationError =
            validateNewPassword(
                newPassword,
                confirmation
            )

        if (validationError) {

            setError(validationError)

            return
        }

        running.current = true
        setBusy(true)
        setError("")

        try {

            await handleChangeTemporaryPassword(
                challengeToken,
                newPassword
            )

            setChallengeToken(null)
            setNewPassword("")
            setConfirmation("")

            navigate("/", { replace: true })

        } catch (error) {

            if (
                error.status === 401 ||
                error.status === 403 ||
                error.status === 409
            ) {

                returnToLogin(
                    "Sessao de primeiro acesso encerrada. Entre novamente ou solicite uma nova senha ao proprietario."
                )

            } else {

                setError(
                    error.message ||
                    "Nao foi possivel alterar a senha."
                )
            }

        } finally {

            running.current = false
            setBusy(false)
        }
    }

    return (
        <main className="management-auth">

            <div
                className="management-auth__photo"
                style={{
                    backgroundImage:
                        "linear-gradient(0deg, rgba(25,12,15,.72), transparent 70%), url(" +
                        storefront + ")"
                }}
                aria-hidden="true"
            >
                <div className="management-auth__photo-caption">

                    <span>ESKIM&Oacute; SORVETERIA</span>

                    <h2>
                        Gest&atilde;o da sua loja,
                        em um s&oacute; lugar.
                    </h2>

                    <p>
                        Opera&ccedil;&atilde;o, vendas,
                        estoque e equipe.
                    </p>

                </div>
            </div>

            <section className="management-auth__panel">

                <div className="management-auth__content">

                    <img
                        className="management-auth__logo"
                        src={eskimoLogo}
                        alt="Eskimo Sorveteria"
                    />

                    <span className="management-auth__eyebrow">
                        MANAGEMENT
                    </span>

                    <h1>
                        {firstAccess
                            ? "Crie sua nova senha"
                            : recovering
                                ? "Recuperar senha"
                                : "Bem-vindo de volta"}
                    </h1>

                    <p className="management-auth__description">

                        {firstAccess
                            ? "Para proteger sua conta, substitua a senha temporaria antes de acessar o sistema."
                            : recovering
                                ? "Recupere o acesso utilizando seu e-mail cadastrado."
                                : "Entre na sua conta para acessar o painel administrativo."}

                    </p>

                    {firstAccess ? (

                        <form
                            className="management-auth__form"
                            onSubmit={submitNewPassword}
                        >

                            <div className="management-auth__notice">

                                <FiCheckCircle
                                    aria-hidden="true"
                                />

                                <div>
                                    <strong>
                                        Primeiro acesso
                                    </strong>

                                    <p>
                                        Escolha uma senha pessoal
                                        com pelo menos 12 caracteres.
                                    </p>
                                </div>

                            </div>

                            <PasswordField
                                id="management-new-password"
                                label="Nova senha"
                                value={newPassword}
                                onChange={setNewPassword}
                                autoComplete="new-password"
                                disabled={busy}
                            />

                            <PasswordField
                                id="management-confirm-password"
                                label="Confirmar nova senha"
                                value={confirmation}
                                onChange={setConfirmation}
                                autoComplete="new-password"
                                disabled={busy}
                            />

                            {error && (
                                <p
                                    className="management-auth__error"
                                    role="alert"
                                >
                                    {error}
                                </p>
                            )}

                            <button
                                type="submit"
                                className="management-auth__submit"
                                disabled={
                                    busy ||
                                    !newPassword ||
                                    !confirmation
                                }
                            >
                                {busy
                                    ? "Salvando..."
                                    : "Salvar senha e entrar"}
                            </button>

                            <button
                                type="button"
                                className="management-auth__back"
                                disabled={busy}
                                onClick={() => returnToLogin()}
                            >
                                <FiArrowLeft aria-hidden="true" />
                                Voltar ao login
                            </button>

                        </form>

                    ) : recovering ? (

                        <form
                            className="management-auth__form"
                            onSubmit={
                                recoveryMode === "email"
                                    ? submitRecoveryRequest
                                    : submitRecoveryCode
                            }
                        >

                            <div className="management-auth__field">

                                <label htmlFor="management-recovery-email">
                                    E-mail cadastrado
                                </label>

                                <div className="management-auth__input">

                                    <FiMail aria-hidden="true" />

                                    <input
                                        id="management-recovery-email"
                                        type="email"
                                        autoComplete="username"
                                        value={email}
                                        required
                                        disabled={busy}
                                        onChange={event => {

                                            setEmail(event.target.value)
                                            setRecoveryCode("")
                                            setRecoveryNotice("")
                                        }}
                                        placeholder="Seu e-mail"
                                    />

                                </div>

                            </div>

                            {recoveryNotice && (

                                <p
                                    className="management-auth__notice"
                                    role="status"
                                >
                                    {recoveryNotice}
                                </p>
                            )}

                            {recoveryMode === "code" && (

                                <div className="management-auth__field">

                                    <label htmlFor="management-recovery-code">
                                        C&oacute;digo de seis d&iacute;gitos
                                    </label>

                                    <input
                                        id="management-recovery-code"
                                        className="management-auth__code"
                                        type="text"
                                        inputMode="numeric"
                                        autoComplete="one-time-code"
                                        maxLength={6}
                                        pattern="[0-9]{6}"
                                        value={recoveryCode}
                                        placeholder="000000"
                                        required
                                        disabled={busy}
                                        onChange={event =>
                                            setRecoveryCode(
                                                event.target.value
                                                    .replace(/\D/g, "")
                                                    .slice(0, 6)
                                            )
                                        }
                                    />

                                    <small className="management-auth__code-help">
                                        O c&oacute;digo possui validade de 15 minutos.
                                    </small>

                                </div>
                            )}

                            {error && (

                                <p
                                    className="management-auth__error"
                                    role="alert"
                                >
                                    {error}
                                </p>
                            )}

                            <button
                                type="submit"
                                className="management-auth__submit"
                                disabled={
                                    busy ||
                                    !email.trim() ||
                                    (
                                        recoveryMode === "code" &&
                                        recoveryCode.length !== 6
                                    )
                                }
                            >
                                {busy
                                    ? "Processando..."
                                    : recoveryMode === "email"
                                        ? "Enviar codigo"
                                        : "Confirmar codigo"}
                            </button>

                            <button
                                type="button"
                                className="management-auth__recovery-link"
                                disabled={busy}
                                onClick={() => {

                                    setError("")
                                    setRecoveryCode("")
                                    setRecoveryNotice("")

                                    setRecoveryMode(
                                        recoveryMode === "email"
                                            ? "code"
                                            : "email"
                                    )
                                }}
                            >
                                {recoveryMode === "email"
                                    ? "Ja tenho um codigo"
                                    : "Solicitar outro codigo"}
                            </button>

                            <button
                                type="button"
                                className="management-auth__back"
                                disabled={busy}
                                onClick={() => returnToLogin()}
                            >
                                <FiArrowLeft aria-hidden="true" />
                                Voltar ao login
                            </button>

                        </form>

                    ) : (

                        <form
                            className="management-auth__form"
                            onSubmit={submitLogin}
                        >

                            <div className="management-auth__field">

                                <label htmlFor="management-email">
                                    E-mail
                                </label>

                                <div className="management-auth__input">

                                    <FiMail aria-hidden="true" />

                                    <input
                                        id="management-email"
                                        type="email"
                                        autoComplete="username"
                                        placeholder="Seu e-mail"
                                        value={email}
                                        onChange={event =>
                                            setEmail(event.target.value)
                                        }
                                        disabled={busy}
                                        required
                                    />

                                </div>
                            </div>

                            <PasswordField
                                id="management-password"
                                label="Senha"
                                value={password}
                                onChange={setPassword}
                                disabled={busy}
                                autoComplete="current-password"
                            />

                            <button
                                type="button"
                                className="management-auth__recovery-link"
                                disabled={busy}
                                onClick={openRecovery}
                            >
                                Esqueci minha senha
                            </button>

                            {error && (
                                <p
                                    className="management-auth__error"
                                    role="alert"
                                >
                                    {error}
                                </p>
                            )}

                            <button
                                type="submit"
                                className="management-auth__submit"
                                disabled={
                                    busy ||
                                    !email.trim() ||
                                    !password
                                }
                            >
                                {busy
                                    ? "Entrando..."
                                    : "Entrar"}
                            </button>

                        </form>

                    )}

                    <footer className="management-auth__footer">

                        Acesso exclusivo &agrave; equipe Eskim&oacute;.

                    </footer>

                </div>
            </section>

        </main>
    )
}
