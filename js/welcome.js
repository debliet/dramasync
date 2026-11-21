
const app = document.querySelector(".app");

const welcomeScreen = document.querySelector("#welcome");
const loginScreen = document.querySelector("#login");

const welcomeButton = document.querySelector("#welcome-button");
const loginTitle = document.querySelector("#login-title");

const loginForm = document.querySelector("#login-form");
const loginFeedback = document.querySelector("#login-feedback");

const forgotPassword = document.querySelector("#forgot-password");
const createAccount = document.querySelector("#create-account");

// Welcome to Login transition
welcomeButton.addEventListener("click", () => {

    loginScreen.inert = false;
    welcomeScreen.inert = true;

    app.classList.add("show-login");

    requestAnimationFrame(() => {
        loginTitle.focus({ preventScroll: true });
    });

});

/* ==================================
   LOGIN - PROTOTYPE NAVIGATION
================================== */

loginForm.addEventListener("submit", (event) => {

    event.preventDefault();

    // Demo only: no authentication is performed.
    window.location.href = "home.html";

});

// Forgot password
forgotPassword.addEventListener("click", () => {

    loginFeedback.textContent =
        "Password recovery is coming soon.";

});

// Create account
createAccount.addEventListener("click", () => {

    loginFeedback.textContent =
        "Account registration is coming soon.";

});
