
export async function processLoginResponse(
    response,
    completeLogin
) {
    if (
        typeof response?.token !== "string" ||
        !response.token ||
        typeof response.mustChangePassword !== "boolean"
    ) {
        throw new Error(
            "Resposta de autenticacao invalida."
        )
    }

    if (response.mustChangePassword) {
        // Nao concluir autenticacao administrativa
        // nem armazenar o token restrito.

        return {
            mustChangePassword: true,
            token: response.token
        }
    }

    await completeLogin(response.token)

    return {
        mustChangePassword: false
    }
}

export function validateNewPassword(
    password,
    confirmation
) {
    if (
        typeof password !== "string" ||
        password.length < 12 ||
        password.trim().length < 12
    ) {
        return "A senha deve possuir pelo menos 12 caracteres."
    }

    if (
        new TextEncoder().encode(password).length > 72
    ) {
        return "A senha excede o tamanho maximo permitido."
    }

    if (password !== confirmation) {
        return "As senhas informadas nao coincidem."
    }

    return ""
}
