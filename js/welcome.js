/* ==================================
   ELEMENTS
================================== */

const app = document.querySelector(".app");

const welcomeScreen = document.querySelector("#welcome");
const loginScreen = document.querySelector("#login");
const signupScreen = document.querySelector("#signup");

const welcomeButton = document.querySelector("#welcome-button");

const loginTitle = document.querySelector("#login-title");
const signupTitle = document.querySelector("#signup-title");

const loginForm = document.querySelector("#login-form");
const signupForm = document.querySelector("#signup-form");

const loginFeedback = document.querySelector("#login-feedback");
const signupFeedback = document.querySelector("#signup-feedback");

const createAccount = document.querySelector("#create-account");
const backToLogin = document.querySelector("#back-to-login");
const forgotPassword = document.querySelector("#forgot-password");

const supabaseClient = window.supabaseClient;

/* ==================================
   SCREEN NAVIGATION
================================== */

welcomeButton.addEventListener("click", () => {
    welcomeScreen.inert = true;
    loginScreen.inert = false;

    app.classList.add("show-login");

    requestAnimationFrame(() => {
        loginTitle.focus({ preventScroll: true });
    });
});

function openLogin() {
    signupScreen.inert = true;
    loginScreen.inert = false;

    app.classList.remove("show-signup");
    app.classList.add("show-login");

    requestAnimationFrame(() => {
        loginTitle.focus({ preventScroll: true });
    });
}

createAccount.addEventListener("click", () => {
    loginScreen.inert = true;
    signupScreen.inert = false;

    app.classList.remove("show-login");
    app.classList.add("show-signup");

    signupFeedback.textContent = "";

    requestAnimationFrame(() => {
        signupTitle.focus({ preventScroll: true });
    });
});

backToLogin.addEventListener("click", openLogin);

/* ==================================
   SIGN UP
================================== */

signupForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!supabaseClient) {
        signupFeedback.textContent =
            "Não foi possível conectar ao Supabase.";
        return;
    }

    const displayName = document
        .querySelector("#signup-name").value.trim();

    const username = document
        .querySelector("#signup-username").value.trim().toLowerCase();

    const email = document
        .querySelector("#signup-email").value.trim();

    const password = document
        .querySelector("#signup-password").value;

    const signupSubmit = document.querySelector(".signup-submit");

    // Validate password requirements
    const strongPassword =
        password.length >= 12 &&
        /[A-Z]/.test(password) &&
        /[0-9]/.test(password) &&
        /[^A-Za-z0-9]/.test(password);

    if (!strongPassword) {
        signupFeedback.textContent =
            "A senha precisa ter 12 caracteres, letra maiúscula, número e símbolo.";
        return;
    }

    signupSubmit.disabled = true;
    signupFeedback.textContent = "Criando sua conta...";

    try {
        const { data, error } =
            await supabaseClient.auth.signUp({
                email,
                password,
                options: {
                    data: {
                        display_name: displayName,
                        username: username
                    }
                }
            });

        if (error) throw error;

        if (!data.user) {
            throw new Error("Não foi possível criar a conta.");
        }

        signupForm.reset();

        if (!data.session) {
            openLogin();

            document.querySelector("#login-email").value = email;

            loginFeedback.textContent =
                "Cadastro solicitado! Confira seu e-mail para confirmar a conta.";
            return;
        }

        window.location.href = "home.html";

    } catch (error) {
        console.error("Sign up error:", error);

        if (error.message?.includes("Database error saving new user")) {
            signupFeedback.textContent =
                "Não foi possível salvar o perfil. Verifique se o nome de usuário já está em uso.";
        } else {
            signupFeedback.textContent =
                error.message || "Não foi possível criar a conta.";
        }

    } finally {
        signupSubmit.disabled = false;
    }
});

/* ==================================
   LOGIN
================================== */

loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!supabaseClient) {
        loginFeedback.textContent =
            "Não foi possível conectar ao Supabase.";
        return;
    }

    const email = document
        .querySelector("#login-email").value.trim();

    const password = document
        .querySelector("#login-password").value;

    const loginSubmit = document.querySelector(".login-submit");

    loginSubmit.disabled = true;
    loginFeedback.textContent = "Entrando...";

    try {
        const { data, error } =
            await supabaseClient.auth.signInWithPassword({
                email,
                password
            });

        if (error) throw error;

        if (!data.user) {
            throw new Error("Não foi possível autenticar.");
        }

        window.location.href = "home.html";

    } catch (error) {
        console.error("Login error:", error);

        if (error.code === "email_not_confirmed") {
            loginFeedback.textContent =
                "Confirme seu e-mail antes de entrar.";
        } else if (error.code === "invalid_credentials") {
            loginFeedback.textContent =
                "E-mail ou senha incorretos.";
        } else {
            loginFeedback.textContent =
                error.message || "Não foi possível entrar.";
        }

    } finally {
        loginSubmit.disabled = false;
    }
});

/* ==================================
   PASSWORD RECOVERY
================================== */

forgotPassword.addEventListener("click", () => {
    loginFeedback.textContent =
        "A recuperação de senha será implementada em breve.";
});