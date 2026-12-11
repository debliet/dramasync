
/* ==================================
   AUTHENTICATION GUARD
================================== */

const authClient = window.supabaseClient;

async function checkAuthentication() {
    if (!authClient) {
        console.error("Supabase client not found.");
        window.location.replace("index.html");
        return;
    }

    try {
        const { data, error } =
            await authClient.auth.getUser();

        if (error || !data.user) {
            window.location.replace("index.html");
            return;
        }

        // Show the page after authentication
        document.documentElement.classList.add("auth-ready");

    } catch (error) {
        console.error("Authentication check failed:", error);
        window.location.replace("index.html");
    }
}

/* ==================================
   LOGOUT
================================== */

const logoutButton = document.querySelector("#logout-button");

if (logoutButton) {
    logoutButton.addEventListener("click", async () => {
        logoutButton.disabled = true;

        try {
            const { error } =
                await authClient.auth.signOut({
                    scope: "local"
                });

            if (error) throw error;

            window.location.replace("index.html");

        } catch (error) {
            console.error("Logout error:", error);

            logoutButton.disabled = false;

            alert("Não foi possível sair da conta. Tente novamente.");
        }
    });
}

// Redirect when the session is signed out
if (authClient) {
    authClient.auth.onAuthStateChange((event) => {
        if (event === "SIGNED_OUT") {
            window.location.replace("index.html");
        }
    });
}

checkAuthentication();